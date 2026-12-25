"""
DB-backed parallel ingestion pipeline for notebook sources (repos and documents).

Runs jobs through a bounded global ThreadPoolExecutor (`INGEST_MAX_CONCURRENCY`),
queues overflow cleanly in `pending` state, serializes local/API embedding
calls in fair macro-batches through `embeddings.embed_batch`, deduplicates/caps
chunks cleanly, and writes files + chunks via batched bulk DB inserts.
"""

from concurrent.futures import Future, ThreadPoolExecutor
import contextlib
from datetime import datetime, timedelta, timezone
import json
import logging
import os
from pathlib import Path, PurePosixPath
import re
import struct
import tempfile
import threading
import time
from typing import Callable, Optional
from urllib.parse import urlsplit
import uuid

from sqlalchemy import delete, insert, select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.db.models import ChunkRecord, Job, Source, SourceFile
from app.db.repositories.sources import count_chunks_for_user
from app.services.chunker import Chunk, chunk_document, chunk_repo, dedupe_and_cap_chunks
from app.services.document_loader import DocumentProcessingError, load_document
from app.services.embeddings import (
    EmbeddingProviderError,
    embed_batch,
    get_active_embedding_model_name,
)
from app.services.file_filter import get_source_files
from app.services.repo_clone import RepoCloneError, _safe_rmtree, shallow_clone_to_path

logger = logging.getLogger(__name__)

_GITHUB_OWNER_RE = re.compile(r"^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$")
_GITHUB_REPO_RE = re.compile(r"^[A-Za-z0-9._-]{1,100}$")

INTERRUPTED_ERROR_MSG = "Interrupted by server restart — remove and re-add"
TIMEOUT_ERROR_MSG = "Ingestion timed out and the job slot was freed."

_EXT_LANGUAGE_MAP = {
    ".py": "python",
    ".js": "javascript",
    ".jsx": "javascript",
    ".ts": "typescript",
    ".tsx": "typescript",
    ".java": "java",
    ".cpp": "cpp",
    ".c": "c",
    ".h": "c",
    ".hpp": "cpp",
    ".go": "go",
    ".rs": "rust",
    ".rb": "ruby",
    ".php": "php",
    ".html": "html",
    ".css": "css",
    ".md": "markdown",
    ".json": "json",
    ".yaml": "yaml",
    ".yml": "yaml",
    ".sql": "sql",
    ".sh": "bash",
    ".kt": "kotlin",
    ".swift": "swift",
    ".dart": "dart",
    ".scala": "scala",
    ".cs": "csharp",
    ".vue": "vue",
    ".svelte": "svelte",
    ".r": "r",
    ".m": "matlab",
    ".txt": "text",
    ".ipynb": "json",
    ".pdf": "pdf",
    ".docx": "docx",
}


class GitHubUrlError(ValueError):
    """Raised when a repository URL fails strict GitHub SSRF validation."""


class IngestLimitError(Exception):
    """Raised when a repository or file violates size or count limits."""


class IngestTimeoutError(Exception):
    """Raised when an ingestion job exceeds INGEST_JOB_TIMEOUT_SECONDS."""


class UnsafeSourcePathError(ValueError):
    """Raised when a requested source file path attempts directory traversal."""


class _SourceDeletedDuringIngest(Exception):
    """Internal control-flow signal when a user deletes a source mid-ingest."""


# ---------------------------------------------------------------------------
# Process-local bounded worker pool, queue ordering, and live stage registry
# ---------------------------------------------------------------------------

_pool_lock = threading.Lock()
_state_lock = threading.Lock()
_sqlite_lock = threading.Lock()

_executor: Optional[ThreadPoolExecutor] = None
_executor_workers: Optional[int] = None

_owned_job_ids: set[uuid.UUID] = set()
_owned_source_ids: set[uuid.UUID] = set()
_waiting_queue: list[uuid.UUID] = []
_live_stages: dict[uuid.UUID, str] = {}
_active_started_at: dict[uuid.UUID, float] = {}
_last_progress_commit: dict[uuid.UUID, tuple[float, str]] = {}

PROGRESS_COMMIT_INTERVAL_SECONDS = 2.0


def _get_executor() -> ThreadPoolExecutor:
    global _executor, _executor_workers
    target = max(1, int(settings.ingest_max_concurrency))
    with _pool_lock:
        if _executor is None or _executor_workers != target:
            old = _executor
            _executor = ThreadPoolExecutor(
                max_workers=target,
                thread_name_prefix="repogpt-ingest",
            )
            _executor_workers = target
            if old is not None:
                old.shutdown(wait=False)
        return _executor


def _reset_ingest_coordinator() -> None:
    """Test helper that shuts down the pool cleanly and clears tracking state."""
    global _executor, _executor_workers
    with _pool_lock:
        old = _executor
        _executor = None
        _executor_workers = None
    if old is not None:
        old.shutdown(wait=True)
    with _state_lock:
        _owned_job_ids.clear()
        _owned_source_ids.clear()
        _waiting_queue.clear()
        _live_stages.clear()
        _active_started_at.clear()
        _last_progress_commit.clear()


def _register_queued_job(source_id: uuid.UUID, job_id: uuid.UUID) -> None:
    with _state_lock:
        _owned_job_ids.add(job_id)
        _owned_source_ids.add(source_id)
        if source_id not in _waiting_queue:
            _waiting_queue.append(source_id)
        _live_stages[source_id] = "queued"


def _mark_worker_started(source_id: uuid.UUID, initial_stage: str) -> None:
    with _state_lock:
        if source_id in _waiting_queue:
            _waiting_queue.remove(source_id)
        _live_stages[source_id] = initial_stage
        _active_started_at[source_id] = time.monotonic()


def _clear_runtime_job(source_id: uuid.UUID, job_id: Optional[uuid.UUID] = None) -> None:
    with _state_lock:
        if source_id in _waiting_queue:
            _waiting_queue.remove(source_id)
        _live_stages.pop(source_id, None)
        _active_started_at.pop(source_id, None)
        _last_progress_commit.pop(source_id, None)
        _owned_source_ids.discard(source_id)
        if job_id is not None:
            _owned_job_ids.discard(job_id)


def clear_source_runtime(source_id: uuid.UUID) -> None:
    """Removes a deleted/cancelled source cleanly from runtime queue and stage maps."""
    _clear_runtime_job(source_id)


def get_source_runtime_state(
    source_id: uuid.UUID,
    db_status: str,
    db_stats: Optional[dict] = None,
) -> tuple[Optional[str], Optional[int]]:
    """
    Returns (stage, queued_position) for an active source without failing if
    the status came from another process or pre-seeded DB state.
    """
    if db_status in ("ready", "failed"):
        return None, None

    with _state_lock:
        stage = _live_stages.get(source_id)
        try:
            queued_pos: Optional[int] = _waiting_queue.index(source_id) + 1
        except ValueError:
            queued_pos = None

    if stage is None and isinstance(db_stats, dict):
        raw_stage = db_stats.get("_stage")
        if raw_stage:
            stage = str(raw_stage)

    if stage is None and db_status == "pending":
        stage = "queued"

    return stage, queued_pos


def _check_job_timeout(source_id: uuid.UUID) -> None:
    timeout = int(getattr(settings, "ingest_job_timeout_seconds", 1800) or 0)
    if timeout <= 0:
        return
    with _state_lock:
        started = _active_started_at.get(source_id)
    if started is not None and (time.monotonic() - started) > timeout:
        raise IngestTimeoutError(TIMEOUT_ERROR_MSG)


@contextlib.contextmanager
def _db_write_lock(db: Session):
    """
    SQLite in-memory tests share one StaticPool connection across threads.
    Serialize writes ONLY on SQLite; PostgreSQL runs lock-free across pooled sessions.
    """
    bind = db.get_bind()
    if bind is not None and bind.dialect.name == "sqlite":
        with _sqlite_lock:
            yield
    else:
        yield


def validate_github_url(raw_url: str) -> tuple[str, str]:
    """
    Validates that raw_url points strictly to a public https://github.com/<owner>/<repo>
    repository (no http, userinfo, custom ports, extra path segments, queries, or fragments).
    Returns (canonical_url, "owner/repo").
    """
    if not isinstance(raw_url, str):
        raise GitHubUrlError("Repository URL must be a string.")
    trimmed = raw_url.strip()
    if not trimmed or any(c.isspace() for c in trimmed):
        raise GitHubUrlError(
            "Invalid GitHub URL. Expected https://github.com/<owner>/<repo>."
        )

    parsed = urlsplit(trimmed)
    if parsed.scheme.lower() != "https":
        raise GitHubUrlError("Only https://github.com/<owner>/<repo> URLs are allowed.")
    if parsed.username is not None or parsed.password is not None or "@" in parsed.netloc:
        raise GitHubUrlError("Credentials or userinfo in repository URLs are not allowed.")
    if parsed.netloc.lower() != "github.com":
        raise GitHubUrlError("Only github.com repository URLs are allowed.")
    if parsed.query or parsed.fragment:
        raise GitHubUrlError("Repository URL must not contain query parameters or fragments.")

    raw_path = parsed.path.rstrip("/")
    if "//" in raw_path or "\\" in raw_path:
        raise GitHubUrlError("Invalid repository path.")
    if raw_path.endswith(".git"):
        raw_path = raw_path[:-4].rstrip("/")

    parts = [p for p in raw_path.split("/") if p]
    if len(parts) != 2:
        raise GitHubUrlError(
            "Repository URL must point to https://github.com/<owner>/<repo>."
        )

    owner, repo = parts
    if owner in (".", "..") or repo in (".", "..") or ".." in repo:
        raise GitHubUrlError("Invalid owner or repository name.")
    if not _GITHUB_OWNER_RE.match(owner) or not _GITHUB_REPO_RE.match(repo):
        raise GitHubUrlError(
            "Invalid GitHub owner or repository name format."
        )

    canonical = f"https://github.com/{owner}/{repo}"
    return canonical, f"{owner}/{repo}"


def normalize_source_file_path(raw_path: str) -> str:
    """
    Normalizes a relative file path inside source_files without hitting the filesystem.
    Rejects traversal attempts ('..'), drive prefixes, and NUL bytes.
    """
    if not raw_path or not isinstance(raw_path, str):
        raise UnsafeSourcePathError("File path is required.")
    if "\x00" in raw_path or ":" in raw_path:
        raise UnsafeSourcePathError("Invalid file path.")

    replaced = raw_path.strip().replace("\\", "/")
    if replaced.startswith("//"):
        raise UnsafeSourcePathError("Invalid file path.")

    raw_parts = [p for p in replaced.split("/") if p not in ("", ".")]
    if not raw_parts or any(p == ".." for p in raw_parts):
        raise UnsafeSourcePathError("Path traversal is not allowed.")

    return str(PurePosixPath(*raw_parts))


def _update_progress(
    db: Session,
    source_id: uuid.UUID,
    job_id: uuid.UUID,
    *,
    source_status: Optional[str] = None,
    job_status: Optional[str] = None,
    progress: Optional[int] = None,
    stage: Optional[str] = None,
    error: Optional[str] = None,
    stats: Optional[dict] = None,
    embedding_model: Optional[str] = None,
) -> bool:
    is_immediate = (
        source_status is not None
        or job_status is not None
        or error is not None
        or embedding_model is not None
    )
    now_mono = time.monotonic()
    with _state_lock:
        prev_stage = _live_stages.get(source_id)
        if stage is not None:
            if source_id in _waiting_queue and stage != "queued":
                _waiting_queue.remove(source_id)
            _live_stages[source_id] = stage
        last_entry = _last_progress_commit.get(source_id)
        stage_changed = stage is not None and stage != prev_stage
        if (
            not is_immediate
            and not stage_changed
            and last_entry is not None
            and (now_mono - last_entry[0]) < PROGRESS_COMMIT_INTERVAL_SECONDS
        ):
            return True

    with _db_write_lock(db):
        src = db.get(Source, source_id)
        if src is None:
            return False
        job = db.get(Job, job_id)

        if source_status is not None:
            src.status = source_status
        if error is not None or source_status == "ready":
            src.error = error
        if embedding_model is not None:
            src.embedding_model = embedding_model

        final_status = source_status or src.status
        next_stats = dict(stats if stats is not None else (src.stats or {}))
        if final_status in ("ready", "failed"):
            next_stats.pop("_stage", None)
        elif stage is not None:
            next_stats["_stage"] = stage
        src.stats = next_stats

        if job is not None:
            if job_status is not None:
                job.status = job_status
            if progress is not None:
                job.progress = progress
            if error is not None or job_status == "ready":
                job.error = error
            job.updated_at = datetime.now(timezone.utc)

        db.commit()
    with _state_lock:
        _last_progress_commit[source_id] = (time.monotonic(), stage or prev_stage or "")
    return True


def _measure_repo_bytes(repo_root: Path) -> int:
    total = 0
    for dirpath, dirnames, filenames in os.walk(repo_root):
        dirnames[:] = [d for d in dirnames if d != ".git"]
        for fname in filenames:
            fpath = Path(dirpath) / fname
            try:
                if not fpath.is_symlink():
                    total += fpath.stat().st_size
            except OSError:
                continue
    return total


def _pg_copy_field(val) -> str:
    if val is None:
        return r"\N"
    if isinstance(val, bool):
        return "t" if val else "f"
    if isinstance(val, datetime):
        return val.isoformat()
    s = str(val)
    return (
        s.replace("\x00", "")
        .replace("\\", "\\\\")
        .replace("\t", "\\t")
        .replace("\n", "\\n")
        .replace("\r", "\\r")
    )


_PG_EPOCH = datetime(2000, 1, 1, tzinfo=timezone.utc)
_PG_COPY_BIN_HEADER = b"PGCOPY\n\xff\r\n\x00\x00\x00\x00\x00\x00\x00\x00\x00"


def _pg_bin_field(data: Optional[bytes]) -> bytes:
    if data is None:
        return struct.pack(">i", -1)
    return struct.pack(">i", len(data)) + data


def _pg_bin_timestamp(dt: datetime) -> bytes:
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    delta = dt.astimezone(timezone.utc) - _PG_EPOCH
    micros = (delta.days * 86400 + delta.seconds) * 1_000_000 + delta.microseconds
    return struct.pack(">q", micros)


def _format_pg_vector_binary(vec: list[float]) -> bytes:
    return struct.pack(f">HH{len(vec)}f", len(vec), 0, *vec)


def _encode_chunk_binary_row(row: dict) -> bytes:
    parts = [
        struct.pack(">h", 15),
        _pg_bin_field(row["id"].bytes),
        _pg_bin_field(row["source_id"].bytes),
        _pg_bin_field(row["notebook_id"].bytes),
        _pg_bin_field(row["user_id"].bytes),
        _pg_bin_field(row["file_path"].replace("\x00", "").encode("utf-8")),
        _pg_bin_field(struct.pack(">i", int(row["start_line"]))),
        _pg_bin_field(struct.pack(">i", int(row["end_line"]))),
        _pg_bin_field(row["kind"].replace("\x00", "").encode("utf-8")),
        _pg_bin_field(b"\x01" if row["is_doc"] else b"\x00"),
        _pg_bin_field(row["name"].replace("\x00", "").encode("utf-8")),
        _pg_bin_field(row["text"].replace("\x00", "").encode("utf-8")),
        _pg_bin_field(b"\x01" + json.dumps(row["metadata"], ensure_ascii=False).encode("utf-8")),
        _pg_bin_field(_format_pg_vector_binary(row["embedding"]) if row["embedding"] is not None else None),
        _pg_bin_field(_pg_bin_timestamp(row["created_at"])),
        _pg_bin_field(_pg_bin_timestamp(row["updated_at"])),
    ]
    return b"".join(parts)


def _bulk_write_source_and_chunks(
    db: Session,
    *,
    source_id: uuid.UUID,
    user_id: uuid.UUID,
    notebook_id: uuid.UUID,
    source_files_rows: list[SourceFile],
    chunks: list[Chunk],
    vectors: list[list[float]],
) -> int:
    """
    Atomically verifies per-user chunk quota, clears prior rows for retry
    idempotency, and writes source_files + chunks using true bulk writes:
    - PostgreSQL (psycopg3): streamed COPY ... FROM STDIN in ONE transaction
    - SQLite (tests): SQLAlchemy Core multi-row INSERT
    """
    now = datetime.now(timezone.utc)
    file_dicts = [
        {
            "id": sf.id or uuid.uuid4(),
            "source_id": source_id,
            "user_id": user_id,
            "path": sf.path,
            "language": sf.language,
            "size": int(sf.size),
            "content": (sf.content or "").replace("\x00", ""),
            "created_at": sf.created_at or now,
            "updated_at": sf.updated_at or now,
        }
        for sf in source_files_rows
    ]
    chunk_dicts = [
        {
            "id": uuid.uuid4(),
            "source_id": source_id,
            "notebook_id": notebook_id,
            "user_id": user_id,
            "file_path": c.file_path,
            "start_line": int(c.start_line),
            "end_line": int(c.end_line),
            "kind": c.kind,
            "is_doc": bool(c.metadata.get("is_doc", False)),
            "name": c.name[:255],
            "text": c.text.replace("\x00", ""),
            "metadata": dict(c.metadata or {}),
            "embedding": vectors[i],
            "created_at": now,
            "updated_at": now,
        }
        for i, c in enumerate(chunks)
    ]

    with _db_write_lock(db):
        if db.get(Source, source_id) is None:
            raise _SourceDeletedDuringIngest()
        existing_user_chunks = count_chunks_for_user(
            db, user_id, exclude_source_id=source_id
        )
        max_user_chunks = int(getattr(settings, "max_chunks_per_user", 30000) or 30000)
        if existing_user_chunks + len(chunk_dicts) > max_user_chunks:
            raise IngestLimitError(
                f"Account storage quota exceeded ({existing_user_chunks + len(chunk_dicts)} > "
                f"{max_user_chunks} chunks per user). Delete unused sources and retry."
            )

        db.execute(delete(ChunkRecord).where(ChunkRecord.source_id == source_id))
        db.execute(delete(SourceFile).where(SourceFile.source_id == source_id))

        bind = db.get_bind()
        dialect = bind.dialect.name if bind is not None else "sqlite"
        raw_conn = getattr(db.connection().connection, "driver_connection", None)

        if dialect == "postgresql" and raw_conn is not None and hasattr(raw_conn, "cursor"):
            with raw_conn.cursor() as cur:
                if file_dicts:
                    with cur.copy(
                        "COPY source_files (id, source_id, user_id, path, language, size, content, created_at, updated_at) FROM STDIN"
                    ) as copy:
                        for row in file_dicts:
                            line = "\t".join(
                                (
                                    _pg_copy_field(row["id"]),
                                    _pg_copy_field(row["source_id"]),
                                    _pg_copy_field(row["user_id"]),
                                    _pg_copy_field(row["path"]),
                                    _pg_copy_field(row["language"]),
                                    _pg_copy_field(row["size"]),
                                    _pg_copy_field(row["content"]),
                                    _pg_copy_field(row["created_at"]),
                                    _pg_copy_field(row["updated_at"]),
                                )
                            ) + "\n"
                            copy.write(line.encode("utf-8"))
                if chunk_dicts:
                    with cur.copy(
                        "COPY chunks (id, source_id, notebook_id, user_id, file_path, start_line, end_line, kind, is_doc, name, text, metadata, embedding, created_at, updated_at) FROM STDIN WITH (FORMAT BINARY)"
                    ) as copy:
                        copy.write(_PG_COPY_BIN_HEADER)
                        for row in chunk_dicts:
                            copy.write(_encode_chunk_binary_row(row))
                        copy.write(struct.pack(">h", -1))
        else:
            batch_size = max(1, int(getattr(settings, "db_insert_batch_size", 200) or 200))
            for start in range(0, len(file_dicts), batch_size):
                db.execute(insert(SourceFile.__table__), file_dicts[start : start + batch_size])
            for start in range(0, len(chunk_dicts), batch_size):
                db.execute(insert(ChunkRecord.__table__), chunk_dicts[start : start + batch_size])

        db.commit()

    return len(chunk_dicts)


def _embed_and_store_chunks(
    db: Session,
    *,
    source_id: uuid.UUID,
    job_id: uuid.UUID,
    notebook_id: uuid.UUID,
    user_id: uuid.UUID,
    chunks: list[Chunk],
    source_files_rows: list[SourceFile],
    timings_ms: Optional[dict[str, float]] = None,
) -> int:
    """
    Computes batch embeddings in fair macro-batches through the shared embedding
    lock, stamps the actual embedding_model used, guards vector dimension (768),
    and writes source_files + chunks in batched bulk DB transactions.
    """
    active_model = get_active_embedding_model_name()
    expected_dim = settings.embedding_dimension

    if not _update_progress(
        db,
        source_id,
        job_id,
        stage="embedding",
        progress=50,
        embedding_model=active_model,
    ):
        raise _SourceDeletedDuringIngest()

    t_embed0 = time.perf_counter()
    total_chunks = len(chunks)
    vectors: list[list[float]] = [[] for _ in range(total_chunks)]
    if total_chunks > 0:
        texts_for_embedding = [f"{c.file_path}\n{c.name}\n\n{c.text}" for c in chunks]
        # Length-sort across the whole source so each macro-batch stays tightly
        # bucketed by length, while still releasing the fair embedding lock per slice.
        sorted_pairs = sorted(enumerate(texts_for_embedding), key=lambda item: len(item[1]))
        if settings.embedding_provider == "gemini":
            slice_size = max(1, min(int(settings.gemini_embedding_batch_size), 100))
        else:
            slice_size = max(1, int(settings.ingest_embed_slice_size))

        for start in range(0, total_chunks, slice_size):
            _check_job_timeout(source_id)
            slice_pairs = sorted_pairs[start : start + slice_size]
            batch_texts = [t for _, t in slice_pairs]
            batch_vectors = embed_batch(batch_texts)
            if len(batch_vectors) != len(batch_texts):
                raise RuntimeError("Embedding batch output count mismatch.")
            for (orig_idx, _), vec in zip(slice_pairs, batch_vectors):
                if len(vec) != expected_dim:
                    raise RuntimeError(
                        f"Embedding dimension mismatch: expected {expected_dim}, got {len(vec)}."
                    )
                vectors[orig_idx] = vec

            frac = min(1.0, (start + len(batch_texts)) / total_chunks)
            pct = 50 + int(frac * 34)
            if not _update_progress(db, source_id, job_id, stage="embedding", progress=pct):
                raise _SourceDeletedDuringIngest()

    t_embed_ms = round((time.perf_counter() - t_embed0) * 1000, 1)

    t_db0 = time.perf_counter()
    if not _update_progress(db, source_id, job_id, stage="saving", progress=86):
        raise _SourceDeletedDuringIngest()

    _check_job_timeout(source_id)
    total_rows = _bulk_write_source_and_chunks(
        db,
        source_id=source_id,
        user_id=user_id,
        notebook_id=notebook_id,
        source_files_rows=source_files_rows,
        chunks=chunks,
        vectors=vectors,
    )

    t_db_ms = round((time.perf_counter() - t_db0) * 1000, 1)
    if timings_ms is not None:
        timings_ms["embed"] = t_embed_ms
        timings_ms["db_insert"] = t_db_ms

    return total_rows


def _safe_error_message(exc: Exception, default_msg: str) -> str:
    if isinstance(exc, RepoCloneError):
        if getattr(exc, "_has_safe_user_message", False):
            return exc.user_message
        return "Could not clone GitHub repository. Verify it exists and is public."
    if isinstance(
        exc,
        (IngestLimitError, IngestTimeoutError, DocumentProcessingError, EmbeddingProviderError),
    ):
        return str(exc)
    return default_msg


def _invoke_shallow_clone(
    github_url: str,
    clone_dir: Path,
    on_progress: Callable[[str, int], None],
    stats_out: dict,
) -> None:
    shallow_clone_to_path(
        github_url,
        clone_dir,
        on_progress=on_progress,
        stats_out=stats_out,
    )


def create_source_and_job(
    db: Session,
    *,
    user_id: uuid.UUID,
    notebook_id: uuid.UUID,
    source_type: str,
    title: str,
    origin: str,
    job_kind: str,
    content_hash: Optional[str] = None,
) -> tuple[Source, Job]:
    with _db_write_lock(db):
        src = Source(
            notebook_id=notebook_id,
            user_id=user_id,
            type=source_type,
            title=title,
            origin=origin,
            status="pending",
            enabled=True,
            stats={"_stage": "queued"},
            embedding_model=get_active_embedding_model_name(),
            content_hash=content_hash,
        )
        db.add(src)
        db.flush()

        job = Job(
            notebook_id=notebook_id,
            source_id=src.id,
            user_id=user_id,
            kind=job_kind,
            status="pending",
            progress=0,
        )
        db.add(job)
        db.commit()
        db.refresh(src)
        db.refresh(job)
        return src, job


def run_repo_ingest_job(
    *,
    source_id: uuid.UUID,
    job_id: uuid.UUID,
    user_id: uuid.UUID,
    notebook_id: uuid.UUID,
    github_url: str,
    session_factory: Optional[Callable[[], Session]] = None,
) -> None:
    """
    Executes the full repo ingestion pipeline for one Source in a worker thread:
    shallow clone to unique temp dir -> size/count checks -> filter -> AST parse & chunk
    -> dedupe/cap -> fair batched embeddings -> batched DB insert -> cleanup temp dir.
    """
    from app.db.session import SessionLocal

    make_session = session_factory or SessionLocal
    temp_dir = Path(tempfile.mkdtemp(prefix=f"repogpt_src_{source_id}_"))
    clone_dir = temp_dir / "repo"
    db = make_session()
    timings_ms: dict[str, float] = {}
    t_total0 = time.perf_counter()

    _mark_worker_started(source_id, "cloning")
    try:
        if not _update_progress(
            db,
            source_id,
            job_id,
            source_status="processing",
            job_status="processing",
            stage="cloning",
            progress=10,
        ):
            return

        clone_meta: dict = {}

        def _on_clone_progress(substep: str, pct: int) -> None:
            _check_job_timeout(source_id)
            if not _update_progress(
                db,
                source_id,
                job_id,
                stage="cloning",
                progress=pct,
                stats={"clone_step": substep},
            ):
                raise _SourceDeletedDuringIngest()

        t0 = time.perf_counter()
        _invoke_shallow_clone(github_url, clone_dir, _on_clone_progress, clone_meta)
        timings_ms["clone"] = round((time.perf_counter() - t0) * 1000, 1)
        _check_job_timeout(source_id)

        if not _update_progress(db, source_id, job_id, stage="parsing", progress=25):
            return

        t0 = time.perf_counter()
        kept_files = get_source_files(str(clone_dir))
        timings_ms["filter"] = round((time.perf_counter() - t0) * 1000, 1)

        if len(kept_files) > settings.max_repo_files:
            raise IngestLimitError(
                f"Repository exceeds {settings.max_repo_files} text files limit."
            )

        max_repo_bytes = settings.max_repo_mb * 1024 * 1024
        selected_text_bytes = 0

        t0 = time.perf_counter()

        def _read_one_repo_file(f_info: dict):
            fpath = Path(f_info["path"])
            try:
                if fpath.is_symlink():
                    return None
                byte_size = fpath.stat().st_size
            except OSError:
                return None
            if byte_size > settings.max_repo_file_bytes:
                return (
                    "error",
                    f"File '{f_info['relative_path']}' exceeds {settings.max_repo_file_bytes // (1024 * 1024)} MB per-file limit.",
                )
            try:
                text_content = fpath.read_text(encoding="utf-8", errors="ignore").replace("\x00", "")
            except OSError:
                return None
            return (f_info, byte_size, text_content)

        if len(kept_files) > 20:
            with ThreadPoolExecutor(max_workers=8, thread_name_prefix="repogpt-read") as reader:
                read_results = list(reader.map(_read_one_repo_file, kept_files))
        else:
            read_results = [_read_one_repo_file(f_info) for f_info in kept_files]

        source_files_rows: list[SourceFile] = []
        for item in read_results:
            if item is None:
                continue
            if item[0] == "error":
                raise IngestLimitError(item[1])
            f_info, byte_size, text_content = item
            selected_text_bytes += byte_size
            if selected_text_bytes > max_repo_bytes:
                raise IngestLimitError(
                    f"Selected text/code files exceed the {settings.max_repo_mb} MB size limit."
                )
            source_files_rows.append(
                SourceFile(
                    source_id=source_id,
                    user_id=user_id,
                    path=f_info["relative_path"],
                    language=_EXT_LANGUAGE_MAP.get(f_info["extension"], "text"),
                    size=byte_size,
                    content=text_content,
                )
            )
        timings_ms["file_store"] = round((time.perf_counter() - t0) * 1000, 1)
        _check_job_timeout(source_id)

        t0 = time.perf_counter()
        raw_chunks = chunk_repo(str(clone_dir))
        chunks, chunk_meta = dedupe_and_cap_chunks(
            raw_chunks,
            max_chunks=settings.max_chunks_per_source,
        )
        timings_ms["parse_chunk"] = round((time.perf_counter() - t0) * 1000, 1)

        if not _update_progress(db, source_id, job_id, stage="parsing", progress=45):
            return

        chunks_stored = _embed_and_store_chunks(
            db,
            source_id=source_id,
            job_id=job_id,
            notebook_id=notebook_id,
            user_id=user_id,
            chunks=chunks,
            source_files_rows=source_files_rows,
            timings_ms=timings_ms,
        )

        timings_ms["total"] = round((time.perf_counter() - t_total0) * 1000, 1)
        final_stats: dict = {
            "files": len(source_files_rows),
            "chunks": chunks_stored,
            "selected_bytes": selected_text_bytes,
            "timings_ms": timings_ms,
            **clone_meta,
            **chunk_meta,
        }
        if chunk_meta.get("chunks_truncated"):
            tree_total = clone_meta.get("tree_files_total") or len(source_files_rows)
            final_stats["note"] = (
                f"Indexed {len(source_files_rows)} of {tree_total} files, "
                f"chunk cap reached ({chunks_stored}/{chunk_meta.get('chunks_before_cap')} chunks)"
            )
        _update_progress(
            db,
            source_id,
            job_id,
            source_status="ready",
            job_status="ready",
            progress=100,
            error=None,
            stats=final_stats,
        )
        try:
            from app.services.artifacts import schedule_auto_artifacts_for_notebook

            if settings.artifact_auto_generate:
                schedule_auto_artifacts_for_notebook(
                    user_id=user_id,
                    notebook_id=notebook_id,
                    session_factory=make_session,
                )
        except Exception:
            logger.warning("Auto-artifact hook skipped after ingest for nb=%s", notebook_id)
    except _SourceDeletedDuringIngest:
        db.rollback()
        logger.info("Repo ingest aborted cleanly because source_id=%s was deleted.", source_id)
    except Exception as exc:
        db.rollback()
        logger.exception("Repo ingest failed for source_id=%s", source_id)
        safe_msg = _safe_error_message(exc, "Repository ingestion failed.")
        _update_progress(
            db,
            source_id,
            job_id,
            source_status="failed",
            job_status="failed",
            error=safe_msg,
        )
    finally:
        _clear_runtime_job(source_id, job_id)
        _safe_rmtree(temp_dir)
        db.close()


def run_document_ingest_job(
    *,
    source_id: uuid.UUID,
    job_id: uuid.UUID,
    user_id: uuid.UUID,
    notebook_id: uuid.UUID,
    temp_dir: str,
    ext: str,
    display_name: str,
    session_factory: Optional[Callable[[], Session]] = None,
) -> None:
    """
    Extracts text units from a pre-validated temp upload, chunks by page/section,
    dedupes/caps, batch embeds via fair lock, stores in DB in batches, and always
    deletes the temporary directory.
    """
    from app.db.session import SessionLocal

    make_session = session_factory or SessionLocal
    temp_path = Path(temp_dir)
    disk_file = temp_path / f"content{ext}"
    db = make_session()
    timings_ms: dict[str, float] = {}
    t_total0 = time.perf_counter()

    _mark_worker_started(source_id, "parsing")
    try:
        if not _update_progress(
            db,
            source_id,
            job_id,
            source_status="processing",
            job_status="processing",
            stage="parsing",
            progress=15,
        ):
            return

        t0 = time.perf_counter()
        units = load_document(disk_file, ext)
        _check_job_timeout(source_id)
        if not _update_progress(db, source_id, job_id, stage="parsing", progress=35):
            return

        raw_chunks = chunk_document(units, display_name)
        chunks, chunk_meta = dedupe_and_cap_chunks(
            raw_chunks,
            max_chunks=settings.max_chunks_per_source,
        )
        timings_ms["parse_chunk"] = round((time.perf_counter() - t0) * 1000, 1)

        if not _update_progress(db, source_id, job_id, stage="parsing", progress=45):
            return

        unit_label = "Page" if ext == ".pdf" else "Section"
        full_extracted_text = "\n\n".join(
            f"--- {unit_label} {int(u.get('unit_number', 1))} ---\n{(u.get('text') or '').strip()}"
            for u in units
            if (u.get("text") or "").strip()
        ).replace("\x00", "")

        clean_doc_path = normalize_source_file_path(
            display_name.replace(":", "_").replace("[", "_").replace("]", "_")
        )
        source_files_rows = [
            SourceFile(
                source_id=source_id,
                user_id=user_id,
                path=clean_doc_path,
                language=_EXT_LANGUAGE_MAP.get(ext, "text"),
                size=len(full_extracted_text.encode("utf-8")),
                content=full_extracted_text,
            )
        ]

        chunks_stored = _embed_and_store_chunks(
            db,
            source_id=source_id,
            job_id=job_id,
            notebook_id=notebook_id,
            user_id=user_id,
            chunks=chunks,
            source_files_rows=source_files_rows,
            timings_ms=timings_ms,
        )

        timings_ms["total"] = round((time.perf_counter() - t_total0) * 1000, 1)
        final_stats: dict = {
            "pages": len(units),
            "files": 1,
            "chunks": chunks_stored,
            "timings_ms": timings_ms,
            **chunk_meta,
        }
        _update_progress(
            db,
            source_id,
            job_id,
            source_status="ready",
            job_status="ready",
            progress=100,
            error=None,
            stats=final_stats,
        )
        try:
            from app.services.artifacts import schedule_auto_artifacts_for_notebook

            if settings.artifact_auto_generate:
                schedule_auto_artifacts_for_notebook(
                    user_id=user_id,
                    notebook_id=notebook_id,
                    session_factory=make_session,
                )
        except Exception:
            logger.warning("Auto-artifact hook skipped after ingest for nb=%s", notebook_id)
    except _SourceDeletedDuringIngest:
        db.rollback()
        logger.info("Document ingest aborted cleanly because source_id=%s was deleted.", source_id)
    except Exception as exc:
        db.rollback()
        logger.exception("Document ingest failed for source_id=%s", source_id)
        safe_msg = _safe_error_message(exc, "Document ingestion failed.")
        _update_progress(
            db,
            source_id,
            job_id,
            source_status="failed",
            job_status="failed",
            error=safe_msg,
        )
    finally:
        _clear_runtime_job(source_id, job_id)
        _safe_rmtree(temp_path)
        db.close()


def wait_for_ingest_future(future: Future) -> None:
    """
    Waits for a queued executor future inside FastAPI BackgroundTasks (so HTTP 202
    flushes immediately in live uvicorn, while TestClient sees settled results).
    """
    try:
        future.result()
    except Exception as exc:
        logger.warning("Background ingest task exited with exception: %s", exc)


def enqueue_repo_ingest_job(
    *,
    source_id: uuid.UUID,
    job_id: uuid.UUID,
    user_id: uuid.UUID,
    notebook_id: uuid.UUID,
    github_url: str,
    session_factory: Optional[Callable[[], Session]] = None,
) -> Future:
    _register_queued_job(source_id, job_id)
    executor = _get_executor()
    return executor.submit(
        run_repo_ingest_job,
        source_id=source_id,
        job_id=job_id,
        user_id=user_id,
        notebook_id=notebook_id,
        github_url=github_url,
        session_factory=session_factory,
    )


def enqueue_document_ingest_job(
    *,
    source_id: uuid.UUID,
    job_id: uuid.UUID,
    user_id: uuid.UUID,
    notebook_id: uuid.UUID,
    temp_dir: str,
    ext: str,
    display_name: str,
    session_factory: Optional[Callable[[], Session]] = None,
) -> Future:
    _register_queued_job(source_id, job_id)
    executor = _get_executor()
    return executor.submit(
        run_document_ingest_job,
        source_id=source_id,
        job_id=job_id,
        user_id=user_id,
        notebook_id=notebook_id,
        temp_dir=temp_dir,
        ext=ext,
        display_name=display_name,
        session_factory=session_factory,
    )


def sweep_interrupted_jobs(
    session_factory: Optional[Callable[[], Session]] = None,
) -> int:
    """
    Marks jobs/sources left in pending/processing from a previous server process as failed.
    Never touches jobs queued or owned by the currently running process.
    """
    from app.db.session import SessionLocal

    make_session = session_factory or SessionLocal
    swept = 0
    try:
        db = make_session()
    except Exception as exc:
        logger.warning("Startup sweep skipped (DB unavailable): %s", exc)
        return 0

    try:
        with _state_lock:
            owned_jobs = set(_owned_job_ids)
            owned_sources = set(_owned_source_ids)

        with _db_write_lock(db):
            stale_jobs = list(
                db.scalars(
                    select(Job).where(Job.status.in_(("pending", "processing")))
                ).all()
            )
            for job in stale_jobs:
                if job.id in owned_jobs or job.source_id in owned_sources:
                    continue
                job.status = "failed"
                job.error = INTERRUPTED_ERROR_MSG
                swept += 1

            stale_sources = list(
                db.scalars(
                    select(Source).where(Source.status.in_(("pending", "processing")))
                ).all()
            )
            for src in stale_sources:
                if src.id in owned_sources:
                    continue
                src.status = "failed"
                src.error = INTERRUPTED_ERROR_MSG
                next_stats = dict(src.stats or {})
                next_stats.pop("_stage", None)
                src.stats = next_stats

            if swept or stale_sources:
                db.commit()
                logger.warning(
                    "Marked %d interrupted ingestion job(s) from prior process as failed.",
                    swept,
                )
    except Exception as exc:
        db.rollback()
        logger.warning("Startup sweep of interrupted jobs failed: %s", exc)
    finally:
        db.close()

    return swept


def fail_stale_jobs(
    db: Session,
    *,
    timeout_seconds: Optional[int] = None,
) -> int:
    """
    Marks runaway jobs older than INGEST_JOB_TIMEOUT_SECONDS as failed and frees
    user active-job slots cleanly.
    """
    timeout = int(
        timeout_seconds
        if timeout_seconds is not None
        else getattr(settings, "ingest_job_timeout_seconds", 1800)
    )
    if timeout <= 0:
        return 0

    now = datetime.now(timezone.utc)
    cutoff = now - timedelta(seconds=timeout)
    expired = 0

    with _db_write_lock(db):
        active_jobs = list(
            db.scalars(
                select(Job).where(Job.status.in_(("pending", "processing")))
            ).all()
        )
        for job in active_jobs:
            created = job.created_at
            if created.tzinfo is None:
                created = created.replace(tzinfo=timezone.utc)
            if created < cutoff:
                job.status = "failed"
                job.error = TIMEOUT_ERROR_MSG
                src = db.get(Source, job.source_id)
                if src is not None and src.status in ("pending", "processing"):
                    src.status = "failed"
                    src.error = TIMEOUT_ERROR_MSG
                    next_stats = dict(src.stats or {})
                    next_stats.pop("_stage", None)
                    src.stats = next_stats
                _clear_runtime_job(job.source_id, job.id)
                expired += 1

        if expired:
            db.commit()

    return expired

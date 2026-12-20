"""
DB-backed async ingestion pipeline for notebook sources (repos and documents).

Reuses the existing cloning, filtering, AST parsing, chunking, document loading,
and embedding services, writing results into PostgreSQL/pgvector (`sources`,
`source_files`, `chunks`, `jobs`) while keeping temporary files isolated and
always cleaned up.
"""

import logging
import os
import re
import tempfile
import uuid
from pathlib import Path, PurePosixPath
from typing import Callable, Optional
from urllib.parse import urlsplit

from sqlalchemy import delete
from sqlalchemy.orm import Session

from app.core.config import settings
from app.db.models import ChunkRecord, Job, Source, SourceFile
from app.services.chunker import Chunk, chunk_document, chunk_repo
from app.services.document_loader import DocumentProcessingError, load_document
from app.services.embeddings import embed_batch
from app.services.file_filter import get_source_files
from app.services.repo_clone import RepoCloneError, _safe_rmtree, shallow_clone_to_path

logger = logging.getLogger(__name__)

_GITHUB_OWNER_RE = re.compile(r"^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$")
_GITHUB_REPO_RE = re.compile(r"^[A-Za-z0-9._-]{1,100}$")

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


class UnsafeSourcePathError(ValueError):
    """Raised when a requested source file path attempts directory traversal."""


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
    error: Optional[str] = None,
    stats: Optional[dict] = None,
) -> None:
    src = db.get(Source, source_id)
    job = db.get(Job, job_id)
    if src is not None:
        if source_status is not None:
            src.status = source_status
        if error is not None or source_status == "ready":
            src.error = error
        if stats is not None:
            src.stats = stats
    if job is not None:
        if job_status is not None:
            job.status = job_status
        if progress is not None:
            job.progress = progress
        if error is not None or job_status == "ready":
            job.error = error
    db.commit()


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


def _embed_and_store_chunks(
    db: Session,
    *,
    source_id: uuid.UUID,
    notebook_id: uuid.UUID,
    user_id: uuid.UUID,
    chunks: list[Chunk],
    source_files_rows: list[SourceFile],
) -> int:
    """
    Computes batch embeddings using the existing number-friendly prefix,
    guards the embedding dimension (768), clears any prior rows for retry
    idempotency, and persists source_files + chunks in PostgreSQL/SQLite.
    """
    vectors: list[list[float]] = []
    if chunks:
        texts_for_embedding = [f"{c.file_path}\n{c.name}\n\n{c.text}" for c in chunks]
        vectors = embed_batch(texts_for_embedding)
        if len(vectors) != len(chunks):
            raise RuntimeError("Embedding batch output count mismatch.")
        expected_dim = settings.embedding_dimension
        for vec in vectors:
            if len(vec) != expected_dim:
                raise RuntimeError(
                    f"Embedding dimension mismatch: expected {expected_dim}, got {len(vec)}."
                )

    # Retry idempotency: replace prior rows for this source atomically
    db.execute(delete(ChunkRecord).where(ChunkRecord.source_id == source_id))
    db.execute(delete(SourceFile).where(SourceFile.source_id == source_id))

    if source_files_rows:
        db.add_all(source_files_rows)

    chunk_rows = [
        ChunkRecord(
            source_id=source_id,
            notebook_id=notebook_id,
            user_id=user_id,
            file_path=c.file_path,
            start_line=int(c.start_line),
            end_line=int(c.end_line),
            kind=c.kind,
            is_doc=bool(c.metadata.get("is_doc", False)),
            name=c.name[:255],
            text=c.text.replace("\x00", ""),
            chunk_metadata=dict(c.metadata or {}),
            embedding=vectors[i],
        )
        for i, c in enumerate(chunks)
    ]
    if chunk_rows:
        db.add_all(chunk_rows)

    return len(chunk_rows)


def _safe_error_message(exc: Exception, default_msg: str) -> str:
    if isinstance(exc, RepoCloneError):
        return "Could not clone GitHub repository. Verify it exists and is public."
    if isinstance(exc, (IngestLimitError, DocumentProcessingError)):
        return str(exc)
    return default_msg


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
    src = Source(
        notebook_id=notebook_id,
        user_id=user_id,
        type=source_type,
        title=title,
        origin=origin,
        status="pending",
        enabled=True,
        stats={},
        embedding_model=settings.embedding_model,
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
    Executes the full repo ingestion pipeline for one Source in the background:
    shallow clone to temp dir -> size/count checks -> AST parse & chunk ->
    batch embed -> persist source_files + chunks -> delete temp dir.
    """
    from app.db.session import SessionLocal

    make_session = session_factory or SessionLocal
    temp_dir = Path(tempfile.mkdtemp(prefix=f"repogpt_src_{source_id}_"))
    clone_dir = temp_dir / "repo"
    db = make_session()

    try:
        _update_progress(
            db,
            source_id,
            job_id,
            source_status="processing",
            job_status="processing",
            progress=10,
        )

        shallow_clone_to_path(github_url, clone_dir)
        _update_progress(db, source_id, job_id, progress=30)

        max_repo_bytes = settings.max_repo_mb * 1024 * 1024
        repo_bytes = _measure_repo_bytes(clone_dir)
        if repo_bytes > max_repo_bytes:
            raise IngestLimitError(
                f"Repository exceeds {settings.max_repo_mb} MB size limit."
            )

        kept_files = get_source_files(str(clone_dir))
        if len(kept_files) > settings.max_repo_files:
            raise IngestLimitError(
                f"Repository exceeds {settings.max_repo_files} text files limit."
            )

        source_files_rows: list[SourceFile] = []
        for f_info in kept_files:
            fpath = Path(f_info["path"])
            try:
                byte_size = fpath.stat().st_size
            except OSError:
                continue
            if byte_size > settings.max_repo_file_bytes:
                raise IngestLimitError(
                    f"File '{f_info['relative_path']}' exceeds {settings.max_repo_file_bytes // (1024 * 1024)} MB per-file limit."
                )
            try:
                text_content = fpath.read_text(encoding="utf-8", errors="ignore").replace("\x00", "")
            except OSError:
                continue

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

        chunks = chunk_repo(str(clone_dir))
        _update_progress(db, source_id, job_id, progress=60)

        chunks_stored = _embed_and_store_chunks(
            db,
            source_id=source_id,
            notebook_id=notebook_id,
            user_id=user_id,
            chunks=chunks,
            source_files_rows=source_files_rows,
        )
        _update_progress(db, source_id, job_id, progress=90)

        _update_progress(
            db,
            source_id,
            job_id,
            source_status="ready",
            job_status="ready",
            progress=100,
            error=None,
            stats={"files": len(source_files_rows), "chunks": chunks_stored},
        )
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
    batch embeds, stores extracted text in source_files + chunks in DB, and always
    deletes the temporary directory.
    """
    from app.db.session import SessionLocal

    make_session = session_factory or SessionLocal
    temp_path = Path(temp_dir)
    disk_file = temp_path / f"content{ext}"
    db = make_session()

    try:
        _update_progress(
            db,
            source_id,
            job_id,
            source_status="processing",
            job_status="processing",
            progress=15,
        )

        units = load_document(disk_file, ext)
        _update_progress(db, source_id, job_id, progress=45)

        chunks = chunk_document(units, display_name)
        _update_progress(db, source_id, job_id, progress=65)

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
            notebook_id=notebook_id,
            user_id=user_id,
            chunks=chunks,
            source_files_rows=source_files_rows,
        )

        _update_progress(
            db,
            source_id,
            job_id,
            source_status="ready",
            job_status="ready",
            progress=100,
            error=None,
            stats={"pages": len(units), "files": 1, "chunks": chunks_stored},
        )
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
        _safe_rmtree(temp_path)
        db.close()

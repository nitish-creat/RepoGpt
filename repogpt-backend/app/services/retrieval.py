"""
pgvector-backed retrieval service for notebook workspaces.

Searches only chunks belonging to the authenticated user's notebook whose
sources have enabled=True and status='ready'. Applies code-vs-doc filtering,
number-match boosting, overview bypass, and manifest handling, and enforces a
per-source diversity cap (<=60% when >1 sources are enabled) plus embedding model
and dimension (768) guards.
"""

import logging
import math
import re
import uuid
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.db.models import ChunkRecord, Source
from app.db.repositories.sources import list_active_sources
from app.services.embeddings import embed_text, get_active_embedding_model_name

logger = logging.getLogger(__name__)

_NUMBER_PATTERN = re.compile(r"\b\d{2,5}\b")
_NUMBER_MATCH_BOOST = 0.5
RAW_BLOCK_PENALTY = 0.08

_CODE_INTENT_WORDS = (
    "code", "function", "class", "implementation", "implement",
    "snippet", "how does", "how is", "show me", "write", "logic",
)

_OVERVIEW_INTENT_WORDS = (
    "overview", "tell me about", "what does this", "what is this",
    "explain this repo", "explain the repo", "about this repo",
    "about this project", "summarize", "summary", "how many",
    "what problems", "what files", "structure of", "all the",
    "list all", "list the",
    "is there", "are there", "does this repo", "does this project",
    "which files", "any file", "any notebook", "how many files",
    "how many problems", "what kind of files", "what type of files",
)


def _wants_code(query: str) -> bool:
    q = query.lower()
    return any(word in q for word in _CODE_INTENT_WORDS)


def _wants_overview(query: str) -> bool:
    q = query.lower()
    return any(word in q for word in _OVERVIEW_INTENT_WORDS)


class EmbeddingMismatchError(ValueError):
    """Raised when stored embeddings or model dimension fail parity checks."""


def _cosine_distance_python(vec_a: list[float], vec_b: list[float]) -> float:
    """Pure-Python cosine distance fallback used strictly for SQLite tests."""
    dot = sum(a * b for a, b in zip(vec_a, vec_b))
    norm_a = math.sqrt(sum(a * a for a in vec_a))
    norm_b = math.sqrt(sum(b * b for b in vec_b))
    if norm_a == 0.0 or norm_b == 0.0:
        return 1.0
    similarity = max(-1.0, min(1.0, dot / (norm_a * norm_b)))
    return 1.0 - similarity


def _chunk_to_match(
    chunk: ChunkRecord,
    source: Source,
    *,
    distance: float,
    similarity: float,
) -> dict[str, Any]:
    meta = dict(chunk.chunk_metadata or {})
    meta.update(
        {
            "file_path": chunk.file_path,
            "start_line": chunk.start_line,
            "end_line": chunk.end_line,
            "is_doc": chunk.is_doc,
            "source_id": str(source.id),
            "source_title": source.title,
            "source_type": source.type,
        }
    )
    return {
        "text": chunk.text,
        "metadata": meta,
        "distance": float(distance),
        "similarity": float(similarity),
    }


def _apply_per_source_cap(
    candidates: list[dict[str, Any]],
    *,
    top_k: int,
    num_enabled_sources: int,
) -> list[dict[str, Any]]:
    """
    Caps each source to <= 60% of top_k results when multiple sources are enabled.
    """
    if num_enabled_sources <= 1 or len(candidates) <= 1:
        return candidates[:top_k]

    max_per_source = max(1, math.floor(top_k * 0.6))
    counts: dict[str, int] = {}
    selected: list[dict[str, Any]] = []

    for cand in candidates:
        sid = str(cand["metadata"].get("source_id", ""))
        if counts.get(sid, 0) >= max_per_source:
            continue
        selected.append(cand)
        counts[sid] = counts.get(sid, 0) + 1
        if len(selected) >= top_k:
            break

    return selected


def _overview_search(
    db: Session,
    *,
    user_id: uuid.UUID,
    notebook_id: uuid.UUID,
    active_sources: list[Source],
    top_k: int,
) -> list[dict[str, Any]]:
    """
    Pulls doc/manifest chunks (with non-doc fallback per source if a repo has
    zero docs) sorted with manifests first and balanced across enabled sources.
    """
    source_map = {s.id: s for s in active_sources}
    active_ids = list(source_map.keys())

    doc_stmt = (
        select(ChunkRecord)
        .where(
            ChunkRecord.user_id == user_id,
            ChunkRecord.notebook_id == notebook_id,
            ChunkRecord.source_id.in_(active_ids),
            ChunkRecord.is_doc.is_(True),
        )
        .order_by(ChunkRecord.file_path.asc(), ChunkRecord.start_line.asc())
    )
    rows = list(db.scalars(doc_stmt).all())

    represented_sources = {r.source_id for r in rows}
    missing_sources = [sid for sid in active_ids if sid not in represented_sources]
    if missing_sources:
        fallback_stmt = (
            select(ChunkRecord)
            .where(
                ChunkRecord.user_id == user_id,
                ChunkRecord.notebook_id == notebook_id,
                ChunkRecord.source_id.in_(missing_sources),
            )
            .order_by(ChunkRecord.file_path.asc(), ChunkRecord.start_line.asc())
            .limit(40)
        )
        rows.extend(db.scalars(fallback_stmt).all())

    matches = [
        _chunk_to_match(
            r,
            source_map[r.source_id],
            distance=0.0,
            similarity=1.0,
        )
        for r in rows
        if r.source_id in source_map
    ]

    matches.sort(
        key=lambda c: (
            not c["metadata"].get("is_manifest", False),
            c["metadata"]["file_path"],
            int(c["metadata"]["start_line"]),
        )
    )

    if len(active_sources) > 1:
        overview_cap = max(len(matches), top_k * 2)
        return _apply_per_source_cap(
            matches,
            top_k=min(len(matches), max(top_k, overview_cap)),
            num_enabled_sources=len(active_sources),
        )
    return matches


def _vector_search_postgres(
    db: Session,
    *,
    user_id: uuid.UUID,
    notebook_id: uuid.UUID,
    active_ids: list[uuid.UUID],
    source_map: dict[uuid.UUID, Source],
    query_vector: list[float],
    fetch_k: int,
) -> list[dict[str, Any]]:
    distance_expr = ChunkRecord.embedding.cosine_distance(query_vector).label("distance")
    stmt = (
        select(ChunkRecord, distance_expr)
        .where(
            ChunkRecord.user_id == user_id,
            ChunkRecord.notebook_id == notebook_id,
            ChunkRecord.source_id.in_(active_ids),
            ChunkRecord.embedding.is_not(None),
        )
        .order_by(distance_expr.asc())
        .limit(fetch_k)
    )
    rows = db.execute(stmt).all()
    candidates: list[dict[str, Any]] = []
    for chunk, dist in rows:
        if dist is None or chunk.source_id not in source_map:
            continue
        d = float(dist)
        candidates.append(
            _chunk_to_match(
                chunk,
                source_map[chunk.source_id],
                distance=d,
                similarity=1.0 - d,
            )
        )
    return candidates


def _vector_search_sqlite(
    db: Session,
    *,
    user_id: uuid.UUID,
    notebook_id: uuid.UUID,
    active_ids: list[uuid.UUID],
    source_map: dict[uuid.UUID, Source],
    query_vector: list[float],
    fetch_k: int,
) -> list[dict[str, Any]]:
    stmt = select(ChunkRecord).where(
        ChunkRecord.user_id == user_id,
        ChunkRecord.notebook_id == notebook_id,
        ChunkRecord.source_id.in_(active_ids),
        ChunkRecord.embedding.is_not(None),
    )
    rows = db.scalars(stmt).all()
    expected_dim = settings.embedding_dimension

    scored: list[dict[str, Any]] = []
    for chunk in rows:
        vec = chunk.embedding
        if vec is None or chunk.source_id not in source_map:
            continue
        if len(vec) != expected_dim:
            raise EmbeddingMismatchError(
                f"Stored chunk {chunk.id} has dimension {len(vec)}, expected {expected_dim}."
            )
        dist = _cosine_distance_python(query_vector, list(vec))
        scored.append(
            _chunk_to_match(
                chunk,
                source_map[chunk.source_id],
                distance=dist,
                similarity=1.0 - dist,
            )
        )

    scored.sort(key=lambda c: c["distance"])
    return scored[:fetch_k]


def search(
    db: Session,
    user_id: uuid.UUID,
    notebook_id: uuid.UUID,
    query: str,
    top_k: int = 8,
) -> list[dict[str, Any]]:
    """
    Retrieves the top_k most relevant chunks inside user's notebook from enabled,
    ready sources using pgvector cosine search (Postgres) or cosine fallback (SQLite).
    """
    active_sources = list_active_sources(db, user_id, notebook_id)
    if not active_sources:
        return []

    expected_model = get_active_embedding_model_name()
    matching_sources: list[Source] = []
    mismatched_sources: list[Source] = []
    for src in active_sources:
        if src.embedding_model != expected_model:
            mismatched_sources.append(src)
        else:
            matching_sources.append(src)

    if mismatched_sources:
        details = ", ".join(f"{s.title} ({s.embedding_model})" for s in mismatched_sources)
        if not matching_sources:
            raise EmbeddingMismatchError(
                f"Active source(s) [{details}] use a different embedding model; expected '{expected_model}'."
            )
        logger.warning(
            "Skipping source(s) [%s] during retrieval because active embedding model is '%s'.",
            details,
            expected_model,
        )
        active_sources = matching_sources

    query_vector = embed_text(query)
    if len(query_vector) != settings.embedding_dimension:
        raise EmbeddingMismatchError(
            f"Query embedding dimension {len(query_vector)} does not match expected {settings.embedding_dimension}."
        )

    if _wants_overview(query):
        overview = _overview_search(
            db,
            user_id=user_id,
            notebook_id=notebook_id,
            active_sources=active_sources,
            top_k=top_k,
        )
        if overview:
            return overview

    source_map = {s.id: s for s in active_sources}
    active_ids = list(source_map.keys())

    query_numbers = _NUMBER_PATTERN.findall(query)
    base_k = max(top_k * 3, 20) if len(active_sources) > 1 else max(top_k * 2, 10)
    fetch_k = base_k if not query_numbers else max(base_k, 40)

    bind = db.get_bind()
    dialect = bind.dialect.name if bind is not None else "sqlite"
    if dialect == "postgresql":
        candidates = _vector_search_postgres(
            db,
            user_id=user_id,
            notebook_id=notebook_id,
            active_ids=active_ids,
            source_map=source_map,
            query_vector=query_vector,
            fetch_k=fetch_k,
        )
    else:
        candidates = _vector_search_sqlite(
            db,
            user_id=user_id,
            notebook_id=notebook_id,
            active_ids=active_ids,
            source_map=source_map,
            query_vector=query_vector,
            fetch_k=fetch_k,
        )

    if not candidates:
        return []

    has_repo_sources = any(s.type == "repo" for s in active_sources)

    if query_numbers and has_repo_sources:
        for c in candidates:
            if c["metadata"].get("source_type") == "repo" and any(
                num in c["metadata"]["file_path"] for num in query_numbers
            ):
                c["similarity"] += _NUMBER_MATCH_BOOST

    if _wants_code(query) and has_repo_sources:
        code_only = [
            c
            for c in candidates
            if not (
                c["metadata"].get("is_doc", False)
                and c["metadata"].get("source_type", "repo") == "repo"
            )
        ]
        if code_only:
            candidates = code_only
    elif has_repo_sources:
        for c in candidates:
            if (
                c["metadata"].get("is_doc", False)
                and c["metadata"].get("source_type", "repo") == "repo"
            ):
                c["similarity"] -= RAW_BLOCK_PENALTY

    candidates.sort(key=lambda c: c["similarity"], reverse=True)
    return _apply_per_source_cap(
        candidates,
        top_k=top_k,
        num_enabled_sources=len(active_sources),
    )

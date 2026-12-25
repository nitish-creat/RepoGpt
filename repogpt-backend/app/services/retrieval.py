"""
pgvector-backed retrieval service for notebook workspaces.

Searches only chunks belonging to the authenticated user's notebook whose
sources have enabled=True and status='ready'. Applies:
- fuzzy source-mention routing (restricts on high-confidence match, boosts on medium),
- narrow overview bypass (only generic repo/notebook overviews without entities or
  specific question words),
- per-source diversity guarantee (`min_per_source`) alongside the 60% cap,
- code-vs-doc filtering, number-match boosting, and embedding model/dim (768) guards.
"""

from difflib import SequenceMatcher
import logging
import math
import re
import uuid
from typing import Any, Optional

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.db.models import ChunkRecord, Source
from app.db.repositories.sources import list_active_sources
from app.services.embeddings import embed_text, get_active_embedding_model_name

logger = logging.getLogger(__name__)

_NUMBER_PATTERN = re.compile(r"\b\d{2,5}\b")
_NUMBER_MATCH_BOOST = 0.5
_SOURCE_MENTION_BOOST = 0.45
RAW_BLOCK_PENALTY = 0.08

_CODE_INTENT_WORDS = (
    "code", "function", "class", "implementation", "implement",
    "snippet", "how does", "how is", "show me", "write", "logic",
)

_SUMMARY_WORDS = re.compile(r"\b(?:overview|summarize|summarise|summary)\b")

_GENERIC_SOURCE_STOPWORDS = frozenset(
    {
        "the", "this", "that", "these", "those", "with", "from", "about",
        "tell", "give", "show", "explain", "what", "does", "have", "into",
        "repo", "repository", "project", "code", "codebase", "app", "api",
        "doc", "docs", "document", "documents", "file", "files", "pdf",
        "docx", "txt", "md", "notebook", "source", "sources", "data",
        "summary", "summarize", "summarise", "overview", "download",
    }
)

_DOC_CUE_RE = re.compile(
    r"\b(?:pdf|docx|document|doc|invoice|receipt|report|resume|cv)\b"
)

_NON_OVERVIEW_RE = re.compile(
    r"\b(?:total|amount|price|cost|tax|subtotal|sum|balance|due|"
    r"where|how\s+much|how\s+long|how\s+to|how\s+do|how\s+does|"
    r"which|when|who|whose|why|line|error|bug|fix|value|number|"
    r"date|name|email|phone|address|invoice|receipt|payment|order|bill|account)\b"
)

_OVERVIEW_RE = re.compile(
    r"\b(?:"
    r"overview|"
    r"summarize|summarise|summary|"
    r"what\s+is\s+this\s+(?:repo|repository|project|notebook|codebase)|"
    r"what\s+does\s+this\s+(?:repo|repository|project|notebook|codebase)\s+(?:do|contain|include|have)|"
    r"explain\s+this\s+(?:repo|repository|project|notebook|codebase)|"
    r"about\s+this\s+(?:repo|repository|project|notebook|codebase)|"
    r"tell\s+me\s+about\s+(?:this|the)\s+(?:repo|repository|project|notebook|codebase)|"
    r"structure\s+of\s+(?:this\s+|the\s+)?(?:repo|repository|project|notebook|codebase)|"
    r"how\s+many\s+(?:files|problems|pages|sources)|"
    r"what\s+files\s+are\s+in|"
    r"list\s+(?:all\s+|the\s+)?(?:files|sources|problems)|"
    r"what\s+kind\s+of\s+files|"
    r"what\s+type\s+of\s+files"
    r")\b"
)


def _wants_code(query: str) -> bool:
    q = query.lower()
    return any(word in q for word in _CODE_INTENT_WORDS)


def _strip_extension(name: str) -> str:
    return re.sub(r"\.[A-Za-z0-9]{1,6}$", "", name.strip())


def _compact(text: str) -> str:
    return re.sub(r"[^a-z0-9]", "", text.lower())


def _split_identifier_tokens(text: str) -> list[str]:
    # Split camelCase / PascalCase and non-alnum delimiters into lowercase tokens
    spaced = re.sub(r"([a-z0-9])([A-Z])", r"\1 \2", text)
    return [tok for tok in re.split(r"[^a-zA-Z0-9]+", spaced.lower()) if tok]


def _source_name_variants(src: Source) -> tuple[list[str], list[str]]:
    """
    Returns (compact_names, distinctive_tokens) derived from a source title.
    For repos ('owner/repo'), prioritizes the repo segment while also keeping owner/repo.
    For documents, strips file extensions so 'itemInvoiceDownload.pdf' -> 'iteminvoicedownload'.
    """
    title = (src.title or "").strip()
    if src.type == "repo" and "/" in title:
        owner, repo = title.split("/", 1)
        primary_names = [repo, title]
        raw_tokens = _split_identifier_tokens(repo) + _split_identifier_tokens(owner)
    else:
        stem = _strip_extension(title)
        primary_names = [stem, title]
        raw_tokens = _split_identifier_tokens(stem)

    compact_names = []
    for n in primary_names:
        c = _compact(n)
        if len(c) >= 3 and c not in compact_names:
            compact_names.append(c)

    distinct_tokens = [
        t
        for t in dict.fromkeys(raw_tokens)
        if len(t) >= 4 and t not in _GENERIC_SOURCE_STOPWORDS
    ]
    return compact_names, distinct_tokens


def _match_mentioned_source(
    query: str,
    active_sources: list[Source],
) -> tuple[Optional[Source], Optional[str]]:
    """
    Fuzzy-matches `query` against enabled source titles/filenames.
    Returns `(source, confidence)` where confidence is:
    - 'high': confident match -> restrict retrieval to that source
    - 'medium': partial/ambiguous match -> strongly boost that source
    - None: no specific source mentioned
    """
    if not active_sources or not query:
        return None, None

    q_lower = query.lower()
    raw_words = [w for w in re.split(r"[^a-z0-9]+", q_lower) if w]
    q_tokens = [
        w
        for w in raw_words
        if len(w) >= 3 and w not in _GENERIC_SOURCE_STOPWORDS
    ]
    q_bigrams = [
        raw_words[i] + raw_words[i + 1]
        for i in range(len(raw_words) - 1)
        if len(raw_words[i] + raw_words[i + 1]) >= 5
    ]
    search_terms = list(dict.fromkeys(q_tokens + q_bigrams))

    scored: list[tuple[float, Source]] = []
    for src in active_sources:
        compact_names, distinct_tokens = _source_name_variants(src)
        best = 0.0
        title_lower = (src.title or "").lower()
        stem_lower = _strip_extension(title_lower)

        # Full filename/title verbatim match
        if len(stem_lower) >= 4 and stem_lower in q_lower:
            best = max(best, 1.0)
        if src.type == "repo" and "/" in title_lower:
            repo_lower = title_lower.split("/", 1)[1]
            if len(repo_lower) >= 4 and re.search(rf"\b{re.escape(repo_lower)}\b", q_lower):
                best = max(best, 1.0)

        for term in search_terms:
            for cname in compact_names:
                if term == cname and len(term) >= 4:
                    best = max(best, 1.0)
                elif len(term) >= 5 and (cname.startswith(term) or term in cname):
                    best = max(best, 0.92)
                elif len(cname) >= 5 and cname in term and len(cname) / max(1, len(term)) >= 0.5:
                    best = max(best, 0.88)
                elif len(term) >= 6 and len(cname) >= 6:
                    # Typo tolerance against the full name or same-length prefix
                    ratio_full = SequenceMatcher(None, term, cname).ratio()
                    ratio_pref = SequenceMatcher(None, term, cname[: len(term)]).ratio()
                    if max(ratio_full, ratio_pref) >= 0.84:
                        best = max(best, 0.82)

            for dtok in distinct_tokens:
                if term == dtok:
                    best = max(best, 0.72)
                elif len(term) >= 5 and (dtok.startswith(term) or term.startswith(dtok)):
                    best = max(best, 0.68)

        if best > 0.0:
            scored.append((best, src))

    if scored:
        scored.sort(key=lambda item: item[0], reverse=True)
        top_score, top_src = scored[0]
        second_score = scored[1][0] if len(scored) > 1 else 0.0
        # Clearly unique winner
        if top_score >= 0.82 and (top_score - second_score) >= 0.12:
            return top_src, "high"
        if top_score >= 0.68 and (top_score - second_score) >= 0.10:
            # Partial distinctive token like "invoice" matching only one document
            if top_src.type == "document":
                return top_src, "high"
            return top_src, "medium"
        if top_score >= 0.68 and second_score < 0.68:
            return top_src, "medium"

    # Generic doc cues ("the pdf", "document", "invoice") when only one document source exists
    doc_sources = [s for s in active_sources if s.type == "document"]
    if len(doc_sources) == 1 and _DOC_CUE_RE.search(q_lower):
        doc_src = doc_sources[0]
        # Explicit format words ("pdf", "docx", "document") confidently target the lone doc;
        # semantic words like "invoice" not present in filename only boost strongly.
        if re.search(r"\b(?:pdf|docx|document|doc)\b", q_lower):
            return doc_src, "high"
        return doc_src, "medium"

    return None, None


def _wants_overview(
    query: str,
    *,
    target_source: Optional[Source] = None,
) -> bool:
    """
    Narrow overview check: only triggers for generic repo/notebook overview or
    summary queries with NO targeted source/entity and NO specific question words.
    """
    if target_source is not None:
        return False
    q = query.lower().strip()
    if not q:
        return False
    if _NON_OVERVIEW_RE.search(q):
        return False
    return bool(_OVERVIEW_RE.search(q))


def _wants_summary(query: str) -> bool:
    return bool(_SUMMARY_WORDS.search(query.lower()))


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
    min_per_source: int = 0,
    min_similarity: float = 0.0,
) -> list[dict[str, Any]]:
    """
    Caps each source to <= 60% of top_k results when multiple sources are enabled.
    When `min_per_source > 0`, reserves up to `min_per_source` top chunks for each
    source whose best chunk meets `min_similarity` before filling remaining slots
    by global similarity.
    """
    if num_enabled_sources <= 1 or len(candidates) <= 1:
        return candidates[:top_k]

    max_per_source = max(1, math.floor(top_k * 0.6))
    selected: list[dict[str, Any]] = []
    selected_ids: set[int] = set()
    counts: dict[str, int] = {}

    if min_per_source > 0:
        reserve_cap = min(min_per_source, max_per_source)
        # Iterate sources in order of their best candidate rank
        by_source: dict[str, list[tuple[int, dict[str, Any]]]] = {}
        for idx, cand in enumerate(candidates):
            sid = str(cand["metadata"].get("source_id", ""))
            by_source.setdefault(sid, []).append((idx, cand))

        for sid, items in by_source.items():
            best_sim = float(items[0][1].get("similarity", 0.0))
            if best_sim < min_similarity:
                continue
            for idx, cand in items[:reserve_cap]:
                if len(selected) >= top_k:
                    break
                if counts.get(sid, 0) >= max_per_source:
                    break
                if float(cand.get("similarity", 0.0)) < min_similarity:
                    break
                selected.append(cand)
                selected_ids.add(idx)
                counts[sid] = counts.get(sid, 0) + 1
            if len(selected) >= top_k:
                break

    for idx, cand in enumerate(candidates):
        if len(selected) >= top_k:
            break
        if idx in selected_ids:
            continue
        sid = str(cand["metadata"].get("source_id", ""))
        if counts.get(sid, 0) >= max_per_source:
            continue
        selected.append(cand)
        selected_ids.add(idx)
        counts[sid] = counts.get(sid, 0) + 1

    if min_per_source > 0:
        selected.sort(key=lambda c: c["similarity"], reverse=True)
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
    Overview mode: gives documents their full small content (within budget)
    plus manifest + README/doc chunks for repos (with non-doc fallback when a
    repo has zero docs), balanced inside a total character budget so tiny docs
    are never drowned out by large repo manifests.
    """
    total_budget = max(4000, int(settings.effective_max_context_chars))
    num_sources = len(active_sources)
    per_source_budget = max(2000, total_budget // max(1, num_sources))

    per_source_matches: list[list[dict[str, Any]]] = []
    for src in active_sources:
        if src.type == "document":
            stmt = (
                select(ChunkRecord)
                .where(
                    ChunkRecord.user_id == user_id,
                    ChunkRecord.notebook_id == notebook_id,
                    ChunkRecord.source_id == src.id,
                )
                .order_by(ChunkRecord.start_line.asc(), ChunkRecord.file_path.asc())
            )
            src_rows = list(db.scalars(stmt).all())
            doc_cap = max(per_source_budget, 6000) if num_sources > 1 else total_budget
        else:
            stmt = (
                select(ChunkRecord)
                .where(
                    ChunkRecord.user_id == user_id,
                    ChunkRecord.notebook_id == notebook_id,
                    ChunkRecord.source_id == src.id,
                    ChunkRecord.is_doc.is_(True),
                )
                .order_by(ChunkRecord.file_path.asc(), ChunkRecord.start_line.asc())
            )
            src_rows = list(db.scalars(stmt).all())
            if not src_rows:
                fallback_stmt = (
                    select(ChunkRecord)
                    .where(
                        ChunkRecord.user_id == user_id,
                        ChunkRecord.notebook_id == notebook_id,
                        ChunkRecord.source_id == src.id,
                    )
                    .order_by(ChunkRecord.file_path.asc(), ChunkRecord.start_line.asc())
                    .limit(10)
                )
                src_rows = list(db.scalars(fallback_stmt).all())
            doc_cap = per_source_budget

        src_matches = [
            _chunk_to_match(r, src, distance=0.0, similarity=1.0)
            for r in src_rows
        ]
        if src.type == "repo":
            # Keep manifest concise so READMEs + top-level files also fit inside overview budget
            manifest_char_cap = min(6000, max(2000, per_source_budget // 3))
            manifest_matches: list[dict[str, Any]] = []
            readme_matches: list[dict[str, Any]] = []
            for m in src_matches:
                if m["metadata"].get("is_manifest", False):
                    text_lines = m["text"].splitlines()
                    kept_lines: list[str] = []
                    used_m = 0
                    for line in text_lines:
                        if used_m + len(line) + 1 > manifest_char_cap and kept_lines:
                            break
                        kept_lines.append(line)
                        used_m += len(line) + 1
                    if len(kept_lines) < len(text_lines):
                        m = {
                            **m,
                            "text": "\n".join(kept_lines),
                            "metadata": {
                                **m["metadata"],
                                "end_line": int(m["metadata"]["start_line"]) + len(kept_lines) - 1,
                            },
                        }
                    manifest_matches.append(m)
                else:
                    readme_matches.append(m)

            # Prioritize root README first, then shallow READMEs
            readme_matches.sort(
                key=lambda c: (
                    "readme" not in c["metadata"]["file_path"].lower(),
                    c["metadata"]["file_path"].count("/"),
                    c["metadata"]["file_path"],
                    int(c["metadata"]["start_line"]),
                )
            )
            # Also include a spread of top-level / distinct-folder files
            spread_stmt = (
                select(ChunkRecord)
                .where(
                    ChunkRecord.user_id == user_id,
                    ChunkRecord.notebook_id == notebook_id,
                    ChunkRecord.source_id == src.id,
                    ChunkRecord.is_doc.is_(False),
                )
                .order_by(ChunkRecord.file_path.asc(), ChunkRecord.start_line.asc())
                .limit(80)
            )
            spread_rows = list(db.scalars(spread_stmt).all())
            spread_matches: list[dict[str, Any]] = []
            seen_folders: set[str] = set()
            for r in spread_rows:
                folder = r.file_path.split("/", 1)[0] if "/" in r.file_path else "__root__"
                if folder in seen_folders:
                    continue
                seen_folders.add(folder)
                spread_matches.append(_chunk_to_match(r, src, distance=0.0, similarity=1.0))
                if len(spread_matches) >= 6:
                    break

            src_matches = manifest_matches + readme_matches[:4] + spread_matches

        kept_src: list[dict[str, Any]] = []
        used = 0
        for m in src_matches:
            m_len = len(m["text"])
            if used + m_len > doc_cap and kept_src:
                continue
            kept_src.append(m)
            used += m_len
        if kept_src:
            per_source_matches.append(kept_src)

    # Interleave docs before repos so small documents always enter total_budget
    # before large repo manifests can exhaust it.
    per_source_matches.sort(
        key=lambda lst: lst[0]["metadata"].get("source_type") != "document"
    )
    combined: list[dict[str, Any]] = []
    used_total = 0
    max_len = max((len(lst) for lst in per_source_matches), default=0)
    for round_idx in range(max_len):
        for lst in per_source_matches:
            if round_idx >= len(lst):
                continue
            cand = lst[round_idx]
            cand_len = len(cand["text"])
            if used_total + cand_len > total_budget and combined:
                continue
            combined.append(cand)
            used_total += cand_len

    combined.sort(
        key=lambda c: (
            c["metadata"].get("source_type") != "document",
            not c["metadata"].get("is_manifest", False),
            c["metadata"]["file_path"],
            int(c["metadata"]["start_line"]),
        )
    )
    return combined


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


def _fetch_missing_source_chunks(
    db: Session,
    *,
    dialect: str,
    user_id: uuid.UUID,
    notebook_id: uuid.UUID,
    missing_sources: list[Source],
    query_vector: list[float],
    per_source_k: int,
) -> list[dict[str, Any]]:
    """
    Fetches up to `per_source_k` top chunks for each missing enabled source in
    ONE database round-trip (ROW_NUMBER window on Postgres; single grouped scan
    on SQLite) so latency stays flat even with 15 sources.
    """
    if not missing_sources or per_source_k <= 0:
        return []
    source_map = {s.id: s for s in missing_sources}
    missing_ids = list(source_map.keys())

    if dialect == "postgresql":
        dist_expr = ChunkRecord.embedding.cosine_distance(query_vector).label("distance")
        rn = (
            func.row_number()
            .over(partition_by=ChunkRecord.source_id, order_by=dist_expr.asc())
            .label("rn")
        )
        subq = (
            select(ChunkRecord.id.label("cid"), dist_expr, rn)
            .where(
                ChunkRecord.user_id == user_id,
                ChunkRecord.notebook_id == notebook_id,
                ChunkRecord.source_id.in_(missing_ids),
                ChunkRecord.embedding.is_not(None),
            )
            .subquery()
        )
        stmt = (
            select(ChunkRecord, subq.c.distance)
            .join(subq, ChunkRecord.id == subq.c.cid)
            .where(subq.c.rn <= per_source_k)
        )
        out: list[dict[str, Any]] = []
        for chunk, dist in db.execute(stmt).all():
            if dist is None or chunk.source_id not in source_map:
                continue
            d = float(dist)
            out.append(
                _chunk_to_match(
                    chunk,
                    source_map[chunk.source_id],
                    distance=d,
                    similarity=1.0 - d,
                )
            )
        return out

    stmt = select(ChunkRecord).where(
        ChunkRecord.user_id == user_id,
        ChunkRecord.notebook_id == notebook_id,
        ChunkRecord.source_id.in_(missing_ids),
        ChunkRecord.embedding.is_not(None),
    )
    grouped: dict[uuid.UUID, list[dict[str, Any]]] = {}
    for chunk in db.scalars(stmt).all():
        if chunk.embedding is None or chunk.source_id not in source_map:
            continue
        dist = _cosine_distance_python(query_vector, list(chunk.embedding))
        grouped.setdefault(chunk.source_id, []).append(
            _chunk_to_match(
                chunk,
                source_map[chunk.source_id],
                distance=dist,
                similarity=1.0 - dist,
            )
        )
    out = []
    for items in grouped.values():
        items.sort(key=lambda c: c["distance"])
        out.extend(items[:per_source_k])
    return out


def _run_vector_query(
    db: Session,
    *,
    dialect: str,
    user_id: uuid.UUID,
    notebook_id: uuid.UUID,
    active_ids: list[uuid.UUID],
    source_map: dict[uuid.UUID, Source],
    query_vector: list[float],
    fetch_k: int,
) -> list[dict[str, Any]]:
    if dialect == "postgresql":
        return _vector_search_postgres(
            db,
            user_id=user_id,
            notebook_id=notebook_id,
            active_ids=active_ids,
            source_map=source_map,
            query_vector=query_vector,
            fetch_k=fetch_k,
        )
    return _vector_search_sqlite(
        db,
        user_id=user_id,
        notebook_id=notebook_id,
        active_ids=active_ids,
        source_map=source_map,
        query_vector=query_vector,
        fetch_k=fetch_k,
    )


def search_with_metadata(
    db: Session,
    user_id: uuid.UUID,
    notebook_id: uuid.UUID,
    query: str,
    top_k: int = 8,
    *,
    enable_source_routing: bool = True,
    enable_rerank_boosts: bool = True,
    enable_source_diversity: bool = True,
    query_vector: Optional[list[float]] = None,
) -> dict[str, Any]:
    """
    Retrieves relevant chunks inside user's notebook from enabled, ready sources
    and returns `{matches, active_sources, targeted_source, mode}`.
    """
    active_sources = list_active_sources(db, user_id, notebook_id)
    if not active_sources:
        return {
            "matches": [],
            "active_sources": [],
            "targeted_source": None,
            "mode": "empty",
        }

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

    if enable_source_routing:
        target_source, target_confidence = _match_mentioned_source(query, active_sources)
    else:
        target_source, target_confidence = None, None
    targeted_meta = (
        {
            "id": str(target_source.id),
            "title": target_source.title,
            "type": target_source.type,
            "confidence": target_confidence,
            "mode": "restricted" if target_confidence == "high" else "boosted",
        }
        if target_source is not None
        else None
    )

    # Single-source summary request (e.g. "summarize the pdf") pulls that source's full small content
    if target_source is not None and target_confidence == "high" and _wants_summary(query):
        targeted_overview = _overview_search(
            db,
            user_id=user_id,
            notebook_id=notebook_id,
            active_sources=[target_source],
            top_k=top_k,
        )
        if targeted_overview:
            return {
                "matches": targeted_overview,
                "active_sources": active_sources,
                "targeted_source": targeted_meta,
                "mode": "targeted_overview",
            }

    if query_vector is None:
        query_vector = embed_text(query)
    if len(query_vector) != settings.embedding_dimension:
        raise EmbeddingMismatchError(
            f"Query embedding dimension {len(query_vector)} does not match expected {settings.embedding_dimension}."
        )

    if _wants_overview(query, target_source=target_source):
        overview = _overview_search(
            db,
            user_id=user_id,
            notebook_id=notebook_id,
            active_sources=active_sources,
            top_k=top_k,
        )
        if overview:
            return {
                "matches": overview,
                "active_sources": active_sources,
                "targeted_source": None,
                "mode": "overview",
            }

    restricted = target_source is not None and target_confidence == "high"
    search_sources = [target_source] if restricted else active_sources
    source_map = {s.id: s for s in search_sources}
    active_ids = list(source_map.keys())

    query_numbers = _NUMBER_PATTERN.findall(query)
    base_k = max(top_k * 3, 20) if len(search_sources) > 1 else max(top_k * 2, 10)
    fetch_k = base_k if not query_numbers else max(base_k, 40)

    bind = db.get_bind()
    dialect = bind.dialect.name if bind is not None else "sqlite"
    candidates = _run_vector_query(
        db,
        dialect=dialect,
        user_id=user_id,
        notebook_id=notebook_id,
        active_ids=active_ids,
        source_map=source_map,
        query_vector=query_vector,
        fetch_k=fetch_k,
    )

    min_per_source = 0
    if enable_source_diversity and not restricted and len(search_sources) > 1:
        min_per_source = max(1, min(2, top_k // len(search_sources)))
        # Ensure tiny sources (e.g. a 3-chunk PDF) aren't squeezed out of global fetch_k
        # using ONE batched query across all missing sources.
        present_ids = {str(c["metadata"].get("source_id", "")) for c in candidates}
        missing_sources = [s for s in search_sources if str(s.id) not in present_ids]
        if missing_sources:
            candidates.extend(
                _fetch_missing_source_chunks(
                    db,
                    dialect=dialect,
                    user_id=user_id,
                    notebook_id=notebook_id,
                    missing_sources=missing_sources,
                    query_vector=query_vector,
                    per_source_k=min_per_source,
                )
            )

    if not candidates:
        return {
            "matches": [],
            "active_sources": active_sources,
            "targeted_source": targeted_meta,
            "mode": "targeted" if restricted else "vector",
        }

    # Medium-confidence mention: strongly boost the matched source
    if target_source is not None and not restricted:
        target_id_str = str(target_source.id)
        for c in candidates:
            if str(c["metadata"].get("source_id", "")) == target_id_str:
                c["similarity"] += _SOURCE_MENTION_BOOST

    has_repo_sources = any(s.type == "repo" for s in search_sources)

    if enable_rerank_boosts:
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
    if enable_source_diversity:
        matches = _apply_per_source_cap(
            candidates,
            top_k=top_k,
            num_enabled_sources=len(search_sources),
            min_per_source=min_per_source,
            min_similarity=float(getattr(settings, "min_source_similarity", 0.28)),
        )
    else:
        matches = candidates[:top_k]
    return {
        "matches": matches,
        "active_sources": active_sources,
        "targeted_source": targeted_meta,
        "mode": "targeted" if restricted else "vector",
    }


def search(
    db: Session,
    user_id: uuid.UUID,
    notebook_id: uuid.UUID,
    query: str,
    top_k: int = 8,
) -> list[dict[str, Any]]:
    """
    Backwards-compatible wrapper returning only the ranked chunk matches.
    """
    return search_with_metadata(
        db,
        user_id,
        notebook_id,
        query,
        top_k=top_k,
    )["matches"]

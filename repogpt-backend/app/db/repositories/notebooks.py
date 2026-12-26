from collections import deque
from datetime import datetime, timezone
import hashlib
import html
import json
from pathlib import PurePosixPath
import re
import uuid
from typing import Any, Optional

from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session

from app.db.models import (
    Artifact,
    Chat,
    ChunkRecord,
    Job,
    Message,
    Notebook,
    Note,
    Source,
    SourceFile,
    Usage,
)

ACTIVE_JOB_STATUSES = ("pending", "processing")


def _to_utc(dt: Optional[datetime]) -> Optional[datetime]:
    if dt is None:
        return None
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def _max_dt(*dates: Optional[datetime]) -> Optional[datetime]:
    valid = [d for d in (_to_utc(item) for item in dates) if d is not None]
    return max(valid) if valid else None


def _compute_sources_hash_rows(active_rows: list[Any]) -> str:
    if not active_rows:
        return "empty"
    entries = sorted(
        [
            [
                str(r.id),
                r.content_hash or (r.updated_at.isoformat() if r.updated_at else ""),
                bool(r.enabled),
                r.title or "",
            ]
            for r in active_rows
        ],
        key=lambda item: item[0],
    )
    payload = json.dumps(entries, separators=(",", ":"), ensure_ascii=True).encode("utf-8")
    return hashlib.sha256(payload).hexdigest()


def _clean_overview_snippet(markdown: str, limit: int = 140) -> Optional[str]:
    if not markdown or not isinstance(markdown, str):
        return None
    text = html.unescape(markdown)
    text = re.sub(r"<[^>]+>", " ", text)
    text = re.sub(r"```[\s\S]*?```", " ", text)
    text = re.sub(r"!\[[^\]]*\]\([^)]*\)", " ", text)
    text = re.sub(r"\[([^\]]+)\]\([^)]*\)", r"\1", text)
    text = re.sub(r"(?m)^#{1,6}\s+", "", text)
    text = re.sub(r"(?m)^\s*[-*+>]\s+", "", text)
    text = re.sub(r"[*_`~]+", "", text)
    text = re.sub(r"\s+", " ", text).strip()
    if not text:
        return None
    if len(text) <= limit:
        return text
    cut = text[: limit - 1].rsplit(" ", 1)[0].strip()
    if len(cut) < 60:
        cut = text[: limit - 1].strip()
    return f"{cut}…"


def _extract_mindmap_preview(
    content: Any,
    *,
    max_depth: int = 2,
    max_nodes: int = 12,
) -> Optional[list[dict[str, Any]]]:
    if not isinstance(content, dict):
        return None
    raw_nodes = content.get("nodes")
    if not isinstance(raw_nodes, list) or not raw_nodes:
        return None

    by_id: dict[str, dict[str, Any]] = {}
    children_map: dict[str, list[str]] = {}
    roots: list[str] = []

    for node in raw_nodes:
        if not isinstance(node, dict) or not node.get("id"):
            continue
        nid = str(node["id"])
        parent_raw = node.get("parent")
        parent = str(parent_raw) if parent_raw is not None else None
        raw_label = html.unescape(str(node.get("label") or ""))
        clean_label = re.sub(r"<[^>]+>", "", raw_label)
        clean_label = re.sub(r"\s+", " ", clean_label).strip()[:80]
        if not clean_label:
            continue
        by_id[nid] = {"id": nid, "label": clean_label, "parent": parent}
        if parent is None:
            roots.append(nid)
        else:
            children_map.setdefault(parent, []).append(nid)

    if not roots or not by_id:
        return None

    result: list[dict[str, Any]] = []
    seen: set[str] = set()
    queue: deque[tuple[str, int]] = deque([(roots[0], 0)])

    while queue and len(result) < max_nodes:
        nid, depth = queue.popleft()
        if nid in seen or nid not in by_id or depth > max_depth:
            continue
        seen.add(nid)
        item = by_id[nid]
        if item["parent"] is not None and item["parent"] not in seen:
            item = {**item, "parent": roots[0]}
        result.append(item)
        if depth < max_depth:
            for cid in children_map.get(nid, []):
                if cid not in seen:
                    queue.append((cid, depth + 1))

    return result or None


def list_notebooks(db: Session, user_id: uuid.UUID) -> list[Notebook]:
    stmt = (
        select(Notebook)
        .where(Notebook.user_id == user_id)
        .order_by(Notebook.updated_at.desc())
    )
    return list(db.scalars(stmt).all())


def list_notebooks_with_stats(db: Session, user_id: uuid.UUID) -> list[dict[str, Any]]:
    """
    Lists a user's notebooks alongside rich aggregated card stats using a
    fixed O(1) number of aggregate SQL queries (no N+1 per-notebook lookups).
    """
    notebooks = list_notebooks(db, user_id)
    if not notebooks:
        return []

    source_stmt = select(
        Source.id,
        Source.notebook_id,
        Source.type,
        Source.status,
        Source.enabled,
        Source.title,
        Source.origin,
        Source.content_hash,
        Source.updated_at,
    ).where(Source.user_id == user_id)
    source_rows = list(db.execute(source_stmt).all())

    chunk_stmt = (
        select(ChunkRecord.notebook_id, func.count(ChunkRecord.id))
        .where(ChunkRecord.user_id == user_id)
        .group_by(ChunkRecord.notebook_id)
    )
    chunk_counts = {nb_id: int(cnt or 0) for nb_id, cnt in db.execute(chunk_stmt).all()}

    job_stmt = (
        select(Job.notebook_id, func.count(Job.id))
        .where(Job.user_id == user_id, Job.status.in_(ACTIVE_JOB_STATUSES))
        .group_by(Job.notebook_id)
    )
    active_job_counts = {nb_id: int(cnt or 0) for nb_id, cnt in db.execute(job_stmt).all()}

    msg_stmt = (
        select(Chat.notebook_id, func.max(Message.created_at))
        .join(Message, Message.chat_id == Chat.id)
        .where(Chat.user_id == user_id)
        .group_by(Chat.notebook_id)
    )
    msg_latest = {nb_id: dt for nb_id, dt in db.execute(msg_stmt).all()}

    note_stmt = (
        select(Note.notebook_id, func.max(Note.updated_at))
        .where(Note.user_id == user_id)
        .group_by(Note.notebook_id)
    )
    note_latest = {nb_id: dt for nb_id, dt in db.execute(note_stmt).all()}

    art_stmt = (
        select(
            Artifact.notebook_id,
            Artifact.kind,
            Artifact.status,
            Artifact.content,
            Artifact.updated_at,
        )
        .where(
            Artifact.user_id == user_id,
            Artifact.kind.in_(("overview", "mindmap")),
            Artifact.source_id.is_(None),
        )
        .order_by(Artifact.updated_at.desc())
    )
    latest_artifacts: dict[tuple[uuid.UUID, str], Any] = {}
    for row in db.execute(art_stmt).all():
        key = (row.notebook_id, row.kind)
        if key not in latest_artifacts:
            latest_artifacts[key] = row

    sources_by_nb: dict[uuid.UUID, list[Any]] = {}
    for row in source_rows:
        sources_by_nb.setdefault(row.notebook_id, []).append(row)

    payload: list[dict[str, Any]] = []
    for nb in notebooks:
        nb_sources = sources_by_nb.get(nb.id, [])
        repo_count = 0
        document_count = 0
        doc_formats: dict[str, int] = {}
        failed_sources = 0
        active_sources = []
        latest_source_dt: Optional[datetime] = None

        for src in nb_sources:
            latest_source_dt = _max_dt(latest_source_dt, src.updated_at)
            if src.type == "repo":
                repo_count += 1
            else:
                document_count += 1
                ext = PurePosixPath((src.origin or src.title or "").lower()).suffix.lstrip(".")
                if ext:
                    doc_formats[ext] = doc_formats.get(ext, 0) + 1
            if src.status == "failed":
                failed_sources += 1
            if src.enabled and src.status == "ready":
                active_sources.append(src)

        sources_hash = _compute_sources_hash_rows(active_sources)
        overview_art = latest_artifacts.get((nb.id, "overview"))
        overview_status = "none"
        overview_snippet: Optional[str] = None
        if overview_art is not None and overview_art.status == "ready":
            content = overview_art.content if isinstance(overview_art.content, dict) else {}
            art_hash = content.get("sources_hash")
            overview_status = "ready" if art_hash == sources_hash else "stale"
            overview_snippet = _clean_overview_snippet(content.get("markdown") or "")

        mindmap_art = latest_artifacts.get((nb.id, "mindmap"))
        mindmap_preview = None
        if mindmap_art is not None and mindmap_art.status == "ready":
            mindmap_preview = _extract_mindmap_preview(mindmap_art.content)

        last_activity_at = _max_dt(
            nb.updated_at,
            latest_source_dt,
            msg_latest.get(nb.id),
            note_latest.get(nb.id),
            overview_art.updated_at if overview_art is not None else None,
            mindmap_art.updated_at if mindmap_art is not None else None,
        )

        payload.append(
            {
                "id": nb.id,
                "user_id": nb.user_id,
                "title": nb.title,
                "description": nb.description,
                "created_at": nb.created_at,
                "updated_at": nb.updated_at,
                "stats": {
                    "source_count": len(nb_sources),
                    "repo_count": repo_count,
                    "document_count": document_count,
                    "doc_formats": doc_formats,
                    "chunk_count": chunk_counts.get(nb.id, 0),
                    "active_jobs": active_job_counts.get(nb.id, 0),
                    "failed_sources": failed_sources,
                    "last_activity_at": last_activity_at,
                    "overview_status": overview_status,
                    "overview_snippet": overview_snippet,
                    "mindmap_preview": mindmap_preview,
                },
            }
        )

    return payload


def count_notebooks(db: Session, user_id: uuid.UUID) -> int:
    stmt = select(func.count(Notebook.id)).where(Notebook.user_id == user_id)
    return int(db.scalar(stmt) or 0)


def get_notebook(
    db: Session, user_id: uuid.UUID, notebook_id: uuid.UUID
) -> Optional[Notebook]:
    stmt = select(Notebook).where(
        Notebook.id == notebook_id, Notebook.user_id == user_id
    )
    return db.scalar(stmt)


def create_notebook(
    db: Session,
    user_id: uuid.UUID,
    title: str,
    description: Optional[str] = None,
) -> Notebook:
    nb = Notebook(user_id=user_id, title=title, description=description)
    db.add(nb)
    db.commit()
    db.refresh(nb)
    return nb


def update_notebook(
    db: Session,
    user_id: uuid.UUID,
    notebook_id: uuid.UUID,
    *,
    title: Optional[str] = None,
    description: Optional[str] = None,
) -> Optional[Notebook]:
    nb = get_notebook(db, user_id, notebook_id)
    if nb is None:
        return None
    if title is not None:
        nb.title = title
    if description is not None:
        nb.description = description
    db.commit()
    db.refresh(nb)
    return nb


def delete_notebook(db: Session, user_id: uuid.UUID, notebook_id: uuid.UUID) -> bool:
    nb = get_notebook(db, user_id, notebook_id)
    if nb is None:
        return False
    db.delete(nb)
    db.commit()
    return True


def delete_all_user_data(db: Session, user_id: uuid.UUID) -> dict[str, int]:
    """
    Deletes all workspace rows owned by `user_id` across every domain table
    without removing the Supabase Auth user record. Returns per-table counts.
    """
    # Child tables are deleted before parents to satisfy foreign keys across SQLite and Postgres.
    targets = [
        ("usage", Usage),
        ("jobs", Job),
        ("artifacts", Artifact),
        ("notes", Note),
        ("messages", Message),
        ("chats", Chat),
        ("chunks", ChunkRecord),
        ("files", SourceFile),
        ("sources", Source),
        ("notebooks", Notebook),
    ]
    deleted: dict[str, int] = {}
    for label, model in targets:
        res = db.execute(delete(model).where(model.user_id == user_id))
        deleted[label] = int(res.rowcount or 0)
    db.commit()
    return deleted

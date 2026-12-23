import uuid
from typing import Any, Optional

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.db.models import ChunkRecord, Job, Source, SourceFile
from app.db.repositories.notebooks import get_notebook

ACTIVE_JOB_STATUSES = ("pending", "processing")


def list_sources(
    db: Session, user_id: uuid.UUID, notebook_id: uuid.UUID
) -> Optional[list[Source]]:
    if get_notebook(db, user_id, notebook_id) is None:
        return None
    stmt = (
        select(Source)
        .where(Source.notebook_id == notebook_id, Source.user_id == user_id)
        .order_by(Source.created_at.asc())
    )
    return list(db.scalars(stmt).all())


def list_active_sources(
    db: Session, user_id: uuid.UUID, notebook_id: uuid.UUID
) -> Optional[list[Source]]:
    """Returns sources belonging to user's notebook that are enabled and ready."""
    if get_notebook(db, user_id, notebook_id) is None:
        return None
    stmt = (
        select(Source)
        .where(
            Source.notebook_id == notebook_id,
            Source.user_id == user_id,
            Source.enabled.is_(True),
            Source.status == "ready",
        )
        .order_by(Source.created_at.asc())
    )
    return list(db.scalars(stmt).all())


def count_sources(db: Session, user_id: uuid.UUID, notebook_id: uuid.UUID) -> int:
    stmt = select(func.count(Source.id)).where(
        Source.notebook_id == notebook_id,
        Source.user_id == user_id,
    )
    return int(db.scalar(stmt) or 0)


def count_sources_for_user(db: Session, user_id: uuid.UUID) -> int:
    stmt = select(func.count(Source.id)).where(Source.user_id == user_id)
    return int(db.scalar(stmt) or 0)


def count_chunks_for_user(
    db: Session,
    user_id: uuid.UUID,
    *,
    exclude_source_id: Optional[uuid.UUID] = None,
) -> int:
    stmt = select(func.count(ChunkRecord.id)).where(ChunkRecord.user_id == user_id)
    if exclude_source_id is not None:
        stmt = stmt.where(ChunkRecord.source_id != exclude_source_id)
    return int(db.scalar(stmt) or 0)


def get_source(
    db: Session, user_id: uuid.UUID, source_id: uuid.UUID
) -> Optional[Source]:
    stmt = select(Source).where(Source.id == source_id, Source.user_id == user_id)
    return db.scalar(stmt)


def get_source_by_origin(
    db: Session,
    user_id: uuid.UUID,
    notebook_id: uuid.UUID,
    origin: str,
) -> Optional[Source]:
    stmt = select(Source).where(
        Source.notebook_id == notebook_id,
        Source.user_id == user_id,
        Source.origin == origin,
    )
    return db.scalar(stmt)


def count_active_jobs_for_user(db: Session, user_id: uuid.UUID) -> int:
    stmt = select(func.count(Job.id)).where(
        Job.user_id == user_id,
        Job.status.in_(ACTIVE_JOB_STATUSES),
    )
    return int(db.scalar(stmt) or 0)


def get_latest_job_for_source(
    db: Session, user_id: uuid.UUID, source_id: uuid.UUID
) -> Optional[Job]:
    stmt = (
        select(Job)
        .where(Job.source_id == source_id, Job.user_id == user_id)
        .order_by(Job.created_at.desc())
        .limit(1)
    )
    return db.scalar(stmt)


def get_latest_jobs_for_notebook(
    db: Session, user_id: uuid.UUID, notebook_id: uuid.UUID
) -> dict[uuid.UUID, Job]:
    stmt = (
        select(Job)
        .where(Job.notebook_id == notebook_id, Job.user_id == user_id)
        .order_by(Job.created_at.desc())
    )
    latest: dict[uuid.UUID, Job] = {}
    for job in db.scalars(stmt).all():
        if job.source_id not in latest:
            latest[job.source_id] = job
    return latest


def get_source_file(
    db: Session, user_id: uuid.UUID, source_id: uuid.UUID, normalized_path: str
) -> Optional[SourceFile]:
    stmt = select(SourceFile).where(
        SourceFile.source_id == source_id,
        SourceFile.user_id == user_id,
        SourceFile.path == normalized_path,
    )
    return db.scalar(stmt)


def get_source_file_line_index(
    db: Session,
    user_id: uuid.UUID,
    sources: list[Source],
    paths: list[str],
) -> dict[str, dict[str, Any]]:
    """
    Looks up line counts for the specified repo-relative file paths across active
    sources in ONE lightweight SQL query (computes line count server-side without
    fetching file contents over the wire).
    """
    if not sources or not paths:
        return {}
    lower_paths = list({p.lower() for p in paths if p})
    if not lower_paths:
        return {}

    source_map = {s.id: s for s in sources}
    line_count_expr = (
        func.length(SourceFile.content)
        - func.length(func.replace(SourceFile.content, "\n", ""))
        + 1
    ).label("line_count")
    stmt = select(SourceFile.source_id, SourceFile.path, line_count_expr).where(
        SourceFile.user_id == user_id,
        SourceFile.source_id.in_(list(source_map.keys())),
        func.lower(SourceFile.path).in_(lower_paths),
    )
    out: dict[str, dict[str, Any]] = {}
    for sid, path_val, lc in db.execute(stmt).all():
        src = source_map.get(sid)
        if src is None:
            continue
        out[path_val] = {
            "source_id": str(src.id),
            "source_title": src.title,
            "source_type": src.type,
            "line_count": int(lc or 1),
        }
    return out


def create_source(
    db: Session,
    user_id: uuid.UUID,
    notebook_id: uuid.UUID,
    *,
    source_type: str,
    title: str,
    origin: str,
    status: str = "pending",
    enabled: bool = True,
    stats: Optional[dict[str, Any]] = None,
    embedding_model: str = "all-mpnet-base-v2",
    content_hash: Optional[str] = None,
) -> Optional[Source]:
    if get_notebook(db, user_id, notebook_id) is None:
        return None
    src = Source(
        notebook_id=notebook_id,
        user_id=user_id,
        type=source_type,
        title=title,
        origin=origin,
        status=status,
        enabled=enabled,
        stats=stats or {},
        embedding_model=embedding_model,
        content_hash=content_hash,
    )
    db.add(src)
    db.commit()
    db.refresh(src)
    return src


def update_source(
    db: Session,
    user_id: uuid.UUID,
    source_id: uuid.UUID,
    *,
    enabled: Optional[bool] = None,
    title: Optional[str] = None,
) -> Optional[Source]:
    src = get_source(db, user_id, source_id)
    if src is None:
        return None
    if enabled is not None:
        src.enabled = enabled
    if title is not None:
        src.title = title
    db.commit()
    db.refresh(src)
    return src


def delete_source(db: Session, user_id: uuid.UUID, source_id: uuid.UUID) -> bool:
    src = get_source(db, user_id, source_id)
    if src is None:
        return False
    db.delete(src)
    db.commit()
    return True

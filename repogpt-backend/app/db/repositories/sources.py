import uuid
from typing import Any, Optional

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db.models import Source
from app.db.repositories.notebooks import get_notebook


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


def get_source(
    db: Session, user_id: uuid.UUID, source_id: uuid.UUID
) -> Optional[Source]:
    stmt = select(Source).where(Source.id == source_id, Source.user_id == user_id)
    return db.scalar(stmt)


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

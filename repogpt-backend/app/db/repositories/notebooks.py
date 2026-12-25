import uuid
from typing import Optional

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


def list_notebooks(db: Session, user_id: uuid.UUID) -> list[Notebook]:
    stmt = (
        select(Notebook)
        .where(Notebook.user_id == user_id)
        .order_by(Notebook.updated_at.desc())
    )
    return list(db.scalars(stmt).all())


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

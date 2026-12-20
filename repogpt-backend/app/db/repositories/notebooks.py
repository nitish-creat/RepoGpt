import uuid
from typing import Optional

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.db.models import Notebook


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

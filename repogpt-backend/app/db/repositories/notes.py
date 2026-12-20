import uuid
from typing import Optional

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db.models import Message, Note
from app.db.repositories.notebooks import get_notebook


def list_notes(
    db: Session, user_id: uuid.UUID, notebook_id: uuid.UUID
) -> Optional[list[Note]]:
    if get_notebook(db, user_id, notebook_id) is None:
        return None
    stmt = (
        select(Note)
        .where(Note.notebook_id == notebook_id, Note.user_id == user_id)
        .order_by(Note.created_at.desc())
    )
    return list(db.scalars(stmt).all())


def create_note(
    db: Session,
    user_id: uuid.UUID,
    notebook_id: uuid.UUID,
    *,
    content: str,
    origin_message_id: Optional[uuid.UUID] = None,
) -> Optional[Note]:
    if get_notebook(db, user_id, notebook_id) is None:
        return None
    if origin_message_id is not None:
        msg = db.scalar(
            select(Message).where(
                Message.id == origin_message_id, Message.user_id == user_id
            )
        )
        if msg is None:
            origin_message_id = None
    note = Note(
        notebook_id=notebook_id,
        user_id=user_id,
        content=content,
        origin_message_id=origin_message_id,
    )
    db.add(note)
    db.commit()
    db.refresh(note)
    return note


def delete_note(db: Session, user_id: uuid.UUID, note_id: uuid.UUID) -> bool:
    note = db.scalar(
        select(Note).where(Note.id == note_id, Note.user_id == user_id)
    )
    if note is None:
        return False
    db.delete(note)
    db.commit()
    return True

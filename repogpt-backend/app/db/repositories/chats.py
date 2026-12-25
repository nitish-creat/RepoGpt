import uuid
from typing import Any, Optional

from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.db.models import Chat, Message
from app.db.repositories.notebooks import get_notebook


def get_or_create_default_chat(
    db: Session, user_id: uuid.UUID, notebook_id: uuid.UUID
) -> Optional[Chat]:
    if get_notebook(db, user_id, notebook_id) is None:
        return None
    stmt = (
        select(Chat)
        .where(Chat.notebook_id == notebook_id, Chat.user_id == user_id)
        .order_by(Chat.created_at.asc())
    )
    chat = db.scalar(stmt)
    if chat is None:
        chat = Chat(notebook_id=notebook_id, user_id=user_id, title="Default Chat")
        db.add(chat)
        db.commit()
        db.refresh(chat)
    return chat


def list_messages(
    db: Session, user_id: uuid.UUID, notebook_id: uuid.UUID
) -> Optional[list[Message]]:
    if get_notebook(db, user_id, notebook_id) is None:
        return None
    chat = get_or_create_default_chat(db, user_id, notebook_id)
    if chat is None:
        return None
    stmt = (
        select(Message)
        .where(Message.chat_id == chat.id, Message.user_id == user_id)
        .order_by(Message.created_at.asc())
    )
    return list(db.scalars(stmt).all())


def create_message(
    db: Session,
    user_id: uuid.UUID,
    notebook_id: uuid.UUID,
    *,
    role: str,
    content: str,
    citations: Optional[list[dict[str, Any]]] = None,
    verification: Optional[dict[str, Any]] = None,
    provider: Optional[str] = None,
) -> Optional[Message]:
    chat = get_or_create_default_chat(db, user_id, notebook_id)
    if chat is None:
        return None
    msg = Message(
        chat_id=chat.id,
        user_id=user_id,
        role=role,
        content=content,
        citations=citations or [],
        verification=verification,
        provider=provider,
    )
    db.add(msg)
    db.commit()
    db.refresh(msg)
    return msg


def clear_messages(
    db: Session, user_id: uuid.UUID, notebook_id: uuid.UUID
) -> Optional[int]:
    if get_notebook(db, user_id, notebook_id) is None:
        return None
    chat_ids = list(
        db.scalars(
            select(Chat.id).where(
                Chat.notebook_id == notebook_id, Chat.user_id == user_id
            )
        ).all()
    )
    if not chat_ids:
        return 0
    result = db.execute(
        delete(Message).where(
            Message.chat_id.in_(chat_ids), Message.user_id == user_id
        )
    )
    db.commit()
    return int(result.rowcount or 0)

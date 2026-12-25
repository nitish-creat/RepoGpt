import uuid
from typing import Optional

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db.models import Chat, Message, Note
from app.db.repositories.notebooks import get_notebook


class InvalidOriginMessageError(ValueError):
    """Raised when origin_message_id does not belong to the given user/notebook."""


def _format_citation_footer(citations: list) -> str:
    seen: set[str] = set()
    lines: list[str] = []
    for cit in citations or []:
        if not isinstance(cit, dict):
            continue
        title = (cit.get("source_title") or "").strip()
        file_path = (cit.get("file_path") or "").strip()
        if not file_path:
            continue
        is_doc = cit.get("source_type") == "document" or cit.get("page") is not None
        if is_doc:
            page = cit.get("page") or cit.get("start_line") or 1
            loc = f"{file_path} (p.{page})"
        else:
            s = cit.get("start_line") or 1
            e = cit.get("end_line") or s
            loc = f"{file_path}:{s}-{e}"
        label = f"{title} — {loc}" if title else loc
        if label not in seen:
            seen.add(label)
            lines.append(f"- {label}")
    if not lines:
        return ""
    return "\n\nSources:\n" + "\n".join(lines)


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
    final_content = content
    if origin_message_id is not None:
        msg = db.scalar(
            select(Message)
            .join(Chat, Message.chat_id == Chat.id)
            .where(
                Message.id == origin_message_id,
                Message.user_id == user_id,
                Chat.notebook_id == notebook_id,
                Chat.user_id == user_id,
            )
        )
        if msg is None:
            raise InvalidOriginMessageError("Origin message not found in this notebook")
        if msg.role == "assistant" and msg.citations and "\nSources:\n" not in final_content:
            footer = _format_citation_footer(msg.citations)
            if footer and len(final_content) + len(footer) <= 20000:
                final_content = final_content + footer
    note = Note(
        notebook_id=notebook_id,
        user_id=user_id,
        content=final_content,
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

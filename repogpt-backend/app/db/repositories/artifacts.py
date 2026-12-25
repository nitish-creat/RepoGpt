from datetime import datetime, timezone
import uuid
from typing import Any, Optional

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db.models import Artifact


def get_artifact(
    db: Session,
    user_id: uuid.UUID,
    notebook_id: uuid.UUID,
    kind: str,
    source_id: Optional[uuid.UUID] = None,
) -> Optional[Artifact]:
    stmt = select(Artifact).where(
        Artifact.user_id == user_id,
        Artifact.notebook_id == notebook_id,
        Artifact.kind == kind,
    )
    if source_id is not None:
        stmt = stmt.where(Artifact.source_id == source_id)
    else:
        stmt = stmt.where(Artifact.source_id.is_(None))
    stmt = stmt.order_by(Artifact.updated_at.desc()).limit(1)
    return db.scalar(stmt)


def upsert_pending_artifact(
    db: Session,
    user_id: uuid.UUID,
    notebook_id: uuid.UUID,
    kind: str,
    *,
    sources_hash: str,
    source_id: Optional[uuid.UUID] = None,
    extra_content: Optional[dict[str, Any]] = None,
) -> Artifact:
    row = get_artifact(db, user_id, notebook_id, kind, source_id=source_id)
    now = datetime.now(timezone.utc)
    if row is None:
        content: dict[str, Any] = {"sources_hash": sources_hash}
        if extra_content:
            content.update(extra_content)
        row = Artifact(
            notebook_id=notebook_id,
            source_id=source_id,
            user_id=user_id,
            kind=kind,
            content=content,
            status="pending",
            generated_at=None,
        )
        db.add(row)
    else:
        content = dict(row.content or {})
        content.pop("error", None)
        content["sources_hash"] = sources_hash
        if extra_content:
            content.update(extra_content)
        row.content = content
        row.status = "pending"
        row.updated_at = now
    db.commit()
    db.refresh(row)
    return row


def mark_artifact_ready(
    db: Session,
    artifact_id: uuid.UUID,
    content: dict[str, Any],
) -> Optional[Artifact]:
    row = db.get(Artifact, artifact_id)
    if row is None:
        return None
    now = datetime.now(timezone.utc)
    row.content = content
    row.status = "ready"
    row.generated_at = now
    row.updated_at = now
    db.commit()
    db.refresh(row)
    return row


def mark_artifact_failed(
    db: Session,
    artifact_id: uuid.UUID,
    error_message: str,
) -> Optional[Artifact]:
    row = db.get(Artifact, artifact_id)
    if row is None:
        return None
    now = datetime.now(timezone.utc)
    content = dict(row.content or {})
    content["error"] = error_message
    row.content = content
    row.status = "failed"
    row.updated_at = now
    db.commit()
    db.refresh(row)
    return row

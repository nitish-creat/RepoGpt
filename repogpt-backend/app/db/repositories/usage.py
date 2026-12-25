from datetime import date, datetime, timezone
import uuid

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db.models import Usage


def current_utc_day() -> date:
    return datetime.now(timezone.utc).date()


def get_daily_queries(db: Session, user_id: uuid.UUID, day: date | None = None) -> int:
    target_day = day or current_utc_day()
    stmt = select(Usage).where(Usage.user_id == user_id, Usage.day == target_day)
    row = db.scalar(stmt)
    return int(row.queries) if row is not None else 0


def get_daily_artifacts(db: Session, user_id: uuid.UUID, day: date | None = None) -> int:
    target_day = day or current_utc_day()
    stmt = select(Usage).where(Usage.user_id == user_id, Usage.day == target_day)
    row = db.scalar(stmt)
    return int(row.artifacts or 0) if row is not None else 0


def increment_daily_usage(
    db: Session,
    user_id: uuid.UUID,
    *,
    queries_delta: int = 1,
    artifacts_delta: int = 0,
    tokens_delta: int = 0,
    day: date | None = None,
) -> Usage:
    target_day = day or current_utc_day()
    stmt = select(Usage).where(Usage.user_id == user_id, Usage.day == target_day)
    row = db.scalar(stmt)
    if row is None:
        row = Usage(
            user_id=user_id,
            day=target_day,
            queries=queries_delta,
            artifacts=artifacts_delta,
            tokens=tokens_delta,
        )
        db.add(row)
    else:
        row.queries += queries_delta
        row.artifacts = int(row.artifacts or 0) + artifacts_delta
        row.tokens += tokens_delta
    db.commit()
    db.refresh(row)
    return row

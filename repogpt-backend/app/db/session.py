"""
SQLAlchemy 2.0 session & engine management.

Lazily creates the engine only when DATABASE_URL is configured so legacy
routes and local non-DB runs continue working without crashing on startup.
"""

import logging
from typing import Generator, Optional

from fastapi import HTTPException
from sqlalchemy import create_engine, text
from sqlalchemy.engine import Engine
from sqlalchemy.orm import Session, sessionmaker

from app.core.config import settings

logger = logging.getLogger(__name__)

_engine: Optional[Engine] = None
_SessionLocal: Optional[sessionmaker[Session]] = None


def validate_db_startup() -> None:
    """Logs one clear warning at startup if DATABASE_URL is missing or a placeholder."""
    if not settings.is_database_configured:
        logger.warning(
            "DATABASE_URL is not configured — /api/v1/* routes will return 503 while legacy routes remain active."
        )


def _ensure_engine() -> Optional[Engine]:
    global _engine, _SessionLocal
    if _engine is not None:
        return _engine
    if not settings.is_database_configured:
        return None
    _engine = create_engine(
        settings.database_url,
        pool_pre_ping=True,
        pool_size=5,
        max_overflow=10,
    )
    _SessionLocal = sessionmaker(
        bind=_engine,
        autocommit=False,
        autoflush=False,
        expire_on_commit=False,
    )
    return _engine


def SessionLocal() -> Session:
    """Factory wrapper returning a new SQLAlchemy Session."""
    _ensure_engine()
    if _SessionLocal is None:
        raise RuntimeError("Database is not configured")
    return _SessionLocal()


def get_session_factory():
    """FastAPI dependency returning a session factory for background jobs."""
    return SessionLocal


def get_db() -> Generator[Session, None, None]:
    """FastAPI dependency yielding a DB session, or 503 if DB is not configured."""
    if _ensure_engine() is None or _SessionLocal is None:
        raise HTTPException(status_code=503, detail="database not configured")

    db = _SessionLocal()
    try:
        yield db
    finally:
        db.close()


def check_db_connection() -> bool:
    """Read-only health probe for /ready. Never raises or leaks connection details."""
    try:
        engine = _ensure_engine()
        if engine is None:
            return False
        with engine.connect() as conn:
            conn.execute(text("SELECT 1"))
        return True
    except Exception:
        return False

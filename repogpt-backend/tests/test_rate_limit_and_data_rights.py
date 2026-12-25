from datetime import date
import uuid

from fastapi.testclient import TestClient
import pytest
from sqlalchemy import create_engine, event, select
from sqlalchemy.orm import sessionmaker

from app.auth import CurrentUser, get_current_user
from app.core.config import settings
from app.core.rate_limit import SlidingWindowRateLimiter, reset_rate_limiters
from app.db.models import (
    Artifact,
    Base,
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
from app.db.repositories import create_message, create_note, create_source
from app.db.session import get_db, get_session_factory
from app.main import app


def _session_gen(SessionLocal):
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


@pytest.fixture()
def env(tmp_path):
    db_file = tmp_path / "data_rights_test.db"
    engine = create_engine(
        f"sqlite:///{db_file.as_posix()}",
        connect_args={"check_same_thread": False, "timeout": 15},
    )

    @event.listens_for(engine, "connect")
    def _fk(conn, _rec):
        cur = conn.cursor()
        cur.execute("PRAGMA foreign_keys=ON")
        cur.close()

    Base.metadata.create_all(bind=engine)
    TestingSessionLocal = sessionmaker(
        bind=engine, autocommit=False, autoflush=False, expire_on_commit=False
    )
    user_a = CurrentUser(id=uuid.uuid4(), email="a@example.com")
    user_b = CurrentUser(id=uuid.uuid4(), email="b@example.com")
    active = {"user": user_a}

    app.dependency_overrides[get_db] = lambda: (yield from _session_gen(TestingSessionLocal))
    app.dependency_overrides[get_current_user] = lambda: active["user"]
    app.dependency_overrides[get_session_factory] = lambda: TestingSessionLocal

    reset_rate_limiters()
    with TestClient(app) as c:
        yield {
            "client": c,
            "SessionLocal": TestingSessionLocal,
            "user_a": user_a,
            "user_b": user_b,
            "set_user": lambda u: active.__setitem__("user", u),
        }

    reset_rate_limiters()
    app.dependency_overrides.clear()
    Base.metadata.drop_all(bind=engine)
    engine.dispose()


def test_sliding_window_rate_limiter_resets_after_window():
    limiter = SlidingWindowRateLimiter(window_seconds=60.0)
    assert limiter.check_and_record("u1", 2, now=100.0) == (True, 0)
    assert limiter.check_and_record("u1", 2, now=110.0) == (True, 0)
    allowed, retry = limiter.check_and_record("u1", 2, now=120.0)
    assert allowed is False
    assert retry == 40
    # After 60s from oldest timestamp (100.0), slot expires cleanly
    assert limiter.check_and_record("u1", 2, now=161.0) == (True, 0)


def test_per_user_rate_limit_enforced_on_chat_and_artifacts(env, monkeypatch):
    c = env["client"]
    monkeypatch.setattr(settings, "rate_limit_user_per_minute", 2)

    env["set_user"](env["user_a"])
    nb_a = c.post("/api/v1/notebooks", json={"title": "Rate A"}).json()["id"]

    # Chat returns 409 ("Add and enable a source first") after passing rate limit
    r1 = c.post(f"/api/v1/notebooks/{nb_a}/chat", json={"question": "q1"})
    r2 = c.post(f"/api/v1/notebooks/{nb_a}/artifacts/overview")
    assert r1.status_code == 409
    assert r2.status_code == 409

    # 3rd request within 60s for same user hits 429 with Retry-After and friendly message
    r3 = c.post(f"/api/v1/notebooks/{nb_a}/chat", json={"question": "q3"})
    assert r3.status_code == 429
    assert "Retry-After" in r3.headers
    assert "Too many AI requests" in r3.json()["detail"]

    # Different user is unaffected
    env["set_user"](env["user_b"])
    nb_b = c.post("/api/v1/notebooks", json={"title": "Rate B"}).json()["id"]
    r_other = c.post(f"/api/v1/notebooks/{nb_b}/chat", json={"question": "hi"})
    assert r_other.status_code == 409


def test_per_ip_rate_limit_enforced_on_unauthenticated_endpoints(env, monkeypatch):
    c = env["client"]
    monkeypatch.setattr(settings, "rate_limit_ip_per_minute", 3)

    for _ in range(3):
        resp = c.get("/health", headers={"X-Forwarded-For": "203.0.113.10"})
        assert resp.status_code == 200

    blocked = c.get("/api/llm/status", headers={"X-Forwarded-For": "203.0.113.10"})
    assert blocked.status_code == 429
    assert "Retry-After" in blocked.headers
    assert "Too many requests from this IP" in blocked.json()["detail"]

    # Different client IP still allowed
    other_ip = c.get("/health", headers={"X-Forwarded-For": "203.0.113.11"})
    assert other_ip.status_code == 200


def _seed_user_workspace(SessionLocal, user_id: uuid.UUID, title_prefix: str):
    with SessionLocal() as db:
        nb = Notebook(user_id=user_id, title=f"{title_prefix} NB", description="desc")
        db.add(nb)
        db.commit()
        db.refresh(nb)

        src = create_source(
            db,
            user_id,
            nb.id,
            source_type="repo",
            title=f"{title_prefix}/repo",
            origin=f"https://github.com/org/{title_prefix}",
        )
        src.status = "ready"
        db.add(
            SourceFile(
                source_id=src.id,
                user_id=user_id,
                path="app/main.py",
                language="python",
                size=12,
                content="print('hi')\n",
            )
        )
        db.add(
            ChunkRecord(
                source_id=src.id,
                notebook_id=nb.id,
                user_id=user_id,
                file_path="app/main.py",
                start_line=1,
                end_line=1,
                kind="function",
                is_doc=False,
                name="main",
                text="print('hi')",
                embedding=[0.1] * 768,
            )
        )
        db.add(
            Job(
                notebook_id=nb.id,
                source_id=src.id,
                user_id=user_id,
                kind="ingest_repo",
                status="ready",
                progress=100,
            )
        )
        msg = create_message(db, user_id, nb.id, role="assistant", content="hello")
        create_note(db, user_id, nb.id, content="saved note", origin_message_id=msg.id)
        db.add(
            Artifact(
                notebook_id=nb.id,
                user_id=user_id,
                kind="overview",
                content={"markdown": "summary"},
                status="ready",
            )
        )
        db.add(Usage(user_id=user_id, day=date.today(), queries=3, artifacts=1, tokens=50))
        db.commit()


def test_delete_my_data_wipes_caller_rows_only_and_returns_counts(env):
    c = env["client"]
    SessionLocal = env["SessionLocal"]
    user_a = env["user_a"]
    user_b = env["user_b"]

    _seed_user_workspace(SessionLocal, user_a.id, "alpha")
    _seed_user_workspace(SessionLocal, user_b.id, "beta")

    env["set_user"](user_a)
    res = c.delete("/api/v1/me/data")
    assert res.status_code == 200
    deleted = res.json()["deleted"]
    assert deleted == {
        "usage": 1,
        "jobs": 1,
        "artifacts": 1,
        "notes": 1,
        "messages": 1,
        "chats": 1,
        "chunks": 1,
        "files": 1,
        "sources": 1,
        "notebooks": 1,
    }

    # Verify all User A tables are empty while all User B tables stay intact
    models = [Notebook, Source, SourceFile, ChunkRecord, Chat, Message, Note, Artifact, Job, Usage]
    with SessionLocal() as db:
        for model in models:
            rows_a = list(db.scalars(select(model).where(model.user_id == user_a.id)).all())
            rows_b = list(db.scalars(select(model).where(model.user_id == user_b.id)).all())
            assert rows_a == [], f"User A still has rows in {model.__tablename__}"
            assert len(rows_b) == 1, f"User B lost rows in {model.__tablename__}"

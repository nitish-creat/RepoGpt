import os
import uuid
from unittest.mock import patch

from fastapi.testclient import TestClient
import pytest
from sqlalchemy import create_engine, event
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.auth import CurrentUser, get_current_user
from app.core.config import settings
from app.db.models import Base, Chat, Message, Notebook, Note, Source
from app.db.repositories import create_source
from app.db.session import get_db
from app.main import app


@pytest.fixture()
def v1_env():
    engine = create_engine(
        "sqlite:///:memory:",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )

    @event.listens_for(engine, "connect")
    def _enable_sqlite_fk(dbapi_conn, _conn_record):
        cursor = dbapi_conn.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.close()

    Base.metadata.create_all(bind=engine)
    TestingSessionLocal = sessionmaker(
        bind=engine, autocommit=False, autoflush=False, expire_on_commit=False
    )

    user_a = CurrentUser(id=uuid.uuid4(), email="a@example.com")
    user_b = CurrentUser(id=uuid.uuid4(), email="b@example.com")
    active = {"user": user_a}

    def override_get_db():
        db = TestingSessionLocal()
        try:
            yield db
        finally:
            db.close()

    def override_get_current_user():
        return active["user"]

    app.dependency_overrides[get_db] = override_get_db
    app.dependency_overrides[get_current_user] = override_get_current_user

    with TestClient(app) as c:
        yield {
            "client": c,
            "SessionLocal": TestingSessionLocal,
            "user_a": user_a,
            "user_b": user_b,
            "set_user": lambda u: active.__setitem__("user", u),
        }

    app.dependency_overrides.clear()
    Base.metadata.drop_all(bind=engine)
    engine.dispose()


def test_unauthenticated_returns_401_on_all_v1_routes(client):
    fake_id = str(uuid.uuid4())
    routes = [
        ("GET", "/api/v1/me"),
        ("GET", "/api/v1/notebooks"),
        ("POST", "/api/v1/notebooks"),
        ("GET", f"/api/v1/notebooks/{fake_id}"),
        ("PATCH", f"/api/v1/notebooks/{fake_id}"),
        ("DELETE", f"/api/v1/notebooks/{fake_id}"),
        ("GET", f"/api/v1/notebooks/{fake_id}/sources"),
        ("PATCH", f"/api/v1/sources/{fake_id}"),
        ("DELETE", f"/api/v1/sources/{fake_id}"),
        ("GET", f"/api/v1/notebooks/{fake_id}/messages"),
        ("POST", f"/api/v1/notebooks/{fake_id}/messages"),
        ("GET", f"/api/v1/notebooks/{fake_id}/notes"),
        ("POST", f"/api/v1/notebooks/{fake_id}/notes"),
        ("DELETE", f"/api/v1/notes/{fake_id}"),
    ]
    for method, path in routes:
        resp = client.request(method, path)
        assert resp.status_code == 401, f"{method} {path} returned {resp.status_code}"


def test_v1_crud_and_validation(v1_env):
    c = v1_env["client"]
    user_a = v1_env["user_a"]

    me = c.get("/api/v1/me")
    assert me.status_code == 200
    me_data = me.json()
    assert me_data["id"] == str(user_a.id)
    assert me_data["usage"] == {"sources": 0, "chunks": 0}
    assert me_data["limits"] == {
        "max_sources_per_notebook": 15,
        "max_sources_per_user": 60,
        "max_chunks_per_user": 30000,
        "max_active_jobs_per_user": 8,
    }

    # Empty title -> 422
    assert c.post("/api/v1/notebooks", json={"title": "   "}).status_code == 422

    # Create + get + patch notebook
    nb = c.post("/api/v1/notebooks", json={"title": "My Repo", "description": "Notes"})
    assert nb.status_code == 201
    nb_id = nb.json()["id"]

    assert len(c.get("/api/v1/notebooks").json()) == 1
    assert c.get(f"/api/v1/notebooks/{nb_id}").json()["title"] == "My Repo"
    patched = c.patch(f"/api/v1/notebooks/{nb_id}", json={"title": "Updated Repo"})
    assert patched.status_code == 200
    assert patched.json()["title"] == "Updated Repo"

    # Seed source via repository and test source endpoints
    with v1_env["SessionLocal"]() as db:
        src = create_source(
            db,
            user_a.id,
            uuid.UUID(nb_id),
            source_type="repo",
            title="RepoGPT",
            origin="https://github.com/nitish-creat/RepoGpt",
        )
        src_id = str(src.id)

    srcs = c.get(f"/api/v1/notebooks/{nb_id}/sources")
    assert srcs.status_code == 200 and len(srcs.json()) == 1

    psrc = c.patch(f"/api/v1/sources/{src_id}", json={"enabled": False, "title": "Renamed"})
    assert psrc.status_code == 200
    assert psrc.json()["enabled"] is False
    assert psrc.json()["title"] == "Renamed"

    # Messages CRUD + validation
    assert c.post(f"/api/v1/notebooks/{nb_id}/messages", json={"content": "  "}).status_code == 422
    m = c.post(
        f"/api/v1/notebooks/{nb_id}/messages",
        json={"role": "user", "content": "How does auth work?"},
    )
    assert m.status_code == 201
    assert len(c.get(f"/api/v1/notebooks/{nb_id}/messages").json()) == 1

    # Notes CRUD + validation
    assert c.post(f"/api/v1/notebooks/{nb_id}/notes", json={"content": ""}).status_code == 422
    n = c.post(
        f"/api/v1/notebooks/{nb_id}/notes",
        json={"content": "Auth uses JWKS.", "origin_message_id": m.json()["id"]},
    )
    assert n.status_code == 201
    note_id = n.json()["id"]
    assert len(c.get(f"/api/v1/notebooks/{nb_id}/notes").json()) == 1

    assert c.delete(f"/api/v1/notes/{note_id}").status_code == 200
    assert c.delete(f"/api/v1/sources/{src_id}").status_code == 200


def test_notebook_limit_and_cascade_delete(v1_env):
    c = v1_env["client"]
    user_a = v1_env["user_a"]

    ids = []
    for i in range(10):
        resp = c.post("/api/v1/notebooks", json={"title": f"NB {i}"})
        assert resp.status_code == 201
        ids.append(resp.json()["id"])

    over = c.post("/api/v1/notebooks", json={"title": "NB 11"})
    assert over.status_code == 409

    # Attach source, message, note to first notebook and delete it
    nb_id = ids[0]
    with v1_env["SessionLocal"]() as db:
        create_source(
            db,
            user_a.id,
            uuid.UUID(nb_id),
            source_type="document",
            title="spec.pdf",
            origin="spec.pdf",
        )
    c.post(f"/api/v1/notebooks/{nb_id}/messages", json={"content": "hello"})
    c.post(f"/api/v1/notebooks/{nb_id}/notes", json={"content": "saved note"})

    assert c.delete(f"/api/v1/notebooks/{nb_id}").status_code == 200

    with v1_env["SessionLocal"]() as db:
        assert db.query(Notebook).filter_by(id=uuid.UUID(nb_id)).count() == 0
        assert db.query(Source).filter_by(notebook_id=uuid.UUID(nb_id)).count() == 0
        assert db.query(Chat).filter_by(notebook_id=uuid.UUID(nb_id)).count() == 0
        assert db.query(Message).count() == 0
        assert db.query(Note).filter_by(notebook_id=uuid.UUID(nb_id)).count() == 0


def test_cross_user_isolation_returns_404(v1_env):
    c = v1_env["client"]
    user_a = v1_env["user_a"]
    user_b = v1_env["user_b"]

    # User A creates notebook, source, message, note
    v1_env["set_user"](user_a)
    nb_id = c.post("/api/v1/notebooks", json={"title": "Secret A"}).json()["id"]
    with v1_env["SessionLocal"]() as db:
        src = create_source(
            db,
            user_a.id,
            uuid.UUID(nb_id),
            source_type="repo",
            title="PrivateRepo",
            origin="https://github.com/a/b",
        )
        src_id = str(src.id)
    c.post(f"/api/v1/notebooks/{nb_id}/messages", json={"content": "A's question"})
    note_id = c.post(f"/api/v1/notebooks/{nb_id}/notes", json={"content": "A's note"}).json()["id"]

    # Switch to User B: cannot see or touch any of A's resources
    v1_env["set_user"](user_b)
    assert c.get("/api/v1/notebooks").json() == []
    assert c.get(f"/api/v1/notebooks/{nb_id}").status_code == 404
    assert c.patch(f"/api/v1/notebooks/{nb_id}", json={"title": "Hijacked"}).status_code == 404
    assert c.delete(f"/api/v1/notebooks/{nb_id}").status_code == 404

    assert c.get(f"/api/v1/notebooks/{nb_id}/sources").status_code == 404
    assert c.patch(f"/api/v1/sources/{src_id}", json={"enabled": False}).status_code == 404
    assert c.delete(f"/api/v1/sources/{src_id}").status_code == 404

    assert c.get(f"/api/v1/notebooks/{nb_id}/messages").status_code == 404
    assert c.post(f"/api/v1/notebooks/{nb_id}/messages", json={"content": "Inject"}).status_code == 404

    assert c.get(f"/api/v1/notebooks/{nb_id}/notes").status_code == 404
    assert c.post(f"/api/v1/notebooks/{nb_id}/notes", json={"content": "Inject"}).status_code == 404
    assert c.delete(f"/api/v1/notes/{note_id}").status_code == 404


def test_ready_and_missing_db_503(client, monkeypatch):
    monkeypatch.setattr(settings, "database_url", None)
    r503 = client.get("/ready")
    assert r503.status_code == 503
    assert r503.json()["database"] == "unavailable"

    with patch("app.main.check_db_connection", return_value=True):
        r200 = client.get("/ready")
        assert r200.status_code == 200
        assert r200.json()["database"] == "connected"

    # When DB not configured, get_db raises 503 even with valid user override
    app.dependency_overrides[get_current_user] = lambda: CurrentUser(id=uuid.uuid4())
    try:
        from app.db import session as db_session
        monkeypatch.setattr(db_session, "_engine", None)
        monkeypatch.setattr(db_session, "_SessionLocal", None)
        resp = client.get("/api/v1/notebooks")
        assert resp.status_code == 503
        assert resp.json()["detail"] == "database not configured"
    finally:
        app.dependency_overrides.clear()


@pytest.mark.skipif(
    os.getenv("RUN_DB_INTEGRATION") != "1",
    reason="Optional Postgres Alembic integration test (set RUN_DB_INTEGRATION=1)",
)
def test_alembic_postgres_upgrade_downgrade():
    from alembic import command
    from alembic.config import Config

    cfg = Config("alembic.ini")
    command.upgrade(cfg, "head")


def test_cors_allows_authorization_and_v1_methods(client):
    origin = "http://localhost:3000"
    for method in ("GET", "POST", "PATCH", "DELETE"):
        resp = client.options(
            "/api/v1/notebooks",
            headers={
                "Origin": origin,
                "Access-Control-Request-Method": method,
                "Access-Control-Request-Headers": "Authorization, Content-Type",
            },
        )
        assert resp.status_code == 200, f"CORS preflight failed for {method}: {resp.text}"
        assert resp.headers.get("access-control-allow-origin") == origin
        allowed_methods = resp.headers.get("access-control-allow-methods", "")
        assert method in allowed_methods
        allowed_headers = resp.headers.get("access-control-allow-headers", "").lower()
        assert "authorization" in allowed_headers

    command.downgrade(cfg, "base")
    command.upgrade(cfg, "head")


def test_cors_allows_authorization_and_v1_methods(client):
    origin = "http://localhost:3000"
    for method in ("GET", "POST", "PATCH", "DELETE"):
        resp = client.options(
            "/api/v1/notebooks",
            headers={
                "Origin": origin,
                "Access-Control-Request-Method": method,
                "Access-Control-Request-Headers": "Authorization, Content-Type",
            },
        )
        assert resp.status_code == 200, f"CORS preflight failed for {method}: {resp.text}"
        assert resp.headers.get("access-control-allow-origin") == origin
        allowed_methods = resp.headers.get("access-control-allow-methods", "")
        assert method in allowed_methods
        allowed_headers = resp.headers.get("access-control-allow-headers", "").lower()
        assert "authorization" in allowed_headers


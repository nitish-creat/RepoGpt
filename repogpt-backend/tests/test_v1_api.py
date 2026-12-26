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
from app.db.models import Artifact, Base, Chat, ChunkRecord, Job, Message, Notebook, Note, Source
from app.db.repositories import create_source
from app.db.repositories.notebooks import _compute_sources_hash_rows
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
    assert me_data["usage"] == {
        "notebooks": 0,
        "sources": 0,
        "chunks": 0,
        "queries_today": 0,
        "artifacts_today": 0,
    }
    assert me_data["limits"] == {
        "max_notebooks_per_user": 10,
        "max_sources_per_notebook": 15,
        "max_sources_per_user": 60,
        "max_chunks_per_user": 30000,
        "max_active_jobs_per_user": 8,
        "max_queries_per_day": 50,
        "max_artifacts_per_day": 20,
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


def test_list_notebooks_stats_shape_staleness_mindmap_and_isolation(v1_env):
    from datetime import datetime, timedelta, timezone

    c = v1_env["client"]
    user_a = v1_env["user_a"]
    user_b = v1_env["user_b"]
    SessionLocal = v1_env["SessionLocal"]

    v1_env["set_user"](user_a)
    nb_empty_id = c.post("/api/v1/notebooks", json={"title": "Empty Notebook"}).json()["id"]
    nb_rich_id = c.post("/api/v1/notebooks", json={"title": "Rich Notebook"}).json()["id"]
    nb_stale_id = c.post("/api/v1/notebooks", json={"title": "Stale Notebook"}).json()["id"]

    t_msg = datetime(2026, 12, 26, 14, 0, 0, tzinfo=timezone.utc)
    t_old = datetime(2026, 12, 20, 10, 0, 0, tzinfo=timezone.utc)

    with SessionLocal() as db:
        # Rich notebook: 1 ready repo, 1 failed pdf, 2 chunks, 1 processing job, 1 chat msg, ready overview, mindmap
        s_repo = Source(
            notebook_id=uuid.UUID(nb_rich_id),
            user_id=user_a.id,
            type="repo",
            title="nitish/RepoGpt",
            origin="https://github.com/nitish/RepoGpt",
            status="ready",
            enabled=True,
            content_hash="hash-repo-1",
            updated_at=t_old,
        )
        s_doc_fail = Source(
            notebook_id=uuid.UUID(nb_rich_id),
            user_id=user_a.id,
            type="document",
            title="spec.pdf",
            origin="spec.pdf",
            status="failed",
            enabled=True,
            content_hash="hash-doc-fail",
            updated_at=t_old,
        )
        db.add_all([s_repo, s_doc_fail])
        db.flush()

        for i in range(2):
            db.add(
                ChunkRecord(
                    source_id=s_repo.id,
                    notebook_id=uuid.UUID(nb_rich_id),
                    user_id=user_a.id,
                    file_path="app/main.py",
                    start_line=1 + i,
                    end_line=5 + i,
                    kind="code",
                    is_doc=False,
                    name=f"chunk-{i}",
                    text="print('ok')",
                )
            )
        db.add(
            Job(
                notebook_id=uuid.UUID(nb_rich_id),
                source_id=s_repo.id,
                user_id=user_a.id,
                kind="ingest",
                status="processing",
                progress=45,
            )
        )
        chat = Chat(notebook_id=uuid.UUID(nb_rich_id), user_id=user_a.id, title="Default")
        db.add(chat)
        db.flush()
        db.add(
            Message(
                chat_id=chat.id,
                user_id=user_a.id,
                role="user",
                content="Explain CORS",
                created_at=t_msg + timedelta(days=5),
            )
        )

        # Overview with HTML tags and markdown to test sanitization & 140-char truncation
        long_md = (
            "## Summary\n\n"
            "<script>alert(1)</script>**RepoGPT** indexes `FastAPI` and **pgvector** pipelines so every answer verifies exact lines and citations cleanly across repositories and PDF specs."
        )
        expected_hash = _compute_sources_hash_rows([s_repo])
        db.add(
            Artifact(
                notebook_id=uuid.UUID(nb_rich_id),
                user_id=user_a.id,
                kind="overview",
                status="ready",
                content={"markdown": long_md, "sources_hash": expected_hash},
            )
        )

        # Mind map with 16 nodes across depths 0..4 (preview must truncate to depth <= 2 & <= 12 nodes)
        nodes = [{"id": "root", "label": "<b>System</b>", "parent": None}]
        for idx in range(5):
            nodes.append({"id": f"d1_{idx}", "label": f"Branch {idx}", "parent": "root"})
        for idx in range(8):
            nodes.append({"id": f"d2_{idx}", "label": f"Leaf {idx}", "parent": f"d1_{idx % 5}"})
        nodes.append({"id": "d3_deep", "label": "Too deep node", "parent": "d2_0"})
        db.add(
            Artifact(
                notebook_id=uuid.UUID(nb_rich_id),
                user_id=user_a.id,
                kind="mindmap",
                status="ready",
                content={"nodes": nodes},
            )
        )

        # Stale overview notebook: hash mismatch
        s_stale = Source(
            notebook_id=uuid.UUID(nb_stale_id),
            user_id=user_a.id,
            type="document",
            title="notes.md",
            origin="notes.md",
            status="ready",
            enabled=True,
            content_hash="new-hash",
        )
        db.add(s_stale)
        db.flush()
        db.add(
            Artifact(
                notebook_id=uuid.UUID(nb_stale_id),
                user_id=user_a.id,
                kind="overview",
                status="ready",
                content={"markdown": "Old overview summary", "sources_hash": "old-hash"},
            )
        )

        # User B creates another notebook to confirm complete stats isolation
        nb_b = Notebook(user_id=user_b.id, title="User B Isolated")
        db.add(nb_b)
        db.flush()
        db.add(
            Source(
                notebook_id=nb_b.id,
                user_id=user_b.id,
                type="repo",
                title="b/private",
                origin="https://github.com/b/private",
                status="failed",
                enabled=True,
            )
        )
        db.commit()

    resp = c.get("/api/v1/notebooks")
    assert resp.status_code == 200
    by_id = {row["id"]: row for row in resp.json()}
    assert set(by_id.keys()) == {nb_empty_id, nb_rich_id, nb_stale_id}

    empty_stats = by_id[nb_empty_id]["stats"]
    assert empty_stats["source_count"] == 0
    assert empty_stats["overview_status"] == "none"
    assert empty_stats["overview_snippet"] is None
    assert empty_stats["mindmap_preview"] is None

    rich_stats = by_id[nb_rich_id]["stats"]
    assert rich_stats["source_count"] == 2
    assert rich_stats["repo_count"] == 1
    assert rich_stats["document_count"] == 1
    assert rich_stats["doc_formats"] == {"pdf": 1}
    assert rich_stats["chunk_count"] == 2
    assert rich_stats["active_jobs"] == 1
    assert rich_stats["failed_sources"] == 1
    assert rich_stats["overview_status"] == "ready"
    assert "<script>" not in rich_stats["overview_snippet"]
    assert "**" not in rich_stats["overview_snippet"]
    assert len(rich_stats["overview_snippet"]) <= 140
    assert rich_stats["last_activity_at"].startswith("2026-12-31")
    preview = rich_stats["mindmap_preview"]
    assert isinstance(preview, list) and len(preview) <= 12
    assert all(node["id"] != "d3_deep" for node in preview)
    assert preview[0]["label"] == "System"

    stale_stats = by_id[nb_stale_id]["stats"]
    assert stale_stats["overview_status"] == "stale"
    assert stale_stats["overview_snippet"] == "Old overview summary"


def test_list_notebooks_constant_query_count_no_n_plus_1(v1_env):
    c = v1_env["client"]
    user_a = v1_env["user_a"]
    SessionLocal = v1_env["SessionLocal"]

    v1_env["set_user"](user_a)
    nb1 = c.post("/api/v1/notebooks", json={"title": "NB 1"}).json()["id"]
    with SessionLocal() as db:
        s1 = Source(
            notebook_id=uuid.UUID(nb1),
            user_id=user_a.id,
            type="repo",
            title="r1",
            origin="https://github.com/a/r1",
            status="ready",
            enabled=True,
        )
        db.add(s1)
        db.commit()
        bind = db.get_bind()

    queries: list[str] = []

    def count_sql(_conn, _cursor, statement, _params, _context, _executemany):
        queries.append(statement)

    event.listen(bind, "before_cursor_execute", count_sql)
    try:
        queries.clear()
        assert c.get("/api/v1/notebooks").status_code == 200
        q_count_one = len(queries)

        # Create 7 more notebooks with sources
        for i in range(2, 9):
            nb_i = c.post("/api/v1/notebooks", json={"title": f"NB {i}"}).json()["id"]
            with SessionLocal() as db:
                db.add(
                    Source(
                        notebook_id=uuid.UUID(nb_i),
                        user_id=user_a.id,
                        type="repo",
                        title=f"r{i}",
                        origin=f"https://github.com/a/r{i}",
                        status="ready",
                        enabled=True,
                    )
                )
                db.commit()

        queries.clear()
        res_many = c.get("/api/v1/notebooks")
        assert res_many.status_code == 200
        assert len(res_many.json()) == 8
        q_count_eight = len(queries)
    finally:
        event.remove(bind, "before_cursor_execute", count_sql)

    assert q_count_one == q_count_eight
    assert q_count_eight <= 8


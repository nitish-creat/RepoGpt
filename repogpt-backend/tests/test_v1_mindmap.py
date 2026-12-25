import json
import uuid

from fastapi.testclient import TestClient
import pytest
from sqlalchemy import create_engine, event
from sqlalchemy.orm import sessionmaker

from app.auth import CurrentUser, get_current_user
from app.core.config import settings
from app.db.models import Base, ChunkRecord, Source
from app.db.repositories import create_source, increment_daily_usage
from app.db.session import get_db, get_session_factory
from app.main import app
from app.services import artifacts as artifacts_svc
from app.services.llm import LLMRateLimitError
from app.services.mindmap import (
    MAX_DEPTH,
    MAX_NODES,
    extract_json_object,
    gather_mindmap_context,
    validate_and_normalize_mindmap,
)


def _vec(val: float = 0.2) -> list[float]:
    return [val] + [0.0] * 767


@pytest.fixture()
def mm_env(tmp_path):
    db_file = tmp_path / "mindmap_test.db"
    engine = create_engine(
        f"sqlite:///{db_file.as_posix()}",
        connect_args={"check_same_thread": False, "timeout": 15},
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

    app.dependency_overrides[get_db] = lambda: (yield from _session_gen(TestingSessionLocal))
    app.dependency_overrides[get_current_user] = lambda: active["user"]
    app.dependency_overrides[get_session_factory] = lambda: TestingSessionLocal

    with TestClient(app) as c:
        yield {
            "client": c,
            "SessionLocal": TestingSessionLocal,
            "user_a": user_a,
            "user_b": user_b,
            "set_user": lambda u: active.__setitem__("user", u),
        }

    artifacts_svc.reset_artifact_runtime()
    app.dependency_overrides.clear()
    Base.metadata.drop_all(bind=engine)
    engine.dispose()


def _session_gen(SessionLocal):
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def _seed_source(
    SessionLocal,
    user_id: uuid.UUID,
    notebook_id: uuid.UUID,
    *,
    source_type: str = "document",
    title: str = "architecture.pdf",
    num_chunks: int = 3,
    content_hash: str = "h1",
) -> Source:
    with SessionLocal() as db:
        src = create_source(
            db,
            user_id,
            notebook_id,
            source_type=source_type,
            title=title,
            origin=title if source_type == "document" else f"https://github.com/org/{title}",
        )
        src.status = "ready"
        src.progress = 100
        src.enabled = True
        src.content_hash = content_hash
        for i in range(num_chunks):
            db.add(
                ChunkRecord(
                    source_id=src.id,
                    notebook_id=notebook_id,
                    user_id=user_id,
                    file_path=f"{title}" if source_type == "document" else f"src/mod_{i}.py",
                    start_line=i + 1,
                    end_line=i + 1,
                    kind="document_page" if source_type == "document" else "code",
                    is_doc=(source_type == "document"),
                    name=f"chunk_{i}",
                    text=f"Section {i} details about component {i} and its role.",
                    embedding=_vec(0.1 + 0.01 * i),
                )
            )
        db.commit()
        db.refresh(src)
        return src


def test_extract_json_object_and_fenced_json():
    fenced = 'Sure! Here is your map:\n```json\n{"title":"Doc","nodes":[{"id":"r","label":"Root","parent":null}]}\n```\nEnjoy!'
    obj = extract_json_object(fenced)
    assert obj["title"] == "Doc"
    assert len(obj["nodes"]) == 1

    with pytest.raises(ValueError):
        extract_json_object("no json at all")


def test_validate_and_normalize_handles_duplicates_orphans_cycles_caps_and_unknown_source():
    valid_src = str(uuid.uuid4())
    raw = {
        "title": "System Map",
        "nodes": [
            {"id": "root", "label": "One Two Three Four Five Six Seven Eight", "parent": None, "summary": "S" * 200, "source_id": valid_src},
            {"id": "root", "label": "Duplicate root ignored", "parent": None},
            {"id": "orphan", "label": "Orphan node", "parent": "missing_parent", "source_id": "fake-source"},
            {"id": "extra_root", "label": "Second root", "parent": None},
            {"id": "cyc_a", "label": "Cycle A", "parent": "cyc_b"},
            {"id": "cyc_b", "label": "Cycle B", "parent": "cyc_a"},
            # Deep chain > MAX_DEPTH (depth 0..6)
            {"id": "d1", "label": "D1", "parent": "root"},
            {"id": "d2", "label": "D2", "parent": "d1"},
            {"id": "d3", "label": "D3", "parent": "d2"},
            {"id": "d4", "label": "D4", "parent": "d3"},
            {"id": "d5", "label": "D5 too deep", "parent": "d4"},
            {"id": "d6", "label": "D6 too deep", "parent": "d5"},
        ] + [
            {"id": f"leaf_{i}", "label": f"Leaf {i}", "parent": "root"}
            for i in range(60)
        ],
    }

    res = validate_and_normalize_mindmap(raw, valid_source_ids={valid_src})
    nodes = res["nodes"]
    ids = [n["id"] for n in nodes]

    assert len(ids) == len(set(ids))
    assert len(nodes) <= MAX_NODES
    assert res["max_depth"] <= MAX_DEPTH
    assert sum(1 for n in nodes if n["parent"] is None) == 1
    assert "cyc_a" not in ids and "cyc_b" not in ids
    assert "d5" not in ids and "d6" not in ids
    assert "orphan" in ids and next(n for n in nodes if n["id"] == "orphan")["parent"] == "root"
    assert next(n for n in nodes if n["id"] == "orphan")["source_id"] is None
    assert next(n for n in nodes if n["id"] == "root")["source_id"] == valid_src
    assert len(next(n for n in nodes if n["id"] == "root")["label"].split()) <= 6
    assert len(next(n for n in nodes if n["id"] == "root")["summary"]) <= 140


def test_mindmap_endpoint_lifecycle_repair_retry_stale_isolation_and_quota(mm_env, monkeypatch):
    c = mm_env["client"]
    SessionLocal = mm_env["SessionLocal"]
    user_a = mm_env["user_a"]
    user_b = mm_env["user_b"]

    nb_id = c.post("/api/v1/notebooks", json={"title": "MM NB"}).json()["id"]
    # No ready sources -> 409
    assert c.post(f"/api/v1/notebooks/{nb_id}/artifacts/mindmap").status_code == 409

    src1 = _seed_source(SessionLocal, user_a.id, uuid.UUID(nb_id), title="Spec.pdf", num_chunks=12)

    # Context sampling caps fairly
    with SessionLocal() as db:
        ctx = gather_mindmap_context(
            db, user_id=user_a.id, notebook_id=uuid.UUID(nb_id), active_sources=[src1], max_total_chars=2400
        )
        assert f"id={src1.id}" in ctx
        assert len(ctx) <= 2500

    # Invalid first output (no root) -> repaired cleanly on retry 2
    responses = [
        json.dumps({"title": "Bad", "nodes": [{"id": "n1", "label": "No root", "parent": "n1"}]}),
        "```json\n"
        + json.dumps(
            {
                "title": "Spec Map",
                "nodes": [
                    {"id": "root", "label": "Spec Overview", "parent": None, "summary": "Top level.", "source_id": str(src1.id)},
                    {"id": "a", "label": "Goals", "parent": "root", "summary": "Core goals.", "source_id": str(src1.id)},
                    {"id": "b", "label": "Bad Src", "parent": "root", "source_id": "unknown-id"},
                ],
            }
        )
        + "\n```",
    ]
    monkeypatch.setattr(artifacts_svc.service.llm, "generate", lambda **kw: responses.pop(0))

    r_post = c.post(f"/api/v1/notebooks/{nb_id}/artifacts/mindmap")
    assert r_post.status_code == 202
    artifacts_svc.wait_for_notebook_artifacts(uuid.UUID(nb_id))

    r_ready = c.get(f"/api/v1/notebooks/{nb_id}/artifacts/mindmap").json()
    assert r_ready["status"] == "ready"
    assert r_ready["stale"] is False
    assert r_ready["content"]["title"] == "Spec Map"
    assert r_ready["content"]["repaired"] is True
    assert next(n for n in r_ready["content"]["nodes"] if n["id"] == "b")["source_id"] is None

    # Toggle source off -> stale=True
    c.patch(f"/api/v1/sources/{src1.id}", json={"enabled": False})
    assert c.get(f"/api/v1/notebooks/{nb_id}/artifacts/mindmap").json()["stale"] is True
    c.patch(f"/api/v1/sources/{src1.id}", json={"enabled": True})

    # Double invalid output -> failed with friendly message (no stack trace)
    monkeypatch.setattr(artifacts_svc.service.llm, "generate", lambda **kw: "not json at all")
    c.post(f"/api/v1/notebooks/{nb_id}/artifacts/mindmap")
    artifacts_svc.wait_for_notebook_artifacts(uuid.UUID(nb_id))
    r_fail = c.get(f"/api/v1/notebooks/{nb_id}/artifacts/mindmap").json()
    assert r_fail["status"] == "failed"
    assert "Traceback" not in r_fail["error"]
    assert "mind map" in r_fail["error"].lower()

    # LLM rate limit error mapped cleanly
    def raise_rl(**kw):
        raise LLMRateLimitError("429")

    monkeypatch.setattr(artifacts_svc.service.llm, "generate", raise_rl)
    c.post(f"/api/v1/notebooks/{nb_id}/artifacts/mindmap")
    artifacts_svc.wait_for_notebook_artifacts(uuid.UUID(nb_id))
    assert "rate limit" in c.get(f"/api/v1/notebooks/{nb_id}/artifacts/mindmap").json()["error"].lower()

    # Daily quota -> 429
    monkeypatch.setattr(settings, "daily_artifact_limit", 4)
    with SessionLocal() as db:
        increment_daily_usage(db, user_a.id, queries_delta=0, artifacts_delta=4)
    assert c.post(f"/api/v1/notebooks/{nb_id}/artifacts/mindmap").status_code == 429

    # Cross-user isolation -> 404
    mm_env["set_user"](user_b)
    assert c.get(f"/api/v1/notebooks/{nb_id}/artifacts/mindmap").status_code == 404
    assert c.post(f"/api/v1/notebooks/{nb_id}/artifacts/mindmap").status_code == 404


def test_mindmap_unauthenticated_401(client):
    fake_id = str(uuid.uuid4())
    assert client.get(f"/api/v1/notebooks/{fake_id}/artifacts/mindmap").status_code == 401
    assert client.post(f"/api/v1/notebooks/{fake_id}/artifacts/mindmap").status_code == 401

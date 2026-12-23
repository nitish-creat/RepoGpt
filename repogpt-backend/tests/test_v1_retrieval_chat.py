import logging
import math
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
from app.db.models import Base, ChunkRecord, Message, Notebook, Source, Usage
from app.db.session import get_db
from app.main import app
from app.services.embeddings import embed_text
from app.services.llm import LLMConfigError, LLMRateLimitError, LLMUnavailableError
from app.services.retrieval import EmbeddingMismatchError, search


@pytest.fixture()
def v1_chat_env():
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

    app.dependency_overrides[get_db] = override_get_db
    app.dependency_overrides[get_current_user] = lambda: active["user"]

    with TestClient(app) as c:
        nb_a = uuid.UUID(c.post("/api/v1/notebooks", json={"title": "Chat NB"}).json()["id"])
        nb_other = uuid.UUID(c.post("/api/v1/notebooks", json={"title": "Other NB"}).json()["id"])
        yield {
            "client": c,
            "SessionLocal": TestingSessionLocal,
            "user_a": user_a,
            "user_b": user_b,
            "nb_a": nb_a,
            "nb_other": nb_other,
            "set_user": lambda u: active.__setitem__("user", u),
        }

    app.dependency_overrides.clear()
    Base.metadata.drop_all(bind=engine)
    engine.dispose()


def _seed_source_with_chunks(
    db,
    *,
    user_id: uuid.UUID,
    notebook_id: uuid.UUID,
    title: str,
    chunks_spec: list[dict],
    source_type: str = "repo",
    status: str = "ready",
    enabled: bool = True,
    embedding_model: str = "all-mpnet-base-v2",
) -> Source:
    src = Source(
        notebook_id=notebook_id,
        user_id=user_id,
        type=source_type,
        title=title,
        origin=f"https://github.com/{title}",
        status=status,
        enabled=enabled,
        embedding_model=embedding_model,
    )
    db.add(src)
    db.flush()

    for spec in chunks_spec:
        text = spec["text"]
        vec = spec.get("embedding") or embed_text(f"{spec['file_path']}\n{spec['name']}\n\n{text}")
        db.add(
            ChunkRecord(
                source_id=src.id,
                notebook_id=notebook_id,
                user_id=user_id,
                file_path=spec["file_path"],
                start_line=spec["start_line"],
                end_line=spec["end_line"],
                kind=spec.get("kind", "function"),
                is_doc=spec.get("is_doc", False),
                name=spec["name"],
                text=text,
                chunk_metadata={
                    "is_doc": spec.get("is_doc", False),
                    "is_manifest": spec.get("is_manifest", False),
                },
                embedding=vec,
            )
        )
    db.commit()
    db.refresh(src)
    return src


def test_retrieval_filters_disabled_pending_other_notebook_and_other_user(v1_chat_env):
    SessionLocal = v1_chat_env["SessionLocal"]
    user_a = v1_chat_env["user_a"].id
    user_b = v1_chat_env["user_b"].id
    nb_a = v1_chat_env["nb_a"]
    nb_other = v1_chat_env["nb_other"]

    with SessionLocal() as db:
        # Target ready & enabled source in nb_a
        s_ready = _seed_source_with_chunks(
            db,
            user_id=user_a,
            notebook_id=nb_a,
            title="org/ready",
            chunks_spec=[
                {
                    "file_path": "auth.py",
                    "start_line": 1,
                    "end_line": 10,
                    "name": "login",
                    "text": "def login(token): return verify_jwt(token)",
                }
            ],
        )
        # Disabled source in same notebook
        _seed_source_with_chunks(
            db,
            user_id=user_a,
            notebook_id=nb_a,
            title="org/disabled",
            enabled=False,
            chunks_spec=[
                {
                    "file_path": "disabled.py",
                    "start_line": 1,
                    "end_line": 5,
                    "name": "login",
                    "text": "def login(token): DISABLED SECRET",
                }
            ],
        )
        # Pending source in same notebook
        _seed_source_with_chunks(
            db,
            user_id=user_a,
            notebook_id=nb_a,
            title="org/pending",
            status="pending",
            chunks_spec=[
                {
                    "file_path": "pending.py",
                    "start_line": 1,
                    "end_line": 5,
                    "name": "login",
                    "text": "def login(token): PENDING SECRET",
                }
            ],
        )
        # Ready source in user_a's OTHER notebook
        _seed_source_with_chunks(
            db,
            user_id=user_a,
            notebook_id=nb_other,
            title="org/other-nb",
            chunks_spec=[
                {
                    "file_path": "other_nb.py",
                    "start_line": 1,
                    "end_line": 5,
                    "name": "login",
                    "text": "def login(token): OTHER NOTEBOOK SECRET",
                }
            ],
        )
        # Ready source belonging to user_b
        _seed_source_with_chunks(
            db,
            user_id=user_b,
            notebook_id=nb_a,
            title="org/user-b",
            chunks_spec=[
                {
                    "file_path": "user_b.py",
                    "start_line": 1,
                    "end_line": 5,
                    "name": "login",
                    "text": "def login(token): USER B SECRET",
                }
            ],
        )

        results = search(db, user_a, nb_a, "how does login verify_jwt work", top_k=8)
        assert len(results) == 1
        assert results[0]["metadata"]["source_id"] == str(s_ready.id)
        assert results[0]["metadata"]["file_path"] == "auth.py"


def test_retrieval_per_source_cap_number_boost_and_overview_bypass(v1_chat_env):
    SessionLocal = v1_chat_env["SessionLocal"]
    user_a = v1_chat_env["user_a"].id
    nb_a = v1_chat_env["nb_a"]

    with SessionLocal() as db:
        s1_chunks = [
            {
                "file_path": f"src1/mod_{i}.py",
                "start_line": 1,
                "end_line": 10,
                "name": f"fn_{i}",
                "text": "def handle_query(): alpha beta gamma token parser",
            }
            for i in range(6)
        ] + [
            {
                "file_path": "__repo_file_manifest__",
                "start_line": 1,
                "end_line": 2,
                "kind": "file_manifest",
                "is_doc": True,
                "is_manifest": True,
                "name": "Repository File Manifest",
                "text": "Full file listing:\nsrc1/mod_0.py",
            }
        ]
        s2_chunks = [
            {
                "file_path": f"src2/1475_solution_{i}.cpp",
                "start_line": 1,
                "end_line": 8,
                "name": "solve",
                "text": "int finalPrices() { return 0; }",
            }
            for i in range(4)
        ] + [
            {
                "file_path": "README.md",
                "start_line": 1,
                "end_line": 5,
                "kind": "raw_block",
                "is_doc": True,
                "name": "README",
                "text": "Project overview and documentation.",
            }
        ]

        s1 = _seed_source_with_chunks(db, user_id=user_a, notebook_id=nb_a, title="org/one", chunks_spec=s1_chunks)
        s2 = _seed_source_with_chunks(db, user_id=user_a, notebook_id=nb_a, title="org/two", chunks_spec=s2_chunks)

        # Per-source cap: with 2 sources enabled and top_k=5 -> max 3 (60%) from s1
        res = search(db, user_a, nb_a, "alpha beta gamma token parser", top_k=5)
        assert len(res) == 5
        s1_count = sum(1 for r in res if r["metadata"]["source_id"] == str(s1.id))
        assert s1_count <= math.floor(5 * 0.6)

        # Number boost pushes 1475_solution file to top
        num_res = search(db, user_a, nb_a, "give me code for 1475", top_k=5)
        assert any("1475" in r["metadata"]["file_path"] for r in num_res[:2])

        # Overview bypass prioritizes manifest + docs without top-k cutoff
        ov_res = search(db, user_a, nb_a, "tell me about this project", top_k=5)
        assert any(r["metadata"].get("is_manifest") for r in ov_res)
        assert any(r["metadata"]["file_path"] == "README.md" for r in ov_res)
        assert any(r["metadata"]["source_id"] == str(s2.id) for r in ov_res)


def test_retrieval_guards_embedding_model_and_dimension(v1_chat_env):
    SessionLocal = v1_chat_env["SessionLocal"]
    user_a = v1_chat_env["user_a"].id
    nb_a = v1_chat_env["nb_a"]

    with SessionLocal() as db:
        _seed_source_with_chunks(
            db,
            user_id=user_a,
            notebook_id=nb_a,
            title="org/wrong-model",
            embedding_model="different-model",
            chunks_spec=[
                {
                    "file_path": "a.py",
                    "start_line": 1,
                    "end_line": 2,
                    "name": "a",
                    "text": "def a(): pass",
                }
            ],
        )
        with pytest.raises(EmbeddingMismatchError, match="embedding model"):
            search(db, user_a, nb_a, "def a")

    # Wrong dimension stored in chunk -> EmbeddingMismatchError
    nb_dim = uuid.UUID(v1_chat_env["client"].post("/api/v1/notebooks", json={"title": "Dim NB"}).json()["id"])
    with SessionLocal() as db:
        _seed_source_with_chunks(
            db,
            user_id=user_a,
            notebook_id=nb_dim,
            title="org/wrong-dim",
            chunks_spec=[
                {
                    "file_path": "b.py",
                    "start_line": 1,
                    "end_line": 2,
                    "name": "b",
                    "text": "def b(): pass",
                    "embedding": [0.1, 0.2, 0.3],
                }
            ],
        )
        with pytest.raises(EmbeddingMismatchError, match="dimension"):
            search(db, user_a, nb_dim, "def b")

    # When both a matching and mismatched source are enabled, mismatched is skipped cleanly
    nb_mixed = uuid.UUID(v1_chat_env["client"].post("/api/v1/notebooks", json={"title": "Mixed NB"}).json()["id"])
    with SessionLocal() as db:
        s_match = _seed_source_with_chunks(
            db,
            user_id=user_a,
            notebook_id=nb_mixed,
            title="org/match-model",
            embedding_model="all-mpnet-base-v2",
            chunks_spec=[
                {
                    "file_path": "good.py",
                    "start_line": 1,
                    "end_line": 2,
                    "name": "good_fn",
                    "text": "def good_fn(): return 'alpha'",
                }
            ],
        )
        _seed_source_with_chunks(
            db,
            user_id=user_a,
            notebook_id=nb_mixed,
            title="org/old-model",
            embedding_model="gemini-embedding-001",
            chunks_spec=[
                {
                    "file_path": "bad.py",
                    "start_line": 1,
                    "end_line": 2,
                    "name": "good_fn",
                    "text": "def good_fn(): return 'alpha'",
                }
            ],
        )
        hits = search(db, user_a, nb_mixed, "good_fn alpha", top_k=5)
        assert len(hits) == 1
        assert hits[0]["metadata"]["source_id"] == str(s_match.id)


def test_chat_endpoint_happy_path_citations_and_persistence(v1_chat_env):
    c = v1_chat_env["client"]
    SessionLocal = v1_chat_env["SessionLocal"]
    user_a = v1_chat_env["user_a"].id
    nb_a = v1_chat_env["nb_a"]

    # Before adding any ready+enabled source -> 409
    r_empty = c.post(f"/api/v1/notebooks/{nb_a}/chat", json={"question": "How does auth work?"})
    assert r_empty.status_code == 409
    assert r_empty.json()["detail"] == "Add and enable a source first"

    with SessionLocal() as db:
        src = _seed_source_with_chunks(
            db,
            user_id=user_a,
            notebook_id=nb_a,
            title="psf/auth-demo",
            chunks_spec=[
                {
                    "file_path": "auth.py",
                    "start_line": 1,
                    "end_line": 12,
                    "name": "login",
                    "text": "def login(user):\n    return create_session(user)",
                }
            ],
        )

    with patch("app.services.query_pipeline.llm.generate") as mock_gen:
        mock_gen.return_value = "Login calls create_session [source: auth.py:1-2]."
        resp = c.post(
            f"/api/v1/notebooks/{nb_a}/chat",
            json={"question": "How does login work?", "history": [{"role": "user", "content": "hi"}]},
        )

    assert resp.status_code == 200
    data = resp.json()
    assert data["verification"]["verified"] is True
    assert len(data["citations"]) == 1
    cit = data["citations"][0]
    assert cit["source_id"] == str(src.id)
    assert cit["file_path"] == "auth.py"
    assert cit["start_line"] == 1
    assert cit["end_line"] == 2
    assert cit["verified"] is True

    # Context sent to LLM included Source title header for multi-source disambiguation
    _, kwargs = mock_gen.call_args
    assert "Source: psf/auth-demo" in kwargs["user"]

    # Messages and usage incremented
    msgs = c.get(f"/api/v1/notebooks/{nb_a}/messages").json()
    assert len(msgs) == 2
    assert msgs[0]["role"] == "user"
    assert msgs[1]["role"] == "assistant"
    assert msgs[1]["citations"][0]["verified"] is True

    with SessionLocal() as db:
        usage_row = db.query(Usage).filter(Usage.user_id == user_a).one()
        assert usage_row.queries == 1

    # Cross-user chat isolation -> 404
    v1_chat_env["set_user"](v1_chat_env["user_b"])
    assert c.post(f"/api/v1/notebooks/{nb_a}/chat", json={"question": "leak?"}).status_code == 404


def test_chat_history_truncates_long_turns_trims_budget_and_validates_question(v1_chat_env):
    from app.api.v1.schemas import (
        MAX_HISTORY_TOTAL_CHARS,
        MAX_HISTORY_TURN_CHARS,
        ChatQueryRequest,
    )

    c = v1_chat_env["client"]
    SessionLocal = v1_chat_env["SessionLocal"]
    user_a = v1_chat_env["user_a"].id
    nb_a = v1_chat_env["nb_a"]

    with SessionLocal() as db:
        _seed_source_with_chunks(
            db,
            user_id=user_a,
            notebook_id=nb_a,
            title="org/repo",
            chunks_spec=[
                {
                    "file_path": "main.py",
                    "start_line": 1,
                    "end_line": 5,
                    "name": "main",
                    "text": "def main(): print('ok')",
                }
            ],
        )

    # 1. 10k-character assistant history turn is accepted and truncated to 4000 chars (no 422)
    long_answer = "A" * 10000
    parsed = ChatQueryRequest(
        question="follow up?",
        history=[{"role": "assistant", "content": long_answer, "text": "B" * 6000}],
    )
    assert len(parsed.history) == 1
    assert len(parsed.history[0].content) == MAX_HISTORY_TURN_CHARS
    assert len(parsed.history[0].text) == MAX_HISTORY_TURN_CHARS

    with patch("app.services.query_pipeline.llm.generate", return_value="Follow-up ok [source: main.py:1-2]."):
        resp = c.post(
            f"/api/v1/notebooks/{nb_a}/chat",
            json={
                "question": "follow up?",
                "history": [{"role": "assistant", "content": long_answer}],
            },
        )
    assert resp.status_code == 200

    # 2. Total history character budget trims oldest turns first
    budget_history = [
        {"role": "user" if i % 2 == 0 else "assistant", "content": f"{i}" * 3500}
        for i in range(5)
    ]
    budget_req = ChatQueryRequest(question="latest?", history=budget_history)
    # 5 * 3500 = 17500 > 12000 -> oldest 2 trimmed, newest 3 kept (10500 <= 12000)
    assert len(budget_req.history) == 3
    assert [t.content[0] for t in budget_req.history] == ["2", "3", "4"]
    assert sum(len(t.content or "") + len(t.text or "") for t in budget_req.history) <= MAX_HISTORY_TOTAL_CHARS

    # 3. Question > 4000 chars still returns 422 with a friendly message
    too_long_q = c.post(
        f"/api/v1/notebooks/{nb_a}/chat",
        json={"question": "q" * 4001},
    )
    assert too_long_q.status_code == 422
    detail_msg = too_long_q.json()["detail"][0]["msg"]
    assert "Question is too long" in detail_msg
    assert "4000" in detail_msg


def test_chat_quota_and_llm_error_mapping(v1_chat_env, monkeypatch):
    c = v1_chat_env["client"]
    SessionLocal = v1_chat_env["SessionLocal"]
    user_a = v1_chat_env["user_a"].id
    nb_a = v1_chat_env["nb_a"]

    with SessionLocal() as db:
        _seed_source_with_chunks(
            db,
            user_id=user_a,
            notebook_id=nb_a,
            title="org/repo",
            chunks_spec=[
                {
                    "file_path": "main.py",
                    "start_line": 1,
                    "end_line": 5,
                    "name": "main",
                    "text": "def main(): print('ok')",
                }
            ],
        )

    # Error mapping: 429, 503 config, 503 unavailable
    with patch("app.services.query_pipeline.llm.generate", side_effect=LLMRateLimitError("429 quota")):
        assert c.post(f"/api/v1/notebooks/{nb_a}/chat", json={"question": "main?"}).status_code == 429
    with patch("app.services.query_pipeline.llm.generate", side_effect=LLMConfigError("bad key")):
        assert c.post(f"/api/v1/notebooks/{nb_a}/chat", json={"question": "main?"}).status_code == 503
    with patch("app.services.query_pipeline.llm.generate", side_effect=LLMUnavailableError("timeout")):
        assert c.post(f"/api/v1/notebooks/{nb_a}/chat", json={"question": "main?"}).status_code == 503

    # Daily quota enforcement -> 429
    monkeypatch.setattr(settings, "daily_query_limit", 1)
    with patch("app.services.query_pipeline.llm.generate", return_value="Answer [source: main.py:1-2]"):
        assert c.post(f"/api/v1/notebooks/{nb_a}/chat", json={"question": "first"}).status_code == 200
        blocked = c.post(f"/api/v1/notebooks/{nb_a}/chat", json={"question": "second"})
        assert blocked.status_code == 429


@pytest.mark.skipif(
    os.getenv("RUN_DB_INTEGRATION") != "1",
    reason="Optional Postgres pgvector SQL integration test (set RUN_DB_INTEGRATION=1)",
)
def test_pgvector_sql_integration():
    from app.core.config import Settings
    from app.db.session import _ensure_engine
    from sqlalchemy.orm import sessionmaker

    live = Settings()
    monkeypatch_db_url = live.database_url
    assert monkeypatch_db_url
    settings.database_url = monkeypatch_db_url
    engine = _ensure_engine()
    assert engine is not None
    Session = sessionmaker(bind=engine, autocommit=False, autoflush=False, expire_on_commit=False)

    uid = uuid.uuid4()
    with Session() as db:
        nb = Notebook(user_id=uid, title="PGVector Integration NB")
        db.add(nb)
        db.flush()
        vec = [0.01] * 768
        src = Source(
            notebook_id=nb.id,
            user_id=uid,
            type="repo",
            title="test/pgvec",
            origin="https://github.com/test/pgvec",
            status="ready",
            enabled=True,
            embedding_model=settings.embedding_model,
        )
        db.add(src)
        db.flush()
        db.add(
            ChunkRecord(
                source_id=src.id,
                notebook_id=nb.id,
                user_id=uid,
                file_path="app.py",
                start_line=1,
                end_line=5,
                kind="function",
                is_doc=False,
                name="hello",
                text="def hello(): return 'pgvector'",
                chunk_metadata={"is_doc": False},
                embedding=vec,
            )
        )
        db.commit()

        with patch("app.services.retrieval.embed_text", return_value=vec):
            hits = search(db, uid, nb.id, "hello pgvector", top_k=3)
        assert len(hits) == 1
        assert hits[0]["metadata"]["file_path"] == "app.py"

        db.delete(nb)
        db.commit()

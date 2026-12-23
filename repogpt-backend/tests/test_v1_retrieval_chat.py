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


def test_multisource_source_routing_overview_guard_and_min_per_source(v1_chat_env):
    from types import SimpleNamespace
    from app.services.retrieval import (
        _match_mentioned_source,
        _wants_overview,
        search_with_metadata,
    )

    c = v1_chat_env["client"]
    SessionLocal = v1_chat_env["SessionLocal"]
    user_a = v1_chat_env["user_a"].id
    user_b = v1_chat_env["user_b"].id
    nb_a = v1_chat_env["nb_a"]

    # --- A. Fuzzy match unit cases ---
    s_repo = SimpleNamespace(id=uuid.uuid4(), type="repo", title="nitish-creat/RepoGpt")
    s_algo = SimpleNamespace(id=uuid.uuid4(), type="repo", title="MAZHARMIK/Interview_DS_Algo")
    s_inv = SimpleNamespace(id=uuid.uuid4(), type="document", title="itemInvoiceDownload.pdf")
    s_other_doc = SimpleNamespace(id=uuid.uuid4(), type="document", title="architecture_spec.pdf")
    s_generic_doc = SimpleNamespace(id=uuid.uuid4(), type="document", title="scan_001.pdf")

    assert _match_mentioned_source(
        "tell me about the document iteminvoice, how much the total is?",
        [s_repo, s_algo, s_inv],
    ) == (s_inv, "high")
    assert _match_mentioned_source("check item invoice total", [s_repo, s_inv]) == (s_inv, "high")
    assert _match_mentioned_source("what is in iteminvioce?", [s_repo, s_inv]) == (s_inv, "high")
    assert _match_mentioned_source("summarize the pdf", [s_repo, s_inv]) == (s_inv, "high")
    # Generic "invoice" when only 1 doc exists (not in filename) -> medium boost
    assert _match_mentioned_source("how much is the invoice total?", [s_repo, s_generic_doc]) == (
        s_generic_doc,
        "medium",
    )
    # Ambiguous "the pdf" with 2 docs -> None
    assert _match_mentioned_source("summarize the pdf", [s_repo, s_inv, s_other_doc]) == (None, None)
    # Specific doc name disambiguates even with 2 docs
    assert _match_mentioned_source("what is in iteminvoice?", [s_repo, s_inv, s_other_doc]) == (
        s_inv,
        "high",
    )
    assert _match_mentioned_source("tell me about repogpt", [s_repo, s_algo, s_inv]) == (s_repo, "high")

    # --- B. Narrow overview guard ---
    assert _wants_overview("overview of this notebook") is True
    assert _wants_overview("what does this notebook contain") is True
    assert _wants_overview("tell me about this repo") is True
    assert _wants_overview("tell me about the document iteminvoice, how much the total is?", target_source=s_inv) is False
    assert _wants_overview("tell me about auth middleware") is False
    assert _wants_overview("where is the total amount?") is False
    assert _wants_overview("which files handle login?") is False

    # --- C. Full invoice scenario: 3 big repos + 1 small PDF + disabled/other-user guards ---
    uniform_repo_vec = [1.0] + [0.0] * 767
    orthogonal_doc_vec = [0.0, 1.0] + [0.0] * 766

    with SessionLocal() as db:
        for i in range(3):
            repo_chunks = [
                {
                    "file_path": "__repo_file_manifest__",
                    "start_line": 1,
                    "end_line": 2,
                    "kind": "file_manifest",
                    "is_doc": True,
                    "is_manifest": True,
                    "name": f"Manifest {i}",
                    "text": f"Repository {i} manifest files list.",
                    "embedding": uniform_repo_vec,
                },
                {
                    "file_path": "README.md",
                    "start_line": 1,
                    "end_line": 3,
                    "kind": "raw_block",
                    "is_doc": True,
                    "name": "README",
                    "text": f"Repo {i} README overview text.",
                    "embedding": uniform_repo_vec,
                },
            ] + [
                {
                    "file_path": f"src/file_{j}.py",
                    "start_line": 1,
                    "end_line": 5,
                    "name": f"fn_{j}",
                    "text": f"def fn_{j}(): return {j}",
                    "embedding": uniform_repo_vec,
                }
                for j in range(10)
            ]
            _seed_source_with_chunks(
                db,
                user_id=user_a,
                notebook_id=nb_a,
                title=f"org/big-repo-{i}",
                chunks_spec=repo_chunks,
            )

        pdf_src = _seed_source_with_chunks(
            db,
            user_id=user_a,
            notebook_id=nb_a,
            title="itemInvoiceDownload.pdf",
            source_type="document",
            chunks_spec=[
                {
                    "file_path": "itemInvoiceDownload.pdf",
                    "start_line": p,
                    "end_line": p,
                    "kind": "document_page",
                    "is_doc": True,
                    "name": f"Page {p}",
                    "text": f"Invoice page {p}: Total Amount Due is $118.00" if p == 1 else f"Invoice line item {p}",
                    "embedding": orthogonal_doc_vec,
                }
                for p in (1, 2, 3)
            ],
        )

        # Disabled source with matching name must NEVER be targeted
        _seed_source_with_chunks(
            db,
            user_id=user_a,
            notebook_id=nb_a,
            title="secretInvoice.pdf",
            source_type="document",
            enabled=False,
            chunks_spec=[
                {
                    "file_path": "secretInvoice.pdf",
                    "start_line": 1,
                    "end_line": 1,
                    "is_doc": True,
                    "name": "Page 1",
                    "text": "DISABLED SECRET INVOICE",
                    "embedding": orthogonal_doc_vec,
                }
            ],
        )

        # Other user's source with matching name must NEVER be returned or targeted
        _seed_source_with_chunks(
            db,
            user_id=user_b,
            notebook_id=nb_a,
            title="otherUserInvoice.pdf",
            source_type="document",
            chunks_spec=[
                {
                    "file_path": "otherUserInvoice.pdf",
                    "start_line": 1,
                    "end_line": 1,
                    "is_doc": True,
                    "name": "Page 1",
                    "text": "OTHER USER SECRET",
                    "embedding": orthogonal_doc_vec,
                }
            ],
        )

        with patch("app.services.retrieval.embed_text", return_value=uniform_repo_vec):
            # 1. Exact invoice query routes strictly to itemInvoiceDownload.pdf (NOT repo manifests!)
            inv_res = search_with_metadata(
                db,
                user_a,
                nb_a,
                "tell me about the document iteminvoice, how much the total is?",
                top_k=8,
            )
            assert inv_res["mode"] == "targeted"
            assert inv_res["targeted_source"]["title"] == "itemInvoiceDownload.pdf"
            assert inv_res["targeted_source"]["mode"] == "restricted"
            assert len(inv_res["matches"]) == 3
            assert all(m["metadata"]["source_id"] == str(pdf_src.id) for m in inv_res["matches"])
            assert all(m["metadata"]["file_path"] == "itemInvoiceDownload.pdf" for m in inv_res["matches"])

            # 2. Overview query still uses overview mode and includes the full small PDF + repo manifests
            ov_res = search_with_metadata(db, user_a, nb_a, "overview of this notebook", top_k=8)
            assert ov_res["mode"] == "overview"
            assert ov_res["targeted_source"] is None
            assert any(m["metadata"]["source_id"] == str(pdf_src.id) for m in ov_res["matches"])
            assert any(m["metadata"].get("is_manifest") for m in ov_res["matches"])

            # 3. Similarity floor for min_per_source:
            # 3a. Irrelevant PDF (cosine sim = 0.0 < MIN_SOURCE_SIMILARITY) does NOT take slots
            div_irrel = search_with_metadata(db, user_a, nb_a, "explain the logic across everything", top_k=8)
            assert div_irrel["mode"] == "vector"
            irrel_titles = {m["metadata"]["source_title"] for m in div_irrel["matches"]}
            assert "itemInvoiceDownload.pdf" not in irrel_titles

            # 3b. Relevant PDF (cosine sim = 0.40 >= 0.28) DOES reserve slot even when repos rank higher
            blended_query = [0.9165, 0.40] + [0.0] * 766
            with patch("app.services.retrieval.embed_text", return_value=blended_query):
                div_rel = search_with_metadata(db, user_a, nb_a, "explain the logic across everything", top_k=8)
            assert div_rel["mode"] == "vector"
            rel_titles = {m["metadata"]["source_title"] for m in div_rel["matches"]}
            assert "itemInvoiceDownload.pdf" in rel_titles

            # 4. Disabled source name is NOT targeted
            dis_res = search_with_metadata(db, user_a, nb_a, "tell me about secretInvoice", top_k=8)
            assert dis_res["targeted_source"] is None
            assert all("secretInvoice" not in m["metadata"]["source_title"] for m in dis_res["matches"])

            # 5. Other user's source name is NOT targeted or leaked
            oth_res = search_with_metadata(db, user_a, nb_a, "tell me about otherUserInvoice", top_k=8)
            assert oth_res["targeted_source"] is None
            assert all("otherUserInvoice" not in m["metadata"]["source_title"] for m in oth_res["matches"])

    # --- D. Chat API returns targeted_source metadata and prepends Sources catalog to LLM context ---
    with patch("app.services.retrieval.embed_text", return_value=uniform_repo_vec), \
         patch("app.services.query_pipeline.llm.generate") as mock_gen:
        mock_gen.return_value = "The total in itemInvoiceDownload.pdf is $118.00 [source: itemInvoiceDownload.pdf:1-1]."
        api_resp = c.post(
            f"/api/v1/notebooks/{nb_a}/chat",
            json={"question": "tell me about the document iteminvoice, how much the total is?"},
        )
    assert api_resp.status_code == 200
    body = api_resp.json()
    assert body["targeted_source"]["title"] == "itemInvoiceDownload.pdf"
    assert body["retrieval_mode"] == "targeted"
    assert body["verification"]["verified"] is True
    prompt_user = mock_gen.call_args.kwargs["user"]
    assert "Sources in this notebook:" in prompt_user
    assert "[document] itemInvoiceDownload.pdf" in prompt_user
    assert "(targeted)" in prompt_user
    assert "Sources in this notebook:" in mock_gen.call_args.kwargs["system"]


def test_retrieval_scales_with_15_sources_using_single_batched_missing_fetch(v1_chat_env):
    from app.services import retrieval

    SessionLocal = v1_chat_env["SessionLocal"]
    user_a = v1_chat_env["user_a"].id
    nb_15 = uuid.UUID(v1_chat_env["client"].post("/api/v1/notebooks", json={"title": "15 Sources NB"}).json()["id"])

    # Source 0 dominates cosine similarity; sources 1..14 are above MIN_SOURCE_SIMILARITY (sim=0.50)
    q_vec = [1.0] + [0.0] * 767
    dom_vec = [1.0] + [0.0] * 767
    rel_vec = [0.5, math.sqrt(1.0 - 0.25)] + [0.0] * 766

    with SessionLocal() as db:
        for i in range(15):
            chunks_spec = [
                {
                    "file_path": f"mod_{j}.py",
                    "start_line": 1,
                    "end_line": 5,
                    "name": f"fn_{j}",
                    "text": f"source {i} chunk {j}",
                    "embedding": dom_vec if i == 0 else rel_vec,
                }
                for j in range(30 if i == 0 else 2)
            ]
            _seed_source_with_chunks(
                db,
                user_id=user_a,
                notebook_id=nb_15,
                title=f"org/scale-repo-{i}",
                chunks_spec=chunks_spec,
            )

        with patch("app.services.retrieval.embed_text", return_value=q_vec), \
             patch("app.services.retrieval._fetch_missing_source_chunks", wraps=retrieval._fetch_missing_source_chunks) as spy_missing:
            res = retrieval.search_with_metadata(db, user_a, nb_15, "explain architecture", top_k=8)

        assert res["mode"] == "vector"
        assert len(res["matches"]) == 8
        # All 14 missing sources fetched in ONE batched call instead of 14 queries
        assert spy_missing.call_count == 1
        counts = {}
        for m in res["matches"]:
            sid = m["metadata"]["source_id"]
            counts[sid] = counts.get(sid, 0) + 1
        assert max(counts.values()) <= 4
        # Because MIN_SOURCE_SIMILARITY=0.28 is met by sources 1..14, multiple distinct sources appear
        assert len(counts) >= 5


def test_chat_uses_db_source_files_for_exists_tier_and_overview_trims_huge_manifest(v1_chat_env):
    from app.db.models import SourceFile
    from app.services.retrieval import search_with_metadata

    c = v1_chat_env["client"]
    SessionLocal = v1_chat_env["SessionLocal"]
    user_a = v1_chat_env["user_a"].id
    nb_ov = uuid.UUID(c.post("/api/v1/notebooks", json={"title": "Huge Manifest NB"}).json()["id"])

    huge_manifest_text = "\n".join(f"Topic{i % 20}/file_{i}.cpp" for i in range(1800))
    with SessionLocal() as db:
        src = _seed_source_with_chunks(
            db,
            user_id=user_a,
            notebook_id=nb_ov,
            title="org/huge-dsa",
            chunks_spec=[
                {
                    "file_path": "__repo_file_manifest__",
                    "start_line": 1,
                    "end_line": 1800,
                    "kind": "file_manifest",
                    "is_doc": True,
                    "is_manifest": True,
                    "name": "Manifest",
                    "text": huge_manifest_text,
                },
                {
                    "file_path": "README.md",
                    "start_line": 1,
                    "end_line": 20,
                    "kind": "raw_block",
                    "is_doc": True,
                    "name": "README",
                    "text": "DSA repository overview and topic guide.",
                },
                {
                    "file_path": "Arrays/TwoSum.cpp",
                    "start_line": 1,
                    "end_line": 25,
                    "kind": "raw_block",
                    "is_doc": False,
                    "name": "TwoSum",
                    "text": "vector<int> twoSum() { return {}; }",
                },
            ],
        )
        # Seed unretrieved real file in source_files
        db.add(
            SourceFile(
                source_id=src.id,
                user_id=user_a,
                path="Graph/BFS.cpp",
                language="cpp",
                size=100,
                content="\n".join(f"// line {i}" for i in range(1, 41)),
            )
        )
        db.commit()

        # Overview must NOT let the huge manifest crowd out README.md and top-level code
        ov = search_with_metadata(db, user_a, nb_ov, "overview of this repo", top_k=8)
        ov_paths = [m["metadata"]["file_path"] for m in ov["matches"]]
        assert "__repo_file_manifest__" in ov_paths
        assert "README.md" in ov_paths
        assert "Arrays/TwoSum.cpp" in ov_paths

    # Chat API classifies unretrieved real DB file with in-range lines as tier='exists'
    with patch(
        "app.services.query_pipeline.llm.generate",
        return_value="Also see [source: Graph/BFS.cpp:1-15].",
    ):
        resp = c.post(
            f"/api/v1/notebooks/{nb_ov}/chat",
            json={"question": "Show Arrays/TwoSum.cpp"},
        )
    assert resp.status_code == 200
    body = resp.json()
    assert body["verification"]["tier"] == "exists"
    assert body["verification"]["reason"] == "found_in_repo"
    assert body["citations"][0]["tier"] == "exists"
    assert body["citations"][0]["source_id"] == str(src.id)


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

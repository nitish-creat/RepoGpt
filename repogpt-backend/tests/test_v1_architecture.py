import json
import uuid

from fastapi.testclient import TestClient
import pytest
from sqlalchemy import create_engine, event
from sqlalchemy.orm import sessionmaker

from app.auth import CurrentUser, get_current_user
from app.core.config import settings
from app.db.models import Base, Source, SourceFile
from app.db.repositories import create_source, increment_daily_usage
from app.db.session import get_db, get_session_factory
from app.main import app
from app.services import artifacts as artifacts_svc
from app.services.architecture import (
    MAX_FILES_LISTED,
    build_architecture_from_files,
    compute_adaptive_groups,
)


def _session_gen(SessionLocal):
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


@pytest.fixture()
def arch_env(tmp_path):
    db_file = tmp_path / "arch_test.db"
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


def _seed_source_with_files(
    SessionLocal,
    user_id: uuid.UUID,
    notebook_id: uuid.UUID,
    *,
    source_type: str = "repo",
    title: str = "org/sample",
    files: list[tuple[str, str, str]],
) -> Source:
    with SessionLocal() as db:
        src = create_source(
            db,
            user_id,
            notebook_id,
            source_type=source_type,
            title=title,
            origin=f"https://github.com/{title}" if source_type == "repo" else title,
        )
        src.status = "ready"
        src.enabled = True
        src.progress = 100
        src.content_hash = f"hash-{title}"
        for path, lang, content in files:
            db.add(
                SourceFile(
                    source_id=src.id,
                    user_id=user_id,
                    path=path,
                    language=lang,
                    size=len(content),
                    content=content,
                )
            )
        db.commit()
        db.refresh(src)
        return src


def test_python_and_jsts_import_resolution_entries_externals_and_weights():
    sample_files = [
        ("backend/app/__init__.py", "python", 0, ""),
        ("backend/app/main.py", "python", 50, "from app.api.routes import router\nimport fastapi\n"),
        ("backend/app/api/routes.py", "python", 80, "from ..services.core import run\nfrom ..db import models\nimport fastapi\n"),
        ("backend/app/services/core.py", "python", 60, "from app.db.models import Item\nimport pydantic\n"),
        ("backend/app/db/__init__.py", "python", 0, ""),
        ("backend/app/db/models.py", "python", 20, "class Item: pass\n"),
        # Ignored noise
        ("node_modules/pkg/index.js", "javascript", 20, "export const x = 1;"),
        ("package-lock.json", "json", 10, "{}"),
        ("frontend/public/logo.png", "image", 10, "binary"),
        # JS/TS + tsconfig alias + index resolution
        ("frontend/tsconfig.json", "json", 60, '{"compilerOptions":{"paths":{"@/*":["./*"]}}}'),
        ("frontend/package.json", "json", 40, '{"main":"app/page.tsx"}'),
        ("frontend/app/page.tsx", "tsx", 90, 'import React from "react";\nimport { Card } from "@/components/Card";\nimport { helper } from "../lib";\n'),
        ("frontend/components/Card.tsx", "tsx", 40, 'import { helper } from "@/lib";\nexport function Card() {}\n'),
        ("frontend/lib/index.ts", "ts", 30, 'export const helper = () => 1;\n'),
        ("README.md", "markdown", 30, "# Sample repo"),
    ]

    result = build_architecture_from_files(
        source_id="src-1",
        repo_title="org/sample",
        source_files=sample_files,
        llm_fn=lambda **kw: json.dumps({
            "summary": "Full stack sample.",
            "groups": [
                {"id": "unknown_id", "label": "Ignored", "description": "drop", "layer": "other"},
                {"id": "backend_app_api", "label": "API Routes", "description": "HTTP handlers", "layer": "api"},
            ],
        }),
    )

    group_ids = {g["id"] for g in result["groups"]}
    assert "unknown_id" not in group_ids
    assert result["stats"]["llm_used"] is True
    assert result["summary"] == "Full stack sample."

    # Ignored noise not listed
    all_listed = [f["path"] for flist in result["files"].values() for f in flist]
    assert not any("node_modules" in p or "package-lock" in p or "logo.png" in p for p in all_listed)

    # Externals are tags, not nodes
    assert "fastapi" not in group_ids and "react" not in group_ids
    by_id = {g["id"]: g for g in result["groups"]}
    assert by_id["backend_app_api"]["label"] == "API Routes"
    assert "fastapi" in by_id["backend_app_api"]["externals"]

    # Entry points marked
    assert any(f["path"] == "backend/app/main.py" and f["is_entry"] for flist in result["files"].values() for f in flist)
    assert any(f["path"] == "frontend/app/page.tsx" and f["is_entry"] for flist in result["files"].values() for f in flist)

    # Check real resolved file edges (Python absolute, relative, __init__, JS @/ and index)
    f_edges = {(e["from"], e["to"]) for e in result["file_edges"]}
    assert ("backend/app/main.py", "backend/app/api/routes.py") in f_edges
    assert ("backend/app/api/routes.py", "backend/app/services/core.py") in f_edges
    assert ("backend/app/services/core.py", "backend/app/db/models.py") in f_edges
    assert ("frontend/app/page.tsx", "frontend/components/Card.tsx") in f_edges
    assert ("frontend/app/page.tsx", "frontend/lib/index.ts") in f_edges
    assert ("frontend/components/Card.tsx", "frontend/lib/index.ts") in f_edges

    # Self-edges excluded from group edges, weights >= 1
    assert all(e["from"] != e["to"] and e["weight"] >= 1 for e in result["edges"])


def test_adaptive_grouping_bounds_llm_fallback_and_caps():
    # Synthetic big tree with 18 subdirectories -> stays inside 8..30 groups
    big_paths = [f"svc/mod_{i}/sub_{j}/file.py" for i in range(6) for j in range(3)]
    assignment = compute_adaptive_groups(big_paths)
    unique_groups = set(assignment.values())
    assert 8 <= len(unique_groups) <= 30

    # Invalid LLM JSON -> falls back cleanly to heuristic labels without failing
    res_fb = build_architecture_from_files(
        source_id="s-fb",
        repo_title="org/fb",
        source_files=[
            ("api/routes.py", "python", 20, "def handler(): pass\n"),
            ("services/calc.py", "python", 20, "def add(a, b): return a + b\n"),
        ],
        llm_fn=lambda **kw: "not json at all",
    )
    assert res_fb["stats"]["llm_used"] is False
    assert len(res_fb["groups"]) >= 2

    # File cap truncation flagged cleanly
    huge_files = [(f"pkg_{i % 20}/file_{i}.py", "python", 10, "x = 1\n") for i in range(MAX_FILES_LISTED + 25)]
    res_cap = build_architecture_from_files(
        source_id="s-cap",
        repo_title="org/huge",
        source_files=huge_files,
        llm_fn=lambda **kw: '{"summary":"Big","groups":[]}',
    )
    assert res_cap["stats"]["files"] == MAX_FILES_LISTED
    assert res_cap["stats"]["truncated"] is True


def test_java_cpp_and_go_import_extraction():
    files = [
        ("src/com/app/Main.java", "java", 60, "import com.app.Service;\nimport com.google.gson.Gson;\n"),
        ("src/com/app/Service.java", "java", 30, "public class Service {}\n"),
        ("csrc/main.cpp", "cpp", 40, '#include "util.h"\n#include <iostream>\n'),
        ("csrc/util.h", "c", 20, "int ok();\n"),
        ("goapp/go.mod", "go", 30, "module example.com/myrepo\n"),
        ("goapp/cmd/main.go", "go", 60, 'package main\nimport (\n  "example.com/myrepo/pkg/store"\n  "github.com/pkg/errors"\n)\n'),
        ("goapp/pkg/store/db.go", "go", 30, "package store\n"),
        ("broken.py", "python", 10, "def (invalid syntax"),
    ]
    res = build_architecture_from_files(
        source_id="s-poly",
        repo_title="org/poly",
        source_files=files,
        llm_fn=lambda **kw: (_ for _ in ()).throw(RuntimeError("offline")),
    )
    assert res["stats"]["llm_used"] is False
    f_edges = {(e["from"], e["to"]) for e in res["file_edges"]}
    assert ("src/com/app/Main.java", "src/com/app/Service.java") in f_edges
    assert ("csrc/main.cpp", "csrc/util.h") in f_edges
    assert ("goapp/cmd/main.go", "goapp/pkg/store/db.go") in f_edges


def test_architecture_endpoints_per_source_cache_stale_doc_reject_quota_and_isolation(arch_env, monkeypatch):
    c = arch_env["client"]
    SessionLocal = arch_env["SessionLocal"]
    user_a = arch_env["user_a"]
    user_b = arch_env["user_b"]

    nb_id = c.post("/api/v1/notebooks", json={"title": "Arch NB"}).json()["id"]
    doc_src = _seed_source_with_files(
        SessionLocal, user_a.id, uuid.UUID(nb_id), source_type="document", title="spec.pdf", files=[]
    )
    repo1 = _seed_source_with_files(
        SessionLocal,
        user_a.id,
        uuid.UUID(nb_id),
        title="org/repo1",
        files=[
            ("app/main.py", "python", "from app.svc import work\n"),
            ("app/svc.py", "python", "def work(): return 1\n"),
        ],
    )
    repo2 = _seed_source_with_files(
        SessionLocal,
        user_a.id,
        uuid.UUID(nb_id),
        title="org/repo2",
        files=[("src/index.ts", "ts", "export const ok = true;\n")],
    )

    # Document source rejected with 400
    assert c.post(f"/api/v1/notebooks/{nb_id}/artifacts/architecture", json={"source_id": str(doc_src.id)}).status_code == 400
    assert c.get(f"/api/v1/notebooks/{nb_id}/artifacts/architecture?source_id={doc_src.id}").status_code == 400

    monkeypatch.setattr(
        artifacts_svc.service.llm,
        "generate",
        lambda **kw: json.dumps({"summary": "Repo diagram.", "groups": []}),
    )

    # Generate for repo1 and repo2 separately (independent cache!)
    assert c.post(f"/api/v1/notebooks/{nb_id}/artifacts/architecture", json={"source_id": str(repo1.id)}).status_code == 202
    assert c.post(f"/api/v1/notebooks/{nb_id}/artifacts/architecture", json={"source_id": str(repo2.id)}).status_code == 202
    artifacts_svc.wait_for_notebook_artifacts(uuid.UUID(nb_id))

    r1 = c.get(f"/api/v1/notebooks/{nb_id}/artifacts/architecture?source_id={repo1.id}").json()
    r2 = c.get(f"/api/v1/notebooks/{nb_id}/artifacts/architecture?source_id={repo2.id}").json()
    assert r1["status"] == "ready" and r1["content"]["repo"] == "org/repo1"
    assert r2["status"] == "ready" and r2["content"]["repo"] == "org/repo2"
    assert r1["stale"] is False and r2["stale"] is False

    # Toggling repo1 off makes ONLY repo1 stale (repo2 stays fresh)
    c.patch(f"/api/v1/sources/{repo1.id}", json={"enabled": False})
    assert c.get(f"/api/v1/notebooks/{nb_id}/artifacts/architecture?source_id={repo1.id}").json()["stale"] is True
    assert c.get(f"/api/v1/notebooks/{nb_id}/artifacts/architecture?source_id={repo2.id}").json()["stale"] is False
    c.patch(f"/api/v1/sources/{repo1.id}", json={"enabled": True})

    # Daily quota -> 429
    monkeypatch.setattr(settings, "daily_artifact_limit", 2)
    with SessionLocal() as db:
        increment_daily_usage(db, user_a.id, queries_delta=0, artifacts_delta=2)
    assert c.post(f"/api/v1/notebooks/{nb_id}/artifacts/architecture", json={"source_id": str(repo1.id)}).status_code == 429

    # Cross-user isolation -> 404
    arch_env["set_user"](user_b)
    assert c.get(f"/api/v1/notebooks/{nb_id}/artifacts/architecture?source_id={repo1.id}").status_code == 404
    assert c.post(f"/api/v1/notebooks/{nb_id}/artifacts/architecture", json={"source_id": str(repo1.id)}).status_code == 404


def test_architecture_unauthenticated_401(client):
    fake_id = str(uuid.uuid4())
    assert client.get(f"/api/v1/notebooks/{fake_id}/artifacts/architecture").status_code == 401
    assert client.post(f"/api/v1/notebooks/{fake_id}/artifacts/architecture").status_code == 401

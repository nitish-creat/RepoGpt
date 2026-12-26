from datetime import datetime, timedelta, timezone
from pathlib import Path
import shutil
import threading
import time
import uuid
from unittest.mock import patch

from fastapi.testclient import TestClient
import pytest
from sqlalchemy import create_engine, event, select
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.auth import CurrentUser, get_current_user
from app.core.config import settings
from app.db.models import Base, ChunkRecord, Job, Notebook, Source, SourceFile
from app.db.session import get_db, get_session_factory
from app.main import app
from app.services.notebook_ingest import GitHubUrlError, validate_github_url
from tests.test_documents import VALID_PDF_BYTES, _create_blank_scanned_pdf_bytes, _create_sample_docx_bytes


@pytest.fixture()
def v1_ingest_env():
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
    app.dependency_overrides[get_session_factory] = lambda: TestingSessionLocal
    app.dependency_overrides[get_current_user] = override_get_current_user

    with TestClient(app) as c:
        nb_a = c.post("/api/v1/notebooks", json={"title": "NB A"}).json()["id"]
        yield {
            "client": c,
            "SessionLocal": TestingSessionLocal,
            "user_a": user_a,
            "user_b": user_b,
            "nb_a": uuid.UUID(nb_a),
            "set_user": lambda u: active.__setitem__("user", u),
        }

    app.dependency_overrides.clear()
    Base.metadata.drop_all(bind=engine)
    engine.dispose()


@pytest.mark.parametrize(
    "raw_url,expected",
    [
        ("https://github.com/psf/requests", ("https://github.com/psf/requests", "psf/requests")),
        ("https://github.com/psf/requests.git", ("https://github.com/psf/requests", "psf/requests")),
        ("https://github.com/psf/requests/", ("https://github.com/psf/requests", "psf/requests")),
        ("https://github.com/psf/requests.git/", ("https://github.com/psf/requests", "psf/requests")),
    ],
)
def test_validate_github_url_accepts_valid_urls(raw_url, expected):
    assert validate_github_url(raw_url) == expected


@pytest.mark.parametrize(
    "bad_url",
    [
        "http://github.com/psf/requests",
        "git@github.com:psf/requests.git",
        "https://gitlab.com/psf/requests",
        "https://github.com.evil.com/psf/requests",
        "https://user:pass@github.com/psf/requests",
        "https://token@github.com/psf/requests",
        "https://github.com:8443/psf/requests",
        "https://127.0.0.1/psf/requests",
        "https://github.com/psf",
        "https://github.com/psf/requests/tree/main",
        "https://github.com/psf/requests?foo=bar",
        "https://github.com/psf/requests#readme",
        "https://github.com/psf/..",
        "https://github.com/../requests",
        "file:///etc/passwd",
        "",
        "   ",
    ],
)
def test_validate_github_url_rejects_ssrf_and_invalid(bad_url):
    with pytest.raises(GitHubUrlError):
        validate_github_url(bad_url)


def test_unauthenticated_401_on_new_day3_endpoints(client):
    fake_id = str(uuid.uuid4())
    r1 = client.post(
        f"/api/v1/notebooks/{fake_id}/sources/repo",
        json={"github_url": "https://github.com/psf/requests"},
    )
    r2 = client.post(
        f"/api/v1/notebooks/{fake_id}/sources/document",
        files={"file": ("doc.txt", b"hello", "text/plain")},
    )
    r3 = client.get(f"/api/v1/sources/{fake_id}/status")
    r4 = client.get(f"/api/v1/sources/{fake_id}/file", params={"path": "README.md"})
    r5 = client.post(f"/api/v1/notebooks/{fake_id}/chat", json={"question": "hi"})
    for resp in (r1, r2, r3, r4, r5):
        assert resp.status_code == 401


def test_repo_ingest_pipeline_status_file_cleanup_and_cascade_delete(v1_ingest_env, sample_repo, tmp_path):
    c = v1_ingest_env["client"]
    nb_a = v1_ingest_env["nb_a"]
    SessionLocal = v1_ingest_env["SessionLocal"]

    created_temp_dirs: list[Path] = []
    real_mkdtemp = __import__("tempfile").mkdtemp

    def tracking_mkdtemp(**kwargs):
        d = Path(real_mkdtemp(dir=str(tmp_path), **kwargs))
        created_temp_dirs.append(d)
        return str(d)

    def fake_shallow_clone(url, dest, **_kwargs):
        shutil.copytree(sample_repo, dest)
        return "main"

    with patch("app.services.notebook_ingest.tempfile.mkdtemp", side_effect=tracking_mkdtemp), \
         patch("app.services.notebook_ingest.shallow_clone_to_path", side_effect=fake_shallow_clone):
        resp = c.post(
            f"/api/v1/notebooks/{nb_a}/sources/repo",
            json={"github_url": "https://github.com/psf/sample-repo.git/"},
        )

    assert resp.status_code == 202
    body = resp.json()
    src_id = uuid.UUID(body["source_id"])

    # Temp clone directory must always be cleaned up after pipeline finishes
    assert len(created_temp_dirs) == 1
    assert not created_temp_dirs[0].exists()

    status_resp = c.get(f"/api/v1/sources/{src_id}/status")
    assert status_resp.status_code == 200
    status_data = status_resp.json()
    assert status_data["status"] == "ready"
    assert status_data["progress"] == 100
    assert status_data["error"] is None
    assert status_data["stats"]["files"] > 0
    assert status_data["stats"]["chunks"] > 0

    # File endpoint serves directly from source_files without disk access
    file_resp = c.get(f"/api/v1/sources/{src_id}/file", params={"path": "./auth.py"})
    assert file_resp.status_code == 200
    assert file_resp.json()["file_path"] == "auth.py"
    assert "def login" in file_resp.json()["content"]

    # Missing file -> 404; traversal-like paths -> 400
    assert c.get(f"/api/v1/sources/{src_id}/file", params={"path": "nope.py"}).status_code == 404
    for bad_path in ("../../../etc/passwd", "a/../../secret.txt", "C:\\Windows\\win.ini"):
        assert c.get(f"/api/v1/sources/{src_id}/file", params={"path": bad_path}).status_code == 400

    # Cross-user isolation -> 404
    v1_ingest_env["set_user"](v1_ingest_env["user_b"])
    assert c.get(f"/api/v1/sources/{src_id}/status").status_code == 404
    assert c.get(f"/api/v1/sources/{src_id}/file", params={"path": "auth.py"}).status_code == 404
    assert c.post(
        f"/api/v1/notebooks/{nb_a}/sources/repo",
        json={"github_url": "https://github.com/psf/other"},
    ).status_code == 404
    assert c.post(
        f"/api/v1/notebooks/{nb_a}/sources/document",
        files={"file": ("a.txt", b"hello", "text/plain")},
    ).status_code == 404

    # Delete source by owner cascades chunks, files, and jobs
    v1_ingest_env["set_user"](v1_ingest_env["user_a"])
    del_resp = c.delete(f"/api/v1/sources/{src_id}")
    assert del_resp.status_code == 200

    with SessionLocal() as db:
        assert db.scalar(select(Source).where(Source.id == src_id)) is None
        assert db.scalars(select(ChunkRecord).where(ChunkRecord.source_id == src_id)).all() == []
        assert db.scalars(select(SourceFile).where(SourceFile.source_id == src_id)).all() == []
        assert db.scalars(select(Job).where(Job.source_id == src_id)).all() == []


def test_repo_ingest_failure_cleans_temp_dir_and_allows_delete_retry(v1_ingest_env, sample_repo, tmp_path):
    c = v1_ingest_env["client"]
    nb_a = v1_ingest_env["nb_a"]
    created_temp_dirs: list[Path] = []
    real_mkdtemp = __import__("tempfile").mkdtemp

    def tracking_mkdtemp(**kwargs):
        d = Path(real_mkdtemp(dir=str(tmp_path), **kwargs))
        created_temp_dirs.append(d)
        return str(d)

    from app.services.repo_clone import RepoCloneError

    with patch("app.services.notebook_ingest.tempfile.mkdtemp", side_effect=tracking_mkdtemp), \
         patch(
             "app.services.notebook_ingest.shallow_clone_to_path",
             side_effect=RepoCloneError("secret_token_should_not_leak"),
         ):
        resp = c.post(
            f"/api/v1/notebooks/{nb_a}/sources/repo",
            json={"github_url": "https://github.com/psf/broken-repo"},
        )

    assert resp.status_code == 202
    src_id = resp.json()["source_id"]
    assert not created_temp_dirs[0].exists()

    st = c.get(f"/api/v1/sources/{src_id}/status").json()
    assert st["status"] == "failed"
    assert "Could not clone GitHub repository" in st["error"]
    assert "secret_token" not in st["error"]

    # Failed source can be deleted and re-added
    assert c.delete(f"/api/v1/sources/{src_id}").status_code == 200
    with patch("app.services.notebook_ingest.shallow_clone_to_path", side_effect=lambda u, d, **_kw: shutil.copytree(sample_repo, d)):
        retry = c.post(
            f"/api/v1/notebooks/{nb_a}/sources/repo",
            json={"github_url": "https://github.com/psf/broken-repo"},
        )
    assert retry.status_code == 202


def test_ingest_limits_duplicate_active_job_and_repo_size_caps(v1_ingest_env, sample_repo, monkeypatch):
    c = v1_ingest_env["client"]
    nb_a = v1_ingest_env["nb_a"]
    SessionLocal = v1_ingest_env["SessionLocal"]

    # 1. Duplicate URL -> 409
    with patch("app.services.notebook_ingest.shallow_clone_to_path", side_effect=lambda u, d, **_kw: shutil.copytree(sample_repo, d)):
        first = c.post(
            f"/api/v1/notebooks/{nb_a}/sources/repo",
            json={"github_url": "https://github.com/org/dup"},
        )
        assert first.status_code == 202
        dup = c.post(
            f"/api/v1/notebooks/{nb_a}/sources/repo",
            json={"github_url": "https://github.com/org/dup.git/"},
        )
        assert dup.status_code == 409

        # 2. Multiple concurrent active jobs allowed up to max_active_jobs_per_user (default 8) -> 429 at limit
        assert settings.max_active_jobs_per_user == 8
        assert settings.max_sources_per_notebook == 15
        nb_extra = uuid.UUID(c.post("/api/v1/notebooks", json={"title": "Extra NB"}).json()["id"])
        seeded_active_ids = []
        with SessionLocal() as db:
            for idx in range(settings.max_active_jobs_per_user - 1):
                src_pending = Source(
                    notebook_id=nb_extra,
                    user_id=v1_ingest_env["user_a"].id,
                    type="repo",
                    title=f"org/pending-{idx}",
                    origin=f"https://github.com/org/pending-{idx}",
                    status="processing",
                )
                db.add(src_pending)
                db.flush()
                db.add(
                    Job(
                        notebook_id=nb_extra,
                        source_id=src_pending.id,
                        user_id=v1_ingest_env["user_a"].id,
                        kind="ingest_repo",
                        status="processing",
                        progress=25,
                    )
                )
                seeded_active_ids.append(src_pending.id)
            db.commit()

        # Under cap (7 seeded in nb_extra out of 8) -> 202 allowed in nb_a!
        second_allowed = c.post(
            f"/api/v1/notebooks/{nb_a}/sources/repo",
            json={"github_url": "https://github.com/org/second-allowed"},
        )
        assert second_allowed.status_code == 202

        # Re-seed active job back up to max_active_jobs_per_user -> 429 on 9th active job across notebooks
        with SessionLocal() as db:
            src_extra = Source(
                notebook_id=nb_extra,
                user_id=v1_ingest_env["user_a"].id,
                type="repo",
                title="org/pending-cap",
                origin="https://github.com/org/pending-cap",
                status="pending",
            )
            db.add(src_extra)
            db.flush()
            db.add(
                Job(
                    notebook_id=nb_extra,
                    source_id=src_extra.id,
                    user_id=v1_ingest_env["user_a"].id,
                    kind="ingest_repo",
                    status="pending",
                    progress=0,
                )
            )
            db.commit()
            seeded_active_ids.append(src_extra.id)

        active_blocked = c.post(
            f"/api/v1/notebooks/{nb_a}/sources/repo",
            json={"github_url": "https://github.com/org/blocked-by-job"},
        )
        assert active_blocked.status_code == 429

        # Clear seeded active jobs, then verify 15-source notebook boundary (15 ok, 16th -> 409)
        for sid in seeded_active_ids:
            assert c.delete(f"/api/v1/sources/{sid}").status_code == 200
        # nb_a currently has 2 sources (dup, second-allowed); add 13 more -> 15 total
        for i in range(13):
            r = c.post(
                f"/api/v1/notebooks/{nb_a}/sources/repo",
                json={"github_url": f"https://github.com/org/repo-{i}"},
            )
            assert r.status_code == 202

        sixteenth = c.post(
            f"/api/v1/notebooks/{nb_a}/sources/repo",
            json={"github_url": "https://github.com/org/repo-sixteenth"},
        )
        assert sixteenth.status_code == 409
        assert "15" in sixteenth.json()["detail"]

        # Config override works for MAX_SOURCES_PER_NOTEBOOK
        monkeypatch.setattr(settings, "max_sources_per_notebook", 20)
        seventeenth = c.post(
            f"/api/v1/notebooks/{nb_a}/sources/repo",
            json={"github_url": "https://github.com/org/repo-seventeenth"},
        )
        assert seventeenth.status_code == 202
        monkeypatch.setattr(settings, "max_sources_per_notebook", 15)

        # User-level MAX_SOURCES_PER_USER quota enforced at creation + isolated per user
        monkeypatch.setattr(settings, "max_sources_per_user", 16)
        nb_other = uuid.UUID(c.post("/api/v1/notebooks", json={"title": "Other NB"}).json()["id"])
        blocked_user_src = c.post(
            f"/api/v1/notebooks/{nb_other}/sources/repo",
            json={"github_url": "https://github.com/org/over-user-sources"},
        )
        assert blocked_user_src.status_code == 409
        assert "16 sources per user" in blocked_user_src.json()["detail"]
        # User B is unaffected by User A's quota
        v1_ingest_env["set_user"](v1_ingest_env["user_b"])
        nb_user_b = uuid.UUID(c.post("/api/v1/notebooks", json={"title": "User B NB"}).json()["id"])
        assert c.get("/api/v1/me").json()["usage"] == {
            "notebooks": 1,
            "sources": 0,
            "chunks": 0,
            "queries_today": 0,
            "artifacts_today": 0,
        }
        b_ok = c.post(
            f"/api/v1/notebooks/{nb_user_b}/sources/repo",
            json={"github_url": "https://github.com/org/user-b-ok"},
        )
        assert b_ok.status_code == 202
        v1_ingest_env["set_user"](v1_ingest_env["user_a"])
        monkeypatch.setattr(settings, "max_sources_per_user", 60)

        # /api/v1/me reports real user A usage (16 sources, chunks > 0)
        me_a = c.get("/api/v1/me").json()
        assert me_a["usage"]["sources"] == 16
        assert me_a["usage"]["chunks"] > 0

        # MAX_CHUNKS_PER_USER enforced both at creation (409) and when ingest finishes (failed + cleaned up)
        current_chunks = me_a["usage"]["chunks"]
        monkeypatch.setattr(settings, "max_chunks_per_user", current_chunks)
        blocked_chunks = c.post(
            f"/api/v1/notebooks/{nb_other}/sources/repo",
            json={"github_url": "https://github.com/org/over-user-chunks"},
        )
        assert blocked_chunks.status_code == 409
        assert "chunks per user" in blocked_chunks.json()["detail"]

        # Allow creation (headroom of 1 chunk) so ingest finishes over quota -> fails cleanly with no leaked chunks
        monkeypatch.setattr(settings, "max_chunks_per_user", current_chunks + 1)
        r_over_finish = c.post(
            f"/api/v1/notebooks/{nb_other}/sources/repo",
            json={"github_url": "https://github.com/org/over-at-finish"},
        )
        assert r_over_finish.status_code == 202
        sid_over = r_over_finish.json()["source_id"]
        st_over = c.get(f"/api/v1/sources/{sid_over}/status").json()
        assert st_over["status"] == "failed"
        assert "quota exceeded" in st_over["error"].lower()
        assert c.get("/api/v1/me").json()["usage"]["chunks"] == current_chunks
        monkeypatch.setattr(settings, "max_chunks_per_user", 30000)

    # 3. Repo size & file count & per-file size caps fail safely
    nb_b = uuid.UUID(c.post("/api/v1/notebooks", json={"title": "Caps NB"}).json()["id"])
    with patch("app.services.notebook_ingest.shallow_clone_to_path", side_effect=lambda u, d, **_kw: shutil.copytree(sample_repo, d)):
        monkeypatch.setattr(settings, "max_repo_mb", 0)
        r_size = c.post(
            f"/api/v1/notebooks/{nb_b}/sources/repo",
            json={"github_url": "https://github.com/org/too-big"},
        )
        assert r_size.status_code == 202
        st = c.get(f"/api/v1/sources/{r_size.json()['source_id']}/status").json()
        assert st["status"] == "failed"
        assert "size limit" in st["error"].lower()

        monkeypatch.setattr(settings, "max_repo_mb", 50)
        monkeypatch.setattr(settings, "max_repo_files", 1)
        r_files = c.post(
            f"/api/v1/notebooks/{nb_b}/sources/repo",
            json={"github_url": "https://github.com/org/too-many-files"},
        )
        st2 = c.get(f"/api/v1/sources/{r_files.json()['source_id']}/status").json()
        assert st2["status"] == "failed"
        assert "text files limit" in st2["error"].lower()

        monkeypatch.setattr(settings, "max_repo_files", 2000)
        monkeypatch.setattr(settings, "max_repo_file_bytes", 10)
        r_fsize = c.post(
            f"/api/v1/notebooks/{nb_b}/sources/repo",
            json={"github_url": "https://github.com/org/file-too-big"},
        )
        st3 = c.get(f"/api/v1/sources/{r_fsize.json()['source_id']}/status").json()
        assert st3["status"] == "failed"
        assert "per-file limit" in st3["error"].lower()


def test_document_upload_protections_and_ingest(v1_ingest_env, monkeypatch):
    c = v1_ingest_env["client"]
    nb_a = v1_ingest_env["nb_a"]

    # Bad extension -> 400
    r_ext = c.post(
        f"/api/v1/notebooks/{nb_a}/sources/document",
        files={"file": ("evil.exe", b"MZ...", "application/octet-stream")},
    )
    assert r_ext.status_code == 400

    # Bad PDF magic bytes -> 400
    r_magic = c.post(
        f"/api/v1/notebooks/{nb_a}/sources/document",
        files={"file": ("fake.pdf", b"not-a-pdf", "application/pdf")},
    )
    assert r_magic.status_code == 400

    # Bad DOCX magic bytes -> 400
    r_docx_magic = c.post(
        f"/api/v1/notebooks/{nb_a}/sources/document",
        files={"file": ("fake.docx", b"not-a-zip", "application/octet-stream")},
    )
    assert r_docx_magic.status_code == 400

    # Empty file -> 400
    r_empty = c.post(
        f"/api/v1/notebooks/{nb_a}/sources/document",
        files={"file": ("empty.txt", b"", "text/plain")},
    )
    assert r_empty.status_code == 400

    # Size cap -> 413
    monkeypatch.setattr(settings, "max_upload_mb", 0)
    r_big = c.post(
        f"/api/v1/notebooks/{nb_a}/sources/document",
        files={"file": ("big.txt", b"hello", "text/plain")},
    )
    assert r_big.status_code == 413
    monkeypatch.setattr(settings, "max_upload_mb", 10)

    # Scanned blank PDF -> 202 then status=failed cleanly
    blank_pdf = _create_blank_scanned_pdf_bytes()
    r_blank = c.post(
        f"/api/v1/notebooks/{nb_a}/sources/document",
        files={"file": ("scanned.pdf", blank_pdf, "application/pdf")},
    )
    assert r_blank.status_code == 202
    st_blank = c.get(f"/api/v1/sources/{r_blank.json()['source_id']}/status").json()
    assert st_blank["status"] == "failed"
    assert "scanned" in st_blank["error"].lower()

    # Valid PDF with path-like client filename -> sanitized and extracted into source_files + chunks
    r_ok = c.post(
        f"/api/v1/notebooks/{nb_a}/sources/document",
        files={"file": ("../../spec[v1].pdf", VALID_PDF_BYTES, "application/pdf")},
    )
    assert r_ok.status_code == 202
    sid = r_ok.json()["source_id"]
    st_ok = c.get(f"/api/v1/sources/{sid}/status").json()
    assert st_ok["status"] == "ready"
    assert st_ok["stats"]["pages"] == 1
    assert st_ok["stats"]["chunks"] >= 1

    sf = c.get(f"/api/v1/sources/{sid}/file", params={"path": "spec_v1_.pdf"})
    assert sf.status_code == 200
    assert "Hello RepoGPT Document" in sf.json()["content"]

    # Valid DOCX
    docx_bytes = _create_sample_docx_bytes()
    r_docx = c.post(
        f"/api/v1/notebooks/{nb_a}/sources/document",
        files={"file": ("arch.docx", docx_bytes, "application/octet-stream")},
    )
    assert r_docx.status_code == 202
    assert c.get(f"/api/v1/sources/{r_docx.json()['source_id']}/status").json()["status"] == "ready"


def test_parallel_ingest_worker_pool_queues_excess_and_interleaves_embeddings(
    v1_ingest_env, sample_repo, monkeypatch
):
    from app.services import embeddings, notebook_ingest

    c = v1_ingest_env["client"]
    nb_a = v1_ingest_env["nb_a"]
    SessionLocal = v1_ingest_env["SessionLocal"]

    monkeypatch.setattr(settings, "ingest_max_concurrency", 2)
    monkeypatch.setattr(settings, "ingest_embed_slice_size", 2)
    monkeypatch.setattr(settings, "db_insert_batch_size", 2)
    notebook_ingest._reset_ingest_coordinator()

    both_started = threading.Event()
    release_clones = threading.Event()
    clone_lock = threading.Lock()
    active_clones = {"count": 0, "max_seen": 0}

    def blocking_clone(url, dest, **_kwargs):
        with clone_lock:
            active_clones["count"] += 1
            if active_clones["count"] > active_clones["max_seen"]:
                active_clones["max_seen"] = active_clones["count"]
            if active_clones["count"] >= 2:
                both_started.set()
        if "queued-third" not in url:
            release_clones.wait(timeout=5.0)
        shutil.copytree(sample_repo, dest)
        with clone_lock:
            active_clones["count"] -= 1
        return "main"

    # Track single-model loading and zero overlapping embed_batch executions
    embed_overlap = {"in_call": 0, "max_overlap": 0, "slices": 0}
    embed_guard = threading.Lock()
    real_embed_batch = embeddings.embed_batch

    def tracked_embed_batch(texts):
        with embed_guard:
            embed_overlap["in_call"] += 1
            embed_overlap["max_overlap"] = max(embed_overlap["max_overlap"], embed_overlap["in_call"])
            embed_overlap["slices"] += 1
        try:
            return real_embed_batch(texts)
        finally:
            with embed_guard:
                embed_overlap["in_call"] -= 1

    monkeypatch.setattr(notebook_ingest, "shallow_clone_to_path", blocking_clone)
    monkeypatch.setattr(notebook_ingest, "embed_batch", tracked_embed_batch)

    results = {}

    def post_repo(key, slug):
        results[key] = c.post(
            f"/api/v1/notebooks/{nb_a}/sources/repo",
            json={"github_url": f"https://github.com/org/{slug}"},
        )

    t1 = threading.Thread(target=post_repo, args=("r1", "first-parallel"))
    t2 = threading.Thread(target=post_repo, args=("r2", "second-parallel"))
    t1.start()
    t2.start()

    assert both_started.wait(timeout=5.0), "Two jobs should run concurrently inside pool=2"

    # Enqueue a 3rd source while both worker slots are busy
    with SessionLocal() as db:
        from app.services.notebook_ingest import create_source_and_job, enqueue_repo_ingest_job

        src3, job3 = create_source_and_job(
            db,
            user_id=v1_ingest_env["user_a"].id,
            notebook_id=nb_a,
            source_type="repo",
            title="org/queued-third",
            origin="https://github.com/org/queued-third",
            job_kind="ingest_repo",
        )
        fut3 = enqueue_repo_ingest_job(
            source_id=src3.id,
            job_id=job3.id,
            user_id=v1_ingest_env["user_a"].id,
            notebook_id=nb_a,
            github_url="https://github.com/org/queued-third",
            session_factory=SessionLocal,
        )

    # While slots 1 & 2 are still blocked, source 3 must report pending + queued_position=1
    st3 = c.get(f"/api/v1/sources/{src3.id}/status").json()
    assert st3["status"] == "pending"
    assert st3["stage"] == "queued"
    assert st3["queued_position"] == 1

    release_clones.set()
    t1.join(timeout=10.0)
    t2.join(timeout=10.0)
    fut3.result(timeout=10.0)

    assert results["r1"].status_code == 202
    assert results["r2"].status_code == 202
    assert active_clones["max_seen"] == 2
    assert embed_overlap["max_overlap"] == 1
    assert embed_overlap["slices"] >= 3

    for sid in (results["r1"].json()["source_id"], results["r2"].json()["source_id"], str(src3.id)):
        st = c.get(f"/api/v1/sources/{sid}/status").json()
        assert st["status"] == "ready"
        assert st["progress"] == 100
        assert st["stage"] is None
        assert st["queued_position"] is None
        assert st["stats"]["chunks"] > 0

    with SessionLocal() as db:
        count_chunks = db.query(ChunkRecord).filter_by(source_id=src3.id).count()
        assert count_chunks == c.get(f"/api/v1/sources/{src3.id}/status").json()["stats"]["chunks"]


def test_stage_progression_startup_sweep_and_stale_job_timeout(v1_ingest_env, sample_repo, monkeypatch):
    from app.services import notebook_ingest

    c = v1_ingest_env["client"]
    nb_a = v1_ingest_env["nb_a"]
    user_a = v1_ingest_env["user_a"].id
    SessionLocal = v1_ingest_env["SessionLocal"]

    # 1. Stage progression recorded cleanly across cloning -> parsing -> embedding -> saving
    recorded_stages = []
    orig_update = notebook_ingest._update_progress

    def spy_update(db, source_id, job_id, **kwargs):
        if kwargs.get("stage"):
            recorded_stages.append(kwargs["stage"])
        return orig_update(db, source_id, job_id, **kwargs)

    with patch("app.services.notebook_ingest._update_progress", side_effect=spy_update), \
         patch("app.services.notebook_ingest.shallow_clone_to_path", side_effect=lambda u, d, **_kw: shutil.copytree(sample_repo, d)):
        resp = c.post(
            f"/api/v1/notebooks/{nb_a}/sources/repo",
            json={"github_url": "https://github.com/org/stage-check"},
        )
    assert resp.status_code == 202
    assert ["cloning", "parsing", "embedding", "saving"] == [
        s for i, s in enumerate(recorded_stages) if i == 0 or s != recorded_stages[i - 1]
    ]

    # 2. Startup sweep fails orphaned jobs from previous process but keeps current-process owned jobs
    with SessionLocal() as db:
        old_src = Source(
            notebook_id=nb_a, user_id=user_a, type="repo", title="org/old-orphaned",
            origin="https://github.com/org/old-orphaned", status="processing", stats={"_stage": "embedding"},
        )
        owned_src = Source(
            notebook_id=nb_a, user_id=user_a, type="repo", title="org/current-owned",
            origin="https://github.com/org/current-owned", status="pending",
        )
        db.add_all([old_src, owned_src])
        db.flush()
        old_job = Job(
            notebook_id=nb_a, source_id=old_src.id, user_id=user_a,
            kind="ingest_repo", status="processing", progress=55,
        )
        owned_job = Job(
            notebook_id=nb_a, source_id=owned_src.id, user_id=user_a,
            kind="ingest_repo", status="pending", progress=0,
        )
        db.add_all([old_job, owned_job])
        db.commit()

        notebook_ingest._register_queued_job(owned_src.id, owned_job.id)

    swept = notebook_ingest.sweep_interrupted_jobs(session_factory=SessionLocal)
    assert swept == 1

    with SessionLocal() as db:
        assert db.get(Source, old_src.id).status == "failed"
        assert db.get(Source, old_src.id).error == notebook_ingest.INTERRUPTED_ERROR_MSG
        assert db.get(Job, old_job.id).status == "failed"
        assert db.get(Source, owned_src.id).status == "pending"
        assert db.get(Job, owned_job.id).status == "pending"

    notebook_ingest._clear_runtime_job(owned_src.id, owned_job.id)
    assert c.delete(f"/api/v1/sources/{old_src.id}").status_code == 200
    assert c.delete(f"/api/v1/sources/{owned_src.id}").status_code == 200

    # 3. Stale-job timeout sweeps runaway active slots so new uploads succeed instead of 429
    nb_timeout = uuid.UUID(c.post("/api/v1/notebooks", json={"title": "Timeout NB"}).json()["id"])
    monkeypatch.setattr(settings, "max_active_jobs_per_user", 1)
    monkeypatch.setattr(settings, "ingest_job_timeout_seconds", 60)
    expired_time = datetime.now(timezone.utc) - timedelta(seconds=120)
    with SessionLocal() as db:
        stale_src = Source(
            notebook_id=nb_timeout, user_id=user_a, type="repo", title="org/stale-job",
            origin="https://github.com/org/stale-job", status="processing",
        )
        db.add(stale_src)
        db.flush()
        stale_job = Job(
            notebook_id=nb_timeout, source_id=stale_src.id, user_id=user_a,
            kind="ingest_repo", status="processing", progress=30,
            created_at=expired_time, updated_at=expired_time,
        )
        db.add(stale_job)
        db.commit()

    with patch("app.services.notebook_ingest.shallow_clone_to_path", side_effect=lambda u, d, **_kw: shutil.copytree(sample_repo, d)):
        fresh = c.post(
            f"/api/v1/notebooks/{nb_timeout}/sources/repo",
            json={"github_url": "https://github.com/org/fresh-after-timeout"},
        )
    assert fresh.status_code == 202
    with SessionLocal() as db:
        assert db.get(Source, stale_src.id).status == "failed"
        assert "timed out" in db.get(Source, stale_src.id).error.lower()

    # 4. Intra-job runtime timeout catches runaway stage cleanly
    monkeypatch.setattr(settings, "ingest_job_timeout_seconds", 1)
    with patch("app.services.notebook_ingest.shallow_clone_to_path", side_effect=lambda u, d, **_kw: (time.sleep(1.1), shutil.copytree(sample_repo, d))[-1]):
        runaway = c.post(
            f"/api/v1/notebooks/{nb_timeout}/sources/repo",
            json={"github_url": "https://github.com/org/runaway-job"},
        )
    assert runaway.status_code == 202
    st_runaway = c.get(f"/api/v1/sources/{runaway.json()['source_id']}/status").json()
    assert st_runaway["status"] == "failed"
    assert "timed out" in st_runaway["error"].lower()


def test_global_length_sort_preserves_chunk_vector_mapping_across_slices(v1_ingest_env, monkeypatch):
    import numpy as np
    from app.services import notebook_ingest
    from app.services.chunker import Chunk

    SessionLocal = v1_ingest_env["SessionLocal"]
    user_a = v1_ingest_env["user_a"].id
    nb_a = v1_ingest_env["nb_a"]

    monkeypatch.setattr(settings, "ingest_embed_slice_size", 2)
    monkeypatch.setattr(settings, "db_insert_batch_size", 2)
    monkeypatch.setattr(settings, "embedding_dimension", 768)

    def deterministic_embed(texts):
        return [[float(len(t))] + [0.0] * 767 for t in texts]

    monkeypatch.setattr(notebook_ingest, "embed_batch", deterministic_embed)

    chunks = [
        Chunk("long " * 20, "a.py", 1, 5, "function", "long_fn", {"is_doc": False}),
        Chunk("x", "b.py", 1, 2, "function", "tiny_fn", {"is_doc": False}),
        Chunk("medium body", "c.py", 1, 3, "function", "med_fn", {"is_doc": False}),
    ]
    with SessionLocal() as db:
        src, job = notebook_ingest.create_source_and_job(
            db,
            user_id=user_a,
            notebook_id=nb_a,
            source_type="repo",
            title="org/order-check",
            origin="https://github.com/org/order-check",
            job_kind="ingest_repo",
        )
        stored = notebook_ingest._embed_and_store_chunks(
            db,
            source_id=src.id,
            job_id=job.id,
            notebook_id=nb_a,
            user_id=user_a,
            chunks=chunks,
            source_files_rows=[],
        )
        assert stored == 3
        rows = db.scalars(
            select(ChunkRecord).where(ChunkRecord.source_id == src.id)
        ).all()
        by_path = {r.file_path: r for r in rows}
        for c_obj in chunks:
            expected_len = float(len(f"{c_obj.file_path}\n{c_obj.name}\n\n{c_obj.text}"))
            assert np.isclose(by_path[c_obj.file_path].embedding[0], expected_len)


def test_pg_copy_helpers_progress_throttling_and_truncation_note(v1_ingest_env, monkeypatch):
    from datetime import datetime, timezone
    from unittest.mock import MagicMock
    from app.services import notebook_ingest
    from app.services.chunker import Chunk
    from app.db.models import SourceFile

    # 1. COPY escaping & binary float32 pgvector encoding
    assert notebook_ingest._pg_copy_field(None) == r"\N"
    assert notebook_ingest._pg_copy_field(True) == "t"
    assert notebook_ingest._pg_copy_field(False) == "f"
    assert notebook_ingest._pg_copy_field("a\\b\tc\nd\re") == r"a\\b\tc\nd\re"
    dt = datetime(2026, 1, 2, 3, 4, 5, tzinfo=timezone.utc)
    assert notebook_ingest._pg_copy_field(dt).startswith("2026-01-02T03:04:05")
    assert len(notebook_ingest._format_pg_vector_binary([0.1] * 768)) == 4 + 768 * 4

    # 2. Postgres COPY path executes COPY once per table inside a single commit
    SessionLocal = v1_ingest_env["SessionLocal"]
    user_a = v1_ingest_env["user_a"].id
    nb_a = v1_ingest_env["nb_a"]
    with SessionLocal() as db:
        src, job = notebook_ingest.create_source_and_job(
            db,
            user_id=user_a,
            notebook_id=nb_a,
            source_type="repo",
            title="org/pg-copy",
            origin="https://github.com/org/pg-copy",
            job_kind="ingest_repo",
        )
        # Rapid intermediate progress ticks within 2s are throttled (no extra DB commit)
        assert notebook_ingest._update_progress(db, src.id, job.id, stage="embedding", progress=50)
        assert notebook_ingest._update_progress(db, src.id, job.id, stage="embedding", progress=55)
        with SessionLocal() as db_check:
            # 55% was throttled (< 2.0s since 50%)
            assert db_check.get(Job, job.id).progress == 50
        # Stage transition commits immediately
        assert notebook_ingest._update_progress(db, src.id, job.id, stage="saving", progress=86)
        with SessionLocal() as db_check:
            assert db_check.get(Job, job.id).progress == 86

        # Mock Postgres driver connection cursor.copy to verify true COPY SQL usage
        copy_sqls = []
        written_bytes = []
        fake_copy = MagicMock()
        fake_copy.__enter__.return_value = fake_copy
        fake_copy.write.side_effect = lambda b: written_bytes.append(b)
        fake_cur = MagicMock()
        fake_cur.__enter__.return_value = fake_cur
        fake_cur.copy.side_effect = lambda sql: (copy_sqls.append(sql), fake_copy)[1]
        fake_raw = MagicMock()
        fake_raw.cursor.return_value = fake_cur

        fake_conn_wrapper = MagicMock()
        fake_conn_wrapper.connection.driver_connection = fake_raw
        fake_bind = MagicMock()
        fake_bind.dialect.name = "postgresql"

        with patch.object(db, "get_bind", return_value=fake_bind), \
             patch.object(db, "connection", return_value=fake_conn_wrapper):
            stored = notebook_ingest._bulk_write_source_and_chunks(
                db,
                source_id=src.id,
                user_id=user_a,
                notebook_id=nb_a,
                source_files_rows=[
                    SourceFile(source_id=src.id, user_id=user_a, path="a.py", language="python", size=5, content="x=1\n")
                ],
                chunks=[Chunk("x=1", "a.py", 1, 1, "raw_block", "a", {"is_doc": False})],
                vectors=[[0.1, 0.2] + [0.0] * 766],
            )
        assert stored == 1
        assert len(copy_sqls) == 2
        assert copy_sqls[0].startswith("COPY source_files ")
        assert copy_sqls[1].startswith("COPY chunks ")
        assert "FORMAT BINARY" in copy_sqls[1]
        assert written_bytes[1].startswith(b"PGCOPY\n\xff\r\n\x00")
        assert written_bytes[-1] == b"\xff\xff"


def test_sparse_clone_errors_and_substeps_surface_cleanly(v1_ingest_env, sample_repo, monkeypatch):
    from app.services import notebook_ingest
    from app.services.repo_clone import RepoCloneError

    c = v1_ingest_env["client"]
    nb_a = v1_ingest_env["nb_a"]

    # Distinct safe RepoCloneError message (timeout) is surfaced verbatim, not replaced by "verify it exists"
    with patch(
        "app.services.notebook_ingest.shallow_clone_to_path",
        side_effect=RepoCloneError(
            "internal git detail",
            code="timeout",
            user_message="Repository clone timed out after 180s. Try a smaller repository or retry.",
        ),
    ):
        resp = c.post(
            f"/api/v1/notebooks/{nb_a}/sources/repo",
            json={"github_url": "https://github.com/org/timed-out-repo"},
        )
    assert resp.status_code == 202
    st = c.get(f"/api/v1/sources/{resp.json()['source_id']}/status").json()
    assert st["status"] == "failed"
    assert "timed out after 180s" in st["error"]
    assert "Verify it exists and is public" not in st["error"]

    # Clone progress sub-steps advance cleanly and MAX_REPO_MB applies only to selected text bytes
    seen_clone_steps = []
    orig_update = notebook_ingest._update_progress

    def spy_update(db, source_id, job_id, **kwargs):
        if kwargs.get("stage") == "cloning" and isinstance(kwargs.get("stats"), dict):
            step = kwargs["stats"].get("clone_step")
            if step:
                seen_clone_steps.append((step, kwargs.get("progress")))
        return orig_update(db, source_id, job_id, **kwargs)

    def fake_sparse_clone(url, dest, *, on_progress=None, stats_out=None):
        if on_progress:
            on_progress("fetching tree", 10)
            on_progress("selecting files", 16)
            on_progress("downloading files", 21)
        shutil.copytree(sample_repo, dest)
        # Drop a >1MB unselected binary alongside small text files; selected_text_bytes must ignore it
        (dest / "huge_unselected.bin").write_bytes(b"\x00" * (2 * 1024 * 1024))
        if stats_out is not None:
            stats_out["tree_files_total"] = 100
            stats_out["tree_files_selected"] = 3

    monkeypatch.setattr(settings, "max_repo_mb", 1)
    with patch("app.services.notebook_ingest._update_progress", side_effect=spy_update), \
         patch("app.services.notebook_ingest.shallow_clone_to_path", side_effect=fake_sparse_clone):
        ok_resp = c.post(
            f"/api/v1/notebooks/{nb_a}/sources/repo",
            json={"github_url": "https://github.com/org/binary-heavy-ok"},
        )
    assert ok_resp.status_code == 202
    st_ok = c.get(f"/api/v1/sources/{ok_resp.json()['source_id']}/status").json()
    assert st_ok["status"] == "ready"
    assert st_ok["stats"]["tree_files_total"] == 100
    assert st_ok["stats"]["tree_files_selected"] == 3
    assert st_ok["stats"]["selected_bytes"] < 1024 * 1024
    assert seen_clone_steps == [
        ("fetching tree", 10),
        ("selecting files", 16),
        ("downloading files", 21),
    ]


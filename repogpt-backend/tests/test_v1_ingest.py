from pathlib import Path
import shutil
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

    def fake_shallow_clone(url, dest):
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
    with patch("app.services.notebook_ingest.shallow_clone_to_path", side_effect=lambda u, d: shutil.copytree(sample_repo, d)):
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
    with patch("app.services.notebook_ingest.shallow_clone_to_path", side_effect=lambda u, d: shutil.copytree(sample_repo, d)):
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

        # 2. Active job limit (<= 1 per user) -> 429
        src_pending = Source(
            notebook_id=nb_a,
            user_id=v1_ingest_env["user_a"].id,
            type="repo",
            title="org/pending",
            origin="https://github.com/org/pending",
            status="processing",
        )
        with SessionLocal() as db:
            db.add(src_pending)
            db.flush()
            db.add(
                Job(
                    notebook_id=nb_a,
                    source_id=src_pending.id,
                    user_id=v1_ingest_env["user_a"].id,
                    kind="ingest_repo",
                    status="processing",
                    progress=25,
                )
            )
            db.commit()

        active_blocked = c.post(
            f"/api/v1/notebooks/{nb_a}/sources/repo",
            json={"github_url": "https://github.com/org/blocked-by-job"},
        )
        assert active_blocked.status_code == 429

        # Clear pending job, then hit 5-source notebook cap -> 409
        assert c.delete(f"/api/v1/sources/{src_pending.id}").status_code == 200
        for i in range(4):
            r = c.post(
                f"/api/v1/notebooks/{nb_a}/sources/repo",
                json={"github_url": f"https://github.com/org/repo-{i}"},
            )
            assert r.status_code == 202

        sixth = c.post(
            f"/api/v1/notebooks/{nb_a}/sources/repo",
            json={"github_url": "https://github.com/org/repo-sixth"},
        )
        assert sixth.status_code == 409

    # 3. Repo size & file count & per-file size caps fail safely
    nb_b = uuid.UUID(c.post("/api/v1/notebooks", json={"title": "Caps NB"}).json()["id"])
    with patch("app.services.notebook_ingest.shallow_clone_to_path", side_effect=lambda u, d: shutil.copytree(sample_repo, d)):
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

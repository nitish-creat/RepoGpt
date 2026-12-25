"""
Shared pytest fixtures.

Two heavy dependencies (sentence-transformers/torch and ollama) are mocked
across the whole suite — these tests check OUR logic (chunking rules,
filtering, retrieval ranking, security checks), not whether a third-party
ML library works. Mocking them also means this suite runs in seconds with
no model downloads, so it's actually practical to run on every change.

The fake embedding model below is NOT random — it's a simple token-overlap
model (shared words between two texts -> closer vectors). This makes
retrieval-ordering tests (e.g. "the file with matching keywords should
rank first") meaningful instead of testing against noise.
"""

import hashlib
import sys
from pathlib import Path
from unittest.mock import MagicMock

import numpy as np
import pytest

# ---------------------------------------------------------------------------
# Mock sentence_transformers and ollama BEFORE any app code imports them.
# ---------------------------------------------------------------------------

_EMBED_DIM = 768


def _fake_embed_one(text: str) -> np.ndarray:
    vec = np.zeros(_EMBED_DIM)
    tokens = set(
        text.lower()
        .replace("\\", " ")
        .replace("/", " ")
        .replace("-", " ")
        .replace(".", " ")
        .replace("_", " ")
        .split()
    )
    for tok in tokens:
        idx = int(hashlib.md5(tok.encode()).hexdigest(), 16) % _EMBED_DIM
        vec[idx] = 1.0
    vec += np.random.rand(_EMBED_DIM) * 0.001  # tiny noise, avoids exact ties
    return vec


class _FakeSentenceTransformer:
    def __init__(self, model_name):
        self.model_name = model_name

    def encode(self, texts, **kwargs):
        is_batch = isinstance(texts, list)
        text_list = texts if is_batch else [texts]
        arr = np.array([_fake_embed_one(t) for t in text_list])
        return arr if is_batch else arr[0]


_fake_st_module = MagicMock()
_fake_st_module.SentenceTransformer = _FakeSentenceTransformer
sys.modules["sentence_transformers"] = _fake_st_module

_fake_ollama_module = MagicMock()
sys.modules["ollama"] = _fake_ollama_module

_fake_genai_types = MagicMock()
_fake_genai_module = MagicMock()
_fake_genai_module.types = _fake_genai_types
try:
    import google
    google.genai = _fake_genai_module
except Exception:
    pass
sys.modules["google.genai"] = _fake_genai_module
sys.modules["google.genai.types"] = _fake_genai_types

_fake_groq_module = MagicMock()
sys.modules["groq"] = _fake_groq_module


@pytest.fixture(autouse=True)
def _isolate_settings_from_dotenv(request, monkeypatch):
    """
    Ensure unit tests never leak values from the developer's local .env
    (e.g., LLM_PROVIDER=gemini, DATABASE_URL, SUPABASE_URL).
    Optional RUN_DB_INTEGRATION tests retain real DB env settings.
    """
    if request.node.get_closest_marker("db_integration") or "integration" in request.node.name:
        yield
        return

    from app.core.config import Settings, settings
    from app.db import session as db_session

    clean = Settings(_env_file=None)
    for field_name in Settings.model_fields:
        monkeypatch.setattr(settings, field_name, getattr(clean, field_name))
    monkeypatch.setattr(settings, "artifact_auto_generate", False)

    monkeypatch.setattr(db_session, "_engine", None)
    monkeypatch.setattr(db_session, "_SessionLocal", None)
    yield


@pytest.fixture
def client(isolated_storage):
    """TestClient for hitting FastAPI endpoints with isolated storage."""
    from fastapi.testclient import TestClient
    from app.main import app

    return TestClient(app)


@pytest.fixture(autouse=True)
def _reset_embedding_cache():
    """
    embeddings.py caches the model singleton — clear it between tests so each
    test gets a fresh fake model instance instead of reusing stale state, and
    shut down any background ingest worker pool cleanly after each test.
    """
    from app.core.rate_limit import reset_rate_limiters
    from app.services import artifacts, embeddings, notebook_ingest

    if hasattr(embeddings._get_model, "cache_clear"):
        embeddings._get_model.cache_clear()
    reset_rate_limiters()
    yield
    reset_rate_limiters()
    notebook_ingest._reset_ingest_coordinator()
    artifacts.reset_artifact_runtime()
    if hasattr(embeddings._get_model, "cache_clear"):
        embeddings._get_model.cache_clear()


@pytest.fixture
def isolated_storage(tmp_path, monkeypatch):
    """
    Points temporary repo_storage_path and document_storage_path at a fresh temp
    directory so tests never touch real workspace data.
    """
    from app.core.config import settings

    repos_dir = tmp_path / "repos"
    docs_dir = tmp_path / "documents"
    repos_dir.mkdir()
    docs_dir.mkdir()

    monkeypatch.setattr(settings, "repo_storage_path", str(repos_dir))
    monkeypatch.setattr(settings, "document_storage_path", str(docs_dir))

    yield {"repos_dir": repos_dir, "docs_dir": docs_dir}


@pytest.fixture
def sample_repo(tmp_path):
    """A small on-disk fake repo: mixed languages, a README, noise dirs."""
    root = tmp_path / "sample_repo"
    (root / "node_modules" / "some_pkg").mkdir(parents=True)
    (root / "node_modules" / "some_pkg" / "index.js").write_text("noise")
    (root / ".git").mkdir()
    (root / ".git" / "HEAD").write_text("noise")

    (root / "auth.py").write_text(
        '"""Auth module."""\n\n'
        "def login(username, password):\n"
        '    """Logs a user in."""\n'
        "    if username == 'admin':\n"
        "        return 'token-123'\n"
        "    return None\n\n\n"
        "class UserManager:\n"
        '    """Handles users."""\n\n'
        "    def create_user(self, name):\n"
        "        pass\n"
    )

    (root / "broken.py").write_text("def broken(:\n    this is not valid python")

    solutions = root / "Easy" / "1475-Final-Prices"
    solutions.mkdir(parents=True)
    (solutions / "solution.cpp").write_text(
        "class Solution { public: vector<int> finalPrices(vector<int>& prices) "
        "{ return prices; } };"
    )

    other = root / "Medium" / "0300-Longest-Increasing-Subsequence"
    other.mkdir(parents=True)
    (other / "solution.cpp").write_text(
        "class Solution { public: int lengthOfLIS(vector<int>& nums) { return 0; } };"
    )

    (root / "README.md").write_text(
        "# Sample Repo\n\nA small repo used for testing the ingestion pipeline."
    )

    return root

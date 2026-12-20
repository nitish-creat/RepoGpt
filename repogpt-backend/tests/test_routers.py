"""
Integration tests — these hit the actual FastAPI routes (via TestClient),
not just the underlying service functions directly. This is what the
unit tests in the other files don't cover: request/response shapes,
status codes, and HTTPException handling in the router layer itself.
"""

from unittest.mock import patch, MagicMock

import pytest


def test_health_check(client):
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


def test_ingest_repo_end_to_end(client, sample_repo, monkeypatch):
    """
    Full Phase 1-6 through the real API layer. Mocks only the network
    clone call (git) — everything after that (filtering, AST parsing,
    chunking, embedding, storage) runs for real against the sample repo.
    """
    with patch("app.services.repo_clone.git.Repo.clone_from") as mock_clone:
        def fake_clone(url, path, **kwargs):
            # Simulate a successful clone by copying the sample repo's
            # contents into the destination git.Repo.clone_from would use.
            import shutil
            shutil.copytree(sample_repo, path)
            return MagicMock(active_branch=MagicMock(name="main"))

        mock_clone.side_effect = fake_clone

        response = client.post(
            "/api/ingest/repo", json={"repo_url": "https://github.com/fake/sample-repo"}
        )

    assert response.status_code == 200
    data = response.json()
    assert "repo_id" in data
    assert data["chunks_stored"] > 0
    assert data["filtering_summary"]["source_files_kept"] > 0


def test_ingest_invalid_repo_returns_400(client):
    with patch("app.services.repo_clone.git.Repo.clone_from") as mock_clone:
        mock_clone.side_effect = Exception("simulated clone failure")
        # git.exc.GitCommandError is what the real code catches specifically —
        # simulate that precisely so RepoCloneError is actually raised.
        from git.exc import GitCommandError
        mock_clone.side_effect = GitCommandError("clone", "not found")

        response = client.post(
            "/api/ingest/repo", json={"repo_url": "https://github.com/fake/does-not-exist"}
        )

    assert response.status_code == 400


def test_query_on_never_ingested_repo_returns_404(client):
    response = client.post(
        "/api/query",
        json={"repo_id": "never_ingested", "question": "what does this do?"},
    )
    assert response.status_code == 404


def test_query_end_to_end_with_mocked_llm(client, sample_repo):
    """Full ingest -> query flow through the real API, with only Ollama mocked."""
    with patch("app.services.repo_clone.git.Repo.clone_from") as mock_clone:
        def fake_clone(url, path, **kwargs):
            import shutil
            shutil.copytree(sample_repo, path)
            return MagicMock(active_branch=MagicMock(name="main"))
        mock_clone.side_effect = fake_clone

        ingest_response = client.post(
            "/api/ingest/repo", json={"repo_url": "https://github.com/fake/sample-repo-2"}
        )
    repo_id = ingest_response.json()["repo_id"]

    with patch("app.services.query_pipeline.llm.generate") as mock_generate:
        mock_generate.return_value = "This repo has a login function [source: auth.py:3-7]."
        query_response = client.post(
            "/api/query", json={"repo_id": repo_id, "question": "how does login work?"}
        )

    assert query_response.status_code == 200
    data = query_response.json()
    assert "answer" in data
    assert "sources" in data
    assert "verification" in data


def test_file_endpoint_returns_content(client, sample_repo, monkeypatch):
    from app.core.config import settings
    import shutil

    dest = settings.repo_storage_path
    import os
    os.makedirs(dest, exist_ok=True)
    shutil.copytree(sample_repo, f"{dest}/manual_repo_id", dirs_exist_ok=True)

    response = client.get("/api/repo/manual_repo_id/file", params={"path": "auth.py"})
    assert response.status_code == 200
    assert "def login" in response.json()["content"]


def test_file_endpoint_blocks_path_traversal_over_http(client, sample_repo):
    from app.core.config import settings
    import shutil, os

    dest = settings.repo_storage_path
    os.makedirs(dest, exist_ok=True)
    shutil.copytree(sample_repo, f"{dest}/manual_repo_id2", dirs_exist_ok=True)

    response = client.get(
        "/api/repo/manual_repo_id2/file", params={"path": "../../../etc/passwd"}
    )
    assert response.status_code == 400


def test_ingest_skips_reembedding_when_already_indexed(client, sample_repo):
    with patch("app.services.repo_clone.git.Repo.clone_from") as mock_clone:
        def fake_clone(url, path, **kwargs):
            import shutil
            shutil.copytree(sample_repo, path)
            return MagicMock(active_branch=MagicMock(name="main"))

        mock_clone.side_effect = fake_clone
        first = client.post(
            "/api/ingest/repo", json={"repo_url": "https://github.com/fake/cached-repo"}
        )
        assert first.status_code == 200
        first_chunks = first.json()["chunks_stored"]
        assert first_chunks > 0

    with patch("app.routers.ingest.store_chunks") as mock_store:
        second = client.post(
            "/api/ingest/repo", json={"repo_url": "https://github.com/fake/cached-repo"}
        )
        assert second.status_code == 200
        assert second.json()["already_cloned"] is True
        assert second.json()["chunks_stored"] == first_chunks
        mock_store.assert_not_called()


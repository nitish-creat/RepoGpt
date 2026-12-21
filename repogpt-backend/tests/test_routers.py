from app.core.config import settings


def test_health_check(client):
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


def test_llm_status_route(client, monkeypatch):
    monkeypatch.setattr(settings, "llm_provider", "ollama")
    response = client.get("/api/llm/status")
    assert response.status_code == 200
    data = response.json()
    assert data["provider"] == "ollama"


def test_legacy_routes_are_removed_and_return_404(client):
    assert client.post("/api/ingest/repo", json={"repo_url": "https://github.com/a/b"}).status_code == 404
    assert client.post("/api/query", json={"repo_id": "x", "question": "y"}).status_code == 404
    assert client.post("/api/documents/upload").status_code == 404
    assert client.get("/api/repo/x/file", params={"path": "a.py"}).status_code == 404
    assert client.delete("/api/repo/x").status_code == 404

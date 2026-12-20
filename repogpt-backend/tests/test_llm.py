from unittest.mock import MagicMock, patch
import pytest

from app.core.config import settings
from app.services import llm
from app.services.llm import (
    LLMConfigError,
    LLMRateLimitError,
    LLMUnavailableError,
    generate,
)


def test_ollama_dispatch(monkeypatch):
    monkeypatch.setattr(settings, "llm_provider", "ollama")
    with patch("ollama.chat") as mock_chat:
        mock_chat.return_value = {"message": {"content": "ollama reply"}}
        res = generate("system prompt", "user query")
        assert res == "ollama reply"
        mock_chat.assert_called_once()


def test_unknown_provider_raises_config_error(monkeypatch):
    monkeypatch.setattr(settings, "llm_provider", "unknown_llm")
    with pytest.raises(LLMConfigError, match="Unknown LLM provider"):
        generate("sys", "user")


def test_gemini_missing_key_raises_config_error(monkeypatch):
    monkeypatch.setattr(settings, "llm_provider", "gemini")
    monkeypatch.setattr(settings, "gemini_api_key", None)
    monkeypatch.setattr(settings, "llm_fallback_to_ollama", True)

    # Missing key must raise LLMConfigError and NEVER fall back silently
    with pytest.raises(LLMConfigError, match="Gemini API key is not configured"):
        generate("sys", "user")


def test_groq_missing_key_raises_config_error(monkeypatch):
    monkeypatch.setattr(settings, "llm_provider", "groq")
    monkeypatch.setattr(settings, "groq_api_key", None)
    monkeypatch.setattr(settings, "llm_fallback_to_ollama", True)

    with pytest.raises(LLMConfigError, match="Groq API key is not configured"):
        generate("sys", "user")


def test_gemini_rate_limit_falls_back_to_ollama(monkeypatch):
    monkeypatch.setattr(settings, "llm_provider", "gemini")
    monkeypatch.setattr(settings, "gemini_api_key", "fake-key")
    monkeypatch.setattr(settings, "llm_fallback_to_ollama", True)

    with patch("app.services.llm._generate_gemini", side_effect=LLMRateLimitError("Rate limit")), \
         patch("app.services.llm._generate_ollama", return_value="fallback reply") as mock_ollama:
        res = generate("sys", "user")
        assert res == "fallback reply"
        mock_ollama.assert_called_once()


def test_groq_unavailable_falls_back_to_ollama(monkeypatch):
    monkeypatch.setattr(settings, "llm_provider", "groq")
    monkeypatch.setattr(settings, "groq_api_key", "fake-key")
    monkeypatch.setattr(settings, "llm_fallback_to_ollama", True)

    with patch("app.services.llm._generate_groq", side_effect=LLMUnavailableError("503 Service Unavailable")), \
         patch("app.services.llm._generate_ollama", return_value="fallback reply") as mock_ollama:
        res = generate("sys", "user")
        assert res == "fallback reply"
        mock_ollama.assert_called_once()


def test_fallback_disabled_surfaces_error(monkeypatch):
    monkeypatch.setattr(settings, "llm_provider", "gemini")
    monkeypatch.setattr(settings, "gemini_api_key", "fake-key")
    monkeypatch.setattr(settings, "llm_fallback_to_ollama", False)

    with patch("app.services.llm._generate_gemini", side_effect=LLMRateLimitError("Rate limit")), \
         patch("app.services.llm._generate_ollama") as mock_ollama:
        with pytest.raises(LLMRateLimitError):
            generate("sys", "user")
        mock_ollama.assert_not_called()


def test_json_mode_passed_to_ollama(monkeypatch):
    monkeypatch.setattr(settings, "llm_provider", "ollama")
    with patch("ollama.chat") as mock_chat:
        mock_chat.return_value = {"message": {"content": '{"ok": true}'}}
        generate("sys", "user", json_mode=True)
        _, kwargs = mock_chat.call_args
        assert kwargs.get("format") == "json"


def test_json_mode_passed_to_gemini(monkeypatch):
    monkeypatch.setattr(settings, "llm_provider", "gemini")
    monkeypatch.setattr(settings, "gemini_api_key", "fake-key")

    with patch("google.genai.Client") as mock_client_cls:
        mock_client = MagicMock()
        mock_client_cls.return_value = mock_client
        mock_client.models.generate_content.return_value = MagicMock(text='{"ok": true}')

        res = generate("sys", "user", json_mode=True)
        assert res == '{"ok": true}'

        _, kwargs = mock_client.models.generate_content.call_args
        config = kwargs.get("config")
        # GenerateContentConfig was called or passed
        assert config is not None


def test_json_mode_passed_to_groq(monkeypatch):
    monkeypatch.setattr(settings, "llm_provider", "groq")
    monkeypatch.setattr(settings, "groq_api_key", "fake-key")

    with patch("groq.Groq") as mock_groq_cls:
        mock_groq = MagicMock()
        mock_groq_cls.return_value = mock_groq
        mock_choice = MagicMock()
        mock_choice.message.content = '{"ok": true}'
        mock_groq.chat.completions.create.return_value = MagicMock(choices=[mock_choice])

        res = generate("sys", "user", json_mode=True)
        assert res == '{"ok": true}'

        _, kwargs = mock_groq.chat.completions.create.call_args
        assert kwargs.get("response_format") == {"type": "json_object"}


def test_status_endpoint_never_exposes_api_key(client, monkeypatch):
    secret_key = "super_secret_groq_key_999"
    monkeypatch.setattr(settings, "llm_provider", "groq")
    monkeypatch.setattr(settings, "groq_api_key", secret_key)
    monkeypatch.setattr(settings, "groq_model", "llama-3.3-70b-versatile")
    monkeypatch.setattr(settings, "llm_fallback_to_ollama", True)

    resp = client.get("/api/llm/status")
    assert resp.status_code == 200
    data = resp.json()

    assert data["provider"] == "groq"
    assert data["model"] == "llama-3.3-70b-versatile"
    assert data["configured"] is True
    assert data["fallback_enabled"] is True
    assert secret_key not in resp.text


def test_query_router_error_mapping(client, monkeypatch):
    with patch("app.services.query_pipeline.search_chunks") as mock_search:
        mock_search.return_value = [{"text": "x", "metadata": {"file_path": "a.py", "start_line": 1, "end_line": 2}, "similarity": 0.9}]

        # 1. LLMRateLimitError -> 429
        with patch("app.services.llm.generate", side_effect=LLMRateLimitError("Too Many Requests")):
            resp = client.post("/api/query", json={"repo_id": "fake", "question": "q"})
            assert resp.status_code == 429

        # 2. LLMConfigError -> 503 ("LLM provider not configured")
        with patch("app.services.llm.generate", side_effect=LLMConfigError("Missing key")):
            resp = client.post("/api/query", json={"repo_id": "fake", "question": "q"})
            assert resp.status_code == 503
            assert resp.json()["detail"] == "LLM provider not configured"

        # 3. LLMUnavailableError -> 503
        with patch("app.services.llm.generate", side_effect=LLMUnavailableError("Down")):
            resp = client.post("/api/query", json={"repo_id": "fake", "question": "q"})
            assert resp.status_code == 503


def test_effective_max_context_chars(monkeypatch):
    monkeypatch.setattr(settings, "llm_provider", "gemini")
    assert settings.effective_max_context_chars == 24000
    monkeypatch.setattr(settings, "llm_provider", "groq")
    assert settings.effective_max_context_chars == 6000
    monkeypatch.setattr(settings, "llm_provider", "ollama")
    assert settings.effective_max_context_chars == 6000


def test_status_endpoint_gemini_and_ollama(client, monkeypatch):
    monkeypatch.setattr(settings, "llm_provider", "gemini")
    monkeypatch.setattr(settings, "gemini_api_key", None)
    res = client.get("/api/llm/status").json()
    assert res["provider"] == "gemini"
    assert res["configured"] is False

    monkeypatch.setattr(settings, "llm_provider", "ollama")
    res = client.get("/api/llm/status").json()
    assert res["provider"] == "ollama"
    assert res["configured"] is True


def test_ollama_custom_host_and_errors(monkeypatch):
    monkeypatch.setattr(settings, "llm_provider", "ollama")
    monkeypatch.setattr(settings, "ollama_host", "http://custom:11434")

    with patch("ollama.Client") as mock_cls:
        mock_client = MagicMock()
        mock_cls.return_value = mock_client
        mock_client.chat.return_value = {"message": {"content": "ok"}}
        assert generate("s", "u") == "ok"
        mock_cls.assert_called_with(host="http://custom:11434")

    monkeypatch.setattr(settings, "ollama_host", "http://localhost:11434")

    # Connection error
    with patch("ollama.chat", side_effect=Exception("Failed to connect to host")):
        with pytest.raises(LLMUnavailableError, match="Could not connect to Ollama"):
            generate("s", "u")

    # Model not found error
    with patch("ollama.chat", side_effect=Exception("model 'xyz' not found")):
        with pytest.raises(LLMUnavailableError, match="not found"):
            generate("s", "u")

    # Generic error
    with patch("ollama.chat", side_effect=Exception("unknown crash")):
        with pytest.raises(LLMUnavailableError, match="Ollama generation failed"):
            generate("s", "u")


def test_gemini_generation_and_errors(monkeypatch):
    monkeypatch.setattr(settings, "llm_provider", "gemini")
    monkeypatch.setattr(settings, "gemini_api_key", "valid-key")
    monkeypatch.setattr(settings, "llm_fallback_to_ollama", False)

    with patch("google.genai.Client") as mock_cls:
        client_mock = MagicMock()
        mock_cls.return_value = client_mock

        # Standard text generation (no json_mode)
        client_mock.models.generate_content.return_value = MagicMock(text="Gemini text")
        assert generate("sys", "user") == "Gemini text"

        # Rate limit (code=429)
        e429 = Exception("Rate limit hit")
        e429.code = 429
        client_mock.models.generate_content.side_effect = e429
        with pytest.raises(LLMRateLimitError):
            generate("sys", "user")

        # 503 unavailable
        e503 = Exception("Service unavailable")
        e503.code = 503
        client_mock.models.generate_content.side_effect = e503
        with pytest.raises(LLMUnavailableError):
            generate("sys", "user")

        # Generic error
        client_mock.models.generate_content.side_effect = Exception("Unknown crash")
        with pytest.raises(LLMUnavailableError, match="Gemini generation error"):
            generate("sys", "user")


def test_groq_generation_and_errors(monkeypatch):
    monkeypatch.setattr(settings, "llm_provider", "groq")
    monkeypatch.setattr(settings, "groq_api_key", "valid-key")
    monkeypatch.setattr(settings, "llm_fallback_to_ollama", False)

    with patch("groq.Groq") as mock_cls:
        client_mock = MagicMock()
        mock_cls.return_value = client_mock

        # Standard text generation (no json_mode)
        choice = MagicMock()
        choice.message.content = "Groq text"
        client_mock.chat.completions.create.return_value = MagicMock(choices=[choice])
        assert generate("sys", "user") == "Groq text"

        # Rate limit (status_code=429)
        e429 = Exception("Rate limit exceeded")
        e429.status_code = 429
        client_mock.chat.completions.create.side_effect = e429
        with pytest.raises(LLMRateLimitError):
            generate("sys", "user")

        # 503 unavailable
        e503 = Exception("Service connection timed out")
        client_mock.chat.completions.create.side_effect = e503
        with pytest.raises(LLMUnavailableError):
            generate("sys", "user")

        # Generic error
        client_mock.chat.completions.create.side_effect = Exception("Unknown Groq crash")
        with pytest.raises(LLMUnavailableError, match="Groq generation error"):
            generate("sys", "user")


def test_query_router_generic_connection_error(client):
    with patch("app.services.query_pipeline.search_chunks") as mock_search:
        mock_search.return_value = [{"text": "x", "metadata": {"file_path": "a.py", "start_line": 1, "end_line": 2}, "similarity": 0.9}]
        with patch("app.services.llm.generate", side_effect=Exception("Connection refused")):
            resp = client.post("/api/query", json={"repo_id": "fake", "question": "q"})
            assert resp.status_code == 503

        with patch("app.services.llm.generate", side_effect=Exception("Model not found")):
            resp = client.post("/api/query", json={"repo_id": "fake", "question": "q"})
            assert resp.status_code == 500

        with patch("app.services.llm.generate", side_effect=Exception("Something else")):
            resp = client.post("/api/query", json={"repo_id": "fake", "question": "q"})
            assert resp.status_code == 500


def test_placeholder_key_rejection(monkeypatch):
    from app.core.config import is_valid_key

    # Direct validation check
    assert not is_valid_key(None)
    assert not is_valid_key("")
    assert not is_valid_key("   ")
    assert not is_valid_key("your_key_here")
    assert not is_valid_key("your_gemini_api_key_here")
    assert not is_valid_key("your_groq_api_key_here")
    assert not is_valid_key("changeme")
    assert not is_valid_key("todo")
    assert not is_valid_key("xxx")
    assert not is_valid_key("<AI Studio mein dikhne wala Flash-Lite model name>")
    assert is_valid_key("AIzaSyD-actual-api-key-test")

    # In execution: Gemini with placeholder key raises LLMConfigError, no silent fallback
    monkeypatch.setattr(settings, "llm_provider", "gemini")
    monkeypatch.setattr(settings, "gemini_api_key", "your_gemini_api_key_here")
    monkeypatch.setattr(settings, "llm_fallback_to_ollama", True)
    with pytest.raises(LLMConfigError, match="Gemini API key is not configured or is a placeholder"):
        generate("sys", "user")

    # Groq with placeholder key raises LLMConfigError
    monkeypatch.setattr(settings, "llm_provider", "groq")
    monkeypatch.setattr(settings, "groq_api_key", "your_groq_api_key_here")
    with pytest.raises(LLMConfigError, match="Groq API key is not configured or is a placeholder"):
        generate("sys", "user")


def test_startup_validation_warning(caplog, monkeypatch):
    import logging
    from app.services.llm import validate_llm_startup

    monkeypatch.setattr(settings, "llm_provider", "gemini")
    monkeypatch.setattr(settings, "gemini_api_key", "your_gemini_api_key_here")
    monkeypatch.setattr(settings, "llm_fallback_to_ollama", True)

    with caplog.at_level(logging.WARNING):
        validate_llm_startup()
        assert "Gemini selected but GEMINI_API_KEY missing — falling back to Ollama" in caplog.text

    caplog.clear()
    monkeypatch.setattr(settings, "llm_fallback_to_ollama", False)
    with caplog.at_level(logging.WARNING):
        validate_llm_startup()
        assert "fallback to Ollama is disabled" in caplog.text

    caplog.clear()
    monkeypatch.setattr(settings, "gemini_api_key", "AIzaSyD-valid-key")
    with caplog.at_level(logging.WARNING):
        validate_llm_startup()
        assert "Gemini selected" not in caplog.text

    # Groq warning checks
    caplog.clear()
    monkeypatch.setattr(settings, "llm_provider", "groq")
    monkeypatch.setattr(settings, "groq_api_key", None)
    monkeypatch.setattr(settings, "llm_fallback_to_ollama", True)
    with caplog.at_level(logging.WARNING):
        validate_llm_startup()
        assert "Groq selected but GROQ_API_KEY missing — falling back to Ollama" in caplog.text

    caplog.clear()
    monkeypatch.setattr(settings, "llm_fallback_to_ollama", False)
    with caplog.at_level(logging.WARNING):
        validate_llm_startup()
        assert "Groq selected but GROQ_API_KEY missing — fallback to Ollama is disabled" in caplog.text


def test_gemini_model_sanitization():
    from app.core.config import Settings
    s1 = Settings(gemini_model="<AI Studio mein dikhne wala Flash-Lite model name>")
    assert s1.gemini_model == "gemini-3.5-flash-lite"

    s2 = Settings(gemini_model="your_model_here")
    assert s2.gemini_model == "gemini-3.5-flash-lite"

    s3 = Settings(gemini_model="  ")
    assert s3.gemini_model == "gemini-3.5-flash-lite"

    s4 = Settings(gemini_model="gemini-2.0-flash")
    assert s4.gemini_model == "gemini-2.0-flash"


def test_lifespan_validation(caplog):
    import logging
    from starlette.testclient import TestClient
    from app.main import app

    with caplog.at_level(logging.WARNING):
        with TestClient(app) as test_client:
            res = test_client.get("/health")
            assert res.status_code == 200


def test_list_gemini_models_script(monkeypatch, capsys):
    from app.scripts.list_gemini_models import main

    # 1. Missing key
    monkeypatch.setattr(settings, "gemini_api_key", None)
    with pytest.raises(SystemExit) as exc:
        main()
    assert exc.value.code == 1
    out = capsys.readouterr().out
    assert "GEMINI_API_KEY is not set" in out

    # 2. Key set, success
    monkeypatch.setattr(settings, "gemini_api_key", "valid-key")
    with patch("google.genai.Client") as mock_cls:
        client_mock = MagicMock()
        mock_cls.return_value = client_mock
        m1 = MagicMock()
        m1.name = "models/gemini-3.5-flash-lite"
        m2 = MagicMock()
        m2.name = "models/gemini-pro"
        client_mock.models.list.return_value = [m1, m2]

        main()
        out = capsys.readouterr().out
        assert "Available Gemini Models" in out
        assert "gemini-3.5-flash-lite" in out
        assert "gemini-pro" in out

    # 3. Key set, Google API error
    with patch("google.genai.Client", side_effect=Exception("API Error")):
        with pytest.raises(SystemExit) as exc:
            main()
        assert exc.value.code == 1
        out = capsys.readouterr().out
        assert "Error contacting Google AI Studio" in out


def test_gemini_503_retries_on_flash_lite_fallback(monkeypatch):
    monkeypatch.setattr(settings, "llm_provider", "gemini")
    monkeypatch.setattr(settings, "gemini_api_key", "valid-key")
    monkeypatch.setattr(settings, "gemini_model", "gemini-3.5-flash-lite")
    monkeypatch.setattr(settings, "llm_fallback_to_ollama", False)

    with patch("google.genai.Client") as mock_cls:
        client_mock = MagicMock()
        mock_cls.return_value = client_mock

        e503 = Exception("503 UNAVAILABLE. This model is currently experiencing high demand.")
        e503.code = 503

        def side_effect(*, model, contents, config):
            if model == "gemini-3.5-flash-lite":
                raise e503
            return MagicMock(text="Fast fallback reply")

        client_mock.models.generate_content.side_effect = side_effect
        res = generate("sys", "user")
        assert res == "Fast fallback reply"
        assert client_mock.models.generate_content.call_count == 2




def test_gemini_401_invalid_key_raises_config_error(monkeypatch):
    monkeypatch.setattr(settings, "llm_provider", "gemini")
    monkeypatch.setattr(settings, "gemini_api_key", "invalid-key")
    monkeypatch.setattr(settings, "llm_fallback_to_ollama", True)

    with patch("google.genai.Client") as mock_cls:
        client_mock = MagicMock()
        mock_cls.return_value = client_mock
        err = Exception("API_KEY_INVALID: API key not valid. Please pass a valid API key.")
        err.code = 401
        client_mock.models.generate_content.side_effect = err

        # 401 must raise LLMConfigError and NOT fall back silently
        with pytest.raises(LLMConfigError, match="Gemini API key is invalid"):
            generate("sys", "user")


def test_gemini_404_model_not_found_handling(monkeypatch):
    monkeypatch.setattr(settings, "llm_provider", "gemini")
    monkeypatch.setattr(settings, "gemini_api_key", "valid-key")

    with patch("google.genai.Client") as mock_cls:
        client_mock = MagicMock()
        mock_cls.return_value = client_mock
        err = Exception("ClientError: 404 NOT_FOUND. models/non-existent is not found.")
        err.code = 404
        client_mock.models.generate_content.side_effect = err

        # Case 1: Fallback enabled -> Falls back to Ollama
        monkeypatch.setattr(settings, "llm_fallback_to_ollama", True)
        with patch("app.services.llm._generate_ollama", return_value="ollama fallback reply") as mock_ollama:
            reply = generate("sys", "user")
            assert reply == "ollama fallback reply"
            mock_ollama.assert_called_once()

        # Case 2: Fallback disabled -> Raises LLMUnavailableError with helpful guidance
        monkeypatch.setattr(settings, "llm_fallback_to_ollama", False)
        with pytest.raises(LLMUnavailableError, match="Set GEMINI_MODEL to a model available in your AI Studio"):
            generate("sys", "user")


def test_gemini_safety_blocked_response(monkeypatch):
    monkeypatch.setattr(settings, "llm_provider", "gemini")
    monkeypatch.setattr(settings, "gemini_api_key", "valid-key")
    monkeypatch.setattr(settings, "llm_fallback_to_ollama", False)

    with patch("google.genai.Client") as mock_cls:
        client_mock = MagicMock()
        mock_cls.return_value = client_mock
        candidate = MagicMock()
        candidate.finish_reason = "SAFETY"
        response_mock = MagicMock(text=None, candidates=[candidate])
        client_mock.models.generate_content.return_value = response_mock

        reply = generate("sys", "user")
        assert "safety filters" in reply.lower()


def test_key_material_never_leaks(client, monkeypatch):
    secret_gemini = "AIzaSyD_TEST_SECRET_KEY_12345"
    monkeypatch.setattr(settings, "llm_provider", "gemini")
    monkeypatch.setattr(settings, "gemini_api_key", secret_gemini)

    resp = client.get("/api/llm/status")
    assert resp.status_code == 200
    data = resp.json()

    assert data["provider"] == "gemini"
    assert data["configured"] is True
    # Crucial assertion: Key never appears in response body or headers
    assert secret_gemini not in resp.text
    for h, v in resp.headers.items():
        assert secret_gemini not in v


def test_backward_compatible_aliases(monkeypatch):
    from app.core.config import Settings

    # Check property aliases on active settings
    assert settings.repos_storage_dir == settings.repo_storage_path
    assert settings.documents_storage_dir == settings.document_storage_path
    assert settings.chroma_persist_directory == settings.chroma_db_path

    # Check instantiation with legacy variable names
    legacy_s = Settings(
        REPO_STORAGE_PATH="./custom/repos",
        CHROMA_DB_PATH="./custom/chroma",
        DOCUMENT_STORAGE_PATH="./custom/docs",
    )
    assert legacy_s.repo_storage_path == "./custom/repos"
    assert legacy_s.repos_storage_dir == "./custom/repos"
    assert legacy_s.chroma_db_path == "./custom/chroma"
    assert legacy_s.chroma_persist_directory == "./custom/chroma"
    assert legacy_s.document_storage_path == "./custom/docs"
    assert legacy_s.documents_storage_dir == "./custom/docs"

    # Check instantiation with new variable names
    new_s = Settings(
        REPOS_STORAGE_DIR="./new/repos",
        CHROMA_PERSIST_DIRECTORY="./new/chroma",
        DOCUMENTS_STORAGE_DIR="./new/docs",
    )
    assert new_s.repos_storage_dir == "./new/repos"
    assert new_s.chroma_persist_directory == "./new/chroma"
    assert new_s.documents_storage_dir == "./new/docs"


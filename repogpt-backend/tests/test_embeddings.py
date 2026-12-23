from app.services.embeddings import embed_text, embed_batch


def test_embed_text_returns_a_vector():
    vector = embed_text("def login(): pass")
    assert isinstance(vector, list)
    assert len(vector) > 0
    assert all(isinstance(x, float) for x in vector)


def test_embed_batch_returns_one_vector_per_input():
    vectors = embed_batch(["chunk one", "chunk two", "chunk three"])
    assert len(vectors) == 3
    assert len(vectors[0]) == len(vectors[1])


def test_embed_batch_handles_empty_list():
    assert embed_batch([]) == []


def test_model_is_loaded_only_once(monkeypatch):
    """
    lru_cache should mean the (expensive) model constructor only runs
    once even across many embed calls — this is what makes repeated
    queries fast instead of reloading the model every time.
    """
    from app.services import embeddings

    call_count = {"n": 0}
    original_init = embeddings.SentenceTransformer.__init__

    def counting_init(self, model_name):
        call_count["n"] += 1
        original_init(self, model_name)

    monkeypatch.setattr(embeddings.SentenceTransformer, "__init__", counting_init)
    embeddings._get_model.cache_clear()

    embed_text("first call")
    embed_text("second call")
    embed_batch(["third", "fourth"])

    assert call_count["n"] == 1


def test_warmup_embeddings_handles_errors_safely(monkeypatch):
    from app.services import embeddings

    embeddings._get_model.cache_clear()
    with monkeypatch.context() as m:
        m.setattr(embeddings, "_get_model", lambda: (_ for _ in ()).throw(RuntimeError("boom")))
        # Should log a warning and never raise
        embeddings.warmup_embeddings()

    embeddings._get_model.cache_clear()
    embeddings.warmup_embeddings()


def test_resolve_embedding_device_and_batch_size(monkeypatch, caplog):
    from types import SimpleNamespace
    import sys
    from app.core.config import settings
    from app.services import embeddings

    fake_torch_cuda = SimpleNamespace(
        cuda=SimpleNamespace(is_available=lambda: True),
    )
    monkeypatch.setitem(sys.modules, "torch", fake_torch_cuda)

    monkeypatch.setattr(settings, "embedding_device", "auto")
    assert embeddings.resolve_embedding_device() == "cuda"
    assert embeddings.get_effective_local_batch_size("cuda") == settings.embedding_batch_size_gpu

    monkeypatch.setattr(settings, "embedding_device", "cpu")
    assert embeddings.resolve_embedding_device() == "cpu"
    assert embeddings.get_effective_local_batch_size("cpu") == settings.embedding_batch_size_cpu

    fake_torch_cpu = SimpleNamespace(
        cuda=SimpleNamespace(is_available=lambda: False),
    )
    monkeypatch.setitem(sys.modules, "torch", fake_torch_cpu)
    monkeypatch.setattr(settings, "embedding_device", "cuda")
    with caplog.at_level("WARNING"):
        assert embeddings.resolve_embedding_device() == "cpu"
    assert "falling back to CPU" in caplog.text


def test_embed_batch_sorts_by_length_and_restores_original_order(monkeypatch):
    import numpy as np
    from app.core.config import settings
    from app.services import embeddings

    seen_encode_texts = []

    class RecordingModel:
        def encode(self, texts, **kwargs):
            seen_encode_texts.append(list(texts))
            return np.array([[float(len(t)), 0.0, 0.0] for t in texts])

    embeddings._get_model.cache_clear()
    monkeypatch.setattr(settings, "embedding_provider", "local")
    monkeypatch.setattr(embeddings, "_build_local_model", lambda device: RecordingModel())

    inputs = ["very long sentence " * 10, "hi", "medium length text"]
    vectors = embeddings.embed_batch(inputs)

    # Shortest-first order passed to model.encode
    assert [len(t) for t in seen_encode_texts[0]] == sorted(len(t) for t in inputs)
    # Output restored to caller's original order
    assert [v[0] for v in vectors] == [float(len(t)) for t in inputs]


def test_gemini_embedding_provider_batches_normalizes_and_handles_errors(monkeypatch):
    from types import SimpleNamespace
    from unittest.mock import patch
    import math
    import pytest
    from app.core.config import settings
    from app.services import embeddings

    monkeypatch.setattr(settings, "embedding_provider", "gemini")
    monkeypatch.setattr(settings, "gemini_embedding_model", "gemini-embedding-001")
    monkeypatch.setattr(settings, "gemini_embedding_batch_size", 2)
    monkeypatch.setattr(settings, "embedding_dimension", 768)

    # Missing key fails cleanly without leaking secrets
    monkeypatch.setattr(settings, "gemini_api_key", None)
    with pytest.raises(embeddings.EmbeddingProviderError, match="GEMINI_API_KEY"):
        embeddings.embed_batch(["hello"])

    monkeypatch.setattr(settings, "gemini_api_key", "fake-gemini-key")
    recorded_calls = []

    class FakeModels:
        def embed_content(self, *, model, contents, config):
            recorded_calls.append((model, list(contents), config))
            embs = [
                SimpleNamespace(values=[3.0, 4.0] + [0.0] * 766)
                for _ in contents
            ]
            return SimpleNamespace(embeddings=embs)

    fake_client = SimpleNamespace(models=FakeModels())

    with patch("google.genai.Client", return_value=fake_client):
        vecs = embeddings.embed_batch(["a", "b", "c"])
        assert len(vecs) == 3
        assert len(recorded_calls) == 2  # split into batches of 2 and 1
        assert recorded_calls[0][0] == "gemini-embedding-001"
        # L2 normalized: [3, 4, 0...] -> [0.6, 0.8, 0...]
        assert math.isclose(vecs[0][0], 0.6, rel_tol=1e-6)
        assert math.isclose(vecs[0][1], 0.8, rel_tol=1e-6)

        q_vec = embeddings.embed_text("search query")
        assert len(q_vec) == 768

    # 429 rate-limit maps to clean EmbeddingProviderError
    class RateLimitModels:
        def embed_content(self, **kwargs):
            raise RuntimeError("429 RESOURCE_EXHAUSTED quota")

    with patch("google.genai.Client", return_value=SimpleNamespace(models=RateLimitModels())):
        with pytest.raises(embeddings.EmbeddingProviderError, match="rate limit"):
            embeddings.embed_batch(["x"])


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


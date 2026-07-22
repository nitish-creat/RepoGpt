"""
Phase 5: Embedding Generation

Converts text (code chunks OR a user's query) into vectors using a single
shared embedding model. This is deliberately the ONE place in the codebase
that touches the embedding model — both ingestion (Phase 5) and querying
(Phase 7) call through here, so they can never accidentally drift onto
different models. See Q11 in the revision notes for why that matters.

Uses sentence-transformers, which runs locally — no API key, no per-call
cost, works offline once the model is downloaded the first time.
"""

from functools import lru_cache

from sentence_transformers import SentenceTransformer

from app.core.config import settings


@lru_cache(maxsize=1)
def _get_model() -> SentenceTransformer:
    """
    Loads the embedding model once and reuses it for every call.
    Loading a transformer model from disk takes a second or two — we do
    NOT want to pay that cost on every single embed_text() call, so this
    is cached process-wide (lru_cache with maxsize=1 acts like a lazy
    singleton here).
    """
    return SentenceTransformer(settings.embedding_model)


def embed_text(text: str) -> list[float]:
    """
    Embeds a single piece of text (one chunk, or one user query) into a
    vector. Always goes through _get_model() so ingestion and querying
    are guaranteed to use the exact same model.
    """
    model = _get_model()
    vector = model.encode(text, convert_to_numpy=True, normalize_embeddings=True)
    return vector.tolist()


def embed_batch(texts: list[str]) -> list[list[float]]:
    """
    Embeds many chunks at once. Batching is significantly faster than
    calling embed_text() in a loop — the model processes multiple texts
    together instead of one at a time, which matters once a repo has
    hundreds of chunks (Phase 6 will call this, not embed_text, during
    ingestion).
    """
    if not texts:
        return []
    model = _get_model()
    vectors = model.encode(
        texts,
        convert_to_numpy=True,
        normalize_embeddings=True,
        batch_size=32,
        show_progress_bar=False,
    )
    return vectors.tolist()

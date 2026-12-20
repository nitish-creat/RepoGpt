"""
Phase 5: Embedding Generation

Converts text (code chunks OR a user's query) into vectors using a single
shared embedding model. This is deliberately the ONE place in the codebase
that touches the embedding model — both ingestion (Phase 5) and querying
(Phase 7) call through here, so they can never accidentally drift onto
different models.

Uses sentence-transformers, which runs locally — no API key, no per-call
cost, works offline once the model is downloaded the first time.
"""

import inspect
import logging
import threading
from typing import TYPE_CHECKING

if TYPE_CHECKING:
    from sentence_transformers import SentenceTransformer

from app.core.config import settings

logger = logging.getLogger(__name__)

_model_lock = threading.Lock()
_cached_model = None


def _clear_model_cache() -> None:
    global _cached_model
    with _model_lock:
        _cached_model = None


def _get_model():
    """
    Loads the embedding model once and reuses it for every call.
    Guarded by _model_lock so background warmup and concurrent HTTP requests
    never initialize SentenceTransformer/PyTorch meta tensors at the same time.

    Tries local_files_only=True first when supported so already-cached
    models skip HuggingFace Hub network roundtrips.
    """
    global _cached_model
    if _cached_model is not None:
        return _cached_model

    with _model_lock:
        if _cached_model is not None:
            return _cached_model

        from sentence_transformers import SentenceTransformer

        supports_local_only = (
            "local_files_only" in inspect.signature(SentenceTransformer.__init__).parameters
        )
        if supports_local_only:
            try:
                _cached_model = SentenceTransformer(settings.embedding_model, local_files_only=True)
                return _cached_model
            except Exception:
                pass
        _cached_model = SentenceTransformer(settings.embedding_model)
        return _cached_model


_get_model.cache_clear = _clear_model_cache


def warmup_embeddings() -> None:
    """Preloads the embedding model in the background so the first upload is instant."""
    try:
        _get_model()
        logger.info("Embedding model '%s' preloaded.", settings.embedding_model)
    except Exception as exc:
        logger.warning("Background embedding warmup failed: %s", exc)


def __getattr__(name: str):
    if name == "SentenceTransformer":
        from sentence_transformers import SentenceTransformer
        return SentenceTransformer
    raise AttributeError(f"module {__name__!r} has no attribute {name!r}")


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

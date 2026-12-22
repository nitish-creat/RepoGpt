"""
Phase 5: Embedding Generation

Converts text (code chunks OR a user's query) into vectors using a single
shared embedding model. This is deliberately the ONE place in the codebase
that touches the embedding model — both ingestion (Phase 5) and querying
(Phase 7) call through here, so they can never accidentally drift onto
different models.

Supports:
- local (`sentence-transformers`, default `all-mpnet-base-v2`, CPU or CUDA GPU)
- gemini (`gemini-embedding-001` via `google-genai` with `output_dimensionality=768`)
"""

import contextlib
import inspect
import logging
import math
import threading
from typing import TYPE_CHECKING, Optional

if TYPE_CHECKING:
    from sentence_transformers import SentenceTransformer

from app.core.config import is_valid_key, settings

logger = logging.getLogger(__name__)

_MAX_GEMINI_EMBED_CHARS = 6000


class EmbeddingProviderError(RuntimeError):
    """Raised when the configured embedding provider fails or is misconfigured."""


class _FairLock:
    """
    FIFO ticket lock so concurrent ingestion jobs interleave slice-by-slice
    on the single shared embedding model instead of starving each other.
    """

    def __init__(self) -> None:
        self._cond = threading.Condition()
        self._busy = False
        self._next_ticket = 0
        self._serving_ticket = 0

    def __enter__(self):
        with self._cond:
            my_ticket = self._next_ticket
            self._next_ticket += 1
            while self._busy or my_ticket != self._serving_ticket:
                self._cond.wait()
            self._busy = True
        return self

    def __exit__(self, exc_type, exc_val, exc_tb):
        with self._cond:
            self._busy = False
            self._serving_ticket += 1
            self._cond.notify_all()


_model_lock = threading.Lock()
_embed_lock = _FairLock()
_cached_model = None
_cached_device: Optional[str] = None


def get_active_embedding_model_name() -> str:
    """Returns the canonical embedding model identifier for the active provider."""
    if settings.embedding_provider == "gemini":
        return settings.gemini_embedding_model
    return settings.embedding_model


def resolve_embedding_device() -> str:
    """
    Picks 'cuda' when available for local embeddings (with EMBEDDING_DEVICE=auto|cpu|cuda override).
    Falls back cleanly to 'cpu' if CUDA is unavailable or requested without a GPU.
    """
    pref = (settings.embedding_device or "auto").lower()
    if pref == "cpu":
        return "cpu"

    cuda_available = False
    try:
        import torch

        cuda_available = bool(
            hasattr(torch, "cuda")
            and callable(getattr(torch.cuda, "is_available", None))
            and torch.cuda.is_available()
        )
    except Exception:
        cuda_available = False

    if pref == "cuda":
        if cuda_available:
            return "cuda"
        logger.warning(
            "EMBEDDING_DEVICE=cuda requested, but CUDA is unavailable; falling back to CPU."
        )
        return "cpu"

    return "cuda" if cuda_available else "cpu"


def get_effective_local_batch_size(device: str) -> int:
    if device == "cuda":
        return max(1, int(settings.embedding_batch_size_gpu))
    return max(1, int(settings.embedding_batch_size_cpu))


def _inference_context():
    try:
        import torch

        if hasattr(torch, "inference_mode") and callable(torch.inference_mode):
            return torch.inference_mode()
    except Exception:
        pass
    return contextlib.nullcontext()


def _clear_model_cache() -> None:
    global _cached_model, _cached_device
    with _model_lock:
        _cached_model = None
        _cached_device = None


def _build_local_model(device: str):
    from sentence_transformers import SentenceTransformer

    params = inspect.signature(SentenceTransformer.__init__).parameters
    accepts_kwargs = any(
        p.kind == inspect.Parameter.VAR_KEYWORD for p in params.values()
    )

    kwargs = {}
    if accepts_kwargs or "device" in params:
        kwargs["device"] = device

    model = None
    if accepts_kwargs or "local_files_only" in params:
        try:
            model = SentenceTransformer(
                settings.embedding_model,
                local_files_only=True,
                **kwargs,
            )
        except Exception:
            model = None

    if model is None:
        model = SentenceTransformer(settings.embedding_model, **kwargs)

    max_seq = int(getattr(settings, "embedding_max_seq_length", 256) or 0)
    if max_seq > 0 and hasattr(model, "max_seq_length"):
        model.max_seq_length = max_seq

    if device == "cuda" and hasattr(model, "half"):
        try:
            model = model.half()
        except Exception as exc:
            logger.warning("Could not switch CUDA embedding model to fp16: %s", exc)

    return model


def _get_model():
    """
    Loads the embedding model once and reuses it for every call.
    Guarded by _model_lock so background warmup and concurrent HTTP requests
    never initialize SentenceTransformer/PyTorch meta tensors at the same time.
    """
    global _cached_model, _cached_device
    if _cached_model is not None:
        return _cached_model

    with _model_lock:
        if _cached_model is not None:
            return _cached_model

        device = resolve_embedding_device()
        _cached_model = _build_local_model(device)
        _cached_device = device
        return _cached_model


_get_model.cache_clear = _clear_model_cache


def warmup_embeddings() -> None:
    """Preloads the local embedding model in the background so the first request is fast."""
    if settings.embedding_provider == "gemini":
        logger.info(
            "Embedding provider 'gemini' configured (model=%s, dim=%s).",
            settings.gemini_embedding_model,
            settings.embedding_dimension,
        )
        return

    try:
        model = _get_model()
        device = _cached_device or resolve_embedding_device()
        batch_size = get_effective_local_batch_size(device)
        seq_len = getattr(model, "max_seq_length", settings.embedding_max_seq_length)
        logger.info(
            "Embedding model '%s' preloaded on device=%s (batch_size=%s, max_seq_length=%s).",
            settings.embedding_model,
            device,
            batch_size,
            seq_len,
        )
    except Exception as exc:
        logger.warning("Background embedding warmup failed: %s", exc)


def __getattr__(name: str):
    if name == "SentenceTransformer":
        from sentence_transformers import SentenceTransformer

        return SentenceTransformer
    raise AttributeError(f"module {__name__!r} has no attribute {name!r}")


def _l2_normalize(vec: list[float]) -> list[float]:
    norm = math.sqrt(sum(x * x for x in vec))
    if norm <= 0.0:
        return [float(x) for x in vec]
    return [float(x) / norm for x in vec]


def _embed_gemini(texts: list[str], *, task_type: str) -> list[list[float]]:
    if not texts:
        return []
    if not is_valid_key(settings.gemini_api_key):
        raise EmbeddingProviderError(
            "GEMINI_API_KEY is missing or a placeholder while EMBEDDING_PROVIDER=gemini."
        )

    try:
        from google import genai
        from google.genai import types
    except ImportError as exc:
        raise EmbeddingProviderError("google-genai SDK is not installed.") from exc

    client = genai.Client(api_key=settings.gemini_api_key)
    batch_limit = max(1, min(int(settings.gemini_embedding_batch_size), 100))
    expected_dim = int(settings.embedding_dimension)

    results: list[list[float]] = []
    for start in range(0, len(texts), batch_limit):
        chunk_texts = [t[:_MAX_GEMINI_EMBED_CHARS] for t in texts[start : start + batch_limit]]
        try:
            resp = client.models.embed_content(
                model=settings.gemini_embedding_model,
                contents=chunk_texts,
                config=types.EmbedContentConfig(
                    output_dimensionality=expected_dim,
                    task_type=task_type,
                ),
            )
        except Exception as exc:
            msg = str(exc)
            low = msg.lower()
            if "429" in low or "resource_exhausted" in low or "rate" in low or "quota" in low:
                raise EmbeddingProviderError(
                    "Gemini embedding rate limit exceeded (Free tier cap is 100 items/min). "
                    "Retry shortly or switch EMBEDDING_PROVIDER=local."
                ) from exc
            if "401" in low or "403" in low or "api key" in low or "permission" in low:
                raise EmbeddingProviderError(
                    "Gemini embedding authentication failed. Verify GEMINI_API_KEY."
                ) from exc
            raise EmbeddingProviderError(f"Gemini embedding request failed: {exc}") from exc

        embeddings = getattr(resp, "embeddings", None) or []
        if len(embeddings) != len(chunk_texts):
            raise EmbeddingProviderError(
                f"Gemini embedding count mismatch: expected {len(chunk_texts)}, got {len(embeddings)}."
            )

        for emb in embeddings:
            vals = list(getattr(emb, "values", []) or [])
            if len(vals) != expected_dim:
                raise EmbeddingProviderError(
                    f"Gemini embedding dimension {len(vals)} does not match expected {expected_dim}."
                )
            results.append(_l2_normalize(vals))

    return results


def embed_text(text: str) -> list[float]:
    """
    Embeds a single piece of text (one chunk, or one user query) into a
    unit-normalized vector using the configured embedding provider.
    """
    if settings.embedding_provider == "gemini":
        return _embed_gemini([text], task_type="RETRIEVAL_QUERY")[0]

    with _embed_lock:
        model = _get_model()
        with _inference_context():
            vector = model.encode(text, convert_to_numpy=True, normalize_embeddings=True)
        return vector.tolist()


def embed_batch(texts: list[str]) -> list[list[float]]:
    """
    Embeds a batch of chunks using the active provider.

    For local embeddings, serializes inference on the single shared model via a
    fair FIFO lock, sorts inputs by length to minimize Transformer padding, and
    maps vectors back to the caller's original order.
    """
    if not texts:
        return []

    if settings.embedding_provider == "gemini":
        return _embed_gemini(texts, task_type="RETRIEVAL_DOCUMENT")

    order = sorted(range(len(texts)), key=lambda i: len(texts[i]))
    sorted_texts = [texts[i] for i in order]

    with _embed_lock:
        model = _get_model()
        device = _cached_device or resolve_embedding_device()
        batch_size = get_effective_local_batch_size(device)
        with _inference_context():
            encoded = model.encode(
                sorted_texts,
                convert_to_numpy=True,
                normalize_embeddings=True,
                batch_size=batch_size,
                show_progress_bar=False,
            )

    encoded_list = encoded.tolist()
    restored: list[list[float]] = [[] for _ in range(len(texts))]
    for sorted_pos, orig_idx in enumerate(order):
        restored[orig_idx] = encoded_list[sorted_pos]
    return restored

"""
LLM Provider Abstraction

Supports Ollama (default/local), Google Gemini (via google-genai), and Groq (via groq).
Dispatches on settings.llm_provider. Falls back to Ollama on rate-limit or service
unavailability if settings.llm_fallback_to_ollama is True.
"""

import logging
from typing import Optional

from app.core.config import settings, is_valid_key

logger = logging.getLogger(__name__)


class LLMError(Exception):
    """Base exception for all LLM errors."""
    pass


class LLMConfigError(LLMError):
    """Raised when an LLM provider is misconfigured (missing key, model, or SDK)."""
    pass


class LLMRateLimitError(LLMError):
    """Raised when an LLM provider returns a rate limit (HTTP 429)."""
    pass


class LLMUnavailableError(LLMError):
    """Raised when an LLM provider is unavailable (timeout, network, 404, or 5xx error)."""
    pass


def validate_llm_startup() -> None:
    """
    Validates LLM configuration at application startup without crashing.
    Logs one clear warning if keys are missing or placeholders.
    """
    provider = settings.llm_provider
    if provider == "gemini":
        if not is_valid_key(settings.gemini_api_key):
            if settings.llm_fallback_to_ollama:
                logger.warning(
                    "Gemini selected but GEMINI_API_KEY missing — falling back to Ollama"
                )
            else:
                logger.warning(
                    "Gemini selected but GEMINI_API_KEY missing — fallback to Ollama is disabled"
                )
    elif provider == "groq":
        if not is_valid_key(settings.groq_api_key):
            if settings.llm_fallback_to_ollama:
                logger.warning(
                    "Groq selected but GROQ_API_KEY missing — falling back to Ollama"
                )
            else:
                logger.warning(
                    "Groq selected but GROQ_API_KEY missing — fallback to Ollama is disabled"
                )


def _generate_ollama(
    system: str,
    user: str,
    *,
    temperature: float = 0.15,
    max_tokens: int = 600,
    json_mode: bool = False,
) -> str:
    """Ollama local model adapter."""
    try:
        import ollama
    except ImportError as e:
        raise LLMConfigError(f"Ollama package is not installed: {e}") from e

    if (
        hasattr(ollama, "Client")
        and settings.ollama_host
        and settings.ollama_host != "http://localhost:11434"
    ):
        client = ollama.Client(host=settings.ollama_host)
        chat_func = client.chat
    else:
        chat_func = ollama.chat

    messages = []
    if system:
        messages.append({"role": "system", "content": system})
    messages.append({"role": "user", "content": user})

    options = {
        "temperature": temperature,
        "num_predict": max_tokens,
    }
    kwargs = {
        "model": settings.ollama_model,
        "messages": messages,
        "options": options,
    }
    if json_mode:
        kwargs["format"] = "json"

    try:
        response = chat_func(**kwargs)
        return response["message"]["content"]
    except Exception as e:
        err_str = str(e).lower()
        if "connect" in err_str or "connection" in err_str or "timed out" in err_str:
            raise LLMUnavailableError(
                f"Could not connect to Ollama at {settings.ollama_host}. Is Ollama running locally?"
            ) from e
        if "not found" in err_str and "model" in err_str:
            raise LLMUnavailableError(
                f"Ollama model '{settings.ollama_model}' not found. Please run 'ollama pull {settings.ollama_model}'."
            ) from e
        raise LLMUnavailableError(f"Ollama generation failed: {e}") from e


def _generate_gemini(
    system: str,
    user: str,
    *,
    temperature: float = 0.15,
    max_tokens: int = 600,
    json_mode: bool = False,
) -> str:
    """Google Gemini adapter using the official google-genai SDK."""
    if not is_valid_key(settings.gemini_api_key):
        raise LLMConfigError("Gemini API key is not configured or is a placeholder")

    try:
        from google import genai
        from google.genai import types
    except ImportError as e:
        raise LLMConfigError("google-genai SDK is not installed") from e

    try:
        http_opts = types.HttpOptions(
            timeout=max(5000, int(settings.llm_timeout_seconds * 1000)),
            retry_options=types.HttpRetryOptions(
                attempts=2,
                initial_delay=0.5,
                max_delay=2.0,
            ),
        )
        client = genai.Client(api_key=settings.gemini_api_key, http_options=http_opts)
    except TypeError:
        client = genai.Client(api_key=settings.gemini_api_key)

    config_params = {
        "temperature": temperature,
        "max_output_tokens": max_tokens,
    }
    if system:
        config_params["system_instruction"] = system
    if json_mode:
        config_params["response_mime_type"] = "application/json"

    config = types.GenerateContentConfig(**config_params)

    def _call_model(model_name: str):
        return client.models.generate_content(
            model=model_name,
            contents=user,
            config=config,
        )

    try:
        try:
            response = _call_model(settings.gemini_model)
        except Exception as primary_exc:
            p_code = getattr(primary_exc, "code", None) or getattr(primary_exc, "status_code", None)
            p_msg = str(primary_exc).lower()
            is_transient_overload = (
                p_code in (429, 500, 502, 503, 504)
                or "unavailable" in p_msg
                or "high demand" in p_msg
            )
            fallback_model = "gemini-3.1-flash-lite"
            if is_transient_overload and settings.gemini_model != fallback_model:
                logger.warning(
                    "Gemini model '%s' returned transient overload (%s); retrying once with '%s'",
                    settings.gemini_model,
                    p_code or "error",
                    fallback_model,
                )
                response = _call_model(fallback_model)
            else:
                raise

        # Handle safety or recitation blocks gracefully
        if not response.text and hasattr(response, "candidates") and response.candidates:
            finish_reason = getattr(response.candidates[0], "finish_reason", None)
            if finish_reason and str(finish_reason).upper() in ("SAFETY", "BLOCKED", "RECITATION"):
                return "The response was flagged by safety filters and could not be generated."

        return response.text or ""
    except Exception as e:
        err_str = str(e).lower()
        status_code = getattr(e, "code", None) or getattr(e, "status_code", None)

        # 401 / 403 / API key issues -> LLMConfigError
        if (
            status_code in (401, 403)
            or "api_key_invalid" in err_str
            or "api key not valid" in err_str
            or "unauthenticated" in err_str
            or "permission_denied" in err_str
        ):
            raise LLMConfigError("Gemini API key is invalid or unauthorized") from e

        # 404 / Model not found -> LLMUnavailableError with clear guidance
        if status_code == 404 or "not found" in err_str or "not_found" in err_str:
            raise LLMUnavailableError(
                f"Set GEMINI_MODEL to a model available in your AI Studio (e.g. gemini-3.5-flash-lite). Model '{settings.gemini_model}' was not found."
            ) from e

        # 429 / Quota / Rate limit -> LLMRateLimitError
        if (
            status_code == 429
            or "rate" in err_str
            or "quota" in err_str
            or "resource_exhausted" in err_str
        ):
            raise LLMRateLimitError(f"Gemini rate limit exceeded: {e}") from e

        # 5xx / Timeout / Network -> LLMUnavailableError
        if (
            status_code in (500, 502, 503, 504)
            or "timeout" in err_str
            or "timed out" in err_str
            or "unavailable" in err_str
            or "connect" in err_str
        ):
            raise LLMUnavailableError(f"Gemini service unavailable: {e}") from e

        raise LLMUnavailableError(f"Gemini generation error: {e}") from e


def _generate_groq(
    system: str,
    user: str,
    *,
    temperature: float = 0.15,
    max_tokens: int = 600,
    json_mode: bool = False,
) -> str:
    """Groq adapter using the official groq SDK."""
    if not is_valid_key(settings.groq_api_key):
        raise LLMConfigError("Groq API key is not configured or is a placeholder")

    try:
        import groq
    except ImportError as e:
        raise LLMConfigError("groq SDK is not installed") from e

    client = groq.Groq(
        api_key=settings.groq_api_key,
        timeout=settings.llm_timeout_seconds,
    )

    messages = []
    if system:
        messages.append({"role": "system", "content": system})
    messages.append({"role": "user", "content": user})

    kwargs = {
        "model": settings.groq_model,
        "messages": messages,
        "temperature": temperature,
        "max_tokens": max_tokens,
    }
    if json_mode:
        kwargs["response_format"] = {"type": "json_object"}

    try:
        completion = client.chat.completions.create(**kwargs)
        return completion.choices[0].message.content or ""
    except Exception as e:
        err_str = str(e).lower()
        status_code = getattr(e, "status_code", None)
        if status_code in (401, 403) or "invalid_api_key" in err_str:
            raise LLMConfigError("Groq API key is invalid or unauthorized") from e
        if (
            status_code == 429
            or "rate" in err_str
            or "quota" in err_str
            or "rate_limit" in err_str
        ):
            raise LLMRateLimitError(f"Groq rate limit exceeded: {e}") from e
        if (
            status_code in (500, 502, 503, 504)
            or "timeout" in err_str
            or "timed out" in err_str
            or "connection" in err_str
            or "unavailable" in err_str
        ):
            raise LLMUnavailableError(f"Groq service unavailable: {e}") from e
        raise LLMUnavailableError(f"Groq generation error: {e}") from e


def generate(
    system: str,
    user: str,
    *,
    temperature: float = 0.15,
    max_tokens: int = 600,
    json_mode: bool = False,
) -> str:
    """
    Main entry point for generating text or JSON from the configured LLM provider.
    Dispatches on settings.llm_provider ('ollama', 'gemini', 'groq').
    Falls back to Ollama once on LLMRateLimitError or LLMUnavailableError if
    settings.llm_fallback_to_ollama is True. Never falls back on LLMConfigError.
    """
    provider = settings.llm_provider
    if provider == "gemini":
        adapter = _generate_gemini
    elif provider == "groq":
        adapter = _generate_groq
    elif provider == "ollama":
        adapter = _generate_ollama
    else:
        raise LLMConfigError(f"Unknown LLM provider: {provider}")

    try:
        return adapter(
            system,
            user,
            temperature=temperature,
            max_tokens=max_tokens,
            json_mode=json_mode,
        )
    except (LLMRateLimitError, LLMUnavailableError) as e:
        if provider != "ollama" and settings.llm_fallback_to_ollama:
            logger.warning(
                "LLM provider '%s' failed with %s; falling back to Ollama",
                provider,
                type(e).__name__,
            )
            return _generate_ollama(
                system,
                user,
                temperature=temperature,
                max_tokens=max_tokens,
                json_mode=json_mode,
            )
        raise

from fastapi import APIRouter
from app.core.config import settings, is_valid_key

router = APIRouter(prefix="/api/llm", tags=["llm"])


@router.get("/status")
def get_llm_status():
    """
    Returns the current LLM provider, active model name, configuration status,
    and whether fallback to Ollama is active. Never returns API keys.
    """
    provider = settings.llm_provider
    if provider == "gemini":
        model = settings.gemini_model
        configured = is_valid_key(settings.gemini_api_key)
    elif provider == "groq":
        model = settings.groq_model
        configured = is_valid_key(settings.groq_api_key)
    else:
        model = settings.ollama_model
        configured = True

    return {
        "provider": provider,
        "model": model,
        "configured": configured,
        "fallback_enabled": settings.llm_fallback_to_ollama,
    }

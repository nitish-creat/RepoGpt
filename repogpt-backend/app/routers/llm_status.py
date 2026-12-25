from fastapi import APIRouter, Depends
from app.core.config import settings, is_valid_key
from app.core.rate_limit import enforce_public_ip_rate_limit

router = APIRouter(prefix="/api/llm", tags=["llm"])


@router.get("/status", dependencies=[Depends(enforce_public_ip_rate_limit)])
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

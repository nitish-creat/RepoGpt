from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from app.core.config import settings
from app.services.llm import LLMConfigError, LLMRateLimitError, LLMUnavailableError
from app.services.query_pipeline import answer_question

router = APIRouter(prefix="/api/query", tags=["query"])


class HistoryTurn(BaseModel):
    role: str
    text: str


class QueryRequest(BaseModel):
    repo_id: str
    question: str
    top_k: int = 8
    history: list[HistoryTurn] = Field(default_factory=list)


@router.post("")
def query_repo(payload: QueryRequest):
    """
    Phase 7-11 end to end: embeds the question, searches this repo's
    ChromaDB collection, builds context, calls the LLM, and verifies
    citations before returning. This is what the chat UI calls.
    """
    try:
        history_dicts = [t.model_dump() for t in payload.history] if payload.history else None
        result = answer_question(
            payload.repo_id,
            payload.question,
            payload.top_k,
            history=history_dicts,
        )
    except ValueError as e:
        raise HTTPException(status_code=404, detail=str(e))
    except LLMRateLimitError as e:
        raise HTTPException(status_code=429, detail=str(e))
    except LLMConfigError:
        raise HTTPException(status_code=503, detail="LLM provider not configured")
    except LLMUnavailableError as e:
        raise HTTPException(status_code=503, detail=str(e))
    except Exception as e:
        err_msg = str(e)
        if "connection" in err_msg.lower() or "connect" in err_msg.lower():
            raise HTTPException(
                status_code=503,
                detail=f"Could not connect to Ollama at {settings.ollama_host}. Is Ollama running locally?",
            )
        if "not found" in err_msg.lower() and "model" in err_msg.lower():
            raise HTTPException(
                status_code=500,
                detail=f"Ollama model '{settings.ollama_model}' not found. Please run 'ollama pull {settings.ollama_model}'.",
            )
        raise HTTPException(status_code=500, detail=f"LLM query failed: {err_msg}")

    return result

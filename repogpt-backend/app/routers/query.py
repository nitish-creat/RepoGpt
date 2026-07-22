from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from app.services.query_pipeline import answer_question

router = APIRouter(prefix="/api/query", tags=["query"])


class QueryRequest(BaseModel):
    repo_id: str
    question: str
    top_k: int = 5


@router.post("")
def query_repo(payload: QueryRequest):
    """
    Phase 7-11 end to end: embeds the question, searches this repo's
    ChromaDB collection, builds context, calls the LLM, and verifies
    citations before returning. This is what the chat UI will call.
    """
    try:
        result = answer_question(payload.repo_id, payload.question, payload.top_k)
    except ValueError as e:
        # Raised by search_chunks when the repo hasn't been ingested yet
        raise HTTPException(status_code=404, detail=str(e))

    return result

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from app.services.repo_clone import clone_repo, RepoCloneError
from app.services.file_filter import get_filtering_summary
from app.services.chunker import chunk_repo
from app.services.vector_store import store_chunks

router = APIRouter(prefix="/api/ingest", tags=["ingestion"])


class IngestRequest(BaseModel):
    repo_url: str = Field(..., examples=["https://github.com/psf/requests"])


@router.post("/repo")
def ingest_repo(payload: IngestRequest):
    """
    Full ingestion pipeline, Phases 1-6:
    clone -> filter -> AST parse -> chunk -> embed -> store in ChromaDB.

    Returns repo_id, which the frontend then uses for /api/query calls.
    """
    try:
        clone_result = clone_repo(payload.repo_url)
    except RepoCloneError as e:
        raise HTTPException(status_code=400, detail=str(e))

    repo_id = clone_result["repo_id"]
    local_path = clone_result["local_path"]

    filtering_summary = get_filtering_summary(local_path)

    # Phases 3+4: AST parse + chunk every source file in the repo
    chunks = chunk_repo(local_path)

    # Phase 5+6: embed every chunk and store in this repo's ChromaDB collection
    storage_result = store_chunks(repo_id, chunks)

    return {
        "repo_id": repo_id,
        "already_cloned": clone_result["already_cloned"],
        "filtering_summary": filtering_summary,
        "chunks_created": len(chunks),
        "chunks_stored": storage_result["chunks_stored"],
    }

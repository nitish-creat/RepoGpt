import threading
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from app.services.repo_clone import clone_repo, RepoCloneError, _repo_id_from_url
from app.services.file_filter import get_filtering_summary
from app.services.chunker import chunk_repo
from app.services.vector_store import store_chunks, get_collection_count

router = APIRouter(prefix="/api/ingest", tags=["ingestion"])

_repo_locks: dict[str, threading.Lock] = {}
_locks_guard = threading.Lock()


def _get_repo_lock(repo_id: str) -> threading.Lock:
    with _locks_guard:
        lock = _repo_locks.get(repo_id)
        if lock is None:
            lock = threading.Lock()
            _repo_locks[repo_id] = lock
        return lock


class IngestRequest(BaseModel):
    repo_url: str = Field(..., examples=["https://github.com/psf/requests"])


@router.post("/repo")
def ingest_repo(payload: IngestRequest):
    """
    Full ingestion pipeline, Phases 1-6:
    clone -> filter -> AST parse -> chunk -> embed -> store in ChromaDB.

    Returns repo_id, which the frontend then uses for /api/query calls.
    """
    url = payload.repo_url.strip()
    if not (url.startswith("https://") or url.startswith("http://") or url.startswith("git@")):
        raise HTTPException(
            status_code=400,
            detail="Invalid repository URL. Please provide a valid Git repository URL (e.g. https://github.com/owner/repo).",
        )

    repo_key = _repo_id_from_url(url)
    with _get_repo_lock(repo_key):
        try:
            clone_result = clone_repo(url)
        except RepoCloneError as e:
            raise HTTPException(status_code=400, detail=str(e))

        repo_id = clone_result["repo_id"]
        local_path = clone_result["local_path"]

        try:
            filtering_summary = get_filtering_summary(local_path)
            if clone_result["already_cloned"]:
                existing_count = get_collection_count(repo_id)
                if existing_count > 0:
                    return {
                        "repo_id": repo_id,
                        "repo_url": url,
                        "already_cloned": True,
                        "filtering_summary": filtering_summary,
                        "chunks_created": existing_count,
                        "chunks_stored": existing_count,
                    }
            chunks = chunk_repo(local_path)
            storage_result = store_chunks(repo_id, chunks)
        except Exception as e:
            raise HTTPException(status_code=500, detail=f"Ingestion processing failed: {e}")

        return {
            "repo_id": repo_id,
            "repo_url": url,
            "already_cloned": clone_result["already_cloned"],
            "filtering_summary": filtering_summary,
            "chunks_created": len(chunks),
            "chunks_stored": storage_result["chunks_stored"],
        }

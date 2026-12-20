from pathlib import Path
from fastapi import APIRouter, HTTPException, Query

from app.core.config import settings
from app.services.file_reader import (
    get_file_content,
    FileNotFoundInRepoError,
    UnsafePathError,
    FileReadError,
)
from app.services.vector_store import delete_collection
from app.services.repo_clone import delete_repo, _safe_rmtree

router = APIRouter(prefix="/api/repo", tags=["files"])


@router.get("/{repo_id}/file")
def read_file(repo_id: str, path: str = Query(..., description="File path relative to the repo root")):
    """
    Returns the full raw content of one file from an already-ingested
    repo — used when the user clicks a source citation in the chat UI to
    view that file, like opening it in an editor panel.
    """
    try:
        return get_file_content(repo_id, path)
    except UnsafePathError as e:
        # Deliberately vague to the client — don't confirm/deny details
        # about the filesystem structure to whatever sent this request.
        raise HTTPException(status_code=400, detail="Invalid file path.")
    except FileNotFoundInRepoError as e:
        raise HTTPException(status_code=404, detail=str(e))
    except FileReadError as e:
        raise HTTPException(status_code=413, detail=str(e))


@router.delete("/{repo_id}")
def remove_repo(repo_id: str):
    """
    Fully removes a repo's backend data — both the ChromaDB vector
    collection and the cloned files on disk. Called by the frontend when
    the user deletes a chat from the sidebar, so that re-ingesting the
    same repo later starts completely fresh.
    """
    delete_collection(repo_id)
    if repo_id.startswith("doc_"):
        doc_root = Path(settings.document_storage_path).resolve()
        doc_path = (doc_root / repo_id).resolve()
        if doc_root in doc_path.parents and doc_path.exists():
            _safe_rmtree(doc_path)
    else:
        delete_repo(repo_id)
    return {"deleted": repo_id}


import uuid

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.api.v1.schemas import SourceResponse, SourceUpdate
from app.auth import CurrentUser, get_current_user
from app.db.repositories import delete_source, list_sources, update_source
from app.db.session import get_db

router = APIRouter(tags=["v1-sources"])


@router.get("/notebooks/{notebook_id}/sources", response_model=list[SourceResponse])
def list_notebook_sources(
    notebook_id: uuid.UUID,
    current_user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    sources = list_sources(db, current_user.id, notebook_id)
    if sources is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Notebook not found")
    return sources


@router.patch("/sources/{source_id}", response_model=SourceResponse)
def patch_source(
    source_id: uuid.UUID,
    payload: SourceUpdate,
    current_user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    src = update_source(
        db,
        current_user.id,
        source_id,
        enabled=payload.enabled,
        title=payload.title,
    )
    if src is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Source not found")
    return src


@router.delete("/sources/{source_id}")
def remove_source(
    source_id: uuid.UUID,
    current_user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    deleted = delete_source(db, current_user.id, source_id)
    if not deleted:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Source not found")
    return {"deleted": str(source_id)}

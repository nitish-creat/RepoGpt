import uuid

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.api.v1.schemas import NotebookCreate, NotebookResponse, NotebookUpdate
from app.auth import CurrentUser, get_current_user
from app.db.repositories import (
    count_notebooks,
    create_notebook,
    delete_notebook,
    get_notebook,
    list_notebooks_with_stats,
    update_notebook,
)
from app.db.session import get_db

MAX_NOTEBOOKS_PER_USER = 10

router = APIRouter(prefix="/notebooks", tags=["v1-notebooks"])


@router.get("", response_model=list[NotebookResponse])
def list_user_notebooks(
    current_user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return list_notebooks_with_stats(db, current_user.id)


@router.post("", response_model=NotebookResponse, status_code=status.HTTP_201_CREATED)
def create_user_notebook(
    payload: NotebookCreate,
    current_user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if count_notebooks(db, current_user.id) >= MAX_NOTEBOOKS_PER_USER:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Notebook limit reached (maximum {MAX_NOTEBOOKS_PER_USER} notebooks per user).",
        )
    return create_notebook(
        db, current_user.id, title=payload.title, description=payload.description
    )


@router.get("/{notebook_id}", response_model=NotebookResponse)
def get_user_notebook(
    notebook_id: uuid.UUID,
    current_user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    nb = get_notebook(db, current_user.id, notebook_id)
    if nb is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Notebook not found")
    return nb


@router.patch("/{notebook_id}", response_model=NotebookResponse)
def update_user_notebook(
    notebook_id: uuid.UUID,
    payload: NotebookUpdate,
    current_user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    nb = update_notebook(
        db,
        current_user.id,
        notebook_id,
        title=payload.title,
        description=payload.description,
    )
    if nb is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Notebook not found")
    return nb


@router.delete("/{notebook_id}")
def delete_user_notebook(
    notebook_id: uuid.UUID,
    current_user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    deleted = delete_notebook(db, current_user.id, notebook_id)
    if not deleted:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Notebook not found")
    return {"deleted": str(notebook_id)}

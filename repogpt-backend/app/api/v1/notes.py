import uuid

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.api.v1.schemas import NoteCreate, NoteResponse
from app.auth import CurrentUser, get_current_user
from app.db.repositories import InvalidOriginMessageError, create_note, delete_note, list_notes
from app.db.session import get_db

router = APIRouter(tags=["v1-notes"])


@router.get("/notebooks/{notebook_id}/notes", response_model=list[NoteResponse])
def get_notebook_notes(
    notebook_id: uuid.UUID,
    current_user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    notes = list_notes(db, current_user.id, notebook_id)
    if notes is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Notebook not found")
    return notes


@router.post(
    "/notebooks/{notebook_id}/notes",
    response_model=NoteResponse,
    status_code=status.HTTP_201_CREATED,
)
def post_notebook_note(
    notebook_id: uuid.UUID,
    payload: NoteCreate,
    current_user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    try:
        note = create_note(
            db,
            current_user.id,
            notebook_id,
            content=payload.content,
            origin_message_id=payload.origin_message_id,
        )
    except InvalidOriginMessageError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    if note is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Notebook not found")
    return note


@router.delete("/notes/{note_id}")
def remove_note(
    note_id: uuid.UUID,
    current_user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    deleted = delete_note(db, current_user.id, note_id)
    if not deleted:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Note not found")
    return {"deleted": str(note_id)}

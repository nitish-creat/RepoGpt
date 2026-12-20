import uuid

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.api.v1.schemas import MessageCreate, MessageResponse
from app.auth import CurrentUser, get_current_user
from app.db.repositories import create_message, list_messages
from app.db.session import get_db

router = APIRouter(tags=["v1-chats"])


@router.get("/notebooks/{notebook_id}/messages", response_model=list[MessageResponse])
def get_notebook_messages(
    notebook_id: uuid.UUID,
    current_user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    msgs = list_messages(db, current_user.id, notebook_id)
    if msgs is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Notebook not found")
    return msgs


@router.post(
    "/notebooks/{notebook_id}/messages",
    response_model=MessageResponse,
    status_code=status.HTTP_201_CREATED,
)
def post_notebook_message(
    notebook_id: uuid.UUID,
    payload: MessageCreate,
    current_user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    msg = create_message(
        db,
        current_user.id,
        notebook_id,
        role=payload.role,
        content=payload.content,
    )
    if msg is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Notebook not found")
    return msg

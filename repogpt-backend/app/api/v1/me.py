from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.auth import CurrentUser, get_current_user
from app.api.v1.schemas import UserMeResponse
from app.db.session import get_db

router = APIRouter(tags=["v1-auth"])


@router.get("/me", response_model=UserMeResponse)
def get_me(
    current_user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return UserMeResponse(id=current_user.id, email=current_user.email)

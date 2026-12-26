from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api.v1.notebooks import MAX_NOTEBOOKS_PER_USER
from app.api.v1.schemas import DeleteUserDataResponse, UserLimits, UserMeResponse, UserUsage
from app.auth import CurrentUser, get_current_user
from app.core.config import settings
from app.db.repositories import (
    count_chunks_for_user,
    count_notebooks,
    count_sources_for_user,
    delete_all_user_data,
    get_daily_artifacts,
    get_daily_queries,
)
from app.db.session import get_db

router = APIRouter(tags=["v1-auth"])


@router.get("/me", response_model=UserMeResponse)
def get_me(
    current_user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return UserMeResponse(
        id=current_user.id,
        email=current_user.email,
        usage=UserUsage(
            notebooks=count_notebooks(db, current_user.id),
            sources=count_sources_for_user(db, current_user.id),
            chunks=count_chunks_for_user(db, current_user.id),
            queries_today=get_daily_queries(db, current_user.id),
            artifacts_today=get_daily_artifacts(db, current_user.id),
        ),
        limits=UserLimits(
            max_notebooks_per_user=MAX_NOTEBOOKS_PER_USER,
            max_sources_per_notebook=settings.max_sources_per_notebook,
            max_sources_per_user=settings.max_sources_per_user,
            max_chunks_per_user=settings.max_chunks_per_user,
            max_active_jobs_per_user=settings.max_active_jobs_per_user,
            max_queries_per_day=settings.daily_query_limit,
            max_artifacts_per_day=settings.daily_artifact_limit,
        ),
    )


@router.delete("/me/data", response_model=DeleteUserDataResponse)
def delete_my_data(
    current_user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    counts = delete_all_user_data(db, current_user.id)
    return DeleteUserDataResponse(deleted=counts)

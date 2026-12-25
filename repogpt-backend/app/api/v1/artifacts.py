import uuid
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.api.v1.schemas import ArtifactGenerateRequest, ArtifactResponse
from app.auth import CurrentUser, get_current_user
from app.core.rate_limit import enforce_user_ai_rate_limit
from app.db.repositories import get_notebook
from app.db.session import get_db, get_session_factory
from app.services.artifacts import (
    VALID_ARTIFACT_KINDS,
    enqueue_artifact_generation,
    get_artifact_view,
)
from app.services.artifacts.service import (
    ArtifactInvalidSourceError,
    ArtifactNoteNotFoundError,
    ArtifactPreconditionError,
    ArtifactQuotaError,
    ArtifactSourceNotFoundError,
)

router = APIRouter(tags=["v1-artifacts"])


def _validate_kind(kind: str) -> str:
    k = (kind or "").strip().lower()
    if k not in VALID_ARTIFACT_KINDS:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Unknown artifact kind '{kind}'. Expected one of: {', '.join(VALID_ARTIFACT_KINDS)}.",
        )
    return k


@router.get("/notebooks/{notebook_id}/artifacts/{kind}", response_model=ArtifactResponse)
def get_notebook_artifact(
    notebook_id: uuid.UUID,
    kind: str,
    source_id: Optional[uuid.UUID] = None,
    current_user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    clean_kind = _validate_kind(kind)
    if get_notebook(db, current_user.id, notebook_id) is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Notebook not found")
    try:
        view = get_artifact_view(db, current_user.id, notebook_id, clean_kind, source_id=source_id)
    except (ArtifactSourceNotFoundError, ArtifactNoteNotFoundError) as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    except ArtifactInvalidSourceError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    return ArtifactResponse(**view)


@router.post(
    "/notebooks/{notebook_id}/artifacts/{kind}",
    response_model=ArtifactResponse,
    status_code=status.HTTP_202_ACCEPTED,
    dependencies=[Depends(enforce_user_ai_rate_limit)],
)
def generate_notebook_artifact(
    notebook_id: uuid.UUID,
    kind: str,
    payload: Optional[ArtifactGenerateRequest] = None,
    source_id: Optional[uuid.UUID] = None,
    current_user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
    session_factory=Depends(get_session_factory),
):
    clean_kind = _validate_kind(kind)
    if get_notebook(db, current_user.id, notebook_id) is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Notebook not found")

    note_ids = payload.note_ids if payload is not None else None
    save_as_note = bool(payload.save_as_note) if payload is not None else False
    target_source_id = (payload.source_id if payload is not None and payload.source_id is not None else source_id)

    try:
        enqueue_artifact_generation(
            db,
            user_id=current_user.id,
            notebook_id=notebook_id,
            kind=clean_kind,
            source_id=target_source_id,
            note_ids=note_ids,
            save_as_note=save_as_note,
            session_factory=session_factory,
        )
        view = get_artifact_view(
            db, current_user.id, notebook_id, clean_kind, source_id=target_source_id
        )
    except (ArtifactNoteNotFoundError, ArtifactSourceNotFoundError) as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    except ArtifactInvalidSourceError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    except ArtifactPreconditionError as exc:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=str(exc)) from exc
    except ArtifactQuotaError as exc:
        raise HTTPException(status_code=status.HTTP_429_TOO_MANY_REQUESTS, detail=str(exc)) from exc

    return ArtifactResponse(**view)

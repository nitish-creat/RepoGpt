from pathlib import Path
import tempfile
import uuid

from fastapi import APIRouter, BackgroundTasks, Depends, File, HTTPException, Query, UploadFile, status
from sqlalchemy.orm import Session

from app.api.v1.schemas import (
    IngestAcceptedResponse,
    RepoSourceCreate,
    SourceFileResponse,
    SourceResponse,
    SourceStatusResponse,
    SourceUpdate,
)
from app.auth import CurrentUser, get_current_user
from app.core.config import settings
from app.db.repositories import (
    count_active_jobs_for_user,
    count_chunks_for_user,
    count_sources,
    count_sources_for_user,
    delete_source,
    get_latest_job_for_source,
    get_latest_jobs_for_notebook,
    get_notebook,
    get_source,
    get_source_by_origin,
    get_source_file,
    list_sources,
    update_source,
)
from app.db.session import get_db, get_session_factory
from app.services.document_loader import UploadValidationError, read_validated_upload
from app.services.notebook_ingest import (
    GitHubUrlError,
    UnsafeSourcePathError,
    clear_source_runtime,
    create_source_and_job,
    enqueue_document_ingest_job,
    enqueue_repo_ingest_job,
    fail_stale_jobs,
    get_source_runtime_state,
    normalize_source_file_path,
    validate_github_url,
    wait_for_ingest_future,
)
from app.services.repo_clone import _safe_rmtree

router = APIRouter(tags=["v1-sources"])


def _check_ingest_quotas(db: Session, user_id: uuid.UUID, notebook_id: uuid.UUID) -> None:
    if get_notebook(db, user_id, notebook_id) is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Notebook not found")
    if count_sources(db, user_id, notebook_id) >= settings.max_sources_per_notebook:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Source limit reached (maximum {settings.max_sources_per_notebook} sources per notebook).",
        )
    if count_sources_for_user(db, user_id) >= settings.max_sources_per_user:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=(
                f"Account source quota reached (maximum {settings.max_sources_per_user} sources per user). "
                "Delete unused sources to add more."
            ),
        )
    if count_chunks_for_user(db, user_id) >= settings.max_chunks_per_user:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=(
                f"Account storage quota reached (maximum {settings.max_chunks_per_user} chunks per user). "
                "Delete unused sources to free space."
            ),
        )
    # Free expired/runaway jobs first so stale rows never block new uploads
    fail_stale_jobs(db)
    if count_active_jobs_for_user(db, user_id) >= settings.max_active_jobs_per_user:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=(
                f"Active ingestion limit reached ({settings.max_active_jobs_per_user} concurrent jobs per user). "
                "Wait for one to finish before starting more."
            ),
        )


def _serialize_source_with_runtime(src, job=None) -> SourceResponse:
    item = SourceResponse.model_validate(src)
    stage, queued_pos = get_source_runtime_state(src.id, src.status, src.stats)
    item.stage = stage
    item.queued_position = queued_pos
    item.progress = job.progress if job is not None else (100 if src.status == "ready" else 0)
    clean_stats = dict(item.stats or {})
    clean_stats.pop("_stage", None)
    item.stats = clean_stats
    return item


@router.get("/notebooks/{notebook_id}/sources", response_model=list[SourceResponse])
def list_notebook_sources(
    notebook_id: uuid.UUID,
    current_user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    sources = list_sources(db, current_user.id, notebook_id)
    if sources is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Notebook not found")
    latest_jobs = get_latest_jobs_for_notebook(db, current_user.id, notebook_id)
    return [_serialize_source_with_runtime(src, latest_jobs.get(src.id)) for src in sources]


@router.post(
    "/notebooks/{notebook_id}/sources/repo",
    response_model=IngestAcceptedResponse,
    status_code=status.HTTP_202_ACCEPTED,
)
def ingest_repo_source(
    notebook_id: uuid.UUID,
    payload: RepoSourceCreate,
    background_tasks: BackgroundTasks,
    current_user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
    session_factory=Depends(get_session_factory),
):
    if get_notebook(db, current_user.id, notebook_id) is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Notebook not found")

    try:
        canonical_url, title = validate_github_url(payload.github_url)
    except GitHubUrlError as exc:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=str(exc)) from exc

    _check_ingest_quotas(db, current_user.id, notebook_id)

    if get_source_by_origin(db, current_user.id, notebook_id, canonical_url) is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This GitHub repository has already been added to this notebook.",
        )

    src, job = create_source_and_job(
        db,
        user_id=current_user.id,
        notebook_id=notebook_id,
        source_type="repo",
        title=title,
        origin=canonical_url,
        job_kind="ingest_repo",
    )

    future = enqueue_repo_ingest_job(
        source_id=src.id,
        job_id=job.id,
        user_id=current_user.id,
        notebook_id=notebook_id,
        github_url=canonical_url,
        session_factory=session_factory,
    )
    background_tasks.add_task(wait_for_ingest_future, future)

    return IngestAcceptedResponse(source_id=src.id, job_id=job.id)


@router.post(
    "/notebooks/{notebook_id}/sources/document",
    response_model=IngestAcceptedResponse,
    status_code=status.HTTP_202_ACCEPTED,
)
async def ingest_document_source(
    notebook_id: uuid.UUID,
    background_tasks: BackgroundTasks,
    file: UploadFile = File(...),
    current_user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
    session_factory=Depends(get_session_factory),
):
    _check_ingest_quotas(db, current_user.id, notebook_id)

    try:
        clean_name, ext, file_bytes, sha1_hex = await read_validated_upload(
            file, settings.max_upload_mb
        )
    except UploadValidationError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.detail) from exc

    # Write validated bytes to a generated temp dir (never client's filename);
    # the background task extracts text and always deletes temp_dir.
    temp_dir = Path(tempfile.mkdtemp(prefix="repogpt_doc_"))
    try:
        (temp_dir / f"content{ext}").write_bytes(file_bytes)
        src, job = create_source_and_job(
            db,
            user_id=current_user.id,
            notebook_id=notebook_id,
            source_type="document",
            title=clean_name,
            origin=clean_name,
            job_kind="ingest_document",
            content_hash=sha1_hex,
        )
    except Exception:
        _safe_rmtree(temp_dir)
        raise

    future = enqueue_document_ingest_job(
        source_id=src.id,
        job_id=job.id,
        user_id=current_user.id,
        notebook_id=notebook_id,
        temp_dir=str(temp_dir),
        ext=ext,
        display_name=clean_name,
        session_factory=session_factory,
    )
    background_tasks.add_task(wait_for_ingest_future, future)

    return IngestAcceptedResponse(source_id=src.id, job_id=job.id)


@router.get("/sources/{source_id}/status", response_model=SourceStatusResponse)
def get_source_status(
    source_id: uuid.UUID,
    current_user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    src = get_source(db, current_user.id, source_id)
    if src is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Source not found")

    job = get_latest_job_for_source(db, current_user.id, source_id)
    progress = job.progress if job is not None else (100 if src.status == "ready" else 0)
    error_msg = src.error or (job.error if job is not None else None)
    stage, queued_pos = get_source_runtime_state(src.id, src.status, src.stats)
    clean_stats = dict(src.stats or {})
    clean_stats.pop("_stage", None)
    return SourceStatusResponse(
        status=src.status,
        progress=progress,
        stage=stage,
        queued_position=queued_pos,
        error=error_msg,
        stats=clean_stats,
    )


@router.get("/sources/{source_id}/file", response_model=SourceFileResponse)
def get_source_file_content(
    source_id: uuid.UUID,
    path: str = Query(..., min_length=1, max_length=1024),
    current_user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    src = get_source(db, current_user.id, source_id)
    if src is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Source not found")

    try:
        normalized = normalize_source_file_path(path)
    except UnsafeSourcePathError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc

    sf = get_source_file(db, current_user.id, source_id, normalized)
    if sf is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="File not found")

    return SourceFileResponse(
        file_path=sf.path,
        content=sf.content,
        language=sf.language,
        size=sf.size,
        line_count=sf.content.count("\n") + 1,
    )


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
    job = get_latest_job_for_source(db, current_user.id, source_id)
    return _serialize_source_with_runtime(src, job)


@router.delete("/sources/{source_id}")
def remove_source(
    source_id: uuid.UUID,
    current_user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    deleted = delete_source(db, current_user.id, source_id)
    if not deleted:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Source not found")
    clear_source_runtime(source_id)
    return {"deleted": str(source_id)}

import uuid

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.api.v1.schemas import (
    ChatQueryRequest,
    ChatQueryResponse,
    MessageCreate,
    MessageResponse,
)
from app.auth import CurrentUser, get_current_user
from app.core.config import settings
from app.core.rate_limit import enforce_user_ai_rate_limit
from app.db.repositories import (
    clear_messages,
    create_message,
    get_daily_queries,
    get_notebook,
    get_source_file_line_index,
    increment_daily_usage,
    list_active_sources,
    list_messages,
)
from app.db.session import get_db
from app.services.llm import LLMConfigError, LLMRateLimitError, LLMUnavailableError
from app.services.query_pipeline import answer_from_matches
from app.services.retrieval import EmbeddingMismatchError, search_with_metadata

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


@router.delete("/notebooks/{notebook_id}/messages")
def delete_notebook_messages(
    notebook_id: uuid.UUID,
    current_user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    deleted = clear_messages(db, current_user.id, notebook_id)
    if deleted is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Notebook not found")
    return {"deleted": deleted}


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


@router.post(
    "/notebooks/{notebook_id}/chat",
    response_model=ChatQueryResponse,
    dependencies=[Depends(enforce_user_ai_rate_limit)],
)
def chat_with_notebook(
    notebook_id: uuid.UUID,
    payload: ChatQueryRequest,
    current_user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if get_notebook(db, current_user.id, notebook_id) is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Notebook not found")

    active_sources = list_active_sources(db, current_user.id, notebook_id) or []
    if not active_sources:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Add and enable a source first",
        )

    used_today = get_daily_queries(db, current_user.id)
    if used_today >= settings.daily_query_limit:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=f"Daily query limit reached ({settings.daily_query_limit} queries/day). Please try again tomorrow.",
        )

    user_msg = create_message(
        db,
        current_user.id,
        notebook_id,
        role="user",
        content=payload.question,
    )
    if user_msg is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Notebook not found")

    history_dicts = [t.model_dump(exclude_none=True) for t in payload.history] if payload.history else None

    try:
        search_res = search_with_metadata(
            db,
            current_user.id,
            notebook_id,
            payload.question,
            top_k=payload.top_k,
        )
        matches = search_res["matches"]
        targeted_source = search_res["targeted_source"]
        retrieval_mode = search_res["mode"]
        is_document_only = (
            all(s.type == "document" for s in active_sources)
            or (targeted_source is not None and targeted_source.get("type") == "document" and targeted_source.get("mode") == "restricted")
        )
        sources_for_chat = search_res["active_sources"] or active_sources
        result = answer_from_matches(
            matches,
            payload.question,
            is_document=is_document_only,
            history=history_dicts,
            available_sources=sources_for_chat,
            targeted_source=targeted_source,
            file_index_loader=lambda paths: get_source_file_line_index(
                db, current_user.id, sources_for_chat, paths
            ),
        )
    except EmbeddingMismatchError as exc:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=str(exc)) from exc
    except LLMRateLimitError as exc:
        raise HTTPException(status_code=status.HTTP_429_TOO_MANY_REQUESTS, detail=str(exc)) from exc
    except LLMConfigError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="LLM provider not configured",
        ) from exc
    except LLMUnavailableError as exc:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(exc)) from exc
    except Exception as exc:
        err_msg = str(exc)
        if "connection" in err_msg.lower() or "connect" in err_msg.lower():
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="LLM service is unreachable right now.",
            ) from exc
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Chat generation failed.",
        ) from exc

    assistant_msg = create_message(
        db,
        current_user.id,
        notebook_id,
        role="assistant",
        content=result["answer"],
        citations=result["citations"],
        verification=result["verification"],
        provider=settings.llm_provider,
    )
    increment_daily_usage(db, current_user.id, queries_delta=1)

    return ChatQueryResponse(
        message_id=assistant_msg.id,
        answer=result["answer"],
        citations=result["citations"],
        verification=result["verification"],
        targeted_source=targeted_source,
        retrieval_mode=retrieval_mode,
    )

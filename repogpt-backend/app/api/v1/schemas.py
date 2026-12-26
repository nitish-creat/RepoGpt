from datetime import datetime
from typing import Any, Literal, Optional
import uuid

from pydantic import BaseModel, ConfigDict, Field, field_validator


class UserUsage(BaseModel):
    notebooks: int = 0
    sources: int
    chunks: int
    queries_today: int = 0
    artifacts_today: int = 0


class UserLimits(BaseModel):
    max_notebooks_per_user: int = 10
    max_sources_per_notebook: int
    max_sources_per_user: int
    max_chunks_per_user: int
    max_active_jobs_per_user: int
    max_queries_per_day: int = 50
    max_artifacts_per_day: int = 20


class UserMeResponse(BaseModel):
    id: uuid.UUID
    email: Optional[str] = None
    usage: Optional[UserUsage] = None
    limits: Optional[UserLimits] = None


class DeleteUserDataResponse(BaseModel):
    deleted: dict[str, int]


class NotebookCreate(BaseModel):
    title: str = Field(..., min_length=1, max_length=200)
    description: Optional[str] = Field(default=None, max_length=500)

    @field_validator("title")
    @classmethod
    def strip_title(cls, v: str) -> str:
        cleaned = v.strip()
        if not cleaned:
            raise ValueError("Title cannot be empty")
        return cleaned


class NotebookUpdate(BaseModel):
    title: Optional[str] = Field(default=None, min_length=1, max_length=200)
    description: Optional[str] = Field(default=None, max_length=500)

    @field_validator("title")
    @classmethod
    def strip_title(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return None
        cleaned = v.strip()
        if not cleaned:
            raise ValueError("Title cannot be empty")
        return cleaned


class MindMapPreviewNode(BaseModel):
    id: str
    label: str
    parent: Optional[str] = None


class NotebookStats(BaseModel):
    source_count: int = 0
    repo_count: int = 0
    document_count: int = 0
    doc_formats: dict[str, int] = Field(default_factory=dict)
    chunk_count: int = 0
    active_jobs: int = 0
    failed_sources: int = 0
    last_activity_at: Optional[datetime] = None
    overview_status: Literal["none", "ready", "stale"] = "none"
    overview_snippet: Optional[str] = None
    mindmap_preview: Optional[list[MindMapPreviewNode]] = None


class NotebookResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    user_id: uuid.UUID
    title: str
    description: Optional[str]
    created_at: datetime
    updated_at: datetime
    stats: NotebookStats = Field(default_factory=NotebookStats)


class SourceUpdate(BaseModel):
    enabled: Optional[bool] = None
    title: Optional[str] = Field(default=None, min_length=1, max_length=255)

    @field_validator("title")
    @classmethod
    def strip_title(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return None
        cleaned = v.strip()
        if not cleaned:
            raise ValueError("Title cannot be empty")
        return cleaned


class SourceResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    notebook_id: uuid.UUID
    user_id: uuid.UUID
    type: str
    title: str
    origin: str
    status: str
    error: Optional[str]
    enabled: bool
    stats: dict[str, Any]
    embedding_model: str
    content_hash: Optional[str]
    progress: int = 0
    stage: Optional[str] = None
    queued_position: Optional[int] = None
    created_at: datetime
    updated_at: datetime


class MessageCreate(BaseModel):
    role: Literal["user", "assistant"] = "user"
    content: str = Field(..., min_length=1, max_length=20000)

    @field_validator("content")
    @classmethod
    def strip_content(cls, v: str) -> str:
        cleaned = v.strip()
        if not cleaned:
            raise ValueError("Message content cannot be empty")
        return cleaned


class MessageResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    chat_id: uuid.UUID
    user_id: uuid.UUID
    role: str
    content: str
    citations: list[dict[str, Any]]
    verification: Optional[dict[str, Any]]
    provider: Optional[str]
    created_at: datetime
    updated_at: datetime


class NoteCreate(BaseModel):
    content: str = Field(..., min_length=1, max_length=20000)
    origin_message_id: Optional[uuid.UUID] = None

    @field_validator("content")
    @classmethod
    def strip_content(cls, v: str) -> str:
        cleaned = v.strip()
        if not cleaned:
            raise ValueError("Note content cannot be empty")
        return cleaned


class NoteResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    notebook_id: uuid.UUID
    user_id: uuid.UUID
    content: str
    origin_message_id: Optional[uuid.UUID]
    created_at: datetime
    updated_at: datetime


class RepoSourceCreate(BaseModel):
    github_url: str = Field(..., min_length=1, max_length=500)


class IngestAcceptedResponse(BaseModel):
    source_id: uuid.UUID
    job_id: uuid.UUID


class SourceStatusResponse(BaseModel):
    status: str
    progress: int
    stage: Optional[str] = None
    queued_position: Optional[int] = None
    error: Optional[str] = None
    stats: dict[str, Any] = Field(default_factory=dict)


class SourceFileResponse(BaseModel):
    file_path: str
    content: str
    language: Optional[str] = None
    size: int
    line_count: int


MAX_QUESTION_CHARS = 4000
MAX_HISTORY_TURN_CHARS = 4000
MAX_HISTORY_TURNS = 20
MAX_HISTORY_TOTAL_CHARS = 12000


class ChatHistoryTurn(BaseModel):
    role: str = Field(..., min_length=1, max_length=20)
    text: Optional[str] = Field(default=None, max_length=MAX_HISTORY_TURN_CHARS)
    content: Optional[str] = Field(default=None, max_length=MAX_HISTORY_TURN_CHARS)

    @field_validator("text", "content", mode="before")
    @classmethod
    def truncate_long_turn(cls, v: Any) -> Any:
        if isinstance(v, str) and len(v) > MAX_HISTORY_TURN_CHARS:
            return v[:MAX_HISTORY_TURN_CHARS]
        return v


class ChatQueryRequest(BaseModel):
    question: str = Field(..., min_length=1, max_length=MAX_QUESTION_CHARS)
    history: list[ChatHistoryTurn] = Field(default_factory=list, max_length=MAX_HISTORY_TURNS)
    top_k: int = Field(default=8, ge=1, le=20)

    @field_validator("question")
    @classmethod
    def strip_question(cls, v: str) -> str:
        cleaned = v.strip()
        if not cleaned:
            raise ValueError("Question cannot be empty")
        return cleaned

    @field_validator("history", mode="after")
    @classmethod
    def trim_history_to_budget(cls, turns: list[ChatHistoryTurn]) -> list[ChatHistoryTurn]:
        if not turns:
            return turns
        kept: list[ChatHistoryTurn] = []
        total = 0
        for turn in reversed(turns):
            turn_len = len(turn.text or "") + len(turn.content or "")
            if total + turn_len > MAX_HISTORY_TOTAL_CHARS:
                break
            kept.append(turn)
            total += turn_len
        kept.reverse()
        return kept


class ChatQueryResponse(BaseModel):
    message_id: uuid.UUID
    answer: str
    citations: list[dict[str, Any]]
    verification: dict[str, Any]
    targeted_source: Optional[dict[str, Any]] = None
    retrieval_mode: Optional[str] = None


class ArtifactGenerateRequest(BaseModel):
    note_ids: Optional[list[uuid.UUID]] = None
    save_as_note: bool = False
    source_id: Optional[uuid.UUID] = None


class ArtifactResponse(BaseModel):
    kind: str
    status: str
    content: Optional[dict[str, Any]] = None
    stale: bool = False
    generated_at: Optional[datetime] = None
    error: Optional[str] = None

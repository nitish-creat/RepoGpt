from datetime import datetime
from typing import Any, Literal, Optional
import uuid

from pydantic import BaseModel, ConfigDict, Field, field_validator


class UserMeResponse(BaseModel):
    id: uuid.UUID
    email: Optional[str] = None


class NotebookCreate(BaseModel):
    title: str = Field(..., min_length=1, max_length=200)
    description: Optional[str] = Field(default=None, max_length=2000)

    @field_validator("title")
    @classmethod
    def strip_title(cls, v: str) -> str:
        cleaned = v.strip()
        if not cleaned:
            raise ValueError("Title cannot be empty")
        return cleaned


class NotebookUpdate(BaseModel):
    title: Optional[str] = Field(default=None, min_length=1, max_length=200)
    description: Optional[str] = Field(default=None, max_length=2000)

    @field_validator("title")
    @classmethod
    def strip_title(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return None
        cleaned = v.strip()
        if not cleaned:
            raise ValueError("Title cannot be empty")
        return cleaned


class NotebookResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    user_id: uuid.UUID
    title: str
    description: Optional[str]
    created_at: datetime
    updated_at: datetime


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


class ChatHistoryTurn(BaseModel):
    role: str = Field(..., min_length=1, max_length=20)
    text: Optional[str] = Field(default=None, max_length=4000)
    content: Optional[str] = Field(default=None, max_length=4000)


class ChatQueryRequest(BaseModel):
    question: str = Field(..., min_length=1, max_length=4000)
    history: list[ChatHistoryTurn] = Field(default_factory=list, max_length=20)
    top_k: int = Field(default=8, ge=1, le=20)

    @field_validator("question")
    @classmethod
    def strip_question(cls, v: str) -> str:
        cleaned = v.strip()
        if not cleaned:
            raise ValueError("Question cannot be empty")
        return cleaned


class ChatQueryResponse(BaseModel):
    message_id: uuid.UUID
    answer: str
    citations: list[dict[str, Any]]
    verification: dict[str, Any]

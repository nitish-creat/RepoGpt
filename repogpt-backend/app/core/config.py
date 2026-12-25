import logging
from typing import Literal, Optional
from pydantic import Field, AliasChoices, field_validator
from pydantic_settings import BaseSettings

logger = logging.getLogger(__name__)

PLACEHOLDER_KEYS = {
    "your_key_here",
    "your_gemini_api_key_here",
    "your_api_key_here",
    "your_groq_api_key_here",
    "changeme",
    "todo",
    "xxx",
    "placeholder",
}


def is_valid_key(key: Optional[str]) -> bool:
    """
    Returns True only if the key is non-empty, non-whitespace, and not a known placeholder.
    """
    if not key:
        return False
    k = key.strip().lower()
    if not k:
        return False
    if k in PLACEHOLDER_KEYS or k.startswith("your_") or k.startswith("<"):
        return False
    return True


class Settings(BaseSettings):
    """
    All config in one place. Values come from .env if present,
    otherwise these defaults are used.
    """

    ollama_host: str = "http://localhost:11434"
    ollama_model: str = "llama3.1:8b"

    llm_provider: Literal["ollama", "gemini", "groq"] = "ollama"
    llm_fallback_to_ollama: bool = True
    llm_timeout_seconds: int = 60

    gemini_api_key: Optional[str] = None
    gemini_model: str = "gemini-3.5-flash-lite"

    @field_validator("gemini_model", mode="before")
    @classmethod
    def sanitize_gemini_model(cls, v):
        if isinstance(v, str):
            v_strip = v.strip()
            # If user left placeholder text like '<AI Studio mein dikhne wala Flash-Lite model name>'
            if v_strip.startswith("<") or " " in v_strip or v_strip.lower().startswith("your_"):
                logger.warning(
                    "Placeholder GEMINI_MODEL '%s' detected; falling back to default 'gemini-3.5-flash-lite'",
                    v_strip,
                )
                return "gemini-3.5-flash-lite"
            if v_strip:
                return v_strip
        return "gemini-3.5-flash-lite"

    groq_api_key: Optional[str] = None
    groq_model: str = "llama-3.3-70b-versatile"

    # Database & Auth (Day 1 Foundation)
    database_url: Optional[str] = None
    supabase_url: Optional[str] = None
    supabase_jwt_secret: Optional[str] = None
    cors_origins: str = "http://localhost:3000,http://127.0.0.1:3000"

    @property
    def is_database_configured(self) -> bool:
        if not self.database_url:
            return False
        low = self.database_url.strip().lower()
        if not low or low.startswith("your_") or low.startswith("<") or "password@" in low:
            return False
        return True

    @property
    def is_supabase_configured(self) -> bool:
        if not self.supabase_url:
            return False
        low = self.supabase_url.strip().lower()
        if not low or not low.startswith(("http://", "https://")) or "your-project" in low or "<" in low:
            return False
        return True

    @property
    def cors_origins_list(self) -> list[str]:
        origins = [o.strip() for o in self.cors_origins.split(",") if o.strip()]
        return [o for o in origins if o != "*"]

    # Backward-compatible aliases for storage paths:
    # Both new names (REPOS_STORAGE_DIR, DOCUMENTS_STORAGE_DIR)
    # and legacy names (REPO_STORAGE_PATH, DOCUMENT_STORAGE_PATH) are supported.
    repo_storage_path: str = Field(
        default="./storage/repos",
        validation_alias=AliasChoices(
            "repos_storage_dir",
            "repo_storage_path",
            "REPOS_STORAGE_DIR",
            "REPO_STORAGE_PATH",
        ),
    )
    document_storage_path: str = Field(
        default="./storage/documents",
        validation_alias=AliasChoices(
            "documents_storage_dir",
            "document_storage_path",
            "DOCUMENTS_STORAGE_DIR",
            "DOCUMENT_STORAGE_PATH",
        ),
    )

    @property
    def repos_storage_dir(self) -> str:
        return self.repo_storage_path

    @property
    def documents_storage_dir(self) -> str:
        return self.document_storage_path

    max_upload_mb: int = 10

    # Notebook ingestion & workspace limits (Day 3 + Day 5 + SourceLimits)
    max_sources_per_notebook: int = 15
    max_active_jobs_per_user: int = 8
    max_sources_per_user: int = 60
    max_chunks_per_user: int = 30000
    min_source_similarity: float = 0.28
    ingest_max_concurrency: int = 2
    ingest_job_timeout_seconds: int = 1800
    ingest_embed_slice_size: int = 64
    max_chunks_per_source: int = 2500
    db_insert_batch_size: int = 200
    max_repo_mb: int = 50
    max_repo_files: int = 2000
    max_repo_file_bytes: int = 1_048_576
    clone_timeout_seconds: int = 180
    embedding_dimension: int = 768
    daily_query_limit: int = 50
    daily_artifact_limit: int = 20
    rate_limit_user_per_minute: int = 20
    rate_limit_ip_per_minute: int = 60
    artifact_timeout_seconds: int = 90
    artifact_debounce_seconds: float = 2.0
    artifact_auto_generate: bool = True

    # Embedding configuration
    # Model default is strictly all-mpnet-base-v2. Changing this breaks existing vectors.
    embedding_provider: Literal["local", "gemini"] = "local"
    embedding_model: str = "all-mpnet-base-v2"
    gemini_embedding_model: str = "gemini-embedding-001"
    gemini_embedding_batch_size: int = 100
    embedding_device: Literal["auto", "cpu", "cuda"] = "auto"
    embedding_batch_size_cpu: int = 16
    embedding_batch_size_gpu: int = 64
    embedding_max_seq_length: int = 256

    # Caps how much retrieved text gets sent to the LLM per query.
    max_context_chars: int = 6000
    max_context_chars_gemini: int = 24000
    max_context_chars_groq: int = 6000

    @property
    def effective_max_context_chars(self) -> int:
        if self.llm_provider == "gemini":
            return self.max_context_chars_gemini
        elif self.llm_provider == "groq":
            return self.max_context_chars_groq
        return self.max_context_chars

    # Files/folders we NEVER want to feed to the AI (filtering)
    ignore_dirs: set[str] = {
        ".git", "node_modules", "__pycache__", ".next", "dist", "build",
        "venv", ".venv", "env", ".idea", ".vscode", "target", "vendor",
        ".pytest_cache", "coverage", ".turbo", "out", "htmlcov",
        ".mypy_cache", ".ruff_cache", "storybook-static", ".svelte-kit", ".nuxt",
    }
    ignore_files: set[str] = {
        ".env", ".env.local", "package-lock.json", "yarn.lock",
        "pnpm-lock.yaml", "poetry.lock", "uv.lock", "Cargo.lock",
        "composer.lock", "Gemfile.lock", "bun.lock", "bun.lockb",
        ".eslintcache", ".DS_Store",
    }
    ignore_extensions: set[str] = {
        ".png", ".jpg", ".jpeg", ".gif", ".ico", ".svg", ".webp",
        ".mp4", ".mov", ".avi", ".mp3", ".wav",
        ".zip", ".tar", ".gz", ".rar", ".7z",
        ".exe", ".dll", ".so", ".bin", ".pyc",
        ".woff", ".woff2", ".ttf", ".eot",
        ".pdf", ".lock", ".map", ".csv", ".tsv", ".parquet", ".jsonl",
        ".sqlite", ".db", ".pdb",
    }
    source_extensions: set[str] = {
        ".py", ".js", ".jsx", ".ts", ".tsx", ".java", ".cpp", ".c",
        ".h", ".hpp", ".go", ".rs", ".rb", ".php", ".html", ".css",
        ".md", ".json", ".yaml", ".yml",
        ".ipynb", ".sql", ".sh", ".kt", ".swift", ".dart", ".scala",
        ".cs", ".vue", ".svelte", ".r", ".m", ".txt",
    }

    clone_extensionless_allowlist: set[str] = {
        "readme", "license", "licence", "notice", "copying", "changelog",
        "authors", "contributors", "makefile", "gnumakefile", "dockerfile",
        "containerfile", "jenkinsfile", "vagrantfile", "procfile", "rakefile",
        "gemfile", "justfile", "cmakelists",
    }

    max_file_size_kb: int = 250

    model_config = {
        "env_file": ".env",
        "extra": "ignore",
    }


settings = Settings()

from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    """
    All config in one place. Values come from .env if present,
    otherwise these defaults are used.
    """

    ollama_host: str = "http://localhost:11434"
    ollama_model: str = "llama3.1:8b"

    repo_storage_path: str = "./storage/repos"
    chroma_db_path: str = "./storage/chroma"

    embedding_model: str = "all-mpnet-base-v2"
    # ^ swapped from all-MiniLM-L6-v2: mpnet is ~5x larger (420MB vs 90MB)
    # and slower to embed with, but noticeably more accurate at matching
    # code-related queries to the right chunks — worth the tradeoff since
    # embedding happens once at ingestion, not on every query.

    # Caps how much retrieved text gets sent to the LLM per query. Without
    # this, a handful of large raw_block chunks (e.g. a whole README) could
    # balloon the prompt and make every answer noticeably slower to generate.
    max_context_chars: int = 6000

    # Files/folders we NEVER want to feed to the AI (Phase 2: filtering)
    ignore_dirs: set[str] = {
        ".git", "node_modules", "__pycache__", ".next", "dist", "build",
        "venv", ".venv", "env", ".idea", ".vscode", "target", "vendor",
        ".pytest_cache", "coverage", ".turbo",
    }
    ignore_files: set[str] = {
        ".env", ".env.local", "package-lock.json", "yarn.lock",
        "pnpm-lock.yaml", "poetry.lock", ".DS_Store",
    }
    ignore_extensions: set[str] = {
        ".png", ".jpg", ".jpeg", ".gif", ".ico", ".svg", ".webp",
        ".mp4", ".mov", ".avi", ".mp3", ".wav",
        ".zip", ".tar", ".gz", ".rar", ".7z",
        ".exe", ".dll", ".so", ".bin", ".pyc",
        ".woff", ".woff2", ".ttf", ".eot",
        ".pdf", ".lock",
    }
    # Only files with these extensions are worth parsing as "source code"
    source_extensions: set[str] = {
        ".py", ".js", ".jsx", ".ts", ".tsx", ".java", ".cpp", ".c",
        ".h", ".hpp", ".go", ".rs", ".rb", ".php", ".html", ".css",
        ".md", ".json", ".yaml", ".yml",
        # Added after a real bug: these were being silently filtered out
        # during ingestion, so the AI would say "I don't have information"
        # about files it had literally never seen.
        ".ipynb", ".sql", ".sh", ".kt", ".swift", ".dart", ".scala",
        ".cs", ".vue", ".svelte", ".r", ".m", ".txt",
    }

    max_file_size_kb: int = 500  # skip freakishly large generated files

    class Config:
        env_file = ".env"


settings = Settings()

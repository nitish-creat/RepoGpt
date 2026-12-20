"""
File content reader — powers the "click a source chip to view the file"
feature in the chat UI. This is separate from the RAG pipeline: it reads
the raw file straight off disk (from the repo clone made in Phase 1),
not from ChromaDB chunks — a chunk might only be a partial function, but
this endpoint should return the WHOLE file, like opening it in an editor.
"""

from pathlib import Path

from app.core.config import settings


class FileReadError(Exception):
    pass


class FileNotFoundInRepoError(FileReadError):
    pass


class UnsafePathError(FileReadError):
    pass


# Hard ceiling on what this endpoint will return — this is for display in
# a UI panel, not bulk export. Anything bigger almost certainly isn't
# something a user wants rendered as a single scrollable code view anyway.
MAX_DISPLAY_SIZE_KB = 1024


def get_file_content(repo_id: str, relative_path: str) -> dict:
    """
    Reads one file from a previously-cloned repo and returns its content.

    SECURITY: relative_path comes straight from the client (whatever file
    path was shown as a citation in a chat answer). Without validation, a
    request like relative_path="../../../../etc/passwd" could read files
    outside the intended repo directory entirely. We resolve both paths
    to their absolute, symlink-free form and require the file to actually
    live inside the repo's own folder before reading anything.
    """
    repo_root = (Path(settings.repo_storage_path) / repo_id).resolve()
    if not repo_root.exists():
        raise FileNotFoundInRepoError(f"Repo {repo_id} has not been ingested (or was deleted).")

    # Strip leading slashes to prevent pathlib from treating it as an absolute drive path
    clean_path = relative_path.lstrip("/\\")
    requested_path = (repo_root / clean_path).resolve()

    # The core check: after resolving ".." components and symlinks, the
    # requested file must still be INSIDE repo_root. If it's not, someone
    # (or something) tried to escape the repo directory.
    if repo_root not in requested_path.parents and requested_path != repo_root:
        raise UnsafePathError("Requested path is outside the repository directory.")

    if not requested_path.exists() or not requested_path.is_file():
        raise FileNotFoundInRepoError(f"File not found: {relative_path}")

    size_kb = requested_path.stat().st_size / 1024
    if size_kb > MAX_DISPLAY_SIZE_KB:
        raise FileReadError(
            f"File is too large to display ({size_kb:.0f}KB, limit is {MAX_DISPLAY_SIZE_KB}KB)."
        )

    content = requested_path.read_text(encoding="utf-8", errors="replace")

    return {
        "file_path": relative_path,
        "content": content,
        "size_kb": round(size_kb, 2),
        "line_count": content.count("\n") + 1,
    }

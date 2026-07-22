"""
Phase 1: Repo Clone/Fetch

Takes a GitHub URL, clones it locally so the rest of the pipeline
can read the files off disk. This is the "download the library" step.
"""

import shutil
import hashlib
from pathlib import Path

import git

from app.core.config import settings


class RepoCloneError(Exception):
    pass


def _repo_id_from_url(repo_url: str) -> str:
    """
    Turns a GitHub URL into a short, filesystem-safe folder name.
    e.g. https://github.com/psf/requests -> 'psf_requests_a1b2c3'
    The hash suffix avoids collisions if two URLs normalize to the same name.
    """
    clean = repo_url.rstrip("/").removesuffix(".git")
    name_part = "_".join(clean.split("/")[-2:])  # org_repo
    url_hash = hashlib.sha1(repo_url.encode()).hexdigest()[:8]
    return f"{name_part}_{url_hash}"


def clone_repo(repo_url: str) -> dict:
    """
    Clones repo_url into storage/repos/<repo_id>.
    Returns metadata about the clone: id, local path, default branch.

    If the repo was already cloned before, we just reuse it (idempotent) —
    no point re-downloading on every request.
    """
    repo_id = _repo_id_from_url(repo_url)
    local_path = Path(settings.repo_storage_path) / repo_id

    if local_path.exists():
        return {
            "repo_id": repo_id,
            "local_path": str(local_path),
            "already_cloned": True,
        }

    local_path.parent.mkdir(parents=True, exist_ok=True)

    try:
        cloned = git.Repo.clone_from(
            repo_url,
            local_path,
            depth=1,  # shallow clone — we only need the current code, not full history
        )
    except git.exc.GitCommandError as e:
        # Clean up a half-finished clone so a retry doesn't see stale junk
        if local_path.exists():
            shutil.rmtree(local_path, ignore_errors=True)
        raise RepoCloneError(f"Could not clone {repo_url}: {e}") from e

    return {
        "repo_id": repo_id,
        "local_path": str(local_path),
        "default_branch": cloned.active_branch.name,
        "already_cloned": False,
    }


def delete_repo(repo_id: str) -> None:
    """Remove a cloned repo from disk (cleanup / re-ingest from scratch)."""
    local_path = Path(settings.repo_storage_path) / repo_id
    shutil.rmtree(local_path, ignore_errors=True)

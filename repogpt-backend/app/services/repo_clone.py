"""
Phase 1: Repo Clone/Fetch

Takes a GitHub URL, clones it locally so the rest of the pipeline
can read the files off disk. This is the "download the library" step.
"""

import os
import shutil
import stat
import sys
import hashlib
from pathlib import Path

import git

from app.core.config import settings


class RepoCloneError(Exception):
    pass


def _remove_readonly(func, path, exc_info):
    """Clear the readonly bit and reattempt removal on Windows."""
    try:
        os.chmod(path, stat.S_IWRITE)
        func(path)
    except Exception:
        pass


def _safe_rmtree(path: Path | str):
    """Robust directory removal that handles read-only files on Windows."""
    p = Path(path)
    if not p.exists():
        return
    try:
        shutil.rmtree(p, onerror=_remove_readonly)
    except Exception:
        shutil.rmtree(p, ignore_errors=True)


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


def shallow_clone_to_path(repo_url: str, local_path: Path | str) -> str:
    """
    Shallow-clones a repository into local_path with non-interactive Git settings
    and stall timeouts. Returns active branch name; cleans up partial clones on error.
    """
    dest = Path(local_path)
    dest.parent.mkdir(parents=True, exist_ok=True)

    # Disable terminal prompt so Git never hangs waiting for stdin on private/invalid repos
    clone_env = os.environ.copy()
    clone_env["GIT_TERMINAL_PROMPT"] = "0"
    # Abort if connection stalls (under 1KB/s for 60s) across all platforms
    clone_env["GIT_CONFIG_COUNT"] = "2"
    clone_env["GIT_CONFIG_KEY_0"] = "http.lowSpeedLimit"
    clone_env["GIT_CONFIG_VALUE_0"] = "1000"
    clone_env["GIT_CONFIG_KEY_1"] = "http.lowSpeedTime"
    clone_env["GIT_CONFIG_VALUE_1"] = "60"

    # GitPython's kill_after_timeout uses SIGKILL and is unsupported on Windows
    extra_kwargs = {}
    if sys.platform != "win32":
        extra_kwargs["kill_after_timeout"] = 120

    try:
        cloned = git.Repo.clone_from(
            repo_url,
            dest,
            depth=1,  # shallow clone — we only need the current code, not full history
            env=clone_env,
            **extra_kwargs,
        )
    except git.exc.GitCommandError as e:
        # Clean up a half-finished clone so a retry doesn't see stale junk
        if dest.exists():
            _safe_rmtree(dest)
        raise RepoCloneError(f"Could not clone {repo_url}: {e}") from e

    return cloned.active_branch.name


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

    default_branch = shallow_clone_to_path(repo_url, local_path)

    return {
        "repo_id": repo_id,
        "local_path": str(local_path),
        "default_branch": default_branch,
        "already_cloned": False,
    }


def delete_repo(repo_id: str) -> None:
    """Remove a cloned repo from disk (cleanup / re-ingest from scratch)."""
    local_path = Path(settings.repo_storage_path) / repo_id
    _safe_rmtree(local_path)

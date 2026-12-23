"""
Phase 1: Smart Sparse Repo Clone

Fetches a GitHub repository's tree first (`--filter=blob:none --no-checkout`),
filters paths locally using `file_filter.should_keep_repo_path`, enforces
`MAX_REPO_FILES` BEFORE downloading any file contents, and checks out only the
selected blobs via `git sparse-checkout set --no-cone --stdin`.

Uses subprocess `git` directly (not GitPython) so hard overall timeouts kill
the full process tree cleanly on both Windows and POSIX.
"""

import hashlib
import os
from pathlib import Path
import re
import shutil
import signal
import stat
import subprocess
import sys
import time
from typing import Callable, Optional

from app.core.config import settings
from app.services.file_filter import should_keep_repo_path


class RepoCloneError(Exception):
    def __init__(
        self,
        message: str,
        *,
        code: str = "clone_failed",
        user_message: Optional[str] = None,
    ):
        super().__init__(message)
        self.code = code
        self._has_safe_user_message = user_message is not None
        self.user_message = user_message or (
            "Could not clone GitHub repository. Verify it exists and is public."
        )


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
    """
    clean = repo_url.rstrip("/").removesuffix(".git")
    name_part = "_".join(clean.split("/")[-2:])
    url_hash = hashlib.sha1(repo_url.encode()).hexdigest()[:8]
    return f"{name_part}_{url_hash}"


def _build_git_env() -> dict[str, str]:
    env = os.environ.copy()
    env["GIT_TERMINAL_PROMPT"] = "0"
    env["GIT_CONFIG_COUNT"] = "4"
    env["GIT_CONFIG_KEY_0"] = "http.lowSpeedLimit"
    env["GIT_CONFIG_VALUE_0"] = "1000"
    env["GIT_CONFIG_KEY_1"] = "http.lowSpeedTime"
    env["GIT_CONFIG_VALUE_1"] = "60"
    env["GIT_CONFIG_KEY_2"] = "core.longpaths"
    env["GIT_CONFIG_VALUE_2"] = "true"
    env["GIT_CONFIG_KEY_3"] = "core.quotepath"
    env["GIT_CONFIG_VALUE_3"] = "false"
    return env


def _kill_process_tree(proc: subprocess.Popen) -> None:
    if proc.poll() is not None:
        return
    if sys.platform == "win32":
        try:
            subprocess.run(
                ["taskkill", "/F", "/T", "/PID", str(proc.pid)],
                capture_output=True,
                timeout=10,
            )
        except Exception:
            pass
    else:
        try:
            os.killpg(proc.pid, signal.SIGKILL)
        except Exception:
            pass
    try:
        if proc.poll() is None:
            proc.kill()
    except Exception:
        pass


def _remaining_timeout(deadline: float, total_timeout: int) -> float:
    remaining = deadline - time.monotonic()
    if remaining <= 0:
        raise RepoCloneError(
            f"Clone exceeded {total_timeout}s overall timeout.",
            code="timeout",
            user_message=(
                f"Repository clone timed out after {total_timeout}s. "
                "Try a smaller repository or retry."
            ),
        )
    return remaining


def _classify_git_error(stderr_text: str, total_timeout: int) -> RepoCloneError:
    low = (stderr_text or "").lower()
    if ("repository" in low and "not found" in low) or any(
        tok in low
        for tok in (
            "repository not found",
            "does not exist",
            "could not read username",
            "authentication failed",
            "permission denied",
            "terminal prompts disabled",
            "returned error: 403",
            "returned error: 404",
            "remote: not found",
        )
    ):
        return RepoCloneError(
            f"Git repository unavailable: {stderr_text}",
            code="not_found",
            user_message="Could not clone GitHub repository. Verify it exists and is public.",
        )
    if "timed out" in low or "operation too slow" in low or "timeout" in low:
        return RepoCloneError(
            f"Git command timed out: {stderr_text}",
            code="timeout",
            user_message=(
                f"Repository clone timed out after {total_timeout}s. "
                "Try a smaller repository or retry."
            ),
        )
    if any(
        tok in low
        for tok in (
            "could not resolve host",
            "failed to connect",
            "unable to access",
            "connection reset",
            "connection refused",
            "recv failure",
            "send failure",
            "early eof",
            "ssl",
            "returned error: 50",
            "network is unreachable",
        )
    ):
        return RepoCloneError(
            f"Network error during git clone: {stderr_text}",
            code="network",
            user_message="Network error while cloning from GitHub. Please check your connection and try again.",
        )
    return RepoCloneError(
        f"Git command failed: {stderr_text}",
        code="clone_failed",
        user_message="Could not clone GitHub repository due to a Git error. Please try again later.",
    )


def _run_git(
    args: list[str],
    *,
    cwd: Optional[Path] = None,
    env: dict[str, str],
    deadline: float,
    total_timeout: int,
    input_bytes: Optional[bytes] = None,
) -> tuple[bytes, str]:
    timeout_s = _remaining_timeout(deadline, total_timeout)
    cmd = ["git", *args]
    popen_kwargs: dict = {
        "cwd": str(cwd) if cwd is not None else None,
        "env": env,
        "stdout": subprocess.PIPE,
        "stderr": subprocess.PIPE,
        "stdin": subprocess.PIPE if input_bytes is not None else subprocess.DEVNULL,
    }
    if sys.platform == "win32":
        popen_kwargs["creationflags"] = subprocess.CREATE_NEW_PROCESS_GROUP
    else:
        popen_kwargs["start_new_session"] = True

    try:
        proc = subprocess.Popen(cmd, **popen_kwargs)
    except FileNotFoundError as exc:
        raise RepoCloneError(
            "Git executable not found in PATH.",
            code="clone_failed",
            user_message="Git is not installed or unavailable on the server.",
        ) from exc

    try:
        stdout_b, stderr_b = proc.communicate(input=input_bytes, timeout=timeout_s)
    except subprocess.TimeoutExpired as exc:
        _kill_process_tree(proc)
        try:
            proc.communicate(timeout=5)
        except Exception:
            pass
        raise RepoCloneError(
            f"Git command timed out after {total_timeout}s: {' '.join(args[:3])}",
            code="timeout",
            user_message=(
                f"Repository clone timed out after {total_timeout}s. "
                "Try a smaller repository or retry."
            ),
        ) from exc

    stderr_text = (stderr_b or b"").decode("utf-8", errors="ignore").strip()
    if proc.returncode != 0:
        raise _classify_git_error(stderr_text, total_timeout)
    return stdout_b or b"", stderr_text


_WIN_BAD_CHARS_RE = re.compile(r'[<>:"|?*\\\x00-\x1f]')
_WIN_RESERVED_NAMES = frozenset(
    {
        "CON", "PRN", "AUX", "NUL",
        *(f"COM{i}" for i in range(1, 10)),
        *(f"LPT{i}" for i in range(1, 10)),
    }
)


def _has_windows_invalid_path(relative_path: str) -> bool:
    """
    Returns True if a POSIX repo-relative git tree path cannot be safely checked
    out on Windows NTFS (illegal chars including literal `\\`, trailing space/dot,
    reserved DOS device names, or `.git`/`git~` spoofing segments).
    """
    for part in relative_path.split("/"):
        if part in ("", ".", ".."):
            return True
        if _WIN_BAD_CHARS_RE.search(part):
            return True
        if part.endswith((" ", ".")):
            return True
        low = part.lower()
        if low == ".git" or low.startswith("git~"):
            return True
        stem = part.split(".")[0].upper()
        if stem in _WIN_RESERVED_NAMES:
            return True
    return False


def _escape_sparse_pattern(relative_path: str) -> str:
    """
    Converts a repo-relative POSIX path to an exact anchored gitignore-style
    pattern for `git sparse-checkout set --no-cone --stdin`.
    Escapes glob metacharacters so filenames with `[`, `]`, `*`, `?`, or `\\`
    match literally on Windows and POSIX.
    """
    norm = relative_path.replace("\\", "/").lstrip("/")
    escaped = (
        norm.replace("\\", "\\\\")
        .replace("*", "\\*")
        .replace("?", "\\?")
        .replace("[", "\\[")
        .replace("]", "\\]")
    )
    return f"/{escaped}"


def _emit_progress(
    on_progress: Optional[Callable[[str, int], None]],
    substep: str,
    pct: int,
) -> None:
    if on_progress is None:
        return
    try:
        on_progress(substep, pct)
    except Exception:
        pass


def shallow_clone_to_path(
    repo_url: str,
    local_path: Path | str,
    *,
    on_progress: Optional[Callable[[str, int], None]] = None,
    stats_out: Optional[dict] = None,
) -> str:
    """
    Smart sparse shallow clone into `local_path`:
      1. `git clone --depth 1 --single-branch --filter=blob:none --no-checkout`
      2. `git ls-tree -r -z --name-only HEAD` + local path/extension filter
         + `MAX_REPO_FILES` guard (before fetching any file contents)
      3. `git sparse-checkout set --no-cone --stdin` + `git checkout`

    Enforces a hard cross-platform overall timeout (`CLONE_TIMEOUT_SECONDS`),
    kills the process tree on timeout, and removes partial clones on every error.
    Returns active branch name.
    """
    dest = Path(local_path)
    dest.parent.mkdir(parents=True, exist_ok=True)
    if dest.exists():
        _safe_rmtree(dest)

    env = _build_git_env()
    total_timeout = max(5, int(getattr(settings, "clone_timeout_seconds", 180) or 180))
    deadline = time.monotonic() + total_timeout

    try:
        # Step 1: fetch commit + trees only (zero blobs)
        _emit_progress(on_progress, "fetching tree", 10)
        _run_git(
            [
                "clone",
                "--depth",
                "1",
                "--single-branch",
                "--filter=blob:none",
                "--no-checkout",
                "--",
                repo_url,
                str(dest),
            ],
            env=env,
            deadline=deadline,
            total_timeout=total_timeout,
        )

        # Step 2: list tree paths (NO -l flag; -l would fetch blobs under blob:none!)
        _emit_progress(on_progress, "selecting files", 16)
        tree_bytes, _ = _run_git(
            ["ls-tree", "-r", "-z", "--name-only", "HEAD"],
            cwd=dest,
            env=env,
            deadline=deadline,
            total_timeout=total_timeout,
        )
        all_paths = [
            entry.decode("utf-8", errors="ignore")
            for entry in tree_bytes.split(b"\x00")
            if entry
        ]
        selected_paths = [p for p in all_paths if should_keep_repo_path(p)]

        if not selected_paths:
            raise RepoCloneError(
                f"No supported code/text files found in {repo_url} ({len(all_paths)} total tree entries).",
                code="no_supported_files",
                user_message="No supported code or text files were found in this repository after filtering.",
            )

        if len(selected_paths) > settings.max_repo_files:
            raise RepoCloneError(
                f"Selected file count {len(selected_paths)} exceeds MAX_REPO_FILES={settings.max_repo_files}.",
                code="too_many_files",
                user_message=(
                    f"Repository has {len(selected_paths)} text/code files after filtering, "
                    f"exceeding the {settings.max_repo_files} text files limit."
                ),
            )

        skipped_invalid_paths: list[str] = []
        if sys.platform == "win32":
            checkout_paths = []
            for p in selected_paths:
                if _has_windows_invalid_path(p):
                    skipped_invalid_paths.append(p)
                else:
                    checkout_paths.append(p)
            if not checkout_paths:
                raise RepoCloneError(
                    f"No Windows-compatible code/text files found in {repo_url} ({len(selected_paths)} skipped).",
                    code="no_supported_files",
                    user_message="No supported code or text files could be checked out from this repository on Windows.",
                )
        else:
            checkout_paths = selected_paths

        patterns = "\n".join(_escape_sparse_pattern(p) for p in checkout_paths) + "\n"
        _run_git(
            ["sparse-checkout", "set", "--no-cone", "--stdin"],
            cwd=dest,
            env=env,
            deadline=deadline,
            total_timeout=total_timeout,
            input_bytes=patterns.encode("utf-8"),
        )

        # Step 3: fetch & materialize only selected blobs
        # On Windows, unselected tree entries (e.g. binaries with `*` or `:` in the
        # name) still trigger git's NTFS index check during checkout, so disable
        # protectNTFS ONLY after filtering every checked-out path above.
        _emit_progress(on_progress, "downloading files", 21)
        checkout_args = ["checkout", "--force", "HEAD"]
        if sys.platform == "win32":
            checkout_args = ["-c", "core.protectNTFS=false", *checkout_args]
        _run_git(
            checkout_args,
            cwd=dest,
            env=env,
            deadline=deadline,
            total_timeout=total_timeout,
        )

        branch_bytes, _ = _run_git(
            ["rev-parse", "--abbrev-ref", "HEAD"],
            cwd=dest,
            env=env,
            deadline=deadline,
            total_timeout=total_timeout,
        )
        branch_name = branch_bytes.decode("utf-8", errors="ignore").strip() or "HEAD"

        if stats_out is not None:
            stats_out["tree_files_total"] = len(all_paths)
            stats_out["tree_files_selected"] = len(checkout_paths)
            if skipped_invalid_paths:
                stats_out["tree_files_skipped_invalid_path"] = len(skipped_invalid_paths)

        return branch_name
    except Exception:
        if dest.exists():
            _safe_rmtree(dest)
        raise


def clone_repo(repo_url: str) -> dict:
    """
    Clones repo_url into storage/repos/<repo_id> (idempotent).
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

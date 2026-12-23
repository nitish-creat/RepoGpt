"""
Phase 2: File Filtering

Decides which files are worth fetching and feeding into the AI pipeline.
`should_keep_repo_path` works purely from a repo-relative path (used BEFORE
blob download during smart sparse clone as well as after checkout).
"""

import os
from pathlib import Path, PurePosixPath

from app.core.config import settings


_IGNORED_SUFFIXES = (
    ".min.js",
    ".min.css",
    ".bundle.js",
    ".chunk.js",
    ".d.ts",
    ".generated.ts",
    ".generated.js",
    ".g.dart",
)


def _is_ignored_dir(dir_name: str) -> bool:
    return dir_name in settings.ignore_dirs


def _is_extensionless_allowed(file_name: str) -> bool:
    return file_name.lower() in settings.clone_extensionless_allowlist


def _is_ignored_file(file_path: Path | PurePosixPath) -> bool:
    lower_name = file_path.name.lower()
    if file_path.name in settings.ignore_files:
        return True
    if lower_name.endswith(_IGNORED_SUFFIXES):
        return True
    if file_path.suffix.lower() in settings.ignore_extensions:
        return True
    return False


def _is_source_file(file_path: Path | PurePosixPath) -> bool:
    suffix = file_path.suffix.lower()
    if suffix:
        return suffix in settings.source_extensions
    return _is_extensionless_allowed(file_path.name)


def should_keep_repo_path(relative_path: str) -> bool:
    """
    Pure path/extension filter shared between pre-checkout sparse selection
    and post-checkout scanning. Never touches the filesystem.
    """
    if not relative_path or not isinstance(relative_path, str):
        return False
    norm = relative_path.replace("\\", "/").lstrip("/")
    if not norm:
        return False
    p = PurePosixPath(norm)
    if not p.name:
        return False
    if any(_is_ignored_dir(part) for part in p.parts[:-1]):
        return False
    if _is_ignored_file(p):
        return False
    return _is_source_file(p)


def _is_too_large(file_path: Path) -> bool:
    try:
        size_kb = file_path.stat().st_size / 1024
    except OSError:
        return True
    return size_kb > settings.max_file_size_kb


def _scan_repo_files(repo_local_path: str) -> tuple[list[dict], int]:
    root = Path(repo_local_path)
    if not root.exists():
        raise FileNotFoundError(f"Repo path does not exist: {repo_local_path}")

    kept: list[dict] = []
    total_files = 0

    for dirpath, dirnames, filenames in os.walk(root):
        # Prune ignored directories in-place so os.walk never recurses into them
        # (skips massive trees like node_modules, .git, venv instantly)
        dirnames[:] = [d for d in dirnames if not _is_ignored_dir(d)]

        for filename in filenames:
            total_files += 1
            full_path = Path(dirpath) / filename
            relative = full_path.relative_to(root)

            if _is_ignored_file(full_path):
                continue
            if not _is_source_file(full_path):
                continue
            if _is_too_large(full_path):
                continue

            try:
                size_kb = round(full_path.stat().st_size / 1024, 2)
            except OSError:
                continue

            kept.append(
                {
                    "path": str(full_path),
                    "relative_path": relative.as_posix(),
                    "extension": full_path.suffix.lower(),
                    "size_kb": size_kb,
                }
            )

    return kept, total_files


def get_source_files(repo_local_path: str) -> list[dict]:
    """
    Returns a list of {path, relative_path, extension, size_kb} for every
    file worth parsing — i.e. everything left AFTER filtering out noise.
    Uses forward slashes in relative_path for cross-platform compatibility.
    """
    kept, _ = _scan_repo_files(repo_local_path)
    return kept


def get_filtering_summary(repo_local_path: str) -> dict:
    """Quick stats — useful to show on the 'Ingesting Repository' progress screen."""
    kept_files, total_files = _scan_repo_files(repo_local_path)

    return {
        "total_files_found": total_files,
        "source_files_kept": len(kept_files),
        "files_filtered_out": total_files - len(kept_files),
    }

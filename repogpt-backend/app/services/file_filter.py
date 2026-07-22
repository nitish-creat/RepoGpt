"""
Phase 2: File Filtering

Walks the cloned repo and decides which files are worth feeding into
the AI pipeline. This is the "throw away the newspapers, keep the books"
step — removes noise like node_modules, .git, binaries, lock files.
"""

from pathlib import Path

from app.core.config import settings


def _is_ignored_dir(dir_name: str) -> bool:
    return dir_name in settings.ignore_dirs


def _is_ignored_file(file_path: Path) -> bool:
    if file_path.name in settings.ignore_files:
        return True
    if file_path.suffix.lower() in settings.ignore_extensions:
        return True
    return False


def _is_source_file(file_path: Path) -> bool:
    return file_path.suffix.lower() in settings.source_extensions


def _is_too_large(file_path: Path) -> bool:
    try:
        size_kb = file_path.stat().st_size / 1024
    except OSError:
        return True
    return size_kb > settings.max_file_size_kb


def get_source_files(repo_local_path: str) -> list[dict]:
    """
    Returns a list of {path, relative_path, extension, size_kb} for every
    file worth parsing — i.e. everything left AFTER filtering out noise.
    """
    root = Path(repo_local_path)
    if not root.exists():
        raise FileNotFoundError(f"Repo path does not exist: {repo_local_path}")

    kept: list[dict] = []

    for path in root.rglob("*"):
        if not path.is_file():
            continue

        # Skip if any parent directory along the way is an ignored dir
        relative = path.relative_to(root)
        if any(_is_ignored_dir(part) for part in relative.parts[:-1]):
            continue

        if _is_ignored_file(path):
            continue

        if not _is_source_file(path):
            continue

        if _is_too_large(path):
            continue

        kept.append(
            {
                "path": str(path),
                "relative_path": str(relative),
                "extension": path.suffix.lower(),
                "size_kb": round(path.stat().st_size / 1024, 2),
            }
        )

    return kept


def get_filtering_summary(repo_local_path: str) -> dict:
    """Quick stats — useful to show on the 'Ingesting Repository' progress screen."""
    root = Path(repo_local_path)
    total_files = sum(1 for p in root.rglob("*") if p.is_file())
    kept_files = get_source_files(repo_local_path)

    return {
        "total_files_found": total_files,
        "source_files_kept": len(kept_files),
        "files_filtered_out": total_files - len(kept_files),
    }

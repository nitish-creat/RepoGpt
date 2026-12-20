import pytest

from app.services.file_reader import (
    get_file_content,
    UnsafePathError,
    FileNotFoundInRepoError,
)


@pytest.fixture
def repo_with_secret(isolated_storage):
    """A repo dir alongside a 'secret' file OUTSIDE the repo, at the same
    level in storage/repos/ — simulates the attack this endpoint must block."""
    repos_dir = isolated_storage["repos_dir"]
    repo_root = repos_dir / "victim_repo"
    (repo_root / "src").mkdir(parents=True)
    (repo_root / "src" / "main.py").write_text("print('hello')")

    secret = repos_dir / "secret_outside_repo.txt"
    secret.write_text("SHOULD NEVER BE READABLE VIA THE API")

    return "victim_repo"


def test_reads_a_normal_file_successfully(repo_with_secret):
    result = get_file_content(repo_with_secret, "src/main.py")
    assert result["content"] == "print('hello')"
    assert result["file_path"] == "src/main.py"


def test_blocks_path_traversal_with_relative_dots(repo_with_secret):
    with pytest.raises(UnsafePathError):
        get_file_content(repo_with_secret, "../secret_outside_repo.txt")


def test_blocks_deeper_path_traversal_attempts(repo_with_secret):
    with pytest.raises(UnsafePathError):
        get_file_content(repo_with_secret, "../../../../../../etc/passwd")


def test_blocks_absolute_path_escape(repo_with_secret):
    with pytest.raises((UnsafePathError, FileNotFoundInRepoError)):
        get_file_content(repo_with_secret, "/etc/passwd")


def test_nonexistent_file_raises_not_found(repo_with_secret):
    with pytest.raises(FileNotFoundInRepoError):
        get_file_content(repo_with_secret, "does_not_exist.py")


def test_nonexistent_repo_raises_not_found():
    with pytest.raises(FileNotFoundInRepoError):
        get_file_content("repo_that_was_never_cloned", "anything.py")

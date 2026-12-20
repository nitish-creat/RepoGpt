import sys
from unittest.mock import patch, MagicMock

from app.services.repo_clone import _repo_id_from_url, clone_repo


def test_repo_id_is_deterministic_for_the_same_url():
    id1 = _repo_id_from_url("https://github.com/psf/requests")
    id2 = _repo_id_from_url("https://github.com/psf/requests")
    assert id1 == id2


def test_repo_id_differs_for_different_urls():
    id1 = _repo_id_from_url("https://github.com/psf/requests")
    id2 = _repo_id_from_url("https://github.com/pallets/flask")
    assert id1 != id2


def test_repo_id_is_filesystem_safe():
    repo_id = _repo_id_from_url("https://github.com/psf/requests")
    assert "/" not in repo_id
    assert ":" not in repo_id


def test_clone_is_skipped_if_already_cloned(isolated_storage):
    repo_id = _repo_id_from_url("https://github.com/fake/repo")
    existing_path = isolated_storage["repos_dir"] / repo_id
    existing_path.mkdir()

    with patch("app.services.repo_clone.git.Repo.clone_from") as mock_clone:
        result = clone_repo("https://github.com/fake/repo")

    mock_clone.assert_not_called()  # idempotent — no re-download
    assert result["already_cloned"] is True


def test_clone_calls_git_with_shallow_depth(isolated_storage):
    with patch("app.services.repo_clone.git.Repo.clone_from") as mock_clone:
        mock_clone.return_value = MagicMock(active_branch=MagicMock(name="main"))
        clone_repo("https://github.com/fake/new-repo")

    _, kwargs = mock_clone.call_args
    assert kwargs.get("depth") == 1  # shallow clone, not full history
    assert kwargs.get("env", {}).get("GIT_TERMINAL_PROMPT") == "0"
    if sys.platform != "win32":
        assert kwargs.get("kill_after_timeout") == 120
    else:
        assert "kill_after_timeout" not in kwargs


def test_delete_repo_removes_readonly_files(isolated_storage):
    import os
    import stat
    from app.services.repo_clone import delete_repo

    repo_dir = isolated_storage["repos_dir"] / "test_readonly_repo"
    repo_dir.mkdir()
    ro_file = repo_dir / "readonly.pack"
    ro_file.write_text("read only content")
    os.chmod(ro_file, stat.S_IREAD)

    delete_repo("test_readonly_repo")
    assert not repo_dir.exists()

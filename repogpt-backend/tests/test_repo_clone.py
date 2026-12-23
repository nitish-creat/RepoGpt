import os
import stat
import subprocess
import sys
from unittest.mock import MagicMock, patch

import pytest

from app.core.config import settings
from app.services import repo_clone
from app.services.repo_clone import (
    RepoCloneError,
    _escape_sparse_pattern,
    _kill_process_tree,
    _repo_id_from_url,
    clone_repo,
    delete_repo,
    shallow_clone_to_path,
)


def _make_fake_proc(stdout: bytes = b"", stderr: bytes = b"", returncode: int = 0, pid: int = 12345):
    proc = MagicMock()
    proc.pid = pid
    proc.returncode = returncode
    proc.communicate.return_value = (stdout, stderr)
    proc.poll.return_value = returncode
    return proc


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

    with patch("app.services.repo_clone.subprocess.Popen") as mock_popen:
        result = clone_repo("https://github.com/fake/repo")

    mock_popen.assert_not_called()
    assert result["already_cloned"] is True


def test_smart_sparse_clone_sequence_filters_and_reports_progress(isolated_storage):
    calls = []
    tree_entries = [
        "README",
        "Makefile",
        "Dockerfile",
        "LICENSE",
        "src/main.py",
        "arrays/[Easy]/two sum.cpp",
        "bin/two_sum",
        "docs/notes.pdf",
        "assets/logo.png",
        "node_modules/pkg/index.js",
        "vendor/lib/helper.go",
        "package-lock.json",
        "dist/bundle.min.js",
    ]
    tree_bytes = ("\x00".join(tree_entries) + "\x00").encode("utf-8")

    def fake_popen(cmd, **kwargs):
        calls.append((cmd, kwargs))
        sub = cmd[3] if cmd[1] == "-c" else cmd[1]
        if sub == "clone":
            # Create destination dir as git clone would
            from pathlib import Path

            Path(cmd[-1]).mkdir(parents=True, exist_ok=True)
            return _make_fake_proc()
        if sub == "ls-tree":
            return _make_fake_proc(stdout=tree_bytes)
        if sub == "sparse-checkout":
            return _make_fake_proc()
        if sub == "checkout":
            return _make_fake_proc()
        if sub == "rev-parse":
            return _make_fake_proc(stdout=b"main\n")
        raise AssertionError(f"Unexpected git command: {cmd}")

    progress_events = []
    stats_out = {}
    dest = isolated_storage["repos_dir"] / "sparse_test"

    with patch("app.services.repo_clone.subprocess.Popen", side_effect=fake_popen):
        branch = shallow_clone_to_path(
            "https://github.com/fake/new-repo",
            dest,
            on_progress=lambda step, pct: progress_events.append((step, pct)),
            stats_out=stats_out,
        )

    assert branch == "main"
    assert [c[0][3] if c[0][1] == "-c" else c[0][1] for c in calls] == [
        "clone",
        "ls-tree",
        "sparse-checkout",
        "checkout",
        "rev-parse",
    ]

    clone_cmd, clone_kwargs = calls[0]
    assert "--depth" in clone_cmd and "1" in clone_cmd
    assert "--single-branch" in clone_cmd
    assert "--filter=blob:none" in clone_cmd
    assert "--no-checkout" in clone_cmd
    assert clone_kwargs["env"]["GIT_TERMINAL_PROMPT"] == "0"
    assert clone_kwargs["env"]["GIT_CONFIG_VALUE_2"] == "true"  # core.longpaths
    assert clone_kwargs["env"]["GIT_CONFIG_VALUE_3"] == "false"  # core.quotepath
    if sys.platform == "win32":
        assert clone_kwargs.get("creationflags") == subprocess.CREATE_NEW_PROCESS_GROUP
    else:
        assert clone_kwargs.get("start_new_session") is True

    # ls-tree must NEVER pass -l (would fetch blob sizes under blob:none)
    ls_cmd = calls[1][0]
    assert "-l" not in ls_cmd
    assert ls_cmd == ["git", "ls-tree", "-r", "-z", "--name-only", "HEAD"]

    # sparse-checkout receives exact escaped patterns only for kept files
    sparse_cmd, sparse_kwargs = calls[2]
    assert sparse_cmd == ["git", "sparse-checkout", "set", "--no-cone", "--stdin"]
    proc_sparse = sparse_kwargs
    assert proc_sparse["stdin"] == subprocess.PIPE

    assert progress_events == [
        ("fetching tree", 10),
        ("selecting files", 16),
        ("downloading files", 21),
    ]
    assert stats_out == {
        "tree_files_total": len(tree_entries),
        "tree_files_selected": 6,
    }


def test_sparse_checkout_stdin_receives_escaped_and_windows_safe_patterns(isolated_storage):
    # POSIX keeps glob-meta filenames and escapes them literally
    captured_posix = []
    posix_entries = [
        "src/app.py",
        "problems/[Hard]/a*b?c.cpp",
        "dir/file with spaces.md",
        "bin/extensionless_exec",
        "slides/deck.pdf",
    ]
    posix_bytes = ("\x00".join(posix_entries) + "\x00").encode("utf-8")

    def make_popen(entries_bytes, sink, checkout_cmds):
        def fake_popen(cmd, **kwargs):
            sub = cmd[3] if cmd[1] == "-c" else cmd[1]
            if sub == "checkout":
                checkout_cmds.append(cmd)
            proc = MagicMock()
            proc.pid = 99
            proc.returncode = 0
            proc.poll.return_value = 0

            def fake_communicate(input=None, timeout=None):
                if sub == "sparse-checkout":
                    sink.append((input or b"").decode("utf-8"))
                if sub == "ls-tree":
                    return (entries_bytes, b"")
                if sub == "rev-parse":
                    return (b"main\n", b"")
                return (b"", b"")

            proc.communicate.side_effect = fake_communicate
            return proc
        return fake_popen

    posix_checkouts = []
    with patch.object(repo_clone.sys, "platform", "linux"), \
         patch("app.services.repo_clone.subprocess.Popen", side_effect=make_popen(posix_bytes, captured_posix, posix_checkouts)):
        shallow_clone_to_path("https://github.com/fake/escape", isolated_storage["repos_dir"] / "esc_posix")

    assert captured_posix[0].strip().splitlines() == [
        "/src/app.py",
        r"/problems/\[Hard\]/a\*b\?c.cpp",
        "/dir/file with spaces.md",
    ]
    assert posix_checkouts == [["git", "checkout", "--force", "HEAD"]]
    assert _escape_sparse_pattern("a/[b]*?.c") == r"/a/\[b\]\*\?.c"

    # Windows drops NTFS-illegal selected paths (e.g. `:`, `*`, literal `\`, reserved names, trailing dot/space)
    # and passes `-c core.protectNTFS=false` ONLY on checkout so unselected binaries cannot abort checkout.
    captured_win = []
    win_checkouts = []
    win_stats = {}
    win_entries = [
        "src/app.py",
        "arrays/[Easy]/two sum.cpp",
        "Tree/Diagonal (Recursive: map).cpp",
        "Bit_Magic/Calculate 7n\\8.cpp",
        "problems/[Hard]/a*b?c.cpp",
        "win/CON.txt",
        "win/dir./file.py",
        "win/git~1/evil.py",
    ]
    win_bytes = ("\x00".join(win_entries) + "\x00").encode("utf-8")
    with patch.object(repo_clone.sys, "platform", "win32"), \
         patch("app.services.repo_clone.subprocess.Popen", side_effect=make_popen(win_bytes, captured_win, win_checkouts)):
        shallow_clone_to_path(
            "https://github.com/fake/win",
            isolated_storage["repos_dir"] / "esc_win",
            stats_out=win_stats,
        )

    assert captured_win[0].strip().splitlines() == [
        "/src/app.py",
        r"/arrays/\[Easy\]/two sum.cpp",
    ]
    assert win_checkouts == [["git", "-c", "core.protectNTFS=false", "checkout", "--force", "HEAD"]]
    assert win_stats == {
        "tree_files_total": len(win_entries),
        "tree_files_selected": 2,
        "tree_files_skipped_invalid_path": 6,
    }


def test_max_repo_files_enforced_before_sparse_checkout_and_cleans_dest(
    isolated_storage, monkeypatch
):
    monkeypatch.setattr(settings, "max_repo_files", 2)
    calls = []
    tree_bytes = b"a.py\x00b.py\x00c.py\x00"
    dest = isolated_storage["repos_dir"] / "too_many"

    def fake_popen(cmd, **kwargs):
        calls.append(cmd[1])
        if cmd[1] == "clone":
            dest.mkdir(parents=True, exist_ok=True)
            (dest / ".git").mkdir()
            return _make_fake_proc()
        if cmd[1] == "ls-tree":
            return _make_fake_proc(stdout=tree_bytes)
        raise AssertionError(f"Should not execute {cmd}")

    with patch("app.services.repo_clone.subprocess.Popen", side_effect=fake_popen):
        with pytest.raises(RepoCloneError) as exc_info:
            shallow_clone_to_path("https://github.com/fake/huge", dest)

    assert exc_info.value.code == "too_many_files"
    assert "3 text/code files" in exc_info.value.user_message
    assert "2 text files limit" in exc_info.value.user_message
    assert calls == ["clone", "ls-tree"]
    assert not dest.exists()


def test_no_supported_files_raises_and_cleans_dest(isolated_storage):
    dest = isolated_storage["repos_dir"] / "binaries_only"
    tree_bytes = b"bin/sol1\x00docs/book.pdf\x00img/pic.png\x00"

    def fake_popen(cmd, **kwargs):
        if cmd[1] == "clone":
            dest.mkdir(parents=True, exist_ok=True)
            return _make_fake_proc()
        if cmd[1] == "ls-tree":
            return _make_fake_proc(stdout=tree_bytes)
        raise AssertionError(f"Unexpected command {cmd}")

    with patch("app.services.repo_clone.subprocess.Popen", side_effect=fake_popen):
        with pytest.raises(RepoCloneError) as exc_info:
            shallow_clone_to_path("https://github.com/fake/bins", dest)

    assert exc_info.value.code == "no_supported_files"
    assert "No supported code or text files" in exc_info.value.user_message
    assert not dest.exists()


def test_timeout_kills_process_tree_and_cleans_dest(isolated_storage, monkeypatch):
    monkeypatch.setattr(settings, "clone_timeout_seconds", 12)
    dest = isolated_storage["repos_dir"] / "timeout_repo"
    proc = MagicMock()
    proc.pid = 4242
    proc.poll.return_value = None
    proc.communicate.side_effect = [
        subprocess.TimeoutExpired(cmd=["git", "clone"], timeout=12),
        (b"", b""),
    ]

    def fake_popen(cmd, **kwargs):
        dest.mkdir(parents=True, exist_ok=True)
        (dest / "partial.txt").write_text("partial")
        return proc

    with patch("app.services.repo_clone.subprocess.Popen", side_effect=fake_popen), \
         patch("app.services.repo_clone._kill_process_tree") as mock_kill:
        with pytest.raises(RepoCloneError) as exc_info:
            shallow_clone_to_path("https://github.com/fake/slow", dest)

    mock_kill.assert_called_once_with(proc)
    assert exc_info.value.code == "timeout"
    assert "timed out after 12s" in exc_info.value.user_message
    assert "smaller repository" in exc_info.value.user_message
    assert not dest.exists()


def test_kill_process_tree_platform_dispatch():
    proc = MagicMock()
    proc.pid = 777
    proc.poll.return_value = None

    with patch.object(repo_clone.sys, "platform", "win32"), \
         patch("app.services.repo_clone.subprocess.run") as mock_run:
        _kill_process_tree(proc)
    mock_run.assert_called_once()
    assert mock_run.call_args[0][0] == ["taskkill", "/F", "/T", "/PID", "777"]
    proc.kill.assert_called_once()

    proc2 = MagicMock()
    proc2.pid = 888
    proc2.poll.return_value = None
    with patch.object(repo_clone.sys, "platform", "linux"), \
         patch("app.services.repo_clone.os.killpg", create=True) as mock_killpg, \
         patch.object(repo_clone.signal, "SIGKILL", 9, create=True):
        _kill_process_tree(proc2)
    mock_killpg.assert_called_once_with(888, 9)


@pytest.mark.parametrize(
    "stderr,expected_code,expected_substring",
    [
        (
            b"fatal: repository 'https://github.com/a/b/' not found",
            "not_found",
            "Verify it exists and is public",
        ),
        (
            b"fatal: could not read Username for 'https://github.com': terminal prompts disabled",
            "not_found",
            "Verify it exists and is public",
        ),
        (
            b"error: RPC failed; curl 28 Operation too slow. Less than 1000 bytes/sec",
            "timeout",
            "timed out",
        ),
        (
            b"fatal: unable to access 'https://github.com/a/b/': Could not resolve host: github.com",
            "network",
            "Network error",
        ),
        (
            b"fatal: some unexpected git error",
            "clone_failed",
            "Git error",
        ),
    ],
)
def test_git_error_mapping_and_cleanup(
    isolated_storage, stderr, expected_code, expected_substring
):
    dest = isolated_storage["repos_dir"] / f"err_{expected_code}"

    def fake_popen(cmd, **kwargs):
        dest.mkdir(parents=True, exist_ok=True)
        return _make_fake_proc(stderr=stderr, returncode=128)

    with patch("app.services.repo_clone.subprocess.Popen", side_effect=fake_popen):
        with pytest.raises(RepoCloneError) as exc_info:
            shallow_clone_to_path("https://github.com/a/b", dest)

    assert exc_info.value.code == expected_code
    assert exc_info.value._has_safe_user_message is True
    assert expected_substring in exc_info.value.user_message
    assert not dest.exists()


def test_git_executable_missing_maps_cleanly(isolated_storage):
    dest = isolated_storage["repos_dir"] / "no_git"
    with patch("app.services.repo_clone.subprocess.Popen", side_effect=FileNotFoundError()):
        with pytest.raises(RepoCloneError) as exc_info:
            shallow_clone_to_path("https://github.com/a/b", dest)
    assert exc_info.value.code == "clone_failed"
    assert "Git is not installed" in exc_info.value.user_message


def test_clone_repo_returns_branch_and_metadata(isolated_storage):
    with patch("app.services.repo_clone.shallow_clone_to_path", return_value="develop") as mock_fn:
        result = clone_repo("https://github.com/org/demo")
    mock_fn.assert_called_once()
    assert result["already_cloned"] is False
    assert result["default_branch"] == "develop"


def test_delete_repo_removes_readonly_files(isolated_storage):
    repo_dir = isolated_storage["repos_dir"] / "test_readonly_repo"
    repo_dir.mkdir()
    ro_file = repo_dir / "readonly.pack"
    ro_file.write_text("read only content")
    os.chmod(ro_file, stat.S_IREAD)

    delete_repo("test_readonly_repo")
    assert not repo_dir.exists()

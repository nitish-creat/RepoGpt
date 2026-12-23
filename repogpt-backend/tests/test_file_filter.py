from app.services.file_filter import get_source_files, get_filtering_summary


def test_filters_out_noise_directories(sample_repo):
    files = get_source_files(str(sample_repo))
    paths = [f["relative_path"] for f in files]

    assert not any("node_modules" in p for p in paths)
    assert not any(".git" in p for p in paths)


def test_keeps_real_source_files(sample_repo):
    files = get_source_files(str(sample_repo))
    paths = [f["relative_path"] for f in files]

    assert "auth.py" in paths
    assert "README.md" in paths
    assert any(p.endswith("solution.cpp") for p in paths)


def test_filtering_summary_counts_are_consistent(sample_repo):
    summary = get_filtering_summary(str(sample_repo))
    kept = get_source_files(str(sample_repo))

    assert summary["source_files_kept"] == len(kept)
    assert summary["total_files_found"] >= summary["source_files_kept"]
    assert summary["files_filtered_out"] == (
        summary["total_files_found"] - summary["source_files_kept"]
    )


def test_filters_out_generated_minified_lock_data_and_oversized_files(tmp_path, monkeypatch):
    from app.core.config import settings

    (tmp_path / "src").mkdir()
    (tmp_path / "out").mkdir()
    (tmp_path / "src" / "main.py").write_text("print('ok')")
    (tmp_path / "src" / "bundle.min.js").write_text("minified")
    (tmp_path / "src" / "styles.min.css").write_text("body{}")
    (tmp_path / "src" / "types.d.ts").write_text("export type X = string;")
    (tmp_path / "src" / "data.csv").write_text("a,b\n1,2")
    (tmp_path / "src" / "uv.lock").write_text("lock")
    (tmp_path / "out" / "generated.js").write_text("ignored dir")
    monkeypatch.setattr(settings, "max_file_size_kb", 1)
    (tmp_path / "src" / "huge.txt").write_text("x" * 2048)

    paths = [f["relative_path"] for f in get_source_files(str(tmp_path))]
    assert paths == ["src/main.py"]


def test_should_keep_repo_path_rules():
    from app.services.file_filter import should_keep_repo_path

    # Kept code/docs/extensionless allowlist
    assert should_keep_repo_path("src/main.py") is True
    assert should_keep_repo_path("arrays/TwoSum.cpp") is True
    assert should_keep_repo_path("README") is True
    assert should_keep_repo_path("LICENSE") is True
    assert should_keep_repo_path("Dockerfile") is True
    assert should_keep_repo_path("sub/Makefile") is True
    assert should_keep_repo_path("docs\\guide.md") is True

    # Rejected binaries, PDFs, images, archives, extensionless binaries, lock/minified, vendor dirs
    assert should_keep_repo_path("arrays/two_sum") is False
    assert should_keep_repo_path("notes/chapter1.pdf") is False
    assert should_keep_repo_path("images/diagram.png") is False
    assert should_keep_repo_path("archives/data.zip") is False
    assert should_keep_repo_path("build/output.exe") is False
    assert should_keep_repo_path("vendor/lib/util.go") is False
    assert should_keep_repo_path("node_modules/react/index.js") is False
    assert should_keep_repo_path("dist/app.min.js") is False
    assert should_keep_repo_path("package-lock.json") is False
    assert should_keep_repo_path("") is False


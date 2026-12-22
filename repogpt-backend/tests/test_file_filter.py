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

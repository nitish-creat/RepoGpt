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

from app.services.chunker import Chunk, MAX_CHUNK_CHARS, chunk_file, chunk_repo, dedupe_and_cap_chunks


def test_small_function_stays_as_one_whole_chunk(sample_repo):
    chunks = chunk_file(str(sample_repo / "auth.py"), "auth.py", ".py")
    login_chunks = [c for c in chunks if c.name == "login"]

    assert len(login_chunks) == 1
    assert login_chunks[0].metadata["is_partial"] is False


def test_oversized_function_gets_split_on_blank_lines(tmp_path):
    lines = ["def huge_function():"]
    for i in range(80):
        lines.append(f"    x{i} = {i} * 2  # padding to force this over the size limit")
        if i % 10 == 0:
            lines.append("")
    big_file = tmp_path / "big.py"
    big_file.write_text("\n".join(lines))

    chunks = chunk_file(str(big_file), "big.py", ".py")

    assert len(chunks) > 1
    assert all(c.metadata["is_partial"] for c in chunks)
    assert all(len(c.text) <= MAX_CHUNK_CHARS + 200 for c in chunks)  # some slack for the label prefix


def test_oversized_function_without_blank_lines_gets_split(tmp_path):
    # A huge function with NO blank lines must still split at MAX_CHUNK_CHARS
    lines = ["def dense_function():"]
    for i in range(100):
        lines.append(f"    val_{i} = calculate_something_long({i}) + 1")
    dense_file = tmp_path / "dense.py"
    dense_file.write_text("\n".join(lines))

    chunks = chunk_file(str(dense_file), "dense.py", ".py")
    assert len(chunks) > 1
    assert all(c.metadata["is_partial"] for c in chunks)


def test_cpp_file_is_chunked_but_not_flagged_as_documentation(sample_repo):
    """
    Regression test for a real bug: non-Python source files fall back to
    raw-text chunking (same code path as README/YAML), but must NOT be
    tagged is_doc=True — otherwise code-intent queries incorrectly
    exclude real C++/JS/etc. source alongside actual documentation.
    """
    cpp_path = sample_repo / "Easy" / "1475-Final-Prices" / "solution.cpp"
    chunks = chunk_file(str(cpp_path), "Easy/1475-Final-Prices/solution.cpp", ".cpp")

    assert len(chunks) >= 1
    assert all(c.metadata["is_doc"] is False for c in chunks)


def test_readme_is_flagged_as_documentation(sample_repo):
    chunks = chunk_file(str(sample_repo / "README.md"), "README.md", ".md")
    assert all(c.metadata["is_doc"] is True for c in chunks)


def test_chunk_repo_appends_a_file_manifest(sample_repo):
    chunks = chunk_repo(str(sample_repo))
    manifest_chunks = [c for c in chunks if c.kind == "file_manifest"]

    assert len(manifest_chunks) == 1
    manifest = manifest_chunks[0]
    assert manifest.metadata["is_doc"] is True
    assert manifest.metadata["is_manifest"] is True
    assert "solution.cpp" in manifest.text
    assert "README.md" in manifest.text


def test_broken_python_file_does_not_crash_the_whole_repo_chunking(sample_repo):
    # sample_repo includes broken.py (invalid syntax) — chunk_repo must
    # still succeed and process every other file.
    chunks = chunk_repo(str(sample_repo))
    file_paths = {c.file_path for c in chunks}
    assert "auth.py" in file_paths
    assert "README.md" in file_paths


def test_dedupe_and_cap_chunks_preserves_manifest_and_docs():
    manifest = Chunk(
        text="Full file listing",
        file_path="__repo_file_manifest__",
        start_line=1,
        end_line=5,
        kind="file_manifest",
        name="Manifest",
        metadata={"is_doc": True, "is_manifest": True},
    )
    readme = Chunk(
        text="# Overview",
        file_path="README.md",
        start_line=1,
        end_line=3,
        kind="raw_block",
        name="README",
        metadata={"is_doc": True},
    )
    dup_a = Chunk("def noop(): pass", "a.py", 1, 1, "function", "noop", {"is_doc": False})
    dup_b = Chunk("  def noop(): pass  ", "b.py", 1, 1, "function", "noop", {"is_doc": False})
    code_1 = Chunk("def c1(): return 1", "c1.py", 1, 1, "function", "c1", {"is_doc": False})
    code_2 = Chunk("def c2(): return 2", "c2.py", 1, 1, "function", "c2", {"is_doc": False})
    code_3 = Chunk("def c3(): return 3", "c3.py", 1, 1, "function", "c3", {"is_doc": False})

    # Place manifest & readme last to prove prioritization preserves them under truncation
    final, meta = dedupe_and_cap_chunks(
        [dup_a, dup_b, code_1, code_2, code_3, readme, manifest],
        max_chunks=4,
    )
    assert meta["chunks_deduped"] == 1
    assert meta["chunks_truncated"] is True
    assert meta["chunks_before_cap"] == 6
    assert "Truncated" in meta["note"]
    assert len(final) == 4
    kept_paths = {c.file_path for c in final}
    assert "__repo_file_manifest__" in kept_paths
    assert "README.md" in kept_paths

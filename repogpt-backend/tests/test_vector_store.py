from app.services.chunker import Chunk
from app.services.vector_store import store_chunks, search_chunks


def _make_chunk(text, file_path, name, is_doc=False, kind="raw_block"):
    return Chunk(
        text=text,
        file_path=file_path,
        start_line=1,
        end_line=1,
        kind=kind,
        name=name,
        metadata={"is_doc": is_doc},
    )


def test_repo_isolation_never_leaks_across_repos(isolated_storage):
    """
    Regression test for the core design requirement: two repos with
    similarly-named content must never surface each other's chunks.
    """
    store_chunks(
        "repo_a",
        [_make_chunk("def login(u, p): return check(u, p)", "a.py", "RepoA_login")],
    )
    store_chunks(
        "repo_b",
        [_make_chunk("def login(email, pw): return verify(email, pw)", "b.py", "RepoB_login")],
    )

    results = search_chunks("repo_a", "login function", top_k=5)
    assert all("RepoB" not in r["metadata"]["name"] for r in results)
    assert any("RepoA" in r["metadata"]["name"] for r in results)


def test_number_in_query_boosts_matching_file_path(isolated_storage):
    """
    Regression test: pure semantic similarity is weak at exact ID lookups
    (e.g. "question 1475" in a LeetCode-solutions repo) — a query number
    matching a file path should decisively win over generic semantic noise.
    """
    chunks = [
        _make_chunk(
            "class Solution { public: vector<int> finalPrices(vector<int>& p) { return p; } };",
            "Easy/1475-Final-Prices/solution.cpp",
            "solution.cpp",
        ),
    ]
    # 15 unrelated "noise" files so this isn't a trivial 1-item collection
    for i in range(15):
        chunks.append(
            _make_chunk(
                f"class Solution {{ public: int solve{i}() {{ return {i}; }} }};",
                f"Medium/{9000+i}-Random-Problem/solution.cpp",
                "solution.cpp",
            )
        )

    store_chunks("leetcode_repo", chunks)
    results = search_chunks("leetcode_repo", "give me the code for question 1475", top_k=3)

    assert results[0]["metadata"]["file_path"] == "Easy/1475-Final-Prices/solution.cpp"


def test_code_intent_query_excludes_documentation(isolated_storage):
    """
    Regression test for the README-vs-code confusion bug: asking for code
    must not return documentation chunks when real code chunks exist.
    """
    store_chunks(
        "repo_c",
        [
            _make_chunk(
                "This project solves the LFU cache problem, see solution below.",
                "README.md", "README.md", is_doc=True,
            ),
            _make_chunk(
                "class LFUCache { public: int get(int key) { return cache[key]; } };",
                "solution.cpp", "solution.cpp", is_doc=False,
            ),
        ],
    )

    results = search_chunks("repo_c", "give me the code for the cache problem", top_k=5)
    assert all(not r["metadata"]["is_doc"] for r in results)


def test_non_python_source_file_is_not_excluded_as_documentation(isolated_storage):
    """
    Regression test for the specific bug where C++ files (raw_block kind,
    same as README) were wrongly excluded by code-intent filtering.
    """
    store_chunks(
        "repo_d",
        [
            _make_chunk("# Notes\n\nThis is documentation.", "NOTES.md", "NOTES.md", is_doc=True),
            _make_chunk(
                "class Solution { public: int solve() { return 0; } };",
                "solution.cpp", "solution.cpp", is_doc=False,  # raw_block kind, but real code
            ),
        ],
    )

    results = search_chunks("repo_d", "show me the code", top_k=5)
    file_paths = [r["metadata"]["file_path"] for r in results]
    assert "solution.cpp" in file_paths
    assert "NOTES.md" not in file_paths


def test_overview_query_returns_every_doc_chunk_not_just_top_k(isolated_storage):
    """
    Regression test: "tell me about this repo" must reflect the WHOLE
    repo, not just whichever handful of chunks scored highest semantically.
    """
    chunks = []
    for i in range(20):
        chunks.append(
            _make_chunk(f"# Problem {i}\n\nDescription of problem {i}.",
                        f"problem_{i}/README.md", "README.md", is_doc=True)
        )
        chunks.append(
            _make_chunk(f"class Solution{i} {{}};", f"problem_{i}/solution.cpp",
                        "solution.cpp", is_doc=False)
        )

    store_chunks("repo_e", chunks)
    results = search_chunks("repo_e", "tell me about this repo", top_k=8)

    readme_count = sum(1 for r in results if "README" in r["metadata"]["file_path"])
    assert readme_count == 20  # every problem's README, not capped at top_k


def test_file_manifest_is_retrievable_for_existence_questions(isolated_storage):
    """
    Regression test for the "is there a Jupyter notebook in this repo"
    bug — a file_manifest chunk must be retrievable and prioritized for
    this kind of structural/existence question.
    """
    manifest = Chunk(
        text="Full file listing for this repository (2 files total):\nREADME.md\nnotebook.ipynb",
        file_path="__repo_file_manifest__",
        start_line=1, end_line=2,
        kind="file_manifest",
        name="Repository File Manifest",
        metadata={"is_doc": True, "is_manifest": True},
    )
    store_chunks("repo_f", [manifest, _make_chunk("readme text", "README.md", "README.md", is_doc=True)])

    results = search_chunks("repo_f", "is there any Jupyter Notebook file in this project", top_k=5)
    assert any(r["metadata"].get("is_manifest") for r in results)


def test_search_on_nonexistent_repo_raises_value_error(isolated_storage):
    import pytest

    with pytest.raises(ValueError):
        search_chunks("repo_that_was_never_ingested", "anything", top_k=5)

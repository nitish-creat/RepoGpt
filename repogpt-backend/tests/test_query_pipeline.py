from unittest.mock import patch

from app.services.query_pipeline import (
    _assemble_context,
    _build_prompt,
    _verify_citations,
    _call_llm,
)
from app.core.config import settings


def _match(file_path, start, end, text="some code"):
    return {
        "text": text,
        "metadata": {"file_path": file_path, "start_line": start, "end_line": end},
        "similarity": 0.9,
    }


def test_assemble_context_labels_each_chunk_with_its_source():
    matches = [_match("auth.py", 10, 11, "def login(): ...")]
    context = _assemble_context(matches)

    assert "[source: auth.py:10-11]" in context
    assert "def login" in context


def test_assemble_context_stops_once_budget_is_reached(monkeypatch):
    monkeypatch.setattr(settings, "max_context_chars", 500)
    matches = [_match(f"file{i}.py", 1, 1, "x" * 200) for i in range(8)]

    context = _assemble_context(matches)

    assert len(context) < 8 * 200  # not everything got included
    assert context.count("[source:") < 8  # some chunks were dropped


def test_assemble_context_always_includes_at_least_one_chunk_even_if_oversized(monkeypatch):
    monkeypatch.setattr(settings, "max_context_chars", 10)  # absurdly small budget
    matches = [_match("big.py", 1, 1, "x" * 5000)]

    context = _assemble_context(matches)
    assert "[source: big.py:1-1]" in context  # still included, not dropped to nothing


def test_verify_citations_accepts_a_real_citation():
    matches = [_match("auth.py", 10, 11)]
    answer = "The login logic is here [source: auth.py:10-11]."

    result = _verify_citations(answer, matches)
    assert result["verified"] is True


def test_verify_citations_catches_a_fabricated_citation():
    matches = [_match("auth.py", 10, 11)]
    answer = "The login logic is here [source: fake_file.py:99-105]."

    result = _verify_citations(answer, matches)
    assert result["verified"] is False
    assert result["reason"] == "fabricated_citation"


def test_verify_citations_accepts_sub_range_citation_contained_in_chunk():
    matches = [_match("./README.md", 1, 41)]
    # Sub-range within 1-41 with different path normalization
    answer = "See the readme [source: README.md:1-5]."

    result = _verify_citations(answer, matches)
    assert result["verified"] is True


def test_verify_citations_catches_a_wrong_line_range_for_a_real_file():
    matches = [_match("README.md", 1, 41)]
    answer = "See the readme [source: README.md:50-60]."

    result = _verify_citations(answer, matches)
    assert result["verified"] is False
    assert result["reason"] == "fabricated_citation"


def test_verify_citations_flags_missing_citations():
    matches = [_match("auth.py", 10, 11)]
    answer = "The login function checks the username and password."

    result = _verify_citations(answer, matches)
    assert result["verified"] is False
    assert result["reason"] == "no_citations"


def test_call_llm_uses_low_temperature_and_capped_response_length():
    with patch("app.services.query_pipeline.llm.generate") as mock_generate:
        mock_generate.return_value = "answer [source: a.py:1-1]"

        result = _call_llm("a question", "some context")

        assert result == "answer [source: a.py:1-1]"
        mock_generate.assert_called_once()
        _, kwargs = mock_generate.call_args
        assert kwargs["temperature"] <= 0.2
        assert kwargs["max_tokens"] > 0


def test_build_prompt_includes_recent_history():
    history = [
        {"role": "user", "text": "What does login do?"},
        {"role": "assistant", "text": "It checks credentials."},
    ]
    prompt = _build_prompt("How can I improve it?", "def login(): pass", history=history)
    assert "CONVERSATION HISTORY:" in prompt
    assert "User: What does login do?" in prompt
    assert "Assistant: It checks credentials." in prompt
    assert "How can I improve it?" in prompt


def test_answer_from_matches_forwards_history():
    from app.services.query_pipeline import answer_from_matches

    matches = [_match("auth.py", 1, 5, "def login(): pass")]
    with patch("app.services.query_pipeline.llm.generate") as mock_generate:
        mock_generate.return_value = "Follow-up answer [source: auth.py:1-5]"
        result = answer_from_matches(
            matches,
            "Follow up?",
            is_document=False,
            history=[{"role": "user", "text": "Hi"}, {"role": "assistant", "text": "Hello"}],
        )
        assert result["verification"]["verified"] is True
        _, kwargs = mock_generate.call_args
        assert "User: Hi" in kwargs["user"]
        assert "Assistant: Hello" in kwargs["user"]

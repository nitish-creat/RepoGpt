"""
Phase 9: Context Assembly
Phase 10: LLM Call
Phase 11: Anti-Hallucination Check

Takes the chunks found by Phase 8 (search_chunks), builds a prompt that
forces the LLM to cite its sources, calls Ollama, then verifies the
response actually references real retrieved chunks before returning it.
"""

import re

import ollama

from app.core.config import settings
from app.services.vector_store import search_chunks


SYSTEM_PROMPT = """You are RepoGPT, a code assistant that answers questions about a specific repository.

STRICT RULES:
1. Only answer using the CONTEXT provided below. Do not use outside knowledge about this codebase.
2. If the answer isn't in the context, say "I don't have enough information in this repo to answer that" — do not guess.
3. Whenever you reference code, you MUST cite it in the exact format: [source: <file_path>:<start_line>-<end_line>]
4. Do not invent file paths, function names, or line numbers that aren't in the context.
5. If the user asks to see code, for an implementation, or "how does X work", you MUST include the actual
   code from the context in a code block — do not just describe it in prose. Only fall back to a prose-only
   answer if no matching function/class code exists in the context (e.g. the question is about documentation).
"""


def _assemble_context(matches: list[dict]) -> str:
    """
    Phase 9: Turns raw search matches into a labeled context block the
    LLM can cite from. Each chunk is tagged with its file path + line
    range up front — this is what makes citation possible in Phase 10/11
    (see Q14 in the revision notes for why this matters).

    Stops adding chunks once settings.max_context_chars is reached —
    matches are already sorted by relevance (most relevant first), so
    this keeps the highest-value chunks and drops the weakest ones
    instead of sending everything and slowing down generation.
    """
    parts = []
    total_chars = 0
    for m in matches:
        meta = m["metadata"]
        label = f"[source: {meta['file_path']}:{meta['start_line']}-{meta['end_line']}]"
        block = f"{label}\n{m['text']}"
        if total_chars + len(block) > settings.max_context_chars and parts:
            break
        parts.append(block)
        total_chars += len(block)
    return "\n\n---\n\n".join(parts)


def _build_prompt(question: str, context: str) -> str:
    return f"""CONTEXT:
{context}

QUESTION:
{question}

Answer the question using only the context above. Cite sources in the [source: file:line-line] format."""


def _call_llm(question: str, context: str) -> str:
    """
    Phase 10: Sends the assembled context + question to a local Ollama
    model. temperature is kept low (see Q7) to reduce creative filling-in
    of gaps — we want factual, not imaginative, answers here.
    """
    response = ollama.chat(
        model=settings.ollama_model,
        messages=[
            {"role": "system", "content": SYSTEM_PROMPT},
            {"role": "user", "content": _build_prompt(question, context)},
        ],
        options={
            "temperature": 0.15,
            "num_predict": 600,  # caps response length — long unbounded
            # generations were a big part of the slowness; 600 tokens is
            # generous enough for a code explanation with citations.
        },
    )
    return response["message"]["content"]


_CITATION_PATTERN = re.compile(r"\[source:\s*([^\]:]+):(\d+)-(\d+)\]")


def _verify_citations(answer: str, matches: list[dict]) -> dict:
    """
    Phase 11: Anti-hallucination check. Extracts every [source: ...]
    citation the LLM used and confirms it matches one of the chunks we
    ACTUALLY retrieved and gave it — not something invented.

    This doesn't verify the prose is true, only that every citation
    points to a real, retrieved chunk. That's still a strong signal:
    an LLM that's making things up tends to also fabricate or drop
    citations, which this catches.
    """
    real_sources = {
        (m["metadata"]["file_path"], int(m["metadata"]["start_line"]), int(m["metadata"]["end_line"]))
        for m in matches
    }

    cited = _CITATION_PATTERN.findall(answer)
    if not cited:
        return {
            "verified": False,
            "reason": "no_citations",
            "detail": "Answer contained no [source: ...] citations to check.",
        }

    fabricated = []
    for file_path, start, end in cited:
        key = (file_path.strip(), int(start), int(end))
        if key not in real_sources:
            fabricated.append(f"{file_path}:{start}-{end}")

    if fabricated:
        return {
            "verified": False,
            "reason": "fabricated_citation",
            "detail": f"These citations don't match any retrieved chunk: {fabricated}",
        }

    return {"verified": True, "reason": "ok", "detail": None}


def answer_question(repo_id: str, question: str, top_k: int = 8) -> dict:
    """
    Full query pipeline: Phase 7-8 (search_chunks, already built) ->
    Phase 9 (assemble context) -> Phase 10 (call LLM) -> Phase 11 (verify).
    This is the single function the /api/query endpoint will call.
    """
    matches = search_chunks(repo_id, question, top_k=top_k)

    if not matches:
        return {
            "answer": "I couldn't find any relevant code for that question in this repo.",
            "sources": [],
            "verification": {"verified": True, "reason": "no_matches", "detail": None},
        }

    context = _assemble_context(matches)
    answer = _call_llm(question, context)
    verification = _verify_citations(answer, matches)

    return {
        "answer": answer,
        "sources": [
            {
                "file_path": m["metadata"]["file_path"],
                "start_line": m["metadata"]["start_line"],
                "end_line": m["metadata"]["end_line"],
                "similarity": round(m["similarity"], 3),
            }
            for m in matches
        ],
        "verification": verification,
    }

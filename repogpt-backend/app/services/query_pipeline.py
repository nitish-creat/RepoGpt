"""
Phase 9: Context Assembly
Phase 10: LLM Call
Phase 11: Anti-Hallucination Check

Takes the chunks found by Phase 8 (search_chunks), builds a prompt that
forces the LLM to cite its sources, calls Ollama, then verifies the
response actually references real retrieved chunks before returning it.
"""

import re

from app.core.config import settings
from app.services import llm


SYSTEM_PROMPT = """You are RepoGPT, an intelligent code assistant helping a developer understand, evaluate, and improve a repository.

GUIDELINES:
1. Ground repository facts in the CONTEXT provided below. Whenever you reference specific files, functions, classes, or behavior from the repo, cite them in the exact format: [source: <file_path>:<start_line>-<end_line>].
2. Do not invent file paths, function names, or line numbers that aren't in the context.
3. For review, architecture, debugging, optimization, or "how can I improve this" questions, combine the actual code in CONTEXT (with [source: ...] citations) with your general software engineering expertise to give actionable, thorough advice.
4. For general/outside questions related to concepts, libraries, or programming (even if not directly in the repo), answer helpfully using your general knowledge and clearly distinguish general advice from repo-specific citations (do not invent [source: ...] tags for general knowledge).
5. If the user asks for a specific internal fact inside the repo (e.g. a config value or file) that is not in the context, clearly say you don't see that specific detail in the retrieved chunks rather than guessing.
6. If the user asks to see code or "how does X work" and matching code exists in CONTEXT, include the relevant code snippet in a code block.
7. If the question is broad (e.g. "tell me about this repo"), synthesize across all provided files into a coherent overview.
8. Explicitly name which source from "Sources in this notebook:" each answer comes from. If none of the notebook's sources contain the requested information, state which sources were checked and say that none of them has that information.
"""

DOCUMENT_SYSTEM_PROMPT = """You are RepoGPT Document Assistant, an intelligent AI assistant helping a user read, analyze, and discuss an uploaded document.

GUIDELINES:
1. Ground claims about the document's contents in the CONTEXT provided below. Whenever you reference facts, quotes, or sections from the document, cite them in the exact format: [source: <document_name>:<start_page_or_section>-<end_page_or_section>] (always cite start-end even for a single page, e.g. [source: report.pdf:3-3]).
2. Do not invent document names, page numbers, or claims that aren't in the context.
3. For analytical, evaluative, or review questions about the document (e.g. "is this ATS friendly?", "critique this resume", "suggest improvements", "explain this concept"), combine the document content from CONTEXT (with [source: ...] citations) with your general domain knowledge to provide a clear, helpful evaluation.
4. For related or general outside questions (not literally written inside the document), answer helpfully using your general knowledge, clearly distinguishing general advice from what is stated in the document (do not invent [source: ...] tags for general knowledge).
5. If the user asks for a specific private fact inside the document that is genuinely missing from CONTEXT, say you don't see that detail in the document rather than guessing.
6. If the question is broad (e.g. "summarize this document"), synthesize across the provided pages into a coherent overview.
7. Explicitly name which source from "Sources in this notebook:" each answer comes from. If none of the notebook's sources contain the requested information, state which sources were checked and say that none of them has that information.
"""


def _format_sources_catalog(
    available_sources: list | None,
    targeted_source: dict | None = None,
) -> str:
    if not available_sources:
        return ""
    target_id = str(targeted_source.get("id", "")) if isinstance(targeted_source, dict) else ""
    lines = ["Sources in this notebook:"]
    for src in available_sources:
        src_type = getattr(src, "type", None) or (src.get("type") if isinstance(src, dict) else "source")
        title = getattr(src, "title", None) or (src.get("title") if isinstance(src, dict) else "unknown")
        stats = getattr(src, "stats", None) if not isinstance(src, dict) else src.get("stats")
        stats = stats if isinstance(stats, dict) else {}
        src_id = str(getattr(src, "id", None) or (src.get("id") if isinstance(src, dict) else ""))

        count_label = ""
        if src_type == "document" and stats.get("pages"):
            n = int(stats["pages"])
            count_label = f" ({n} {'page' if n == 1 else 'pages'})"
        elif src_type == "repo" and stats.get("files"):
            n = int(stats["files"])
            count_label = f" ({n} {'file' if n == 1 else 'files'})"

        tag = " (targeted)" if target_id and src_id == target_id else ""
        lines.append(f"- [{src_type}] {title}{count_label}{tag}")
    return "\n".join(lines)


def _assemble_context(
    matches: list[dict],
    *,
    available_sources: list | None = None,
    targeted_source: dict | None = None,
) -> str:
    """
    Phase 9: Turns raw search matches into a labeled context block the
    LLM can cite from. Each chunk is tagged with its file path + line
    range up front — this is what makes citation possible in Phase 10/11.

    When multi-source metadata includes a source_title, prepends a Source
    header so identical file paths across different sources stay distinct.
    """
    catalog = _format_sources_catalog(available_sources, targeted_source=targeted_source)
    parts = []
    total_chars = len(catalog)
    budget = settings.effective_max_context_chars
    for m in matches:
        meta = m["metadata"]
        label = f"[source: {meta['file_path']}:{meta['start_line']}-{meta['end_line']}]"
        source_title = meta.get("source_title")
        header = f"Source: {source_title}\n{label}" if source_title else label
        block = f"{header}\n{m['text']}"
        if total_chars + len(block) > budget and parts:
            break
        parts.append(block)
        total_chars += len(block)
    chunks_block = "\n\n---\n\n".join(parts)
    if catalog:
        return f"{catalog}\n\n{chunks_block}" if chunks_block else catalog
    return chunks_block


def _format_history(history: list[dict] | None, max_chars: int = 2000) -> str:
    """Formats recent conversation turns concisely for multi-turn follow-ups."""
    if not history:
        return ""
    lines = []
    total = 0
    for turn in reversed(history[-6:]):
        role = "User" if turn.get("role") == "user" else "Assistant"
        text = str(turn.get("text") or turn.get("content") or "").strip()
        if not text:
            continue
        entry = f"{role}: {text[:500]}"
        if total + len(entry) > max_chars and lines:
            break
        lines.append(entry)
        total += len(entry)
    if not lines:
        return ""
    lines.reverse()
    return "\n\nCONVERSATION HISTORY:\n" + "\n".join(lines)


def _build_prompt(question: str, context: str, history: list[dict] | None = None) -> str:
    history_block = _format_history(history)
    return f"""CONTEXT:
{context}{history_block}

QUESTION:
{question}

Answer thoroughly. Cite specific file/document references in [source: file:line-line] format when referencing the context."""


def _call_llm(
    question: str,
    context: str,
    is_document: bool = False,
    history: list[dict] | None = None,
) -> str:
    """
    Phase 10: Sends the assembled context + conversation history + question
    to the configured LLM provider.
    """
    prompt_sys = DOCUMENT_SYSTEM_PROMPT if is_document else SYSTEM_PROMPT
    return llm.generate(
        system=prompt_sys,
        user=_build_prompt(question, context, history=history),
        temperature=0.2,
        max_tokens=1200,
    )


_CITATION_PATTERN = re.compile(r"\[source:\s*([^\]:]+):(\d+)-(\d+)\]")


def _normalize_path(p: str) -> str:
    """Normalizes file path by resolving separators and stripping leading './' or '/'."""
    norm = p.strip().replace("\\", "/")
    while norm.startswith("./"):
        norm = norm[2:]
    return norm.lstrip("/")


def _verify_citations(answer: str, matches: list[dict]) -> dict:
    """
    Phase 11: Anti-hallucination check. Extracts every [source: ...]
    citation the LLM used and confirms it is contained within one of the chunks
    we ACTUALLY retrieved and gave it — not something invented.
    Normalizes path slashes and './' prefixes on both sides.
    """
    real_chunks = [
        (
            _normalize_path(m["metadata"]["file_path"]),
            int(m["metadata"]["start_line"]),
            int(m["metadata"]["end_line"]),
        )
        for m in matches
    ]

    cited = _CITATION_PATTERN.findall(answer)
    if not cited:
        return {
            "verified": False,
            "reason": "no_citations",
            "detail": "Answer contained no [source: ...] citations to check.",
        }

    fabricated = []
    for file_path, start, end in cited:
        c_path = _normalize_path(file_path)
        c_start = int(start)
        c_end = int(end)

        is_contained = any(
            r_path == c_path and r_start <= c_start and c_end <= r_end
            for r_path, r_start, r_end in real_chunks
        )
        if not is_contained:
            fabricated.append(f"{file_path}:{start}-{end}")

    if fabricated:
        return {
            "verified": False,
            "reason": "fabricated_citation",
            "detail": f"These citations don't match any retrieved chunk: {fabricated}",
        }

    return {"verified": True, "reason": "ok", "detail": None}


def _extract_verified_citations(answer: str, matches: list[dict]) -> list[dict]:
    """
    Resolves every [source: path:start-end] tag in answer back to its
    retrieved chunk (including source_id when available) and marks verified.
    """
    real_entries = [
        (
            _normalize_path(m["metadata"]["file_path"]),
            int(m["metadata"]["start_line"]),
            int(m["metadata"]["end_line"]),
            m["metadata"],
        )
        for m in matches
    ]

    citations: list[dict] = []
    for file_path, start, end in _CITATION_PATTERN.findall(answer):
        c_path = _normalize_path(file_path)
        c_start = int(start)
        c_end = int(end)

        matched_meta = next(
            (
                meta
                for r_path, r_start, r_end, meta in real_entries
                if r_path == c_path and r_start <= c_start and c_end <= r_end
            ),
            None,
        )
        if matched_meta is not None:
            is_doc_src = matched_meta.get("source_type") == "document"
            citations.append(
                {
                    "source_id": matched_meta.get("source_id"),
                    "source_title": matched_meta.get("source_title"),
                    "source_type": matched_meta.get("source_type"),
                    "file_path": matched_meta["file_path"],
                    "page": c_start if is_doc_src else None,
                    "start_line": c_start,
                    "end_line": c_end,
                    "verified": True,
                }
            )
        else:
            citations.append(
                {
                    "source_id": None,
                    "source_title": None,
                    "source_type": None,
                    "file_path": file_path.strip(),
                    "page": None,
                    "start_line": c_start,
                    "end_line": c_end,
                    "verified": False,
                }
            )
    return citations


def answer_from_matches(
    matches: list[dict],
    question: str,
    *,
    is_document: bool = False,
    history: list[dict] | None = None,
    available_sources: list | None = None,
    targeted_source: dict | None = None,
) -> dict:
    """
    Runs Phase 9 (context assembly) -> Phase 10 (llm.generate) ->
    Phase 11 (citation verification) over pre-retrieved pgvector chunks.
    """
    if not matches:
        empty_msg = (
            "I couldn't find any relevant text for that question in this document."
            if is_document
            else "I couldn't find any relevant code for that question in this repo."
        )
        return {
            "answer": empty_msg,
            "sources": [],
            "citations": [],
            "verification": {"verified": True, "reason": "no_matches", "detail": None},
            "targeted_source": targeted_source,
        }

    context = _assemble_context(
        matches,
        available_sources=available_sources,
        targeted_source=targeted_source,
    )
    answer = _call_llm(question, context, is_document=is_document, history=history)
    verification = _verify_citations(answer, matches)
    citations = _extract_verified_citations(answer, matches)

    return {
        "answer": answer,
        "sources": [
            {
                "source_id": m["metadata"].get("source_id"),
                "file_path": m["metadata"]["file_path"],
                "start_line": m["metadata"]["start_line"],
                "end_line": m["metadata"]["end_line"],
                "similarity": round(m["similarity"], 3),
            }
            for m in matches
        ],
        "citations": citations,
        "verification": verification,
        "targeted_source": targeted_source,
    }

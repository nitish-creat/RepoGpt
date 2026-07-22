"""
Phase 3: AST Parsing

Reads a source file and uses Python's built-in `ast` module to figure out
where each function/class starts and ends. This structural info is what
lets Phase 4 (Chunking) cut the file into whole, meaningful pieces instead
of arbitrary character blocks.

NOTE: Python's `ast` module only understands Python syntax. For other
languages (JS, Java, etc.) a different parser would be needed (e.g.
tree-sitter). For now we parse .py files structurally, and fall back to
plain line-based chunking for everything else (see chunker.py, Phase 4).
"""

import ast
from pathlib import Path
from dataclasses import dataclass


@dataclass
class CodeBlock:
    """One structural unit of code — a function, class, or method."""

    name: str
    kind: str  # "function" | "class" | "async_function"
    start_line: int
    end_line: int
    source: str
    file_path: str  # relative path, e.g. "src/auth/login.py"
    docstring: str | None = None


class ParseError(Exception):
    pass


def _get_docstring(node) -> str | None:
    doc = ast.get_docstring(node)
    return doc.strip() if doc else None


def parse_python_file(file_path: str, relative_path: str) -> list[CodeBlock]:
    """
    Parses one Python file into a list of CodeBlocks — one per
    top-level function and class (class methods are included inside
    the class's block, not split out separately, to keep related
    code together).

    Returns an empty list if the file has a syntax error — we skip
    broken files rather than crashing the whole ingestion pipeline.
    """
    source_text = Path(file_path).read_text(encoding="utf-8", errors="ignore")
    lines = source_text.splitlines()

    try:
        tree = ast.parse(source_text, filename=relative_path)
    except SyntaxError:
        # A file that doesn't even parse isn't useful for RAG anyway — skip it.
        return []

    blocks: list[CodeBlock] = []

    for node in ast.iter_child_nodes(tree):
        if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef, ast.ClassDef)):
            kind = (
                "class"
                if isinstance(node, ast.ClassDef)
                else "async_function"
                if isinstance(node, ast.AsyncFunctionDef)
                else "function"
            )

            start = node.lineno
            # end_lineno is available in Python 3.8+; it's the last line
            # this node (and everything nested inside it) occupies.
            end = node.end_lineno or start

            block_source = "\n".join(lines[start - 1 : end])

            blocks.append(
                CodeBlock(
                    name=node.name,
                    kind=kind,
                    start_line=start,
                    end_line=end,
                    source=block_source,
                    file_path=relative_path,
                    docstring=_get_docstring(node),
                )
            )

    return blocks


def parse_file(file_path: str, relative_path: str, extension: str) -> list[CodeBlock]:
    """
    Entry point used by the ingestion pipeline. Routes to the right
    parser based on file extension. Non-Python files currently get
    no structural blocks here — Phase 4's chunker falls back to
    line-based splitting for those.
    """
    if extension == ".py":
        return parse_python_file(file_path, relative_path)

    # Other languages: no AST-level parsing yet, return empty so the
    # chunker knows to use its fallback strategy for this file.
    return []

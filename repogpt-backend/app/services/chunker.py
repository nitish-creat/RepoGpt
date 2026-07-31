"""
Phase 4: Chunking

Takes the structural CodeBlocks from Phase 3 (AST parsing) and turns them
into final "chunks" — the actual pieces of text that get embedded and
stored in ChromaDB.

Rule of thumb: prefer keeping a whole function/class together over hitting
an exact size target. Only split when something is genuinely oversized.
"""

from dataclasses import dataclass, field

from app.services.ast_parser import CodeBlock, parse_file
from app.services.file_filter import get_source_files

# "Soft" target — chunks around this size are ideal for the embedding model.
TARGET_CHUNK_CHARS = 500

# "Hard" ceiling — nothing stays in one chunk past this, no matter what.
# Past this point we accept that splitting is safer than an unusably huge chunk.
MAX_CHUNK_CHARS = 2000

# Phase 3's AST parser only understands Python, so every other language
# (C++, JS, Java, Go, ...) falls back to _chunk_raw_text and gets tagged
# kind="raw_block" — the SAME tag genuine documentation (README.md, YAML)
# gets. Without this distinction, filtering out "raw_block" to avoid docs
# during a code question also wipes out real C++/JS/etc. source, which was
# a real bug: a C++ repo's actual .cpp files were being excluded right
# alongside README.md for any "show me the code" question.
_DOC_EXTENSIONS = {".md", ".txt", ".json", ".yaml", ".yml"}


def _is_doc_extension(file_path: str) -> bool:
    for ext in _DOC_EXTENSIONS:
        if file_path.lower().endswith(ext):
            return True
    return False


@dataclass
class Chunk:
    """One final piece of text that will be embedded and stored."""

    text: str  # the actual content sent to the embedding model
    file_path: str  # e.g. "src/auth/login.py"
    start_line: int
    end_line: int
    kind: str  # "function" | "class" | "async_function" | "raw_block"
    name: str  # function/class name, or a generic label for raw blocks
    metadata: dict = field(default_factory=dict)


def _split_oversized_block(block: CodeBlock) -> list[Chunk]:
    """
    Only called when a single function/class is bigger than MAX_CHUNK_CHARS.
    Splits on blank lines (a natural logical break in code) instead of a
    raw character cut, so we don't slice through the middle of a statement
    if we can help it.
    """
    lines = block.source.splitlines()
    sub_chunks: list[list[str]] = [[]]

    for line in lines:
        current = sub_chunks[-1]
        current.append(line)
        current_size = sum(len(l) + 1 for l in current)

        if current_size >= TARGET_CHUNK_CHARS and line.strip() == "":
            sub_chunks.append([])

    chunks: list[Chunk] = []
    for i, part_lines in enumerate(sub_chunks):
        if not part_lines:
            continue
        part_text = "\n".join(part_lines)
        chunks.append(
            Chunk(
                text=f"# Part of {block.kind} '{block.name}' in {block.file_path}\n{part_text}",
                file_path=block.file_path,
                start_line=block.start_line,
                end_line=block.end_line,
                kind=block.kind,
                name=f"{block.name} (part {i + 1}/{len(sub_chunks)})",
                metadata={"is_partial": True, "parent_name": block.name, "is_doc": False},
            )
        )
    return chunks


def _chunk_code_block(block: CodeBlock) -> list[Chunk]:
    """A whole function/class from AST parsing -> one or more Chunks."""
    if len(block.source) <= MAX_CHUNK_CHARS:
        return [
            Chunk(
                text=block.source,
                file_path=block.file_path,
                start_line=block.start_line,
                end_line=block.end_line,
                kind=block.kind,
                name=block.name,
                metadata={"is_partial": False, "is_doc": False},
            )
        ]

    return _split_oversized_block(block)


def _chunk_raw_text(file_path: str, source_text: str) -> list[Chunk]:
    """
    Fallback for files Phase 3 couldn't structurally parse (non-Python
    files, or Python files with syntax errors). Splits by paragraph
    (blank-line-separated blocks) up to MAX_CHUNK_CHARS, which is much
    safer than a fixed character cut for text like Markdown or JSON.

    Every chunk here is tagged "raw_block" regardless of language, but
    is_doc distinguishes genuine docs/config (README.md, YAML) from real
    source code in a language we just don't AST-parse yet (C++, JS, ...).
    """
    is_doc = _is_doc_extension(file_path)
    paragraphs = [p for p in source_text.split("\n\n") if p.strip()]
    chunks: list[Chunk] = []
    buffer: list[str] = []
    buffer_size = 0
    start_line = 1
    line_cursor = 1

    for para in paragraphs:
        para_lines = para.count("\n") + 1
        if buffer_size + len(para) > MAX_CHUNK_CHARS and buffer:
            chunks.append(
                Chunk(
                    text="\n\n".join(buffer),
                    file_path=file_path,
                    start_line=start_line,
                    end_line=line_cursor - 1,
                    kind="raw_block",
                    name=f"{file_path} (lines {start_line}-{line_cursor - 1})",
                    metadata={"is_partial": True, "is_doc": is_doc},
                )
            )
            buffer, buffer_size = [], 0
            start_line = line_cursor

        buffer.append(para)
        buffer_size += len(para)
        line_cursor += para_lines + 1

    if buffer:
        chunks.append(
            Chunk(
                text="\n\n".join(buffer),
                file_path=file_path,
                start_line=start_line,
                end_line=line_cursor - 1,
                kind="raw_block",
                name=f"{file_path} (lines {start_line}-{line_cursor - 1})",
                metadata={"is_partial": True, "is_doc": is_doc},
            )
        )

    return chunks


def chunk_file(file_path: str, relative_path: str, extension: str) -> list[Chunk]:
    """
    Full Phase 3 + 4 pipeline for one file: parse structurally if possible,
    chunk each block; fall back to raw text chunking if AST parsing found
    nothing (non-Python file, or a Python file that failed to parse).
    """
    blocks = parse_file(file_path, relative_path, extension)

    if blocks:
        chunks: list[Chunk] = []
        for block in blocks:
            chunks.extend(_chunk_code_block(block))
        return chunks

    try:
        with open(file_path, "r", encoding="utf-8", errors="ignore") as f:
            source_text = f.read()
    except OSError:
        return []

    if not source_text.strip():
        return []

    return _chunk_raw_text(relative_path, source_text)


def chunk_repo(repo_local_path: str) -> list[Chunk]:
    """
    Runs Phase 2 (filtering) + Phase 3 (AST parsing) + Phase 4 (chunking)
    across an entire cloned repo. Returns every chunk ready for Phase 5
    (embedding).

    Also appends ONE special "manifest" chunk listing every file in the
    repo. This exists because semantic search over code/doc CONTENT
    cannot reliably answer structural questions like "is there a Jupyter
    notebook in this repo?" or "how many files are here?" — those aren't
    questions about what a file *says*, they're questions about what
    files *exist*. The manifest chunk is a flat list of every ingested
    file path, tagged is_doc=True so it's included whenever documentation
    context is relevant (see vector_store.py's overview-query handling).
    """
    source_files = get_source_files(repo_local_path)
    all_chunks: list[Chunk] = []

    for file_info in source_files:
        file_chunks = chunk_file(
            file_info["path"], file_info["relative_path"], file_info["extension"]
        )
        all_chunks.extend(file_chunks)

    if source_files:
        manifest_lines = [f["relative_path"] for f in source_files]
        manifest_text = (
            f"Full file listing for this repository ({len(manifest_lines)} files total):\n"
            + "\n".join(manifest_lines)
        )
        all_chunks.append(
            Chunk(
                text=manifest_text,
                file_path="__repo_file_manifest__",
                start_line=1,
                end_line=len(manifest_lines),
                kind="file_manifest",
                name="Repository File Manifest",
                metadata={"is_doc": True, "is_manifest": True},
            )
        )

    return all_chunks

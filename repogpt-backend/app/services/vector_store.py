"""
Phase 6: Vector Storage (ChromaDB)

Stores each repo's chunks in its OWN isolated ChromaDB collection, keyed
by repo_id. This is what stops chunks from different repos ever leaking
into each other's search results.

Also this is where Phase 8 (Similarity Search) lives, since ChromaDB
handles both storing vectors AND searching them — they share the same
client/collection setup.
"""

import re
import threading
from typing import TYPE_CHECKING

if TYPE_CHECKING:
    import chromadb

from app.core.config import settings
from app.services.chunker import Chunk
from app.services.embeddings import embed_batch, embed_text

_client = None  # lazy singleton, same pattern as the embedding model
_write_lock = threading.Lock()

# Matches things like "1475" in "give me the code for question 1475" —
# used to boost exact file-path matches for numbered-problem repos (e.g.
# LeetCode solutions organized as "1475-Final-Prices.../solution.cpp").
# Vector similarity alone is weak at this: a generic embedding model can
# dilute a single matching token's signal under a lot of unrelated code
# text. An exact substring match on a distinctive number is a much
# stronger, deterministic signal than semantic proximity for this kind
# of "find X by ID" query.
_NUMBER_PATTERN = re.compile(r"\b\d{2,5}\b")
_NUMBER_MATCH_BOOST = 0.5


def _get_client():
    global _client
    if _client is None:
        import chromadb
        from chromadb.config import Settings as ChromaSettings
        _client = chromadb.PersistentClient(
            path=settings.chroma_db_path,
            settings=ChromaSettings(anonymized_telemetry=False),
        )
    return _client


def __getattr__(name: str):
    if name == "chromadb":
        import chromadb
        return chromadb
    raise AttributeError(f"module {__name__!r} has no attribute {name!r}")


def _collection_name(repo_id: str) -> str:
    """One collection per repo — this is the cross-repo isolation boundary."""
    return f"repo_{repo_id}"


def store_chunks(repo_id: str, chunks: list[Chunk]) -> dict:
    """
    Embeds all chunks (batched) and stores them in this repo's isolated
    collection. Computes embeddings BEFORE replacing the existing collection
    so concurrent readers/retries never observe an empty collection mid-embed.
    """
    client = _get_client()
    name = _collection_name(repo_id)

    if not chunks:
        with _write_lock:
            try:
                client.delete_collection(name)
            except Exception:
                pass
            client.create_collection(name=name, metadata={"hnsw:space": "cosine"})
        return {"repo_id": repo_id, "chunks_stored": 0}

    # The embedding is computed from file_path + name + the actual text,
    # not just the text alone. Without this, a query like "question 1475"
    # has nothing to match against — the number lives only in the folder
    # name (e.g. "1475-Final-Prices.../solution.cpp"), never inside the
    # code itself. The ORIGINAL text (without this prefix) is still what
    # gets stored as the document and shown to the user / sent to the LLM
    # — this prefix only influences which chunk gets *found*.
    texts_for_embedding = [f"{c.file_path}\n{c.name}\n\n{c.text}" for c in chunks]
    original_texts = [c.text for c in chunks]
    vectors = embed_batch(texts_for_embedding)

    ids = [f"{repo_id}_{i}" for i in range(len(chunks))]
    metadatas = [
        {
            "file_path": c.file_path,
            "start_line": c.start_line,
            "end_line": c.end_line,
            "kind": c.kind,
            "name": c.name,
            "source_type": c.metadata.get("source_type", "repo"),
            # False for anything AST-parsed (always real code) and for
            # raw_block chunks from actual source files in languages we
            # don't AST-parse yet; True only for genuine docs/config
            # (README, YAML, JSON).
            "is_doc": c.metadata.get("is_doc", False),
            "is_manifest": c.metadata.get("is_manifest", False),
        }
        for c in chunks
    ]

    with _write_lock:
        try:
            client.delete_collection(name)
        except Exception:
            pass  # didn't exist yet — fine, that's the normal first-ingest case

        collection = client.create_collection(
            name=name,
            metadata={"hnsw:space": "cosine"},
        )
        collection.add(ids=ids, embeddings=vectors, documents=original_texts, metadatas=metadatas)

    return {"repo_id": repo_id, "chunks_stored": len(chunks)}


def delete_collection(repo_id: str) -> None:
    """Remove this repo's ChromaDB collection (all its vectors and metadata)."""
    client = _get_client()
    name = _collection_name(repo_id)
    try:
        client.delete_collection(name)
    except Exception:
        pass  # collection didn't exist — nothing to delete


def get_collection_count(repo_id: str) -> int:
    """Returns number of stored chunks for a repo/doc, or 0 if not indexed yet."""
    client = _get_client()
    name = _collection_name(repo_id)
    try:
        return client.get_collection(name).count()
    except Exception:
        return 0


RAW_BLOCK_PENALTY = 0.08  # soft nudge applied in the general (non-overview) case

# Words that signal the user specifically wants to see code, not a
# prose description. When present, doc/config chunks (is_doc=True) are
# excluded outright rather than just penalized. Real source files in
# languages we don't AST-parse yet (C++, JS, ...) are NOT excluded here
# — only genuine docs are, via the is_doc metadata flag.
_CODE_INTENT_WORDS = (
    "code", "function", "class", "implementation", "implement",
    "snippet", "how does", "how is", "show me", "write", "logic",
)

# Words that signal a broad, repo-wide question — the kind that a plain
# top-k similarity search structurally cannot answer well, because it
# only ever returns a handful of chunks. For a 20-file repo, "tell me
# about this repo" retrieving 8 chunks means 12+ files are invisible to
# the answer. See _get_overview_context below for the real fix.
_OVERVIEW_INTENT_WORDS = (
    "overview", "tell me about", "what does this", "what is this",
    "explain this repo", "explain the repo", "about this repo",
    "about this project", "summarize", "summary", "how many",
    "what problems", "what files", "structure of", "all the",
    "list all", "list the",
    # Broadened after a real bug: "is there any Jupyter Notebook file in
    # this project" didn't match any of the above, so it fell through to
    # plain top-k semantic search — which can't answer existence questions
    # about file types it never even retrieves a chunk for.
    "is there", "are there", "does this repo", "does this project",
    "which files", "any file", "any notebook", "how many files",
    "how many problems", "what kind of files", "what type of files",
)


def _wants_code(query: str) -> bool:
    q = query.lower()
    return any(word in q for word in _CODE_INTENT_WORDS)


def _wants_overview(query: str) -> bool:
    q = query.lower()
    return any(word in q for word in _OVERVIEW_INTENT_WORDS)


def _get_overview_context(repo_id: str) -> list[dict]:
    """
    For broad "tell me about this repo" style questions: instead of a
    top-k similarity search (which only surfaces a handful of chunks and
    misses most of the repo), pull EVERY doc/README chunk in the repo via
    ChromaDB's .get() (a direct fetch, not a similarity search) so the
    answer can actually reflect the whole repo, not just the 5-8 chunks
    that happened to score highest for this specific phrasing.

    Falls back to a plain (non-doc) sample if the repo has no doc chunks
    at all, so overview questions still return *something* useful.
    """
    client = _get_client()
    name = _collection_name(repo_id)
    try:
        collection = client.get_collection(name)
    except Exception as e:
        raise ValueError(
            f"No ingested data found for repo_id={repo_id}. Ingest it first."
        ) from e

    doc_results = collection.get(where={"is_doc": True})
    ids = doc_results.get("ids", [])

    if not ids:
        # No README/docs in this repo at all — fall back to a broad,
        # unfiltered sample so the user still gets a structural answer.
        doc_results = collection.get(limit=40)
        ids = doc_results.get("ids", [])

    overview_chunks = []
    for i in range(len(ids)):
        overview_chunks.append(
            {
                "text": doc_results["documents"][i],
                "metadata": doc_results["metadatas"][i],
                "distance": 0.0,
                "similarity": 1.0,  # these are authoritative, not ranked — treat as top relevance
            }
        )

    # Sort by file path so a repo with numbered problems (e.g. LeetCode
    # solutions) reads in a sensible order rather than however ChromaDB
    # happened to store them — but the manifest chunk always goes FIRST,
    # regardless of its path, since it's the one chunk that can answer
    # "does X exist" / "how many files" questions, and _assemble_context
    # downstream fills its budget greedily in list order.
    overview_chunks.sort(
        key=lambda c: (not c["metadata"].get("is_manifest", False), c["metadata"]["file_path"])
    )
    return overview_chunks


def _get_document_overview_context(repo_id: str) -> list[dict]:
    """
    For overview queries on documents: pulls all chunks from the document's
    collection and orders them by page/section order. If the chunks exceed the
    context budget, samples evenly across the beginning, middle, and end.
    """
    client = _get_client()
    name = _collection_name(repo_id)
    try:
        collection = client.get_collection(name)
    except Exception as e:
        raise ValueError(
            f"No ingested data found for repo_id={repo_id}. Ingest it first."
        ) from e

    all_data = collection.get()
    ids = all_data.get("ids", [])
    if not ids:
        return []

    chunks = []
    for i in range(len(ids)):
        chunks.append(
            {
                "text": all_data["documents"][i],
                "metadata": all_data["metadatas"][i],
                "distance": 0.0,
                "similarity": 1.0,
            }
        )

    chunks.sort(key=lambda c: int(c["metadata"].get("start_line", 0)))

    budget = settings.effective_max_context_chars
    total_chars = sum(len(c["text"]) for c in chunks)
    if total_chars <= budget:
        return chunks

    # Sample evenly across the whole document (beginning, middle, end)
    avg_len = total_chars / len(chunks)
    target_k = max(1, int(budget / (avg_len + 50)))
    if target_k >= len(chunks):
        return chunks

    indices = [round(i * (len(chunks) - 1) / (target_k - 1)) for i in range(target_k)]
    seen = set()
    sampled = []
    for idx in indices:
        if idx not in seen:
            seen.add(idx)
            sampled.append(chunks[idx])

    while sum(len(c["text"]) for c in sampled) > budget and len(sampled) > 2:
        mid = len(sampled) // 2
        sampled.pop(mid)

    return sampled


def search_chunks(repo_id: str, query: str, top_k: int = 8) -> list[dict]:
    """
    Phase 7 + 8: embed the user's query with the SAME model used for
    ingestion, then ask ChromaDB for the closest chunks in THIS repo's
    collection only (never searches across repos).

    Three behaviors layered on top of plain similarity search:

    0. Overview questions ("tell me about this repo") skip similarity
       search entirely and pull every doc/README chunk instead — see
       _get_overview_context. This is checked FIRST because no amount of
       re-ranking a top-k similarity search fixes "only sees 8 of 40 files".
    1. If the query contains a number (e.g. a LeetCode problem ID) and it
       appears verbatim in a candidate's file path, that candidate gets a
       large deterministic boost — vector similarity alone is weak at
       exact identifier lookups.
    2. If the query clearly asks for code (_wants_code), doc/config
       chunks are dropped entirely from the candidates — unless doing so
       would leave zero results, in which case they're kept as a fallback.
    3. Otherwise, doc/config chunks get a small similarity penalty so they
       don't casually outrank code on ambiguous queries.
    """
    client = _get_client()
    name = _collection_name(repo_id)

    try:
        client.get_collection(name)
    except Exception as e:
        raise ValueError(
            f"No ingested data found for repo_id={repo_id}. Ingest it first."
        ) from e

    # Document sources: bypass code-vs-doc heuristics and number boosting
    if repo_id.startswith("doc_"):
        if _wants_overview(query):
            overview = _get_document_overview_context(repo_id)
            if overview:
                return overview

        query_vector = embed_text(query)
        collection = client.get_collection(name)
        results = collection.query(query_embeddings=[query_vector], n_results=top_k)

        candidates = []
        if results.get("ids") and results["ids"][0]:
            for i in range(len(results["ids"][0])):
                metadata = results["metadatas"][0][i]
                distance = results["distances"][0][i]
                candidates.append(
                    {
                        "text": results["documents"][0][i],
                        "metadata": metadata,
                        "distance": distance,
                        "similarity": round(1 - distance, 4),
                    }
                )
        candidates.sort(key=lambda c: c["similarity"], reverse=True)
        return candidates[:top_k]

    if _wants_overview(query):
        overview = _get_overview_context(repo_id)
        if overview:
            return overview
        # no doc chunks and empty repo somehow — fall through to normal search

    query_vector = embed_text(query)

    query_numbers = _NUMBER_PATTERN.findall(query)
    fetch_k = max(top_k * 2, 10) if not query_numbers else max(top_k * 2, 40)
    collection = client.get_collection(name)
    results = collection.query(query_embeddings=[query_vector], n_results=fetch_k)

    if not results.get("ids") or not results["ids"][0]:
        return []

    candidates = []
    for i in range(len(results["ids"][0])):
        metadata = results["metadatas"][0][i]
        distance = results["distances"][0][i]
        candidates.append(
            {
                "text": results["documents"][0][i],
                "metadata": metadata,
                "distance": distance,
                "similarity": 1 - distance,
            }
        )

    if query_numbers:
        for c in candidates:
            if any(num in c["metadata"]["file_path"] for num in query_numbers):
                c["similarity"] += _NUMBER_MATCH_BOOST

    if _wants_code(query):
        code_only = [c for c in candidates if not c["metadata"].get("is_doc", False)]
        candidates = code_only if code_only else candidates
    else:
        for c in candidates:
            if c["metadata"].get("is_doc", False):
                c["similarity"] -= RAW_BLOCK_PENALTY

    candidates.sort(key=lambda c: c["similarity"], reverse=True)
    return candidates[:top_k]

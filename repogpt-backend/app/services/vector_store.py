"""
Phase 6: Vector Storage (ChromaDB)

Stores each repo's chunks in its OWN isolated ChromaDB collection, keyed
by repo_id. This is what stops chunks from different repos ever leaking
into each other's search results — see Q12 in the revision notes.

Also this is where Phase 8 (Similarity Search) lives, since ChromaDB
handles both storing vectors AND searching them — they share the same
client/collection setup.
"""

import chromadb
from chromadb.config import Settings as ChromaSettings

from app.core.config import settings
from app.services.chunker import Chunk
from app.services.embeddings import embed_batch, embed_text

_client = None  # lazy singleton, same pattern as the embedding model


def _get_client() -> chromadb.ClientAPI:
    global _client
    if _client is None:
        _client = chromadb.PersistentClient(
            path=settings.chroma_db_path,
            settings=ChromaSettings(anonymized_telemetry=False),
        )
    return _client


def _collection_name(repo_id: str) -> str:
    """
    One collection per repo — this is the isolation boundary from Q12.
    ChromaDB collection names have restrictions (length, characters),
    so we keep repo_id filesystem-safe (see repo_clone.py) and reuse it.
    """
    return f"repo_{repo_id}"


def store_chunks(repo_id: str, chunks: list[Chunk]) -> dict:
    """
    Embeds all chunks (batched — see Phase 5 notes on why) and stores
    them in this repo's isolated collection. If the repo was already
    ingested before, the old collection is replaced, so re-ingesting
    doesn't leave stale/duplicate chunks behind.
    """
    if not chunks:
        return {"repo_id": repo_id, "chunks_stored": 0}

    client = _get_client()
    name = _collection_name(repo_id)

    # Fresh ingest = fresh collection. Avoids duplicate/stale chunks if
    # this repo was ingested before and the code has since changed.
    try:
        client.delete_collection(name)
    except Exception:
        pass  # didn't exist yet — fine, that's the normal first-ingest case

    collection = client.create_collection(
        name=name,
        metadata={"hnsw:space": "cosine"},  # explicit: use cosine similarity (Q5/Q6)
    )

    texts = [c.text for c in chunks]
    vectors = embed_batch(texts)

    # ChromaDB needs a unique string id per item, plus parallel lists for
    # the vectors, the raw text (so we don't need a second lookup later),
    # and metadata (file path, line numbers — used for citations, Q8).
    ids = [f"{repo_id}_{i}" for i in range(len(chunks))]
    metadatas = [
        {
            "file_path": c.file_path,
            "start_line": c.start_line,
            "end_line": c.end_line,
            "kind": c.kind,
            "name": c.name,
        }
        for c in chunks
    ]

    collection.add(ids=ids, embeddings=vectors, documents=texts, metadatas=metadatas)

    return {"repo_id": repo_id, "chunks_stored": len(chunks)}


RAW_BLOCK_PENALTY = 0.08  # soft nudge applied in the general case

# Words that signal the user specifically wants to see code, not a
# prose description. When present, raw_block chunks (README, YAML,
# config docs — see chunker.py's fallback path) are excluded outright
# rather than just penalized, so documentation can't outrank or crowd
# out actual function/class code for a clearly code-seeking question.
_CODE_INTENT_WORDS = (
    "code", "function", "class", "implementation", "implement",
    "snippet", "how does", "how is", "show me", "write", "logic",
)


def _wants_code(query: str) -> bool:
    q = query.lower()
    return any(word in q for word in _CODE_INTENT_WORDS)


def search_chunks(repo_id: str, query: str, top_k: int = 8) -> list[dict]:
    """
    Phase 7 + 8: embed the user's query with the SAME model used for
    ingestion (Q11), then ask ChromaDB for the closest chunks in
    THIS repo's collection only (Q12 — never searches across repos).

    Over-fetches (top_k * 2) and then re-ranks. Two safeguards keep a
    general-purpose embedding model from over-favoring long prose
    (README, docs) over actual code, which was causing code questions
    to get answered from README text instead of real code:

    1. If the query clearly asks for code (_wants_code), raw_block
       chunks are dropped entirely from the candidates — unless doing
       so would leave zero results, in which case they're kept as a
       fallback so the user still gets *something*.
    2. Otherwise, raw_block chunks get a small similarity penalty, so
       they can still surface for genuinely doc-related questions but
       don't casually outrank code on ambiguous queries.
    """
    client = _get_client()
    name = _collection_name(repo_id)

    try:
        collection = client.get_collection(name)
    except Exception as e:
        raise ValueError(
            f"No ingested data found for repo_id={repo_id}. Ingest it first."
        ) from e

    query_vector = embed_text(query)

    fetch_k = max(top_k * 2, 10)
    results = collection.query(query_embeddings=[query_vector], n_results=fetch_k)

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

    if _wants_code(query):
        code_only = [c for c in candidates if c["metadata"].get("kind") != "raw_block"]
        candidates = code_only if code_only else candidates
    else:
        for c in candidates:
            if c["metadata"].get("kind") == "raw_block":
                c["similarity"] -= RAW_BLOCK_PENALTY

    candidates.sort(key=lambda c: c["similarity"], reverse=True)
    return candidates[:top_k]

# RepoGPT Backend

FastAPI backend implementing the full RAG pipeline for RepoGPT — all 11 phases.

## Setup

python -m venv venv
venv\Scripts\activate      (Windows)   OR   source venv/bin/activate   (Mac/Linux)
pip install -r requirements.txt
copy .env.example .env     (Windows)   OR   cp .env.example .env       (Mac/Linux)

## Ollama setup (required for Phase 10 — LLM answers)

1. Install Ollama: https://ollama.com/download
2. Pull the model: ollama pull llama3.1:8b

## Run

uvicorn app.main:app --reload --port 8000

Server: http://localhost:8000
Interactive docs: http://localhost:8000/docs

## Structure

app/
  main.py                    - FastAPI app entrypoint, CORS, router registration
  core/config.py              - all settings in one place
  routers/
    ingest.py                  - POST /api/ingest/repo  (Phases 1-6)
    query.py                   - POST /api/query        (Phases 7-11)
  services/
    repo_clone.py               - Phase 1: clone a GitHub repo locally (idempotent)
    file_filter.py               - Phase 2: keep only real source files
    ast_parser.py                 - Phase 3: parse Python into function/class blocks via `ast`
    chunker.py                     - Phase 4: turn blocks into embedding-ready chunks (is_doc distinction)
    embeddings.py                   - Phase 5: text -> vectors (sentence-transformers, local, free)
    vector_store.py                  - Phase 6-8: ChromaDB storage & search — per-repo isolation,
                                        number-match boost, code-vs-doc filtering, overview-query handling
    query_pipeline.py                 - Phase 9-11: context assembly, Ollama call, anti-hallucination check

## Notable retrieval behaviors

- Queries with a number matching a file path (e.g. "question 1475") get a
  deterministic boost — pure vector similarity is weak at exact ID lookups.
- Queries asking for code exclude documentation chunks (README/YAML/JSON)
  so code isn't crowded out by docs, but still correctly treat non-Python
  source files (C++, JS, etc.) as real code even though they share the same
  "raw_block" chunk kind as documentation.
- Broad/overview queries ("tell me about this repo") bypass top-k similarity
  search entirely and pull ALL doc/README chunks in the repo, so the answer
  reflects the whole repo instead of just the 8 highest-scoring chunks.

## Next step

Wire the Next.js frontend's chat page to call POST /api/query (already done)
and consider adding a "previous chats" feature — see the project handoff doc.

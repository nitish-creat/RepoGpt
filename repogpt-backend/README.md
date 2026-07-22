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
3. Make sure Ollama is running (it runs as a background service after install)

## Run

uvicorn app.main:app --reload --port 8000

Server: http://localhost:8000
Interactive docs: http://localhost:8000/docs

## Try it

1. Ingest a repo (runs Phases 1-6: clone, filter, parse, chunk, embed, store):

curl -X POST http://localhost:8000/api/ingest/repo -H "Content-Type: application/json" -d "{\"repo_url\": \"https://github.com/pypa/sampleproject\"}"

This returns a repo_id — copy it for the next step.

2. Ask a question about it (runs Phases 7-11: embed query, search, assemble context, call LLM, verify):

curl -X POST http://localhost:8000/api/query -H "Content-Type: application/json" -d "{\"repo_id\": \"<paste repo_id here>\", \"question\": \"what does this project do?\"}"

## Structure

app/
  main.py                    - FastAPI app entrypoint, CORS, router registration
  core/config.py              - all settings in one place (ignore lists, model names, paths)
  routers/
    ingest.py                  - POST /api/ingest/repo  (Phases 1-6)
    query.py                   - POST /api/query        (Phases 7-11)
  services/
    repo_clone.py               - Phase 1: clone a GitHub repo locally (idempotent)
    file_filter.py               - Phase 2: keep only real source files
    ast_parser.py                 - Phase 3: parse Python into function/class blocks via `ast`
    chunker.py                     - Phase 4: turn blocks into embedding-ready chunks
    embeddings.py                   - Phase 5: text -> vectors (sentence-transformers, local, free)
    vector_store.py                  - Phase 6 + 7 + 8: ChromaDB storage & similarity search, per-repo isolated
    query_pipeline.py                 - Phase 9 + 10 + 11: context assembly, Ollama call, anti-hallucination check

## Notes

- Every phase was tested individually as it was built (see RepoGPT_QnA_Revision_Notes.md
  for the reasoning behind each design decision).
- Embeddings and LLM calls are local/free (sentence-transformers + Ollama) — no API keys, no per-request cost.
- Next step: wire the Next.js frontend's chat page to call POST /api/query instead of using mock data.

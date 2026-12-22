# RepoGPT Backend

FastAPI backend implementing RepoGPT's multi-source notebook RAG pipeline — Postgres + `pgvector` semantic indexing, repository & multi-format document ingestion, Supabase JWT authentication, and multi-provider LLM generation.

## Setup

```bash
python -m venv venv
venv\Scripts\activate      # Windows  OR  source venv/bin/activate (Mac/Linux)
pip install -r requirements.txt
copy .env.example .env     # Windows  OR  cp .env.example .env     (Mac/Linux)
```

Set `DATABASE_URL` (Supabase Postgres Session Pooler on port `5432`, with `pgvector` enabled) and `SUPABASE_URL`, then run migrations:

```bash
alembic upgrade head
```

## LLM Provider Setup

RepoGPT supports **Ollama** (default local model), **Google Gemini**, and **Groq**. Switching `LLM_PROVIDER` in `.env` is all that is required.

### 1. Ollama (Default — 100% Local & Free)
1. Install Ollama: https://ollama.com/download
2. Pull the model: `ollama pull llama3.1:8b`
3. In `.env`:
   ```bash
   LLM_PROVIDER=ollama
   OLLAMA_HOST=http://localhost:11434
   OLLAMA_MODEL=llama3.1:8b
   ```

### 2. Google Gemini (Cloud)
1. Obtain an API key from Google AI Studio (`https://aistudio.google.com/`).
2. In `.env`:
   ```bash
   LLM_PROVIDER=gemini
   GEMINI_API_KEY=your_gemini_api_key_here
   GEMINI_MODEL=gemini-3.5-flash-lite
   LLM_FALLBACK_TO_OLLAMA=true
   ```
   (Run `python -m app.scripts.list_gemini_models` to check models available for your key.)

### 3. Groq (Cloud — Fast Inference)
1. Obtain an API key from Groq Console (`https://console.groq.com/`).
2. In `.env`:
   ```bash
   LLM_PROVIDER=groq
   GROQ_API_KEY=your_groq_api_key_here
   GROQ_MODEL=llama-3.3-70b-versatile
   LLM_FALLBACK_TO_OLLAMA=true
   ```

*Note: With `LLM_FALLBACK_TO_OLLAMA=true`, transient rate-limit (429) or cloud provider downtime (503) errors retry on local Ollama.*

---

## Run

```bash
# Recommended (watches app/ directory only, avoiding reload loops on storage/):
uvicorn app.main:app --reload --reload-dir app --port 8000

# Or via the runner script:
python run.py
```

- Server: `http://localhost:8000`
- Interactive docs: `http://localhost:8000/docs`
- Health check: `GET /health`
- DB readiness check: `GET /ready`
- LLM provider status: `GET /api/llm/status`

---

## API Routes (`/api/v1/*`, authenticated via Supabase Bearer JWT)

- `GET /api/v1/me` — authenticated user profile (`id`, `email`)
- `GET /api/v1/notebooks`, `POST /api/v1/notebooks`, `GET/PATCH/DELETE /api/v1/notebooks/{notebook_id}` — notebook CRUD
- `GET /api/v1/notebooks/{notebook_id}/sources` — list notebook sources
- `POST /api/v1/notebooks/{notebook_id}/sources/repo` — queue async GitHub repo clone + indexing (`202`)
- `POST /api/v1/notebooks/{notebook_id}/sources/document` — queue async document (PDF, DOCX, TXT, MD) indexing (`202`)
- `GET /api/v1/sources/{source_id}/status` — poll ingestion `status`, `progress`, `stage` (`queued`/`cloning`/`parsing`/`embedding`/`saving`), `queued_position`, and `error`
- `GET /api/v1/sources/{source_id}/file?path=...` — fetch indexed source/file content for the citation viewer
- `PATCH /api/v1/sources/{source_id}`, `DELETE /api/v1/sources/{source_id}` — toggle enabled or delete source + chunks
- `GET /api/v1/notebooks/{notebook_id}/messages`, `POST /api/v1/notebooks/{notebook_id}/messages`, `POST /api/v1/notebooks/{notebook_id}/chat` — chat history & grounded multi-source Q&A with verified citations
- `GET /api/v1/notebooks/{notebook_id}/notes`, `POST /api/v1/notebooks/{notebook_id}/notes`, `DELETE /api/v1/notes/{note_id}` — pinned workspace notes

---

## Structure

```
alembic/versions/0001_initial.py  - Postgres + pgvector schema migration
app/
  main.py                    - FastAPI app entrypoint, CORS, lifespan warmup, router registration
  core/config.py             - Settings, quotas, budgets & ignore rules
  auth/
    jwt.py                   - Supabase JWT verification (JWKS + optional HS256 secret)
    deps.py                  - get_current_user dependency
  db/
    models.py                - SQLAlchemy + pgvector models (notebooks, sources, source_chunks, ingest_jobs, messages, notes)
    session.py               - Engine, SessionLocal, health checks
    repositories/            - User-scoped DB access helpers (notebooks, sources, chats, notes, usage)
  api/v1/                    - Authenticated v1 routers & Pydantic schemas
  routers/llm_status.py      - GET /api/llm/status
  services/
    repo_clone.py            - Shallow GitHub clone (non-interactive, stall timeouts)
    file_filter.py           - Noise & binary filtering
    ast_parser.py            - Python AST parsing (functions/classes)
    document_loader.py       - PDF (pypdf), DOCX (python-docx), TXT, MD extraction + magic-byte validation
    chunker.py               - Code & document chunking with dedupe/cap and line/page metadata
    embeddings.py            - Local CPU/CUDA all-mpnet-base-v2 or Gemini gemini-embedding-001 (768-dim)
    notebook_ingest.py       - Bounded thread-pool ingestion, fair embedding slices, batched DB inserts, job sweep/timeout
    retrieval.py             - pgvector semantic search + heuristics + diversity cap
    query_pipeline.py        - Grounded prompt assembly, llm.generate, citation containment check
    llm.py                   - Multi-provider abstraction (Ollama, Gemini, Groq) with fallback
```

---

## Running Tests

```bash
.\venv\Scripts\python.exe -m pytest -q --cov=app --cov-report=term-missing
```

Heavy ML and cloud dependencies (`torch`, `sentence-transformers`, cloud SDKs) are stubbed/mocked in `tests/conftest.py` and per-test monkeypatches so unit/router tests execute rapidly. Optional real-Postgres integration tests run when `RUN_DB_INTEGRATION=1` with a test database configured.

Test modules:
- `test_ast_parser.py`, `test_chunker.py`, `test_documents.py`, `test_embeddings.py`, `test_file_filter.py`, `test_repo_clone.py`
- `test_auth_jwt.py` — JWKS/HS256 verification and auth dependencies
- `test_llm.py` — Provider selection, key validation, 429/503/Ollama fallback
- `test_query_pipeline.py` — Context budgets, citation containment checks
- `test_routers.py` — Health/status routes and confirmation legacy routes return `404`
- `test_v1_api.py`, `test_v1_ingest.py`, `test_v1_retrieval_chat.py` — Notebook CRUD, async ingestion, pgvector retrieval, chat citations, and usage quotas

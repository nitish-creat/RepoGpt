# RepoGPT

**Chat with GitHub repositories and documents in multi-source Notebooks — with `pgvector` semantic search, multi-provider LLMs, and line-level citation verification.**

---

## Features

- **Multi-Source Notebook Workspaces (`/app/notebooks/[id]`):** Group multiple GitHub repositories and uploaded documents (`PDF`, `DOCX`, `TXT`, `MD`) inside isolated per-user notebooks, toggle active sources on/off, and pin answers to Studio notes.
- **3-Pane Workspace + Citation Drawer:** Concurrent multi-source ingestion (`Queued` / `Processing (stage, %)` / `Ready` chips), grounded chat replies with `Verified` badges, and a slide-over `CitationDrawer` that opens the cited source file or document page and highlights exact line ranges.
- **AST-Aware Code & Document Indexing:** Python code is parsed via `ast` into function/class blocks while other code files and documents are chunked cleanly with line/page metadata.
- **Multi-Provider LLM Layer + Ollama Fallback:** Run completely local with **Ollama**, or use **Google Gemini** or **Groq** with optional automatic fallback to local Ollama on rate-limit (`429`) or provider errors (`503`).
- **Supabase Auth & Postgres Persistence:** GitHub OAuth sign-in (`/login`), Next.js `proxy.js` route protection on `/app/**`, Supabase JWT validation on every `/api/v1/*` call, and `pgvector` (768-dim `all-mpnet-base-v2`) storage via SQLAlchemy + Alembic.

---

## Tech Stack

| Layer | Technologies |
|---|---|
| **Frontend (`repogpt-ui`)** | Next.js (`^16.2.12`, App Router), React `19.2.4`, Tailwind CSS v4, `@supabase/ssr`, `lucide-react`, Vitest `^5.1.0` |
| **Backend (`repogpt-backend`)** | Python, FastAPI, Uvicorn, SQLAlchemy `>=2`, Alembic, Postgres + `pgvector`, `psycopg`, `pyjwt[crypto]` |
| **RAG & Parsing** | `gitpython`, `ast`, `pypdf`, `python-docx`, `sentence-transformers` (`all-mpnet-base-v2`, 768 dims) |
| **LLM Providers** | Ollama (`llama3.1:8b`), Google Gemini (`google-genai`), Groq (`groq`) |

---

## Architecture Overview

```text
GitHub URL / Document Upload
   │  (POST /api/v1/notebooks/{id}/sources/repo | document -> 202 Accepted)
   ▼
Background Ingest (notebook_ingest.py)
   ├─ repo_clone.shallow_clone_to_path -> file_filter -> ast_parser -> chunker
   └─ document_loader (PDF/DOCX/TXT/MD + magic-byte checks) -> chunker
   │
   ▼
Embeddings (all-mpnet-base-v2, 768-dim) ──▶ Postgres + pgvector (source_chunks)
   │
   ▼
User Question (POST /api/v1/notebooks/{id}/chat)
   └─▶ retrieval.py (pgvector cosine + heuristics + per-source diversity cap)
   └─▶ query_pipeline.py (answer_from_matches -> llm.generate [Ollama|Gemini|Groq])
   └─▶ Containment citation verification (file_path:start-end / p.N)
```

---

## Local Setup (Windows PowerShell)

### 1. Backend (`repogpt-backend`)

```powershell
cd repogpt-backend
python -m venv venv
.\venv\Scripts\Activate.ps1
pip install -r requirements.txt
copy .env.example .env
```

Edit `repogpt-backend/.env` to set `DATABASE_URL` (Supabase Session Pooler port `5432`), `SUPABASE_URL`, and your chosen `LLM_PROVIDER` (`ollama`, `gemini`, or `groq`), then apply migrations and start FastAPI:

```powershell
.\venv\Scripts\alembic.exe upgrade head
.\venv\Scripts\uvicorn.exe app.main:app --reload --reload-dir app --port 8000
```

- Health check: `http://localhost:8000/health`
- DB readiness: `http://localhost:8000/ready`
- LLM status: `http://localhost:8000/api/llm/status`

### 2. Frontend (`repogpt-ui`)

```powershell
cd repogpt-ui
npm install
copy .env.local.example .env.local
npm run dev
```

Edit `repogpt-ui/.env.local` with `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_SUPABASE_URL`, and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, then open `http://localhost:3000`.

---

## Environment Variables (Names Only)

See `repogpt-backend/.env.example` and `repogpt-ui/.env.local.example` for full examples and defaults.

- **Backend (`repogpt-backend/.env`):**
  - LLM & fallback: `LLM_PROVIDER`, `LLM_FALLBACK_TO_OLLAMA`, `LLM_TIMEOUT_SECONDS`, `OLLAMA_HOST`, `OLLAMA_MODEL`, `GEMINI_API_KEY`, `GEMINI_MODEL`, `GROQ_API_KEY`, `GROQ_MODEL`
  - Budgets & limits: `MAX_CONTEXT_CHARS`, `MAX_CONTEXT_CHARS_GEMINI`, `MAX_CONTEXT_CHARS_GROQ`, `MAX_UPLOAD_MB`, `MAX_SOURCES_PER_NOTEBOOK`, `MAX_ACTIVE_JOBS_PER_USER`, `MAX_SOURCES_PER_USER`, `MAX_CHUNKS_PER_USER`, `MIN_SOURCE_SIMILARITY`, `INGEST_MAX_CONCURRENCY`, `INGEST_JOB_TIMEOUT_SECONDS`, `INGEST_EMBED_SLICE_SIZE`, `MAX_CHUNKS_PER_SOURCE`, `DB_INSERT_BATCH_SIZE`, `MAX_REPO_MB`, `MAX_REPO_FILES`, `MAX_REPO_FILE_BYTES`, `CLONE_TIMEOUT_SECONDS`, `DAILY_QUERY_LIMIT`
  - Storage & embeddings: `REPOS_STORAGE_DIR`, `DOCUMENTS_STORAGE_DIR`, `EMBEDDING_PROVIDER` (`local` | `gemini`), `EMBEDDING_MODEL` (`all-mpnet-base-v2`), `GEMINI_EMBEDDING_MODEL`, `GEMINI_EMBEDDING_BATCH_SIZE`, `EMBEDDING_DEVICE` (`auto` | `cpu` | `cuda`), `EMBEDDING_BATCH_SIZE_CPU`, `EMBEDDING_BATCH_SIZE_GPU`, `EMBEDDING_MAX_SEQ_LENGTH`
  - Database, auth & CORS: `DATABASE_URL`, `SUPABASE_URL`, `SUPABASE_JWT_SECRET`, `CORS_ORIGINS`
- **Frontend (`repogpt-ui/.env.local`):**
  - `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`

---

## Running Tests

### Backend
```powershell
cd repogpt-backend
.\venv\Scripts\python.exe -m pytest -q --cov=app --cov-report=term-missing
```
Optional DB integration tests run when `RUN_DB_INTEGRATION=1` is set alongside a test PostgreSQL/`pgvector` database.

### Frontend
```powershell
cd repogpt-ui
npm test
npm run lint
npm run build
```

---

## Project Structure

```text
RepoGPT/
├── README.md
├── RepoGPT_Project_Handoff.md
├── docs/
│   ├── ARCHITECTURE.md
│   ├── prompts/
│   └── reports/
├── repogpt-backend/
│   ├── alembic/                  # SQLAlchemy + pgvector migrations (0001_initial.py)
│   ├── app/
│   │   ├── api/v1/               # Authenticated notebooks, sources, chats, notes, me routes
│   │   ├── auth/                 # Supabase JWT verification (JWKS + HS256 fallback)
│   │   ├── core/                 # Pydantic settings & budgets
│   │   ├── db/                   # Models, session, user-scoped repositories
│   │   ├── routers/              # llm_status.py (/api/llm/status)
│   │   └── services/             # clone, filter, AST, loaders, chunker, embeddings, ingest, retrieval, query_pipeline, llm
│   ├── tests/
│   ├── .env.example
│   └── requirements.txt
└── repogpt-ui/
    ├── app/                      # /, /login, /auth/callback, /app, /app/notebooks/[id]
    ├── components/               # marketing/*, notebooks/*, Sidebar, UserMenu, MessageContent
    ├── lib/                      # api.js, sourceValidation.js, useSourcePolling.js, authRedirect.js, supabase/*
    ├── test/                     # Vitest suite
    ├── proxy.js                  # Protects /app/** routes via Supabase session check
    └── .env.local.example
```

---

## Roadmap

- Completed: Supabase JWT Auth + Postgres/`pgvector` migrations (Day 1), GitHub OAuth + Notebooks dashboard (Day 2), Multi-source async ingestion + retrieval + chat API (Day 3), 3-pane Notebook Workspace UI + legacy cleanup (Day 4), Parallel ingestion pool + CUDA/optimized/Gemini embeddings + startup job reliability (Day 5).
- Upcoming Studio features: Notebook Brief, Mind Map, and Architecture Map generators.

## License

License TBD.

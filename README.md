# RepoGPT

**A NotebookLM-style workspace for GitHub repositories and technical documents — source-grounded answers with server-verified file, line, and page citations, interactive mind maps, and deterministic architecture graphs.**

![CI](https://img.shields.io/badge/CI-GitHub_Actions-2088FF?logo=githubactions&logoColor=white)
![Next.js](https://img.shields.io/badge/Next.js-16.5.3-black?logo=nextdotjs)
![FastAPI](https://img.shields.io/badge/FastAPI-0.168.4-009688?logo=fastapi)
![pgvector](https://img.shields.io/badge/Postgres-pgvector-4169E1?logo=postgresql)

<!-- Screenshot placeholders: capture after production deploy in docs/images/ -->
> Screenshots TODO (see [`docs/images/README.md`](docs/images/README.md)): hero landing view, 3-pane cited chat + Citation Drawer, Mind Map modal, and Repo Architecture diagram.

---

## Key Features

- **Multi-Source Notebooks (`/app/notebooks/[id]`):** Combine up to **15 sources per notebook** (public `https://github.com` repositories and `PDF`/`DOCX`/`TXT`/`MD` uploads up to 10 MB), toggle active sources per question, and track live concurrent ingestion stages (`Queued` / `Processing` / `Ready`).
- **Smart Sparse Cloning & AST Chunking:** Tree-first git clone (`--filter=blob:none --no-checkout`) skips binaries and lockfiles before fetching selected blobs, pairs Python `ast` symbol parsing with multi-language text chunking, and embeds with `all-mpnet-base-v2` (768-dim) in Postgres + `pgvector`.
- **Three-Tier Verified Citations:** Every `[source: path:start-end]` or page citation emitted by the LLM is verified server-side against retrieved chunks and stored `source_files` (`verified`, `found in repo`, or `unverified`), opening straight into the slide-over `CitationDrawer` with line/page highlighting.
- **Studio Artifacts & Diagrams:** Auto-generated workspace **Overview**, **Suggested Questions**, **Saved Notes & Briefing**, interactive hierarchical **Mind Map** (`React Flow + Dagre` + PNG export), and deterministic **Repo Architecture Diagram** (built from directory trees & static imports, never LLM-invented edges).
- **Multi-Provider LLM & Safety Controls:** Supports **Google Gemini** (`gemini-3.5-flash-lite`), **Groq**, or local **Ollama**, prompt-injection system framing, per-user & per-IP rate limiting, RLS-protected Supabase tables (`11/11`), and one-click **`DELETE /api/v1/me/data`**.

---

## Architecture Overview

```mermaid
flowchart LR
    U[Browser: Next.js 16 on Vercel] -->|Supabase GitHub OAuth JWT| API[FastAPI on HF Spaces Docker]
    U -->|GET/POST /api/v1/*| API
    API -->|JWT JWKS Verify| SUPA[Supabase Auth]
    API -->|Sparse Clone + AST / Doc Parse| ING[Bounded Worker Pool = 2]
    ING -->|768-dim all-mpnet-base-v2 CPU| DB[(Supabase Postgres + pgvector)]
    API -->|pgvector Cosine + Re-ranking| DB
    API -->|Grounded Prompt + Verification| LLM[Gemini / Groq / Ollama]
```

---

## Tech Stack

| Layer | Technologies |
|---|---|
| **Frontend (`repogpt-ui`)** | Next.js `16.5.3` (App Router, Turbopack), React `19.2.4`, Tailwind CSS v4, `@supabase/ssr`, `@xyflow/react`, `@dagrejs/dagre`, `html-to-image`, `lucide-react`, Vitest |
| **Backend (`repogpt-backend`)** | Python 3.11+, FastAPI `0.168.4`, Uvicorn `0.58.0`, SQLAlchemy `2.1.10`, Alembic `1.20.1`, `psycopg[binary]`, `pgvector`, PyJWT `2.15.1` |
| **Parsing & Embeddings** | Subprocess sparse `git`, Python `ast`, `pypdf`, `python-docx`, `sentence-transformers` (`all-mpnet-base-v2`, 768 dims) |
| **LLMs & Deployment** | Google `google-genai`, `groq`, `ollama` · Vercel (UI) · Hugging Face Spaces Docker (API) · Supabase (Postgres + Auth) |

---

## Measured Evaluation Results

Measured on our Day 9 evaluation suite (**35 answerable + 8 unanswerable queries**, `all-mpnet-base-v2` + `pgvector` + Gemini):

| Metric | Result | Details |
|---|---:|---|
| **Retrieval Hit@3 (overall)** | **88.6%** | `100.0%` on `docs_set`, `84.0%` on `repogpt_self`, MRR `0.838` |
| **Retrieval Hit@1 (overall)** | **80.0%** | `-14.3 pts` ablation drop without heuristics (`docs/EVAL.md`) |
| **Citation validity** | **99.5%** | 197/198 strictly in retrieved chunks, 0.5% in `source_files`, **0.0% fabricated** (answerable) |
| **Faithfulness / Correctness** | **82.9% / 80.0%** | Scored by Gemini LLM-as-judge (answerable split) |
| **Retrieval p50 latency** | **773.8 ms** | End-to-end `p50 = 4.60 s`, `p95 = 12.83 s` |

Full benchmark breakdown & ablations: [`docs/EVAL.md`](docs/EVAL.md).

---

## Security Summary

- **Auth & Isolation:** Supabase asymmetric JWT verification (`RS256`/`ES256`, `none`/confusion blocked) on every `/api/v1/*` route; every DB query scoped by `user_id` (`404` cross-user); Postgres RLS enabled on `11/11` tables.
- **Input & Abuse Controls:** Public `https://github.com/<owner>/<repo>` allowlist (no `shell=True`, no git `-` option injection), magic-byte + size checks on uploads, in-memory per-user (`20/min`) and per-IP (`60/min`) rate limiting, daily query/artifact quotas, and prompt-injection instruction wrapping.
- **Audits:** Frontend production dependencies `npm audit --omit=dev` = **0 vulnerabilities** (`Next 16.5.3`); backend `pip-audit` reduced from 16 vulnerable packages to **1 unfixed upstream advisory** (`pillow 13.0.0` `CVE-2026-137940` on unused `ImageMath`); GitHub Actions runs tests + `pip-audit` + `npm audit` + `gitleaks`.
- **Full Audit:** [`docs/SECURITY_REVIEW.md`](docs/SECURITY_REVIEW.md).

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

Set `DATABASE_URL` (Supabase Session Pooler port `5432`), `SUPABASE_URL`, and `GEMINI_API_KEY` (or `LLM_PROVIDER=ollama`) inside `repogpt-backend/.env`, then run migrations and start FastAPI:

```powershell
.\venv\Scripts\alembic.exe upgrade head
.\venv\Scripts\uvicorn.exe app.main:app --reload --reload-dir app --port 8000
```

### 2. Frontend (`repogpt-ui`)

```powershell
cd repogpt-ui
npm install
copy .env.example .env.local
npm run dev
```

Set `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_SUPABASE_URL`, and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` inside `repogpt-ui/.env.local`, then visit `http://localhost:3000`.

### 3. Tests & Quality Checks

```powershell
# Backend (SQLite unit suite, >= 90% coverage)
cd repogpt-backend
.\venv\Scripts\python.exe -m pytest -q --cov=app --cov-report=term-missing

# Frontend
cd ..\repogpt-ui
npm test
npm run lint
npm run build
```

---

## Environment Variable Names

Reference templates (names/placeholders only — never commit `.env` or secrets):
- Backend dev: [`repogpt-backend/.env.example`](repogpt-backend/.env.example) · Backend prod: [`repogpt-backend/.env.example.prod`](repogpt-backend/.env.example.prod)
- Frontend: [`repogpt-ui/.env.example`](repogpt-ui/.env.example)

| Side | Variable Names | Purpose |
|---|---|---|
| **Backend** | `DATABASE_URL`, `SUPABASE_URL`, `SUPABASE_JWT_SECRET`, `CORS_ORIGINS` | Postgres + `pgvector`, JWT verification, explicit frontend origin list |
| **Backend** | `LLM_PROVIDER`, `LLM_FALLBACK_TO_OLLAMA`, `LLM_TIMEOUT_SECONDS`, `GEMINI_API_KEY`, `GEMINI_MODEL`, `GROQ_API_KEY`, `GROQ_MODEL`, `OLLAMA_HOST`, `OLLAMA_MODEL` | LLM routing & fallback (`false` in prod) |
| **Backend** | `EMBEDDING_PROVIDER`, `EMBEDDING_MODEL`, `EMBEDDING_DEVICE`, `EMBEDDING_BATCH_SIZE_CPU`, `EMBEDDING_BATCH_SIZE_GPU`, `EMBEDDING_MAX_SEQ_LENGTH` | Local 768-dim `all-mpnet-base-v2` (CPU batch `16`) or Gemini embeddings |
| **Backend** | `MAX_SOURCES_PER_NOTEBOOK`, `MAX_SOURCES_PER_USER`, `MAX_CHUNKS_PER_USER`, `MAX_ACTIVE_JOBS_PER_USER`, `INGEST_MAX_CONCURRENCY`, `DAILY_QUERY_LIMIT`, `DAILY_ARTIFACT_LIMIT`, `RATE_LIMIT_USER_PER_MINUTE`, `RATE_LIMIT_IP_PER_MINUTE` | Abuse guardrails & quotas |
| **Frontend** | `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Public API URL, canonical SEO URL, Supabase client auth |

---

## Deployment & Demo Guides

- **Free-Tier Deployment (Supabase + HF Spaces Docker + Vercel):** [`docs/DEPLOY.md`](docs/DEPLOY.md)
- **Backend Smoke Verification:** `python scripts/smoke_test.py <backend_url>`
- **2-Minute Demo Script:** [`docs/DEMO.md`](docs/DEMO.md)
- **Current Project State:** [`docs/PROJECT_STATE.md`](docs/PROJECT_STATE.md)

---

## Project Structure

```text
RepoGPT/
├── .github/workflows/ci.yml      # Backend pytest+cov, pip-audit, frontend lint/test/build, gitleaks
├── scripts/smoke_test.py         # Post-deploy /health, /ready, /api/llm/status verification
├── docs/
│   ├── ARCHITECTURE.md           # System design & schema
│   ├── DEPLOY.md                 # Supabase + HF Spaces + Vercel launch guide
│   ├── DEMO.md                   # 2-minute live walkthrough & curated repos
│   ├── EVAL.md                   # Day 9 RAG retrieval & citation benchmarks
│   ├── PROJECT_STATE.md          # Current state & commands for continuity
│   ├── SECURITY_REVIEW.md        # Threat model & audit results
│   └── images/                   # Portfolio screenshots TODO checklist
├── repogpt-backend/
│   ├── Dockerfile                # Python 3.11-slim CPU Docker image (port 7860)
│   ├── requirements-prod.txt     # Pinned CPU runtime deps
│   ├── alembic/                  # Postgres + pgvector migrations
│   └── app/                      # FastAPI v1 API, JWT auth, ingestion, retrieval, artifacts, rate limits
└── repogpt-ui/
    ├── app/                      # /, /login, /privacy, /terms, /app, /app/notebooks/[id]
    ├── components/               # Marketing, notebooks workspace, MindMap, ArchitectureGraph, BackendWakeBanner
    └── test/                     # Vitest suite
```

---

## Limitations & Roadmap

- **Free-tier cold starts:** Hugging Face free CPU Spaces sleep after inactivity; first requests can take ~30–60s (`BackendWakeBanner` polls `/health` automatically).
- **Single-worker rate limiters:** In-memory rate limits assume `--workers 1`; scaling horizontally requires Redis/edge rate limiting.
- **CPU ingest throughput:** Embeddings run cleanly at `batch_size=16` on CPU hosts (~10–25x slower than a CUDA GPU on large repos).
- **Gemini free-tier privacy notice:** Prompts/snippets sent to free Gemini APIs may be used by Google per API terms; only index public repos and non-confidential docs.
- **Roadmap:** Hybrid BM25 + dense vector RRF fusion for exact identifier lookups, cross-encoder reranking, and Redis-backed distributed job queue + rate limiter.

## What I Learned

- **Retrieval heuristics & eval discipline beat blind chunk-count bumps:** Running structured ablations (`docs/EVAL.md`) showed domain heuristics (`+14.3 pts Hit@1`) mattered more than doubling `top_k`, and caught the `12.5%` unanswerable citation quirk objectively.
- **Citation provenance needs DB ground truth:** Checking only retrieved chunk bounds mislabeled adjacent cross-chunk spans as fabricated; separating `verified` (retrieved chunk), `exists` (`source_files`), and `fabricated` kept trust high without hiding hallucinations.
- **Deterministic diagrams > pure-LLM graphs:** Computing directory trees and static imports deterministically (`ast` / regex) and asking the LLM only for summaries eliminated invented modules and broken edges.
- **Clone optimization matters before embeddings:** On binary-heavy repos (~970 MB with 1 MB real code), `--filter=blob:none --no-checkout` sparse cloning turned multi-minute clone failures into fast targeted indexing.

# RepoGPT — Target Architecture (Notebook Model)

> Pitch: **a NotebookLM-style workspace for code and documents** — source-grounded answers with file/line (or page) citations, plus generated artifacts (overview, mind map, architecture graph, notes).
> Status: design doc v1. Put at `docs/ARCHITECTURE.md`. Implementation order in §10.

---

## 1. Current state (post-Day 5)
- Unit of work = per-user **Notebooks** (`notebooks` table, `user_id` from Supabase JWT) containing multiple **Sources** (`github` repos or `document` files), indexed into Postgres + `pgvector` (`chunks` / `source_files`).
- Backend routes: `/api/v1/me`, `/api/v1/notebooks`, `/api/v1/sources` (`ingest/repo`, `ingest/document`, `{source_id}/status` with `stage` and `queued_position`, `{source_id}/file`, `{source_id}` DELETE), `/api/v1/notebooks/{id}/chat`, `/api/v1/notebooks/{id}/notes`, plus `GET /api/llm/status`, `GET /health`, `GET /ready`.
- Services: `repo_clone.shallow_clone_to_path`, `file_filter` (skips vendor/minified/generated/lock/data/oversized files), `ast_parser`, `chunker` (with `dedupe_and_cap_chunks`), `document_loader`, `embeddings` (`local` CPU/CUDA with `EMBEDDING_DEVICE=auto|cpu|cuda` & `max_seq_length=256` length-bucketing, or optional `gemini` `gemini-embedding-001` at 768 dims), `notebook_ingest` (bounded `INGEST_MAX_CONCURRENCY=2` thread pool, fair serialized embedding slices, batched DB bulk inserts, startup sweep & stale-job timeout), `retrieval` (pgvector cosine + mismatched-model skip/guard + heuristics), `query_pipeline`, `llm` (`ollama|gemini|groq` + fallback).
- Frontend: Supabase GitHub OAuth (`/login`, `/auth/callback`), Next.js `proxy.js` protecting `/app/**`, `/app` notebooks dashboard, and `/app/notebooks/[id]` 3-pane workspace (concurrent Sources + parallel `useSourcePolling` + `Queued` / `Processing (stage, %)` chips, Chat Q&A + clickable citations + `CitationDrawer`, Studio notes).
- CORS uses configurable `CORS_ORIGINS` (`http://localhost:3000` default). Ingestion runs concurrently in a bounded background worker pool (`INGEST_MAX_CONCURRENCY=2`) up to `MAX_ACTIVE_JOBS_PER_USER=8`, with quotas `MAX_SOURCES_PER_NOTEBOOK=15`, `MAX_SOURCES_PER_USER=60`, `MAX_CHUNKS_PER_USER=30000`, and `MIN_SOURCE_SIMILARITY=0.28` for multi-source diversity reservations.

## 2. Target concept
```
User ─┬─ Notebook A ─┬─ Source: repo (github url)      ─┐
      │              ├─ Source: repo                    ├─ chunks (pgvector)
      │              ├─ Source: document (pdf/docx/txt) ─┘
      │              ├─ Chat (messages w/ citations)
      │              ├─ Notes (saved answers / manual)
      │              └─ Artifacts: overview · suggested questions · mind map · architecture graph · briefing
      └─ Notebook B ...
```
Rules: retrieval always scoped to `notebook_id` AND the sources currently **enabled**; every row carries `user_id`; citations always verified against retrieved chunks (existing anti-hallucination check stays).

## 3. System diagram
```
Browser (Next.js, Vercel)
  │  Supabase JS: login (Google/GitHub) → access_token (JWT)
  │  fetch API with  Authorization: Bearer <jwt>
  ▼
FastAPI (Docker; Render/Fly)  ── verify JWT → user_id ── per-user rate limit/quota
  ├─ routers /api/v1/*  ──► services (ingest, retrieval, qa, artifacts)
  ├─ BackgroundTasks → ingest jobs (status in DB)  [worker-ready: swap for arq/Redis later]
  ├─ llm.generate()  ──► Gemini (primary live) | Groq | Ollama (local/fallback)
  └─ SQLAlchemy ──► Supabase Postgres (+pgvector)      Supabase Storage (uploaded docs)
```

## 4. Data model (Postgres, all tables have `user_id`, `created_at`)
| Table | Key columns |
|---|---|
| `notebooks` | id, user_id, title, description, updated_at |
| `sources` | id, notebook_id, user_id, type (`repo`/`document`), title, origin (github url / filename), status (`pending/processing/ready/failed`), error, enabled (bool), stats jsonb (files, chunks, pages), embedding_model, content_hash |
| `source_files` | id, source_id, path, language, size, content (text) — *so file viewer + architecture work without local disk; cap per repo* |
| `chunks` | id, source_id, notebook_id, user_id, file_path, start_line, end_line (page for docs), kind, is_doc, name, text, metadata jsonb, `embedding vector(768)` |
| `chats` | id, notebook_id, user_id, title |
| `messages` | id, chat_id, role, content, citations jsonb, verification jsonb, provider, created_at |
| `notes` | id, notebook_id, user_id, content, origin_message_id (nullable) |
| `artifacts` | id, notebook_id, source_id (nullable), kind (`overview/questions/mindmap/architecture/briefing`), content jsonb, status, generated_at |
| `jobs` | id, source_id, kind, status, progress int, error |
| `usage` | user_id, day, queries, tokens (quota/rate limit) |

Indexes: `chunks(notebook_id, source_id)`, HNSW/IVFFlat on `embedding` (cosine), `messages(chat_id, created_at)`.
Migrations: **Alembic**. Isolation: every query filters `user_id`; tests assert user A cannot read/modify user B's data. (Optionally enable Supabase RLS as defense-in-depth.)
Embedding note: `vector(768)` = `all-mpnet-base-v2`. Store `embedding_model` per source; if the model changes later, re-embed. **Open decision (§11).**

## 5. Auth
Supabase Auth (Google + GitHub OAuth). Frontend gets session JWT; backend dependency `get_current_user()` verifies signature/expiry (Supabase JWT secret or JWKS) and returns `user_id`. No passwords handled by us. Public routes: `/health`, intro page only. Everything else 401 without a valid token. Service-role key lives only in backend env.

## 6. API (v1, all auth-protected)
```
GET/POST        /api/v1/notebooks            PATCH/DELETE /api/v1/notebooks/{id}
POST            /api/v1/notebooks/{id}/sources/repo       {github_url}      → 202 {source_id, job_id}
POST            /api/v1/notebooks/{id}/sources/document   multipart file    → 202
GET             /api/v1/notebooks/{id}/sources            PATCH /sources/{sid} {enabled}   DELETE /sources/{sid}
GET             /api/v1/sources/{sid}/status              (poll job progress)
GET             /api/v1/sources/{sid}/file?path=          (file viewer, from source_files)
POST            /api/v1/notebooks/{id}/chat               {question, history?} → {answer, citations, verification}
GET             /api/v1/notebooks/{id}/messages
GET/POST/DELETE /api/v1/notebooks/{id}/notes
GET/POST        /api/v1/notebooks/{id}/artifacts/{kind}   (POST = generate/regenerate, cached)
GET             /api/v1/me      GET /api/llm/status   GET /health
```
Legacy `/api/ingest`, `/api/query` removed after frontend migrates (keep tests green during the switch).

## 7. Artifacts (the NotebookLM-style features)
- **Overview + suggested questions:** on source `ready`, summarize top-level chunks (map-reduce for long docs) → store; generate 4–5 questions grounded in content.
- **Document mind map:** LLM returns strict JSON `{nodes:[{id,label,parent}]}` from section summaries; validate schema (retry once), render client-side (markmap / React Flow). Cached in `artifacts`.
- **Repo architecture graph:** **deterministic first**: directory tree + import graph (Python `ast`, JS/TS import regex, Java/C++ include regex) → `{nodes, edges, groups}`; LLM only adds short labels/summaries per module. Never let the LLM invent edges. Render with React Flow; node click → file viewer.
- **Notes / briefing:** save any answer as a note; "briefing" = LLM summary over selected notes/sources.
- All artifact calls go through `llm.generate(json_mode=True)`, are rate-limited, and show loading/error states.

## 8. Frontend structure
```
/                      intro page (public)
/login                 Supabase auth (Google/GitHub)
/app                   notebooks list + "New notebook"
/app/notebooks/[id]    3-pane workspace:
                         Left  = Sources (add repo/doc, status, enable toggle, delete)
                         Center= Chat (citations → file/page viewer)
                         Right = Studio (Overview, Mind map, Architecture, Notes)
```
Remove/retire static mocks (`/explorer`, `/architecture`, `/pr-review`, `/chat?repo_id`) — fold their purpose into the workspace; fake pages hurt credibility. Chat history & repo list move from localStorage to the API (localStorage only for UI prefs). Rules stay: no named `max-w-*`, storage only in effects, `Link` for nav.

## 9. Backend structure (incremental, no rewrite)
```
app/
  api/v1/{notebooks,sources,chat,notes,artifacts,me}.py
  auth/        jwt.py, deps.py
  db/          models.py, session.py, repositories/  + alembic/
  services/    (existing) + retrieval.py (pgvector search, replaces vector_store), artifacts/*.py, jobs.py
  core/        config.py (+ DATABASE_URL, SUPABASE_URL, SUPABASE_JWT_SECRET, CORS_ORIGINS)
```
Keep: chunker, ast_parser, file_filter, query_pipeline (citation verify), llm.py, document_loader. Replace: `vector_store.py` (Chroma) → pgvector retrieval, keeping the same re-ranking tweaks (doc-vs-code, number boost, overview bypass).

## 10. Build order (10 days)
1 Supabase + Alembic schema, notebooks/sources/chats/messages in DB · 2 Auth (login, JWT, user scoping, isolation tests) · 3 pgvector retrieval + re-ingest · 4 Notebook workspace UI + multi-source + toggles · 5 Background ingest + status + quotas/rate limit · 6 Overview, questions, notes · 7 Doc mind map · 8 Repo architecture graph · 9 Eval set (retrieval hit-rate, citation validity) + security pass · 10 Docker, CI, deploy (Vercel + backend host), README, demo.
**Cut order if late:** architecture graph → briefing → mind-map polish. Never cut auth, DB, notebook, deploy.

## 11. Open decisions
1. **Embeddings in production:** keep local mpnet (needs ≥1–2 GB RAM host) vs Gemini embeddings (different dimension → re-embed, pricing unverified) — decide on Day 3.
2. **Backend host:** Render / Fly / Railway (Docker) — pick by free-tier RAM + persistent needs.
3. **Privacy copy:** free Gemini tier may use data for product improvement → show a notice in the UI; offer local-only mode in README.
4. Limits (current defaults): ≤15 sources/notebook (`MAX_SOURCES_PER_NOTEBOOK`), ≤8 concurrent active jobs/user (`MAX_ACTIVE_JOBS_PER_USER`, `INGEST_MAX_CONCURRENCY=2`), ≤60 sources/user (`MAX_SOURCES_PER_USER`), ≤30,000 chunks/user (`MAX_CHUNKS_PER_USER`), ≤10 notebooks/user, repo ≤ 50 MB / 2,000 text files, doc ≤ 10 MB, public `github.com` URLs only.

## 12. Non-negotiables
Per-user isolation tests · no secrets in repo/logs/frontend · citations verified server-side · all long work async with status · every LLM call through `llm.generate` · build + tests green before each push.

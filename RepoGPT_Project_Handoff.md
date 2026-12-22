# RepoGPT Project Handoff

Master onboarding reference for RepoGPT across frontend, backend, database/auth, non-negotiable conventions, and current branch status.

---

## 1. Architecture & Stack

### Backend (`repogpt-backend/`)
- **Framework:** Python + FastAPI + Uvicorn
- **Database & Vector Store:** Postgres + `pgvector` (`VECTOR(768)` on `source_chunks`), SQLAlchemy `>=2`, Alembic (`alembic/versions/0001_initial.py`), `psycopg[binary]`
- **Auth:** Supabase Auth JWT validation (`app/auth/jwt.py`, `app/auth/deps.py`) via JWKS (`SUPABASE_URL`) or optional `SUPABASE_JWT_SECRET`
- **Ingestion & Parsing:** `repo_clone.py` (`shallow_clone_to_path`), `file_filter.py` (noise + minified/generated/lock/data filtering), `ast_parser.py` (Python AST), `document_loader.py` (PDF via `pypdf`, DOCX via `python-docx`, TXT, MD + magic-byte checks), `chunker.py` (`dedupe_and_cap_chunks`), `notebook_ingest.py` (bounded `INGEST_MAX_CONCURRENCY=2` thread pool, batched DB bulk inserts, startup sweep & stale-job timeout)
- **Embeddings & Retrieval:** `embeddings.py` (fair FIFO turn lock, length-sorted CPU/CUDA encoding with `EMBEDDING_DEVICE=auto|cpu|cuda` & `max_seq_length=256`, optional `gemini-embedding-001` at 768 dims via `EMBEDDING_PROVIDER=gemini`), `retrieval.py` (`pgvector` cosine + mismatched-model skip/guard + heuristics + <=60% per-source diversity cap)
- **Grounded Generation:** `query_pipeline.py` (`answer_from_matches` → `llm.generate` → containment citation check) + `llm.py` (`ollama` | `gemini` | `groq` with optional `LLM_FALLBACK_TO_OLLAMA`)
- **Removed legacy modules (Day 4):** `app/routers/{ingest,query,documents,files}.py`, `app/services/{vector_store,file_reader}.py`, and `chromadb` dependency.

### Frontend (`repogpt-ui/`)
- **Framework:** Next.js `^16.2.12` (App Router, Turbopack), React `19.2.4`, Tailwind CSS v4, Vitest `^5.1.0`, ESLint `^9.39.5`
- **Auth & Routing:** `@supabase/ssr`, `@supabase/supabase-js`, Next.js `proxy.js` (`PROTECTED_PREFIXES = ["/app"]`)
- **UI & API:** `lucide-react`, custom `MessageContent.js` JSX renderer (no `dangerouslySetInnerHTML`), `lib/api.js` (authenticated fetch wrapper + `ApiError`), `lib/sourceValidation.js`, `lib/useSourcePolling.js` (2s → 5s backoff after 60s, visibility pause)

---

## 2. Live API Endpoints

| Endpoint | Auth | Purpose |
|---|---|---|
| `GET /health` | Public | Liveness check (`{"status": "ok"}`) |
| `GET /ready` | Public | Postgres connectivity check (`200` / `503`) |
| `GET /api/llm/status` | Public | Active LLM provider, model, configuration bool, fallback flag (never exposes secrets) |
| `GET /api/v1/me` | JWT | Current Supabase user (`id`, `email`) |
| `GET`, `POST /api/v1/notebooks` | JWT | List user notebooks / create notebook |
| `GET`, `PATCH`, `DELETE /api/v1/notebooks/{id}` | JWT | Get, rename, or cascade-delete notebook |
| `GET /api/v1/notebooks/{id}/sources` | JWT | List sources & stats in notebook |
| `POST /api/v1/notebooks/{id}/sources/repo` | JWT | Validate GitHub URL & queue background clone/index (`202`) |
| `POST /api/v1/notebooks/{id}/sources/document` | JWT | Validate PDF/DOCX/TXT/MD (`<=10MB`) & queue background index (`202`) |
| `GET /api/v1/sources/{id}/status` | JWT | Poll source/job status (`pending`, `processing`, `ready`, `failed`), progress, error |
| `GET /api/v1/sources/{id}/file?path=...` | JWT | Fetch indexed source/file content (`text`, `line_count`, `truncated`) for citation drawer |
| `PATCH`, `DELETE /api/v1/sources/{id}` | JWT | Toggle source `enabled` (`ready` sources) or remove source + chunks |
| `GET`, `POST /api/v1/notebooks/{id}/messages` | JWT | Read / append persisted notebook messages |
| `POST /api/v1/notebooks/{id}/chat` | JWT | Run `pgvector` retrieval + LLM answer + verified citations & persist turn |
| `GET`, `POST /api/v1/notebooks/{id}/notes` | JWT | List / create saved Studio notes |
| `DELETE /api/v1/notes/{note_id}` | JWT | Delete Studio note |

Removed legacy endpoints (`/api/ingest/repo`, `/api/query`, `/api/documents/upload`, `/api/repo/{id}/file`, `/api/repo/{id}`) return `404`.

---

## 3. Frontend Route Map

| Route | Component / Handler | Behavior |
|---|---|---|
| `/` | `app/page.js` | Public marketing landing page (`components/marketing/*`), CTAs to `/app` |
| `/login` | `app/login/page.js` | GitHub OAuth sign-in via Supabase (`Suspense` + safe `?redirect=`) |
| `/auth/callback` | `app/auth/callback/route.js` | Exchanges OAuth code for session cookies and redirects |
| `/app` | `app/app/page.js` | Authenticated Notebooks dashboard (`Sidebar` on `lg+`, `NotebooksView`, `?create=1` modal trigger) |
| `/app/notebooks/[id]` | `app/app/notebooks/[id]/page.js` | 3-pane Notebook workspace (`SourcesPane`, `ChatPane`, `CitationDrawer`, Studio notes, mobile tabs `<1024px`) |

Removed legacy routes (`/legacy`, `/chat`, `/processing`, `/explorer`, `/architecture`, `/pr-review`) and `localStorage` chat history (`lib/chatHistory.js`) were deleted in Day 4 (`404`).

---

## 4. Key Frontend Components & Helpers

- `components/Sidebar.js` — Loads user notebooks via `listNotebooks()`, links `"New notebook"` to `/app?create=1` (or `onNewNotebook`), portal kebab menu delete, `UserMenu` footer.
- `components/notebooks/NotebookWorkspace.js` — Coordinates notebook sources, `useSourcePolling`, `ChatPane`, `CitationDrawer`, Studio notes/placeholders, desktop 3-pane layout + mobile tab bar (`<1024px`).
- `components/notebooks/SourcesPane.js` — GitHub repo URL input, PDF/DOCX/TXT/MD drag-and-drop uploader, `SourceStatusChip`, `enabled` toggle (disabled unless `ready`), inline delete confirmation, failed error + `"Remove & retry"`.
- `components/notebooks/ChatPane.js` — Suggested prompt chips, optimistic user turns, `MessageContent`, `Verified`/warning badges, clickable `[source: ...]` citation chips, inline 409/429/503/network error handling.
- `components/notebooks/CitationDrawer.js` — Slide-over drawer / mobile bottom sheet fetching `getSourceFile`, windowing large files (`computeDisplayWindow`), extracting document pages (`extractDocumentPageSection`), highlighting target lines with Esc + focus trap.

---

## 5. Non-Negotiable Coding Rules (Project Gotchas)

1. **Tailwind v4 custom spacing tokens:** Never use named `max-w-sm/md/lg/xl/2xl` or `w-sm/md/lg` — custom spacing variables override them cleanly. Always use arbitrary values (`max-w-[32rem]`, `max-w-[1200px]`, `w-[280px]`). Note: two pre-existing `max-w-md` occurrences still live in `repogpt-ui/app/error.js` and `repogpt-ui/app/global-error.js`.
2. **Hydration safety:** Never read `localStorage`, `sessionStorage`, `window`, or `document` during render or inside `useState(...)` initializers — use `useEffect` or event handlers only.
3. **Next.js routing rules:** Wrap `useSearchParams()` in `<Suspense>`, use `<Link>` for internal navigation, and keep route protection inside `repogpt-ui/proxy.js`.
4. **Security & Secrets:** Never print, log, or commit real API keys, DB URLs, or JWTs. Frontend only uses `NEXT_PUBLIC_*` variables (publishable Supabase anon key + API base URL).
5. **Embedding parity:** Do not change `EMBEDDING_MODEL=all-mpnet-base-v2` without migrating/re-indexing existing `source_chunks` rows (`768` dimensions).
6. **Clean packages:** Do not touch `next` / `react` major versions or run `npm audit fix --force`.

---

## 6. Verification & Setup Commands (Windows PowerShell)

```powershell
# Backend tests (coverage target >= 90%)
cd repogpt-backend
.\venv\Scripts\python.exe -m pytest -q --cov=app --cov-report=term-missing

# Backend server
.\venv\Scripts\uvicorn.exe app.main:app --reload --reload-dir app --port 8000

# Frontend tests, lint & build
cd ..\repogpt-ui
npm test
npm run lint
npm run build
```

---

## 7. Chronological Progress Log

- **Day 0 / Cleanup (`main`):** Gemini/Groq multi-provider layer + Ollama fallback, marketing intro `/` + `/app` split, DSA Lab removal, repo/docs cleanup.
- **Day 1 (`feat/db-auth-foundation`, merged):** SQLAlchemy models, Alembic `0001_initial.py` (`pgvector` `VECTOR(768)`), Supabase JWT verification (`JWKS` + optional `SUPABASE_JWT_SECRET`), `/ready`, `/api/v1/me`.
- **Day 2 (`feat/auth-notebooks-ui`, merged):** Supabase browser/server SSR clients, `/login` GitHub OAuth + `/auth/callback`, `proxy.js` protecting `/app/**`, `/api/v1/notebooks*` CRUD, Notebooks dashboard `/app` + `/app/notebooks/[id]` shell.
- **Day 3 (`feat/ingest-pgvector-chat`, merged):** Async `/api/v1/sources*` ingestion (GitHub repo + document upload), `notebook_ingest.py`, `retrieval.py` (`pgvector` + diversity cap), `query_pipeline.answer_from_matches`, `/api/v1/notebooks/{id}/chat`, `/api/v1/notebooks/{id}/notes`, usage/quota guards.
- **Day 4 (`feat/notebook-workspace-ui`, merged):** Replaced `/app/notebooks/[id]` shell with interactive 3-pane workspace (`SourcesPane`, `ChatPane`, `CitationDrawer`, live `useSourcePolling`, Studio notes), updated `Sidebar` & `marketingContent.js`, removed legacy UI routes & Three.js backgrounds, removed legacy backend Chroma/`vector_store`/`file_reader`/old routers & tests, refreshed docs.
- **Day 5 (`feat/parallel-fast-ingest`, current branch):** Replaced 1-job blocking limit with `MAX_ACTIVE_JOBS_PER_USER=5` + bounded global worker pool (`INGEST_MAX_CONCURRENCY=2`) & `queued_position`/`stage` reporting; added fair embedding serialization, `EMBEDDING_DEVICE=auto|cpu|cuda`, `max_seq_length=256` + global length-sorting, optional `gemini-embedding-001` (768-dim), chunk dedupe/cap (`MAX_CHUNKS_PER_SOURCE=2500`), batched bulk DB inserts, startup interrupted-job sweep & timeout (`INGEST_JOB_TIMEOUT_SECONDS=1800`), and concurrent `Queued`/`Processing (stage, %)` frontend UX.

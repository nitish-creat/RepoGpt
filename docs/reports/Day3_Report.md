# Day 3 Report — RepoGPT (Notebook Ingestion + pgvector Retrieval + Chat API)

**Branch:** `feat/ingest-pgvector-chat`  
**Date:** 2026-12-20  

## 1. Summary
**Status:** **READY** for Day 4 (Notebook Workspace UI wiring).  
Notebook ingestion (`repo` + `document`), background job progress/file serving from Postgres (`source_files`), pgvector cosine search (`retrieval.py` with SQLite cosine fallback), citation-verified multi-source notebook chat (`/api/v1/notebooks/{id}/chat`) with daily usage quota enforcement, `.env`-independent test isolation, and ESLint `9.x` pin are all implemented and verified. All **149** backend unit tests pass (**91%** coverage), `RUN_DB_INTEGRATION=1` pgvector SQL integration passes against live Supabase Postgres, and the full end-to-end live check (real repo + PDF + 3 Gemini queries + toggle + cleanup) succeeded with all citations `verified=True`.

## 2. Files Created / Changed

### Created
- `repogpt-backend/app/services/notebook_ingest.py` — Strict GitHub URL SSRF guard, per-source temp clone/upload processing (`chunk_repo`, `chunk_document`), batch embedding + 768-dim check, `source_files` + `chunks` + `jobs` persistence, retry idempotency, safe error mapping, guaranteed temp cleanup, and normalized file path helper.
- `repogpt-backend/app/services/retrieval.py` — pgvector `<=>` cosine search (Postgres) + pure-Python cosine fallback (SQLite tests), `enabled=True` & `status='ready'` & `user_id` & `notebook_id` isolation, 768-dim & `embedding_model` guards, imported re-ranking (`_wants_code`, `_wants_overview`, `_NUMBER_MATCH_BOOST`, `RAW_BLOCK_PENALTY`), and per-source ≤60% diversity cap.
- `repogpt-backend/app/db/repositories/usage.py` — Daily `usage` lookup and atomic increment helpers (`get_daily_queries`, `increment_daily_usage`).
- `repogpt-backend/tests/test_v1_ingest.py` — Unit/API tests covering GitHub SSRF URLs, limits (5 sources, duplicate URL, 1 active job, repo MB, file count, per-file size), upload protections (ext, size cap, magic bytes, scanned PDF, traversal filenames), temp cleanup, file endpoint path scoping/traversal, cross-user 404, 401, and cascade deletes.
- `repogpt-backend/tests/test_v1_retrieval_chat.py` — Unit/API tests covering disabled/pending/other-notebook/other-user filtering, per-source cap, number boost, overview bypass, embedding model/dimension guards, chat happy path + citation verification + `Source:` multi-source context labeling, quota 429, no-sources 409, LLM 429/503 mapping, `LEGACY_ROUTES_ENABLED`, non-localhost CORS warning, and `RUN_DB_INTEGRATION=1` pgvector SQL test.
- `docs/reports/Day3_Report.md` — This report.

### Modified
- `repogpt-backend/tests/conftest.py` — Added `_isolate_settings_from_dotenv` autouse fixture (`Settings(_env_file=None)`) so tests pass regardless of `.env`, and set fake embedding dim `_EMBED_DIM = 768`.
- `repogpt-ui/package.json`, `repogpt-ui/package-lock.json` — Pinned `eslint` to `^9.39.5` (compatible with `eslint-config-next@16.2.12`; zero UI code edits).
- `repogpt-backend/app/core/config.py`, `repogpt-backend/.env.example` — Added ingestion/quota/safety limits and documented placeholders.
- `repogpt-backend/app/db/session.py` — Added `get_session_factory()` dependency for background ingestion tasks.
- `repogpt-backend/app/services/repo_clone.py` — Extracted reusable `shallow_clone_to_path()` shared by legacy and notebook ingestion.
- `repogpt-backend/app/services/document_loader.py`, `repogpt-backend/app/routers/documents.py` — Extracted shared `read_validated_upload()` helper (size cap, extension allowlist, magic bytes, SHA-1) reused by both legacy and v1 upload endpoints.
- `repogpt-backend/app/db/repositories/sources.py`, `repogpt-backend/app/db/repositories/__init__.py` — Added `count_sources`, `get_source_by_origin`, `list_active_sources`, `count_active_jobs_for_user`, `get_latest_job_for_source`, `get_source_file`, and exported usage helpers.
- `repogpt-backend/app/services/query_pipeline.py` — Extracted `answer_from_matches()`, added optional `Source:` header per chunk when `source_title` is set, and resolved grounded `citations` (`source_id`, `file_path`, `page`, `start_line`, `end_line`, `verified`).
- `repogpt-backend/app/api/v1/schemas.py`, `sources.py`, `chats.py` — Added Day 3 request/response schemas, source ingest/status/file endpoints, and notebook chat endpoint.
- `repogpt-backend/app/main.py` — Added `LEGACY_ROUTES_ENABLED` router guard, `create_app()`, and startup `WARNING` when legacy routes are enabled with non-localhost CORS origins.

## 3. Endpoints Added
All routes below require Supabase Bearer JWT auth (`get_current_user`) and enforce strict `user_id` ownership (`401` unauthenticated, `404` cross-user):

| Method | Path | Auth | Behavior |
| --- | --- | --- | --- |
| `POST` | `/api/v1/notebooks/{id}/sources/repo` | Bearer JWT | Validates strict `https://github.com/<owner>/<repo>`, limits (≤5 sources, no duplicate, ≤1 active job), creates `Source` + `Job`, queues background shallow-clone ingest → `202 {source_id, job_id}` |
| `POST` | `/api/v1/notebooks/{id}/sources/document` | Bearer JWT | Streams & validates `.pdf/.docx/.txt/.md` (`MAX_UPLOAD_MB`, magic bytes), queues background extract/chunk/embed → `202 {source_id, job_id}` |
| `GET` | `/api/v1/sources/{sid}/status` | Bearer JWT | Returns `{status, progress, error, stats}` from latest job + source |
| `GET` | `/api/v1/sources/{sid}/file?path=...` | Bearer JWT | Serves stored text directly from `source_files` (normalized path, traversal blocked `400`, missing `404`) |
| `POST` | `/api/v1/notebooks/{id}/chat` | Bearer JWT | Checks active sources (`409`), daily quota (`429`), runs pgvector `search` + `llm.generate` + citation verification, persists user + assistant messages & increments `usage` → `{message_id, answer, citations, verification}` |

## 4. Limits & Configuration Added (`app/core/config.py`)
| Env Var | Default | Purpose |
| --- | --- | --- |
| `MAX_SOURCES_PER_NOTEBOOK` | `5` | Max sources allowed per notebook (`409`) |
| `MAX_ACTIVE_JOBS_PER_USER` | `1` | Max concurrent `pending`/`processing` jobs per user (`429`) |
| `MAX_REPO_MB` | `50` | Max cloned repository working-tree size (MB) |
| `MAX_REPO_FILES` | `2000` | Max kept source text files per repository |
| `MAX_REPO_FILE_BYTES` | `1048576` | Max bytes per stored `source_files` entry (`1 MB`) |
| `EMBEDDING_DIMENSION` | `768` | Expected embedding vector dimension (`all-mpnet-base-v2`) |
| `DAILY_QUERY_LIMIT` | `50` | Max `/chat` queries per user per UTC day (`429`) |
| `LEGACY_ROUTES_ENABLED` | `true` | Registers legacy `/api/ingest`, `/api/query`, `/api/documents`, `/api/repo` routes |

## 5. Live Check Results (Real Supabase Postgres + pgvector + Gemini)
Executed against live Supabase Postgres + pgvector (`gemini-3.1-flash-lite` + `all-mpnet-base-v2`, throwaway `user_id`):
- **Model warmup (`warmup_embeddings`):** `8.30s`
- **Create notebook:** `1.19s`
- **Repo ingest (`https://github.com/nitish-creat/RepoGpt`):** `161.02s`, `status=ready`, `132` files stored in `source_files`, `624` chunks embedded & inserted into `chunks`
- **PDF ingest (`day3_spec.pdf`, 2 pages):** `2.36s`, `status=ready`, `2` pages, `2` chunks
- **Code query:** search `1.02s`, Gemini `5.26s` → `4` matches, `4` citations (`verified=True`, `reason=ok`)
- **Overview query:** search `0.94s`, Gemini `3.69s` → `54` matches, `15` citations (`verified=True`, `reason=ok`)
- **Number-match query (`0001`):** search `0.57s`, Gemini `3.38s` → `4` matches, `5` citations (`verified=True`, `reason=ok`)
- **Source toggle check:** `enabled=True` returned `1` doc match; `enabled=False` returned `0` doc matches
- **Cleanup (`delete_notebook`):** `1.43s`, `deleted=True`, remaining rows across `notebooks`, `sources`, `source_files`, `chunks`, `jobs`, `chats`, `messages`, `usage`: **all `0`**.

## 6. Test Counts & Coverage
| Command | Result | Details |
| --- | --- | --- |
| `pytest -q --cov=app --cov-report=term-missing` | **PASS** | `149 passed, 2 skipped` (`91%` coverage across `2356` statements) |
| `RUN_DB_INTEGRATION=1 pytest -q tests/test_v1_retrieval_chat.py -k pgvector_sql_integration` | **PASS** | `1 passed` (real Supabase pgvector `<=>` SQL path) |
| `npm --prefix repogpt-ui test` | **PASS** | `3 passed (3)` files, `11 passed (11)` tests |
| `npm --prefix repogpt-ui run lint` | **RUNS CLEANLY** | ESLint `9.39.5` executes without crashing (surfaces 12 pre-existing `react-hooks`/`no-unescaped-entities` findings in existing UI files, left untouched per backend-only scope) |

## 7. Backend Environment Variable Names (`repogpt-backend/.env`)
- `LLM_PROVIDER`: `SET` (`gemini` during live check)
- `GEMINI_API_KEY`: `SET`
- `GEMINI_MODEL`: `SET`
- `LLM_FALLBACK_TO_OLLAMA`: `SET`
- `LLM_TIMEOUT_SECONDS`: `SET`
- `SUPABASE_URL`: `SET`
- `DATABASE_URL`: `SET`
- Optional Day 3 overrides (`MAX_SOURCES_PER_NOTEBOOK`, `MAX_ACTIVE_JOBS_PER_USER`, `MAX_REPO_MB`, `MAX_REPO_FILES`, `MAX_REPO_FILE_BYTES`, `DAILY_QUERY_LIMIT`, `LEGACY_ROUTES_ENABLED`): using defaults unless added to `.env`.

## 8. What USER Must Do
1. Keep `LEGACY_ROUTES_ENABLED=true` locally until Day 4 finishes migrating the UI to the new `/api/v1/notebooks/{id}/sources/*` and `/chat` endpoints (remember to set `LEGACY_ROUTES_ENABLED=false` before public cloud deployment).
2. Review/merge `feat/ingest-pgvector-chat` when ready before starting Day 4.

## 9. Risks & Open Issues
- **Embedding RAM on free hosts:** `all-mpnet-base-v2` (PyTorch + SentenceTransformers) uses significant RAM (~1–1.5 GB) and took `161.02s` on CPU to embed `624` chunks during initial repo ingestion; free 512 MB hosts (Render/Fly free tiers) will OOM unless upgraded or moved to API embeddings in a future phase.
- **`FastAPI BackgroundTasks` lifecycle:** Background jobs run in-process on the API worker; if the server restarts mid-ingest, in-flight `pending`/`processing` jobs stay stuck until deleted/retried (architecture is cleanly isolated in `notebook_ingest.py` to move to arq/Redis later).
- **Legacy ChromaDB routes:** Legacy `/api/ingest`, `/api/documents/upload`, `/api/query`, `/api/repo` remain active under `LEGACY_ROUTES_ENABLED=true` until Day 4 frontend migration completes.

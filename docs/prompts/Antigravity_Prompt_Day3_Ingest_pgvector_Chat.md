# Antigravity Prompt — Day 3: Notebook Sources Ingestion + pgvector Retrieval + Chat API (BACKEND ONLY)

Attached: `docs/ARCHITECTURE.md`, `RepoGPT_Project_Handoff.md`. Read both, then read existing backend services (`repo_clone, file_filter, ast_parser, chunker, document_loader, embeddings, vector_store, query_pipeline, llm`) and `app/db/*`, `app/api/v1/*`. Role: senior backend engineer. Start from `main` (Days 1–2 merged); branch `feat/ingest-pgvector-chat`. **No frontend changes** (Day 4). Reuse existing logic; do not rewrite chunking/parsing/citation-verification.

## Security rules
Never print/log/commit secrets (DB URL, keys, tokens). All new code user-scoped (`user_id` on every query). Test isolation is mandatory.

## 0. Small fixes first
- Make tests independent of the developer's `.env`: autouse fixture that forces `LLM_PROVIDER=ollama` and clean settings (e.g. `Settings(_env_file=None)`/monkeypatched env) so `tests/test_query_pipeline.py::test_assemble_context_stops_once_budget_is_reached` passes regardless of `.env`; the whole suite must pass with a real `.env` present.
- Frontend lint: pin `eslint` to a version compatible with `eslint-config-next@16.x` (ESLint 9.x) so `npm run lint` works (only package.json/lock change; no UI edits).

## 1. Ingestion into notebooks (async, DB-backed)
- `POST /api/v1/notebooks/{id}/sources/repo` `{github_url}` → validate: https `github.com/<owner>/<repo>` only (strict regex, strip `.git`/trailing slash; reject anything else — SSRF guard). Limits (config, defaults): ≤5 sources/notebook (409), duplicate url in notebook (409), ≤1 active ingest job per user (429), repo ≤50 MB, ≤2000 text files, ≤1 MB per file. Create `sources` row (`pending`) + `jobs` row, return `202 {source_id, job_id}`.
- `POST /api/v1/notebooks/{id}/sources/document` multipart → reuse `document_loader` and existing upload protections (streamed size cap `MAX_UPLOAD_MB`, extension allowlist, magic-byte check, never use client filename as a path); store extracted page/section text in `source_files` + chunks (do NOT store the original binary yet). 202 as above.
- Background pipeline (FastAPI `BackgroundTasks`; code structured so it can move to a worker later): clone to a temp dir per source (shallow), filter, parse/chunk with existing code (keep `is_doc`, file manifest chunk, number-friendly embedding input), **batch** embed, bulk-insert `chunks` with `embedding_model`, store text files in `source_files` (path, language, size, content), update `jobs.progress` (0–100) and `sources.stats`, finish `ready` or `failed` (+ safe error message, no stack/secret leakage), **always delete the temp clone**. Idempotent: retry-safe, a failed source can be deleted and re-added.
- `GET /api/v1/sources/{sid}/status` → `{status, progress, error, stats}`. `GET /api/v1/sources/{sid}/file?path=` serves from `source_files` (user-scoped, normalized path, 404 if missing; no disk access). Existing `DELETE /sources/{sid}` must cascade chunks/files/jobs.

## 2. Retrieval on pgvector (`app/services/retrieval.py`)
- `search(db, user_id, notebook_id, query, top_k)`: embed query; cosine search (`<=>`) on `chunks` filtered by `user_id`, `notebook_id` and **only sources with `enabled=true` and `status='ready'`**. Port the existing re-ranking behavior from `vector_store.py`: code-vs-doc intent filtering, number-match boost, overview-intent bypass, manifest handling — import/reuse helper functions instead of duplicating where possible. Add a per-source cap so one source can't take >60% of results when several are enabled.
- Provide a vector-search abstraction: Postgres implementation (pgvector SQL) + a pure-Python cosine fallback used only for SQLite tests. Guard the embedding dimension (768) and `embedding_model` mismatch with a clear error.

## 3. Chat API
`POST /api/v1/notebooks/{id}/chat` `{question, history?}`: validate length; check daily quota from `usage` (config `DAILY_QUERY_LIMIT`, default 50 → 429 friendly); persist the user message; retrieve; build context via existing `_assemble_context`/prompt code (refactor `query_pipeline` minimally so it accepts retrieved matches; label each context block with its source title so paths from different sources stay distinguishable); `llm.generate` (map `LLMRateLimitError`→429, `LLMConfigError/LLMUnavailableError`→503 as today); run the existing citation verification against the retrieved chunks; persist the assistant message with `citations` (include `source_id`, file/page, line range, verified flag), `verification`, and `provider`; return `{message_id, answer, citations, verification}`. If no ready/enabled sources → 409 "Add and enable a source first". Increment `usage`.

## 4. Safety for the transition
Keep legacy routes + Chroma working but add `LEGACY_ROUTES_ENABLED` (default `true` locally); when `false`, legacy routers aren't registered. Add a startup WARNING when running with legacy enabled and a non-localhost CORS origin. (Legacy removal happens on Day 4 after the frontend migrates.)

## 5. Tests (mock network, embeddings, LLM; no real keys)
Cover: URL validation (valid/invalid/SSRF cases like `http://`, other hosts, userinfo, path tricks); limits (5 sources, duplicate, active-job, file/size caps); pipeline success/failure/cleanup of temp dir; progress/status; document upload protections; retrieval filters (disabled source, `pending` source, other notebook, other user never returned), per-source cap, number boost, overview bypass; chat happy path with citations verified, quota 429, no-sources 409, LLM errors→429/503; file endpoint scoping + traversal-like paths; cascade deletes; **cross-user isolation on every new endpoint (404)**; 401 unauthenticated; secrets never in responses/logs. All previous tests stay green, coverage ≥ 90%. Add an optional `RUN_DB_INTEGRATION=1` test for the real pgvector SQL path.

## 6. Live check (real Supabase DB; never print secrets)
With a temporary script (service functions + a throwaway user UUID, no auth needed): create notebook → ingest a SMALL public repo and a small PDF → poll to `ready` → run 3 queries (a code question, an overview question, a number-match question) → verify answers have valid citations → test enabling/disabling a source changes retrieval → delete the test notebook and confirm all rows are gone. Report latency per step and the Gemini/Ollama provider used.

## 7. Report (mandatory) `docs/reports/Day3_Report.md`
Summary READY/NOT READY · files created/changed · endpoints added (method/path/auth) · limits/config added (names + defaults) · live-check results (timings, chunk counts, citation validity) · test counts + coverage · env var NAMES · "USER must do" · risks (embedding RAM on free hosts, BackgroundTasks limits, Chroma still used by legacy). Commit in logical commits, push `feat/ingest-pgvector-chat` (normal push, never force, don't merge).

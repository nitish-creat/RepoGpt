# Day 6 Report — Auto Overview, Suggested Questions, Notes → Briefing, Clear Chat

## 1. Summary
- **Status:** READY
- **Branch:** `feat/overview-questions-notes` (branched off `main` at `9de5d61`; not merged, not force-pushed)
- **Migration:** `0002_usage_artifacts` applied to Supabase (`alembic upgrade head` -> `0002_usage_artifacts (head)`)
- **Result:** Full-stack Day 6 scope implemented, tested, verified live against Supabase + Gemini, and cleaned up (`0/0/0/0/0/0` leftover rows).

## 2. Files Created / Changed

### Backend (artifacts service, migration, repositories)
- `repogpt-backend/app/core/config.py` — added `daily_artifact_limit`, `artifact_timeout_seconds`, `artifact_debounce_seconds`, `artifact_auto_generate`
- `repogpt-backend/.env.example` — documented the 4 new placeholder env vars
- `repogpt-backend/app/db/models.py` — added `Usage.artifacts` integer column (`default=0`, `nullable=False`)
- `repogpt-backend/alembic/versions/0002_usage_artifacts.py` (new) — adds `usage.artifacts` with `server_default="0"`
- `repogpt-backend/app/db/repositories/artifacts.py` (new) — `get_artifact`, `upsert_pending_artifact`, `mark_artifact_ready`, `mark_artifact_failed`
- `repogpt-backend/app/db/repositories/usage.py` — added `get_daily_artifacts` and `artifacts_delta=0` in `increment_daily_usage`
- `repogpt-backend/app/db/repositories/chats.py` — added user/notebook-scoped `clear_messages`
- `repogpt-backend/app/db/repositories/notes.py` — added `InvalidOriginMessageError`, strict `origin_message_id` validation via `Chat` join, and plain-text `Sources:` citation footer
- `repogpt-backend/app/db/repositories/__init__.py` — exported new repository helpers
- `repogpt-backend/app/services/artifacts/__init__.py` (new) — exports artifact service entrypoints
- `repogpt-backend/app/services/artifacts/service.py` (new) — `overview`, `questions` (strict Pydantic JSON validation + 1 retry + safe fallback), `briefing` (selected notes + optional `save_as_note`), untrusted-data prompt-injection guard, `sources_hash`/`notes_hash` staleness, in-flight dedupe, per-call timeout, daily quota tracking, debounced auto-generation with `_debouncing_active` and `_pending_auto_rerun` guards so sources finishing mid-run are never dropped
- `repogpt-backend/app/services/notebook_ingest.py` — non-blocking, error-isolated auto-artifact scheduling hook after `source_status="ready"` in both repo and document ingest jobs

### Backend (API endpoints)
- `repogpt-backend/app/api/v1/artifacts.py` (new) — `GET` and `POST /api/v1/notebooks/{notebook_id}/artifacts/{kind}`
- `repogpt-backend/app/api/v1/__init__.py` — registered `artifacts.router`
- `repogpt-backend/app/api/v1/schemas.py` — `ArtifactGenerateRequest`, `ArtifactResponse`, `UserUsage.artifacts_today`, `UserLimits.max_artifacts_per_day`, `description` `max_length=500`
- `repogpt-backend/app/api/v1/me.py` — populates `usage.artifacts_today` and `limits.max_artifacts_per_day`
- `repogpt-backend/app/api/v1/chats.py` — added `DELETE /api/v1/notebooks/{notebook_id}/messages`
- `repogpt-backend/app/api/v1/notes.py` — maps `InvalidOriginMessageError` to HTTP `404`

### Frontend
- `repogpt-ui/lib/api.js` — added `clearMessages`, `getArtifact`, `generateArtifact`
- `repogpt-ui/lib/useArtifactPolling.js` (new) — `createArtifactPoller` and `useArtifactPolling` (single timer, 2s -> 5s backoff after 60s, tab-visibility pause/resume, clean stop on settle/unmount)
- `repogpt-ui/components/notebooks/StudioPane.js` (new) — Overview card (safe `MessageContent`, relative age, Regenerate, stale banner, pending skeleton, failed Retry, empty state), Suggested questions chips + Refresh, Mind map / Architecture Coming soon cards (Overview Coming soon removed), Notes checkboxes (default all selected), Generate briefing button, Briefing card (Copy, Save as note)
- `repogpt-ui/components/notebooks/ChatPane.js` — dynamic `suggestedQuestions` in empty state (chips send immediately), `Save to notes` button on every assistant message (inline Saved, disabled while saving, inline error), `Clear chat` header action with inline confirm
- `repogpt-ui/components/notebooks/NotebookWorkspace.js` — inline title + description editing (`<= 500` chars), artifact loading/polling, refresh on source ready/toggle/delete, wires `StudioPane` and `ChatPane` actions

### Tests & Docs
- `repogpt-backend/tests/conftest.py` — disables `artifact_auto_generate` globally for non-artifact tests and resets artifact runtime on teardown
- `repogpt-backend/tests/test_v1_api.py` — updated `/api/v1/me` usage/limits expectations
- `repogpt-backend/tests/test_v1_ingest.py` — updated `/api/v1/me` usage expectation
- `repogpt-backend/tests/test_v1_artifacts.py` (new) — 8 comprehensive Day 6 backend tests
- `repogpt-ui/test/useArtifactPolling.test.js` (new) — 3 poller unit tests
- `repogpt-ui/test/workspaceUi.test.js` — 4 new Day 6 tests (total 14 in file)
- `docs/prompts/Antigravity_Prompt_Day6_Overview_Questions_Notes.md` — moved from `docs/`
- `docs/reports/Day6_Report.md` (new)

## 3. Endpoints Added / Updated
- `GET /api/v1/notebooks/{notebook_id}/artifacts/{kind}` — auth required, wrong owner/invalid kind -> `404`, returns `{kind, status, content, stale, generated_at, error}` (`status: "none"` before first run)
- `POST /api/v1/notebooks/{notebook_id}/artifacts/{kind}` — auth required, returns `202` pending artifact; body `{note_ids?: [uuid], save_as_note?: bool}` for `briefing`; `409` on missing sources/notes or empty `note_ids`; `404` on foreign `note_ids`; `429` at daily limit
- `DELETE /api/v1/notebooks/{notebook_id}/messages` — auth required, clears only that notebook's messages for the caller
- `PATCH /api/v1/notebooks/{notebook_id}` — supports editable `description` (`<= 500` chars)
- `POST /api/v1/notebooks/{notebook_id}/notes` — validates `origin_message_id` belongs to same notebook/user (`404` otherwise) and appends deduped plain-text `Sources:` footer when saving from an assistant answer with citations
- `GET /api/v1/me` — now includes `usage.artifacts_today` and `limits.max_artifacts_per_day`

## 4. Configuration Variables (Names + Defaults)
- `DAILY_ARTIFACT_LIMIT` = `20`
- `ARTIFACT_TIMEOUT_SECONDS` = `90`
- `ARTIFACT_DEBOUNCE_SECONDS` = `2.0`
- `ARTIFACT_AUTO_GENERATE` = `true`

## 5. Verification Results
- **Backend full suite (`pytest -q --cov=app`):** `154 passed, 2 skipped, 2 warnings`, total coverage **91%** (`app/api/v1/artifacts.py` 100%, `app/services/artifacts/service.py` 92%, `app/db/repositories/artifacts.py` 93%, `app/db/repositories/usage.py` 100%)
- **Backend targeted rerun after live-check `_pending_auto_rerun` fix (`pytest tests/test_v1_artifacts.py -q`):** `8 passed, 2 warnings`
- **Frontend tests (`npm test`):** `7 test files passed (7)`, `42 passed (42)`
- **Frontend lint (`npm run lint`):** `0 errors, 1 pre-existing warning` (`app/layout.js` custom font warning)
- **Frontend build (`npm run build`):** passed cleanly (Next.js 16.2.12 Turbopack)
- **UI static checks:** zero `dangerouslySetInnerHTML`, zero named `max-w-sm/md/lg/xl` or `w-sm/md/lg/xl`, zero `GEMINI`/`GROQ` strings in modified/new UI files
- **Secret scan:** `TRACKED_REAL_ENV: []`, `SECRET_HITS: 0`

## 6. Live Check Results (Real Supabase + Gemini, Throwaway User)
Two runs were executed (never printing secrets, no foreground server):
1. **Run 1 caught a real race condition:** with `artifact_debounce_seconds=1.0`, `RepoGpt` finished and started auto-generating `overview` + `questions` while `itemInvoiceDownload.pdf` was still ingesting (~3s). When the PDF finished during the in-flight run, the second debounced trigger hit `skip_if_in_flight=True` and dropped the PDF update, leaving `stale=True`. Fixed via `_pending_auto_rerun` in `app/services/artifacts/service.py` (schedules one clean rerun once the in-flight generation completes).
2. **Run 2 (after `_pending_auto_rerun` fix) — PASS:**
   - Environment: `provider=gemini`, `device=cuda`, `model=all-mpnet-base-v2`, `warmup_s=16.41`
   - Ingest wall time (`nitish-creat/RepoGpt` + 2-page `itemInvoiceDownload.pdf`): `30.63s`
   - Auto-artifacts (pass 1 repo-only -> automatic rerun with repo+PDF):
     - Pass 1: overview `6.09s`, questions `4.62s`
     - Pass 2 (`_pending_auto_rerun`): overview `4.09s`, questions `65.44s` (temporary Gemini upstream latency spike)
     - Total `AUTO_ARTIFACTS_WAIT_S=75.76`
   - Final `overview`: `status=ready`, `stale=False`, `len=1603` chars
   - Final `questions`: `status=ready`, `stale=False`, `fallback_used=False`, `5` questions mixing PDF + repo:
     1. `What is the total amount due for the invoice INV-2026-042, and what are the payment terms?`
     2. `Which file in the repository handles the background ingestion process for new sources?`
     3. `What are the primary LLM providers supported by RepoGPT, and how does the fallback mechanism work?`
     4. `Where is the database configuration logic located within the repogpt-backend directory?`
     5. `What specific technologies are used for the frontend and backend layers of the RepoGPT project?`
   - Chat click (Q1): `mode=targeted`, `verdict=verified` (`2 verified, 0 exists, 0 fabricated`), `citations=2`, `79.44s` (`79.00s` Gemini latency spike, `0.44s` retrieval/DB)
   - Save to notes: `has_sources_footer=True`, `len=458` chars
   - Briefing: `status=ready`, `len=1569` chars, `8.59s` (`6.17s` LLM)
   - Clear chat: `deleted=1`, `remaining=0`
   - Disable `itemInvoiceDownload.pdf`: `overview_stale=True`
   - Total Gemini calls: `6` (`4` steady-state once sources settle; `+2` here only because `1.0s` debounce fired mid-PDF ingest before `_pending_auto_rerun` ran)
   - Cleanup verified: `sources=0 chunks=0 jobs=0 artifacts=0 notes=0 usage=0`

## 7. What the USER Must Do Manually (UI Smoke Steps)
1. Start the backend (`repogpt-backend\venv\Scripts\uvicorn.exe app.main:app --reload --reload-dir app --port 8000`) and frontend (`cd repogpt-ui; npm run dev`).
2. Sign in and open a notebook with a repo and/or PDF (or add one repo + one PDF and wait for both to turn `ready`).
3. Confirm the **Studio -> Overview** card auto-populates with a summary + "Key topics", "Generated just now", and **5 Suggested questions** chips (no "Coming soon" on Overview; Mind map & Architecture remain "Coming soon").
4. Click a suggested question chip in Studio (or in the empty Chat pane) and confirm it sends a grounded question and shows citation chips.
5. Click **Save to notes** on the assistant message; verify it turns to "Saved" and the new note in Studio ends with a `Sources:` list.
6. Keep one or more note checkboxes selected, click **Generate briefing**, then test **Copy** and **Save as note**.
7. Edit the notebook title **and** short description using the header pencil icon and refresh the page to confirm persistence.
8. Toggle off one source in Sources -> verify the Studio Overview displays the calm `"Sources changed — Regenerate"` notice -> click **Refresh/Regenerate** to clear it.
9. Click **Clear chat** in the Chat header, confirm inline, and refresh to verify chat history is cleared while notes stay intact.
10. When satisfied, merge `feat/overview-questions-notes` into `main` (not merged here).

## 8. Risks & Open Issues
- **Gemini upstream latency variance:** During Live Check Run 2, two Gemini calls spiked to `65.44s` and `79.00s` (below `ARTIFACT_TIMEOUT_SECONDS=90`). Keep `ARTIFACT_TIMEOUT_SECONDS=90` and consider bumping it only if large notebooks hit timeouts.
- **Process-local timers/pool:** Auto-artifact debounce timers and in-flight tracking live in-process (same pattern as Day 5 ingest coordinator). Works cleanly for a single-worker deployment; multi-worker deployments would need Redis/DB locking.
- **Quota accounting on failed calls:** `usage.artifacts` increments when generation begins to prevent spam retries on LLM outages; monitor if users hit `DAILY_ARTIFACT_LIMIT=20` during provider hiccups.
- **Pre-existing ESLint warning:** `repogpt-ui/app/layout.js` custom font warning remains untouched (unrelated to Day 6).

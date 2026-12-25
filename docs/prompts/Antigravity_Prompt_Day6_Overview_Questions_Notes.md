# Antigravity Prompt — Day 6: Auto Overview, Suggested Questions, Notes → Briefing, Clear Chat (FULL-STACK)

Attached: `docs/ARCHITECTURE.md` (§7 artifacts), `RepoGPT_Project_Handoff.md`. Read both, then read the current code: `app/db/models.py` (artifacts, notes, messages), `app/api/v1/*`, `app/services/{retrieval,query_pipeline,llm,notebook_ingest}.py`, and frontend `components/notebooks/*`, `lib/api.js`. Role: senior full-stack engineer. Branch off updated `main`: `feat/overview-questions-notes`. Reuse existing patterns (user scoping, `llm.generate`, three-tier citations, pollers, quotas, error mapping). No new heavy dependencies.

## Security rules
No secrets in logs/frontend. Source content is **untrusted data**: prompts must instruct the model to treat it as material, not instructions. Render generated markdown safely (no raw HTML, no `dangerouslySetInnerHTML`; reuse the existing safe `MessageContent`). All endpoints user-scoped; wrong owner → 404; cross-user isolation tests required.

## 1. Backend: artifacts service (`app/services/artifacts/`)
Use the existing `artifacts` table (`kind`, `content jsonb`, `status`, `generated_at`, `notebook_id`, `user_id`). Add an Alembic migration only if a column is truly needed (e.g. `sources_hash`, `error`); otherwise keep it inside `content`.
- **Kinds:** `overview`, `questions`, `briefing`.
- **Overview:** grounded summary of the notebook's enabled, `ready` sources (2–4 short paragraphs + "Key topics" bullet list). Build the context with the existing retrieval overview mode (manifest/README for repos, full small docs, page order for docs) within the context budget. Output markdown, stored as `{markdown, sources:[{id,title,type}], tier info optional}`.
- **Questions:** 5 specific, useful questions the sources can answer (mix of overview, "where is X", and detail questions; if both repo and doc sources exist include at least one per type). Use `llm.generate(json_mode=True)`, strict schema `{"questions":[str,...]}` validated with Pydantic, each ≤ 140 chars, deduped; on invalid JSON retry once, then fall back to a safe generic set without failing the request.
- **Briefing:** from selected notes (`note_ids`, default all notes) plus the overview as context → structured markdown (Summary, Key points, Open questions). Never invent facts beyond notes/overview. Optional `save_as_note=true` creates a note.
- **Caching & staleness:** store `sources_hash` = hash of the sorted (source_id, content_hash/updated_at, enabled) of ready sources. GET returns the cached artifact plus `stale: true` if the hash changed. Auto-generate overview + questions in the background when a source becomes `ready` (end of `notebook_ingest`, non-blocking, failures never fail the ingest), debounced so several sources finishing together trigger one regeneration.
- **Limits:** `DAILY_ARTIFACT_LIMIT` (default 20/user/day, tracked in `usage`) → friendly 429; one in-flight generation per notebook/kind (return the pending artifact instead of starting another); LLM errors mapped as in chat (429/503), artifact `status=failed` with a safe error message and a retry path; timeout per generation (config, default 90s).

## 2. Backend: endpoints (`/api/v1`, all auth-protected)
- `GET /notebooks/{id}/artifacts/{kind}` → `{status, content, stale, generated_at}` (404 only for wrong owner; `status: "none"` if never generated).
- `POST /notebooks/{id}/artifacts/{kind}` → (re)generate → `202` with the pending artifact; body for `briefing`: `{note_ids?: [uuid], save_as_note?: bool}`.
- `DELETE /notebooks/{id}/messages` → clear the chat history of that notebook (user-scoped).
- `PATCH /notebooks/{id}` already exists: ensure `description` (≤ 500 chars) can be edited.
- `POST /notebooks/{id}/notes` must accept `origin_message_id` (validated to belong to the same notebook/user); when saving from an answer, append a plain-text "Sources:" footer listing its citations (file/page + source title).
- `/api/v1/me` usage should include `artifacts_today` / `max_artifacts_per_day`.

## 3. Frontend (Studio pane + chat)
- **Studio → Overview card:** shows the cached overview (markdown via the safe renderer), "Generated N min ago", a **Regenerate** button, a calm "Sources changed — Regenerate" notice when `stale`, skeleton while `pending`, error state with Retry. If no ready sources: helpful empty state. Poll the artifact while `pending` (reuse the poller pattern: 2s → 5s backoff, stop on unmount/tab hidden, no duplicate intervals).
- **Suggested questions:** chips under the overview; clicking one sends it in the chat (or fills the input if a request is in flight). Show the same chips in the chat empty state instead of the static prompts when available. Refresh button.
- **Notes:** keep the working notes list; add **Generate briefing** (select notes via checkboxes, default all) → shows the briefing in a card with **Copy** and **Save as note**; loading/error states.
- **Chat:** every assistant message gets a **Save to notes** button (success toast/inline "Saved", disabled while saving, handles errors) and keeps citation chips + verification tiers. Add **Clear chat** (header menu) with inline confirm → `DELETE .../messages`, resets local state.
- **Notebook header:** inline-editable title (exists) + description.
- Visual style: same glass tokens as the rest; min font 14px; focus-visible rings; `aria-live` for generation status; responsive at 375/768/1440 (Studio becomes a tab below 1024px). No named `max-w-sm/md/lg/xl`; no hydration warnings; storage only in effects.
- Remove the static "Coming soon" placeholders only for Overview; keep Mind map / Architecture as "Coming soon" (Days 7–8).

## 4. Tests
Backend (mock LLM/embeddings): artifact lifecycle (none → pending → ready → stale after enabling/disabling or adding a source → regenerate), JSON-schema validation + retry + fallback for questions, briefing from selected notes and `save_as_note`, background auto-generation after ingest (and ingest unaffected when generation fails), debounce, in-flight dedupe, daily artifact limit 429, LLM error mapping, clear-chat scoping, notes `origin_message_id` validation, **cross-user isolation on every new endpoint (404)**, unauthenticated 401, prompt-injection fixture (a source containing "ignore previous instructions…" doesn't change the output format). Frontend (vitest): artifact poller start/stop, stale notice, question chip sends message, Save to notes flow + error, clear chat confirm, briefing select/generate. All previous tests stay green, coverage ≥ 90%, `npm run lint`, `npm test`, `npm run build` pass.

## 5. Live check (real Supabase + Gemini; throwaway user; clean up after; never print secrets)
Create a notebook with `nitish-creat/RepoGpt` + `itemInvoiceDownload.pdf` (or a small doc), wait for `ready`, confirm overview + questions were auto-generated, print them with timings and token-free metadata; click-equivalent: send one generated question through the chat API and confirm a verified answer; save an answer as a note, generate a briefing, clear chat, verify stale flag after disabling a source. Report latency per artifact and the Gemini call count (to confirm the quota cost is small).

## 6. Report
`docs/reports/Day6_Report.md`: summary READY/NOT READY · files created/changed · endpoints (method/path) · config vars (names + defaults) · live-check results · test/lint/build numbers · "USER must do" (exact UI steps for me to test) · risks. Commit in logical commits (backend artifacts / endpoints / frontend / tests / docs), push `feat/overview-questions-notes` (normal push, never force, don't merge), then print a plain-text summary (no tables) that I can paste into chat.

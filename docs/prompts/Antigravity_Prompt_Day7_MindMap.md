STANDING RULE: Never start dev servers (npm run dev, next dev, uvicorn) in the foreground or wait on them. If a live check needs the backend, use standalone Python scripts with timeouts, or start the process detached in the background, verify with one quick request, then kill it. Every command that could hang must have a timeout (120s max). Never leave a process running when you finish. For merges and docs tasks, do not start any server at all.

# DAY 7: Document Mind Map (NotebookLM-style)

Branch from latest `main` (c8cb385 or newer): `git checkout main && git pull && git checkout -b feat/mindmap`. Never force-push, never rewrite history, do NOT merge. Push the branch only.

## Security (unchanged)
- Never print/log/commit real keys, DB URLs, JWTs. Reports show env var NAMES only.
- No `npm audit fix --force`; keep `next` at ^16.x. Do not change the embedding model.
- Run a secrets scan before the final commit, print `file:line` only.

## Goal
In the notebook Studio pane, the "Mind map" card (currently "Coming soon") generates an interactive mind map of the notebook's enabled, ready sources (documents mainly; repos also work at a high level). Same behavior as the overview artifact: user-triggered, cached in `artifacts`, stale detection, quotas.

## Backend
1. New artifact kind `mindmap` in the existing artifacts system (reuse `artifacts` table, `GET/POST /api/v1/notebooks/{id}/artifacts/mindmap`, stale hash from sources, `DAILY_ARTIFACT_LIMIT`, `ARTIFACT_TIMEOUT_SECONDS`, debounce/lock logic). No new migration if the `artifacts` table already stores JSON content; otherwise add `0003`.
2. Generation (new `app/services/mindmap.py`):
   - Gather context per enabled+ready source: title, and a spread of chunks (first chunks + evenly sampled ones, capped by a char budget, e.g. 24k chars total; per-source fair share). Do not feed the whole notebook.
   - Prompt the LLM (existing `llm.py`, Gemini primary) to return STRICT JSON only:
     `{"title": str, "nodes": [{"id": str, "label": str, "parent": str|null, "summary": str (<=140 chars, optional), "source_id": str|null}]}`
   - Rules in prompt: exactly one root (parent null), max depth 4, max 45 nodes total, 3 to 7 children per node, labels <= 6 words, no duplicates, no invented facts (only from given context).
   - Parse robustly: strip code fences, extract first JSON object, validate with Pydantic. Validate tree integrity: unique ids, one root, all parents exist, no cycles, depth/node caps (trim excess deepest nodes instead of failing). On invalid output retry ONCE with a repair instruction; if still invalid return a clean 502-style error with a friendly message (never a stack trace).
   - Map LLM errors the same way existing artifacts do (429/503).
   - `source_id` must be validated against the notebook's real sources; drop unknown ones.
3. Response shape: `{status, content: {title, nodes}, stale, generated_at}` consistent with other artifacts.
4. Tests (pytest): valid JSON, fenced JSON, invalid then repaired, cycle/duplicate/orphan handling, caps trimming, unknown source_id dropped, wrong owner -> 404, quota enforced, stale flag after toggling a source. Mock the LLM; no network in tests.

## Frontend (repogpt-ui)
1. Install `@xyflow/react` (React Flow) + `dagre` (or `@dagrejs/dagre`) for layout. Pin exact versions in package.json. (If you judge markmap clearly simpler for a horizontal tree, you may use it, but justify in the report.)
2. New component `components/notebooks/MindMap.js`:
   - Left-to-right tree layout (root left, branches right), auto-layout via dagre.
   - Nodes styled with the existing design tokens (dark glass look, root larger, depth-based accent shades). No named `max-w-sm/md/lg/xl`; use arbitrary values.
   - Collapse/expand a node's subtree by clicking its chevron; default expanded to depth 2.
   - Zoom, pan, fit-view button, MiniMap optional, Expand all / Collapse all buttons.
   - Hover/click a node shows its `summary` in a small tooltip or side card; if `source_id` present, show the source name chip and clicking it selects that source in the Sources pane (reuse existing selection handler if one exists; otherwise just show the chip).
   - "Open full screen" modal for a bigger canvas.
   - Download as PNG (use `html-to-image` only if light; otherwise skip and note it).
3. Studio "Mind map" card: states = empty (Generate button), loading (skeleton + "Generating mind map..."), ready (preview + Open + Regenerate), stale ("Sources changed. Regenerate"), error (friendly message + retry), quota-exceeded message. Respect the existing pattern used by the Overview/Briefing cards.
4. React Flow must only render client-side (`dynamic` import with ssr:false or equivalent). No `window` access during render. Use `Link` for internal nav.
5. Add `lib/api.js` helpers and vitest tests: layout/collapse helper functions (pure functions, tested), API helper, card states.

## Verification
- Backend: `pytest` (all pass; rerun once if the known flaky Windows SQLite parallel-ingest test fails), coverage not below 90%.
- Frontend: `npm run lint` (no new warnings), `npm test`, `npm run build` clean.
- Live check WITHOUT starting a server in the foreground: write a standalone Python script (timeout 90s) that imports the service, uses a real notebook with a ready document in the dev DB if available, calls the mind map generator directly, and prints node count, depth and validation result (no secrets). If no ready source exists, say so in the report and skip.
- Do not run a UI browser session; just ensure build passes.

## Report
Write `docs/reports/Day7_Report.md`: what was built, files changed, env vars (names only), test counts, the live-check result, library choice reason, known limitations, and a manual test checklist for the user:
1. Open a notebook with a document, click Generate on Mind map.
2. Map appears with root + branches; collapse/expand works; zoom/fit works.
3. Click a node, see its summary.
4. Toggle a source off, card shows "Sources changed", Regenerate works.
5. Full screen opens and closes.
6. Reload the page, the cached map loads without regenerating.

Copy this prompt into `docs/prompts/Antigravity_Prompt_Day7_MindMap.md`. Commit with clear messages, push `feat/mindmap`, and reply with the branch name, commit hash, and a 5-line summary. Do not merge.

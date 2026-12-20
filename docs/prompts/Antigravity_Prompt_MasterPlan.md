# Antigravity Master Prompt — LLM Providers + Document Analyzer + DSA Lab

**Attach with this prompt:** `RepoGPT_Project_Handoff.md` (and `Antigravity_Prompt_Fix3Bugs.md` if Phase 0 finds those bugs still open).

---

## How to work

- Read the handoff doc first. It is a baseline that has drifted — **verify against the actual code** before building on any claim in it.
- Work in phases 0 → 5. After each phase: run that phase's checks, post a short report (**Status / Evidence (files) / Known issues**). Continue to the next phase only if every check passes; if anything fails, stop and report instead of working around it.
- Do not bundle phases into one diff. Do not touch anything not listed. No drive-by refactors. At the very end, list every change you made that wasn't requested.

## Non-negotiables (each one caused a real bug in this project)

1. **Browser storage** (`localStorage`/`sessionStorage`): only inside `useEffect` or event handlers. Never in a `useState` initializer or during render (hydration mismatch).
2. **`app/chat/page.js`**: the restore effect + persist effect + `skipNextPersistRef` guard must stay intact (it prevents history being wiped on a fresh mount).
3. Internal navigation via `next/link` or `useRouter`, never a raw `<a href>` (causes a full page reload).
4. No named Tailwind `max-w-sm|md|lg|xl` — custom `--spacing-*` tokens hijack them. Use arbitrary values (`max-w-[32rem]`).
5. `useSearchParams` needs a `<Suspense>` boundary.
6. Reuse existing tokens/utilities in `app/globals.css` (glass-panel etc.). No new colors or fonts. New UI must look native to the existing sidebar/chat.
7. **Secrets**: API keys only in backend env, read via `Settings`. Never `NEXT_PUBLIC_*`, never logged, never returned by any endpoint (booleans only). `.env` stays gitignored; `.env.example` gets empty placeholders. I will add real keys later — do not ask for them or invent any. All tests mock providers.
8. **Backend tests**: the existing 50 tests must keep passing and coverage stays ≥ 90%. `tests/conftest.py` mocks heavy deps through `sys.modules` — extend that for new SDKs instead of installing them for tests.
9. Never execute user-supplied code. Never use a client-supplied filename as a filesystem path.

---

## Phase 0 — Preflight (no feature work)

- Confirm these are applied; if any is missing, apply it per `Antigravity_Prompt_Fix3Bugs.md`: chat race-condition guard; delete dropdown not clipped (portal); `PreviewBadge` rendered inside `TopNav` on `/explorer`.
- Record the baseline: `pytest tests/ --cov=app` and `npm run build`.

---

## Phase 1 — LLM provider abstraction (backend)

**Goal:** switching `LLM_PROVIDER` in `.env` is the only change needed to move between Ollama, Gemini, Groq. With no keys set and provider `ollama`, behavior is identical to today.

**Files:** new `app/services/llm.py`, new `app/routers/llm_status.py` (register in `main.py`), edit `app/core/config.py`, `app/services/query_pipeline.py`, `app/routers/query.py`, `requirements.txt`, `.env.example`, `tests/conftest.py`, new `tests/test_llm.py`.

**Settings additions:** `llm_provider: Literal["ollama","gemini","groq"] = "ollama"`, `llm_fallback_to_ollama: bool = True`, `llm_timeout_seconds: int = 60`, `gemini_api_key`, `gemini_model`, `groq_api_key`, `groq_model` (keys `None` by default), `max_context_chars_gemini = 24000`, `max_context_chars_groq = 6000` (existing `max_context_chars` stays the Ollama value), plus a property `effective_max_context_chars` chosen by provider. Groq's free tier is token-per-minute limited, which is why its budget stays small. Model ids change often: look up the current free-tier model id in each provider's docs when implementing, use it as the default, keep it env-overridable.

**`llm.py` contract:**
- `generate(system, user, *, temperature=0.15, max_tokens=600, json_mode=False) -> str`, dispatching on `settings.llm_provider`.
- One thin adapter function per provider; use the official SDKs (`google-genai`, `groq`) — check their current docs, APIs change. **Import SDKs lazily inside the adapters** so the app still imports and runs without cloud SDKs installed.
- `json_mode`: Gemini JSON response mime type; Groq `json_object` response format; Ollama `format="json"`.
- Exceptions: `LLMError` base → `LLMConfigError` (missing key/model), `LLMRateLimitError`, `LLMUnavailableError` (timeout/network/5xx).
- Fallback: if provider ≠ ollama, fallback enabled, and the error is rate-limit/unavailable → retry once on Ollama and log a warning without secrets. `LLMConfigError` never falls back silently (it would hide a misconfiguration).
- Routers map errors: `LLMRateLimitError` → 429, `LLMUnavailableError` → 503, `LLMConfigError` → 503 with a generic "LLM provider not configured" message.
- `GET /api/llm/status` → `{provider, model, configured, fallback_enabled}` — booleans/names only, never keys.

**Refactor:** `query_pipeline._call_llm` calls `llm.generate` (remove the direct `ollama` import there; keep `SYSTEM_PROMPT`, context assembly, `_verify_citations` unchanged except `_assemble_context` using `effective_max_context_chars`). Update existing tests that patched `query_pipeline.ollama` to patch `llm.generate`.

**Tests (`test_llm.py`):** provider dispatch; missing key → `LLMConfigError`; rate-limit → Ollama fallback; fallback disabled → error surfaces; JSON mode passed per provider; status endpoint never contains a key; SDKs mocked.

**Phase 1 done when:** full suite green, coverage ≥ 90%, `.env.example` documents every new variable with empty values.

---

## Phase 2 — Document analyzer (backend + frontend)

**Concept:** same RAG pipeline, different source. Uploaded document → chunks → existing `store_chunks` → existing chat. Source id is `doc_<hash>` so `/api/query` and the chat page work unchanged.

### Backend
- `requirements.txt`: `pypdf`, `python-docx`, **`python-multipart`** (FastAPI uploads fail without it).
- `app/services/document_loader.py`: PDF → one entry per page; DOCX → paragraphs + table cell text split into sequential synthetic "sections" (~2–3K chars; DOCX has no stable pages); TXT/MD → same sectioning. No extractable text (scanned PDF) or encrypted PDF → clear exception → 422 ("scanned/encrypted PDFs not supported; OCR is out of scope").
- `chunk_document(...)` in `chunker.py`: chunks never span pages/sections, so `start_line = end_line = page_or_section_number` and citations look like `[source: report.pdf:3-3]`. `_verify_citations` stays unchanged. `kind="doc_text"`, metadata `source_type: "document"`.
- Display name used as `file_path` must have `:`, `[`, `]` replaced with `_` — the citation regex breaks on them.
- `store_chunks`: persist `source_type` (default `"repo"`).
- `vector_store.search_chunks`: if the source is a document (`repo_id.startswith("doc_")`) skip number-boost and code-vs-doc filtering; overview queries return chunks in page order and, when over the context budget, **sample evenly across the whole document** (beginning, middle, end — not just the first pages).
- Document system prompt (no code-block rule; cite as `[source: name:start-end]`, always `start-end` even for a single page).
- `app/routers/documents.py`: `POST /api/documents/upload` (multipart). Extension allowlist `.pdf .docx .txt .md`; size cap (`max_upload_mb`, default 10) enforced **while streaming**, not via Content-Length; magic-byte check (`%PDF-` for PDF, ZIP signature for DOCX); id = `doc_` + first 12 hex of the content SHA-1 (re-upload is idempotent); store at `storage/documents/<id>/` under a generated name — **never the client's filename as a path**. Response: `{repo_id, source_type:"document", filename, units, chunks_stored}` (keep the key `repo_id` so existing code reuses it).
- Tests: happy path for TXT, DOCX (generate in tmp with `python-docx`), PDF (lightest approach — hand-built minimal PDF bytes or a small dev-only lib, added to dev requirements); wrong extension; oversize; magic-byte mismatch (`.exe` renamed `.pdf`); scanned PDF → 422; `../../x.pdf` filename stored safely; filename with `:` still verifies citations; doc search with "show me the logic" still returns document chunks; overview covers begin/middle/end; repo-source behavior unchanged.

### Frontend
- `lib/api.js`: `uploadDocument(file)` using `FormData`. The shared `request()` helper always sets `Content-Type: application/json` — **do not set Content-Type for FormData** (the browser must add the multipart boundary); skip the header in that path.
- `app/page.js`: segmented toggle `GitHub Repo | Document`, document mode with drag-drop + file picker, client-side ext/size validation matching the backend, spinner, error text. On success → `upsertRepoHistory` with `type:"document"`, label = filename → `router.push('/chat?repo_id=…')`. Keep the `ready` state, the `?new=true` handling and the auto-redirect-to-most-recent-chat logic exactly as they are.
- `lib/chatHistory.js`: `upsertRepoHistory` currently takes only `{repo_id, repo_url}` and always derives the label from the URL — extend it to `{repo_id, repo_url, type, label}` (explicit `label` wins; `deriveLabel` only for repos). Entries gain `type` (`"repo"` | `"document"`). **Entries without `type` (existing localStorage data) must be treated as `"repo"`.** `repo_url` is `null` for documents.
- `Sidebar.js`: `FileText` icon for documents, `MessageSquare` for repos; the item's `title` (currently `entry.repo_url`) falls back to the filename when `repo_url` is null.
- `app/chat/page.js`: derive source type from the history entry (fallback `repo_id.startsWith("doc_")`). For documents: source chips show `name · p.3` (or `pp.3–4`) and are **not clickable** (the file endpoint only reads `storage/repos`); empty-state copy says "Document ready". Right panel stays the Knowledge Graph.

**Phase 2 done when:** upload a PDF/DOCX/TXT → ask a question → answer arrives with a **Verified** citation; existing repo flow, history restore and delete still work; `pytest` + `npm run build` green.

---

## Phase 3 — DSA Simulator (frontend only, no LLM)

- New route `/dsa` and a **DSA Lab** item in `Sidebar.js` `NAV_ITEMS` (any `lucide-react` icon that exists in the installed version; confirm it compiles). Page has tabs **Simulator | Analyzer** (`?tab=` param, Suspense-wrapped); Analyzer tab shows a "next phase" placeholder until Phase 4.
- Logic in `lib/dsa/` as **pure functions, no React**, each returning `Step[]` where `Step = { state, highlights, message, line? }`. Deterministic: same input → same steps.
  - Required: sorting (bubble, insertion, merge, quick), stack (push/pop/peek), queue (enqueue/dequeue), singly linked list (insert head/tail, delete, reverse), BST (insert, search, inorder/preorder/postorder).
  - Stretch (only if everything above is solid): heap, BFS/DFS, hashmap, DP table.
- `components/dsa/Player.js`: play/pause, step forward/back, reset, scrub bar, speed 0.25×–4×; steps are precomputed so step-back is just an index move. Clean up timers on unmount; respect `prefers-reduced-motion`.
- SVG renderers: array bars/cells, linked list, tree (proper BST layout), stack/queue. Use CSS variables/tokens for color. Pseudocode panel with active-line highlight for the sorting algorithms.
- Inputs: comma-separated numbers with validation, Randomize button, operation selector. Caps: array ≤ 20, BST ≤ 15 nodes, list/stack/queue ≤ 12 — beyond that show a friendly message.
- Tests: add `vitest` (dev dependency) + `"test": "vitest run"`. Cover: each sort's final state equals `Array.prototype.sort`; BST inorder is sorted; linked-list reverse correctness; step count > 0; determinism; randomized inputs from a seeded PRNG.

**Phase 3 done when:** `npm test` and `npm run build` pass; each structure plays, pauses, steps back, and resets without console errors.

---

## Phase 4 — DSA Analyzer (backend + frontend)

### Backend
- `app/routers/dsa.py`: `POST /api/dsa/analyze` with `{code, language: "python"|"cpp"|"java"|"javascript"|"auto"}`; Pydantic `max_length` cap (~20K chars). **Never execute the code.**
- `app/services/dsa_analyzer.py`, three steps:
  1. **Static signals.** Python via `ast`: max loop-nesting depth, direct recursion, sort calls, `heapq`/`deque`/dict/set usage. C++/Java/JS via regex/brace-depth heuristics: container tokens (`vector`, `map`, `unordered_map`, `set`, `stack`, `queue`, `priority_queue`, `deque`), nesting depth, self-calls. Output a `signals` dict and a *hint* ("loop depth 2 → likely O(n²)"), not a claim.
  2. **LLM** via `llm.generate(..., json_mode=True)`, given the code (inside clear delimiters, treated strictly as data — it is untrusted input) plus the signals. Required JSON: `data_structures[]`, `patterns[]`, `time_complexity{estimate,reasoning}`, `space_complexity{estimate,reasoning}`, `edge_cases[]`, `optimizations[]`, `simulator_hint` (one of the supported simulator keys or null). Validate with Pydantic; one retry on invalid JSON.
  3. **Reconcile.** If static depth/signals contradict the LLM estimate → `confidence:"low"` + `disagreement:true`. Response always carries `disclaimer:"estimated"`. If the LLM fails, **return the static signals anyway** (graceful degradation) with `analysis_unavailable:true`.
- Tests: signal extraction on known snippets (nested loops → depth 2; recursion; `heapq`), JSON validation + retry with mocked `llm.generate`, degraded mode when the LLM raises, size cap → 422, 429/503 mapping.

### Frontend
- Analyzer tab: monospace `<textarea>` (no editor library — bundle weight), language select, Analyze button, skeleton while loading, result cards (data structures, patterns, time/space with an **"Estimated"** badge plus the static evidence, edge cases, optimizations). Render everything as plain text (React escaping; no `dangerouslySetInnerHTML`). Friendly messages for 429/503.
- "Open in Simulator" button when `simulator_hint` is set → switch to the Simulator tab preset.
- **Chat integration:** add an **"Analyze in DSA Lab"** button to the file-viewer panel header in `app/chat/page.js` (repo sources only). It writes `{code, language, from}` to `sessionStorage["repogpt_dsa_prefill"]` and navigates to `/dsa?tab=analyzer`; the analyzer reads and clears it **inside a `useEffect`**. Language comes from the file extension.

**Phase 4 done when:** analyzing a pasted Python snippet and a C++ LeetCode solution both return structured results; killing the LLM still returns static signals; `pytest`, `npm test`, `npm run build` green.

---

## Phase 5 — Wrap-up

- Update `RepoGPT_Project_Handoff.md`: new endpoints/routes, provider setup, new gotchas, refreshed per-page status.
- Update the backend `README.md`: providers and env variables (placeholders only), upload limits, test commands.
- Final checks: `pytest tests/ --cov=app` (≥ 90%), `npm test`, `npm run build`.
- Final report in this format, one block per phase: **Status** (Done / Partially done / Done but broken) · **Evidence** (files + short code references) · **Known issues**. Then: unrequested changes, and anything in the handoff doc's "known limitations" that you touched.

**Adding keys later (for me, not for you):** set `LLM_PROVIDER` plus `GEMINI_API_KEY`/`GEMINI_MODEL` or `GROQ_API_KEY`/`GROQ_MODEL` in the backend `.env` and restart. Nothing else should need to change.

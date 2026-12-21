# Antigravity Prompt — Day 4: Notebook Workspace UI (Sources + Chat + Citation Viewer) and Legacy Removal

Attached: `docs/ARCHITECTURE.md`, `RepoGPT_Project_Handoff.md`. Read both, then read the current `repogpt-ui/` code and the live v1 API (`repogpt-backend/app/api/v1/*`, schemas in `schemas.py`). Role: senior Next.js engineer. Start from `main` (Days 1–3 merged); branch `feat/notebook-workspace-ui`. The backend API is done; frontend work first, backend legacy cleanup last (separate commit, §6).

## Security rules
No secrets in frontend/logs. Only `NEXT_PUBLIC_*` publishable values. Never log tokens. Rendering of LLM/file content must be XSS-safe (no `dangerouslySetInnerHTML` with unsanitized text).

## 1. Sources pane (`NotebookWorkspace`)
- **Add source** control: (a) GitHub URL input with client-side validation (`https://github.com/<owner>/<repo>`; show inline error) → `POST .../sources/repo`; (b) document upload (drag-and-drop + file picker; `.pdf/.docx/.txt/.md`; client-side size check against 10 MB; send `FormData`, no JSON Content-Type) → `POST .../sources/document`. Disable while an upload is in flight; show friendly messages for 409 (limit/duplicate), 429 (one ingest at a time), 413/422 (file problems), 503.
- **Source list items:** icon by type (repo/document), title, status chip (`pending/processing/ready/failed`), progress bar for processing, stats (files/chunks or pages), enabled toggle (`PATCH`, disabled unless `ready`), delete with inline confirm, and for `failed`: error text + "Remove & retry" action. Show a hint "Indexing a large repo can take a few minutes" while processing.
- **Polling:** poll `GET /api/v1/sources/{sid}/status` every 2s for sources in `pending/processing` (back off to 5s after 60s), stop on ready/failed, stop on unmount/tab hidden, never create duplicate intervals; refresh the sources list when a source becomes ready. Put this in a reusable hook (`useSourcePolling`) with unit tests.

## 2. Chat pane
- Real chat: load history (`GET .../messages`), send via `POST .../chat {question, history}` (history = last ~6 turns). Optimistic user bubble, animated "thinking" state, auto-scroll, Enter to send / Shift+Enter newline, disabled while pending, input disabled with a clear message when there are no enabled ready sources (409 state: "Add and enable a source first").
- Render answers with the existing `MessageContent` (code blocks + copy). Show the **verification badge** from `verification`, and **citation chips** from `citations` (`file_path:start-end` for repos, "p.N" for documents, with source title when several sources exist).
- Error mapping inside the chat (not alerts): 429 daily limit ("Daily limit reached, try again tomorrow"), 503 LLM unavailable/misconfigured, network error with Retry.
- Empty state with 3–4 generic suggested prompts (static: "Give me an overview", "Where is authentication handled?", "Summarize the main document"); they fill the input.

## 3. Citation viewer
Clicking a citation opens a right-side drawer (full-screen sheet on mobile) that fetches `GET /api/v1/sources/{sid}/file?path=` and shows the file with line numbers, **highlighting and scrolling to the cited range**; for document citations show that page/section text. Loading/error/empty states, Esc/overlay click closes, focus trap + restore focus, large files render without freezing (cap displayed lines or window the list), syntax highlighting only if already available in the project (no new heavy dependency).

## 4. Navigation & legacy frontend removal
- Sidebar: replace the localStorage "Previous Chats" list with **Notebooks from the API** (recent first, link to `/app/notebooks/[id]`, "New notebook" button → `/app` create modal). Keep the portal-based kebab pattern if useful, user menu, and styling.
- **Delete** the legacy frontend: `/legacy`, `/chat`, `/processing`, and the static mocks `/explorer`, `/architecture`, `/pr-review` (+ components only they use, e.g. `PreviewBadge`, unused background components), `lib/chatHistory.js`, legacy API helpers (`ingestRepo`, `queryRepo`, etc.) and any localStorage chat code. Remove the "Legacy repo chat" footer link and fix every dead link (marketing page, sidebar, TopNav). Update `proxy.js` protected-route list. Keep `/`, `/login`, `/auth/callback`, `/app`, `/app/notebooks/[id]`. Don't touch the intro page design beyond fixing links/copy that mention removed features.
- Update the intro-page copy where it still describes "repo only" if it contradicts the notebook product (short, accurate; no fake stats claims added).

## 5. Quality
- Fix the 12 existing ESLint findings (react-hooks + unescaped entities) so `npm run lint` is **clean**.
- Responsive at 375/768/1440; 3 panes become tabs below 1024px; min font 14px; focus-visible rings; AA contrast; `aria-live` for chat status.
- Vitest: `useSourcePolling` (start/stop/backoff/cleanup), add-source validation, chat send/optimistic/error mapping (429/503/409), citation → viewer opens with correct range, status chip rendering. `npm run build`, `npm test`, `npm run lint` all pass.
- Hard rules: no named `max-w-sm/md/lg/xl`; storage/`window` only in effects; `Link` for nav; Suspense around `useSearchParams`; no hydration warnings; no new heavy deps; never `npm audit fix --force`.

## 6. Backend legacy cleanup (separate final commit, only after §1–5 pass)
Remove legacy routers/services now unused: `/api/ingest`, `/api/query`, `/api/documents` (legacy), `/api/repo` routes, the Chroma-based `vector_store.py`, legacy `answer_question`, `file_reader.py`, `chromadb` dependency and Chroma settings, legacy tests, and the `LEGACY_ROUTES_ENABLED` flag. **Before deleting `vector_store.py`, move the helpers `retrieval.py` imports from it (`_wants_code`, `_wants_overview`, number-boost/penalty constants, etc.) into `retrieval.py` (or a small `rerank.py`) so nothing breaks.** Keep `llm.py`, `chunker`, `ast_parser`, `file_filter`, `document_loader`, `embeddings`, `repo_clone.shallow_clone_to_path`, v1 API, auth, db. Update `requirements.txt`, `.env.example`, README/Handoff/ARCHITECTURE "as-is" section. Backend `pytest` must stay green with coverage ≥ 90%.

## 7. Verify & report
Run both test suites and the build. Start backend + frontend and confirm routes: `/`, `/login`, `/app`, `/app/notebooks/[id]` work and removed routes 404. You can't do GitHub OAuth; list exact steps for me to test: add a small public repo + a PDF, watch status → ready, toggle a source, ask 3 questions, click a citation, delete a source, sign out/in.
Write `docs/reports/Day4_Report.md`: summary READY/NOT READY · files created/changed/deleted · routes map after · tests/build/lint results · backend cleanup summary · "USER must do" list · risks. Commit in logical commits (frontend features / legacy frontend removal / lint fixes / backend cleanup), push `feat/notebook-workspace-ui` (normal push, never force, don't merge).

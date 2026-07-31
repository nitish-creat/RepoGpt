# RepoGPT — Project Handoff / Progress Document

> Purpose: full context for picking up development on this project. Read this
> before making changes — it covers what exists, what's tested, what's
> intentionally left out, and known constraints.

---

## 1. What RepoGPT Is

RepoGPT is a RAG (Retrieval Augmented Generation) tool that lets a developer
"chat" with a GitHub repository. User pastes a repo URL → backend clones it,
parses it, embeds it, stores it → user asks questions in a chat UI → backend
retrieves relevant code chunks and answers using a local LLM, with citations.

Two separate folders, currently pushed to GitHub as **one monorepo**:

```
RepoGPT/
├── repogpt-ui/        (frontend — Next.js)
└── repogpt-backend/   (backend — FastAPI)
```

---

## 2. Tech Stack

**Backend:** FastAPI, ChromaDB (vector store), sentence-transformers
(`all-mpnet-base-v2`, local/free embeddings), Ollama (`llama3.1:8b`, local/free
LLM), GitPython, Python's built-in `ast` module.

**Frontend:** Next.js 16 (App Router), Tailwind CSS v4, lucide-react (icons),
Three.js (background animations, vanilla — not react-three-fiber).

Both run **entirely locally** — no paid APIs, no cloud hosting. This is a
portfolio project; local demo + GitHub repo is the deployment strategy (not
live hosting), because Ollama needs GPU/RAM that free hosting tiers don't
provide.

---

## 3. Backend — Status: All 11 RAG phases implemented and tested

| Phase | File | What it does |
|---|---|---|
| 1 | `app/services/repo_clone.py` | Clones a GitHub repo locally (idempotent — won't re-clone if already present) |
| 2 | `app/services/file_filter.py` | Filters out `.git`, `node_modules`, binaries, lock files — keeps only real source files |
| 3 | `app/services/ast_parser.py` | Parses **Python** files into function/class blocks using the `ast` module. Non-Python files are NOT structurally parsed (known limitation — see §6) |
| 4 | `app/services/chunker.py` | Turns AST blocks (or raw text for non-Python files) into embedding-ready chunks. Distinguishes `is_doc` (README/YAML/JSON) from real code, even for non-Python source files that fall back to raw-text chunking |
| 5 | `app/services/embeddings.py` | Wraps sentence-transformers, single shared model instance (`lru_cache`), used identically for both ingestion and queries |
| 6-8 | `app/services/vector_store.py` | ChromaDB storage (one **isolated collection per repo**, named `repo_{repo_id}`), similarity search with re-ranking: doc-vs-code filtering when the query wants code, plus a deterministic boost when the query contains a number matching a file path (e.g. "question 1475" in a LeetCode-solutions repo) |
| 9-11 | `app/services/query_pipeline.py` | Assembles context (capped at `settings.max_context_chars` to keep responses fast), calls Ollama with a strict system prompt forcing citations, verifies every `[source: file:line-line]` citation against what was actually retrieved (anti-hallucination check) |

**API routes:**
- `POST /api/ingest/repo` — `{repo_url}` → runs phases 1-6, returns `repo_id`
- `POST /api/query` — `{repo_id, question, top_k}` → runs phases 7-11, returns `{answer, sources, verification}`
- `GET /health` — health check

**Config:** `app/core/config.py` — every setting (ignore lists, model names,
paths, `max_context_chars`) lives here, nothing hardcoded elsewhere.

### Known backend limitations (intentional, not bugs)
- AST parsing is Python-only. C++/JS/Java/etc. get simple paragraph-based
  chunking, not real function/class-level chunking. (Would need something
  like `tree-sitter` to fix properly — not done yet.)
- No auth, no rate limiting, no multi-user support — single-user local tool.
- No endpoints yet for anything beyond ingest + query (see §5 for frontend
  pages that are still mock/static because of this).

---

## 4. Frontend — Page-by-page status

| Route | Status |
|---|---|
| `/` (landing) | ✅ Live — smart-redirects returning users to their last chat (via `localStorage`); shows the repo-URL entry screen for new users or when `?new=true` is set. Validates GitHub URL, calls ingest, navigates to `/processing` |
| `/processing` | ✅ Live — calls `POST /api/ingest/repo`, shows progress, redirects to `/chat?repo_id=...` on success |
| `/chat` | ✅ Live — calls `POST /api/query`, renders real answers with parsed code blocks (own component, `components/MessageContent.js`) + copy buttons, shows sources + verification badge |
| `/explorer` | ❌ Static/mock data — no backend endpoint exists for file browsing |
| `/architecture` | ❌ Static/mock data — no backend endpoint exists for architecture detection |
| `/pr-review` | ❌ Static/mock data — no backend endpoint exists for PR review |

Explicit decision made earlier in the project: leave `/explorer`, `/architecture`,
`/pr-review` as-is for now (not deleted, not wired up) — they're not part of
the current focus.

### Key frontend files
- `components/Sidebar.js` — left nav (Explorer, Search→/chat, Source
   Control→/pr-review, Extensions→/architecture, Settings). The **"+ New
   Branch" button navigates to `/?new=true`** so the user always reaches
   the repo-URL entry screen (bypassing the smart redirect). Below it, a
   **"Previous Chats" section** lists repos the user has previously chatted
   with, most-recent-first; clicking an entry navigates to
   `/chat?repo_id=...` and restores that repo's conversation.
- `components/TopNav.js` — top bar used on explorer/architecture/pr-review.
- `components/MessageContent.js` — parses AI response text for ` ```lang ... ``` `
  code fences and renders them as styled code blocks with a working Copy
  button. Plain prose renders normally; inline `` `code` `` spans get inline styling.
- `lib/api.js` — the only place that calls the backend (`ingestRepo`,
  `queryRepo`). Base URL from `NEXT_PUBLIC_API_URL` env var.
- `lib/chatHistory.js` — centralised helpers for all `localStorage`
  read/write operations related to chat history. Encapsulates the storage
  layout so other files never construct storage keys manually. **All
  functions here must only be called inside a `useEffect`** (hydration-safe
  pattern, see §5 point 3).
- `app/globals.css` — design tokens (`@theme` block: colors, custom spacing
  scale like `p-md`, `gap-lg`, fonts, glass-panel/card utility classes).

### Chat history persistence (current implementation)
Chat history is stored in **`localStorage`** so it survives closing the
browser, and uses **per-repo keys** so multiple repos' conversations
coexist:

- `localStorage["repogpt_repo_history"]` — JSON array of
  `{ repo_id, repo_url, label, last_active_at }`, sorted most-recent-first.
  Written by `app/processing/page.js` on successful ingest (via
  `upsertRepoHistory`) and bumped by `app/chat/page.js` on every visit
  (via `touchRepoHistory`).
- `localStorage["repogpt_chat_messages_<repo_id>"]` — JSON array of
  message objects for that specific repo. Read/written by
  `app/chat/page.js` via `getRepoMessages` / `setRepoMessages`.
- `sessionStorage["repogpt_last_repo_id"]` — still used as a lightweight
  fallback so that navigating to `/chat` without a `?repo_id=` query
  param (e.g. clicking "Search" in the sidebar) can redirect to the most
  recently active repo. This is the **only remaining `sessionStorage`
  usage**; everything else is `localStorage`.

---

## 5. Bugs fixed so far (for context — don't reintroduce these)

1. **Tailwind `max-w-lg`/`max-w-sm` collision** — custom `--spacing-lg`/`--spacing-sm`
   tokens in `globals.css` silently hijacked Tailwind's `max-w-*` utilities
   (Tailwind v4 resolves `max-w-{name}` via the spacing namespace if a
   matching key exists there, instead of `--container-*`). Fixed by using
   arbitrary values (`max-w-[32rem]`) instead of the named classes in the
   two places this was used. **Don't reintroduce `max-w-sm/md/lg/xl` as
   named Tailwind classes** — always use arbitrary `max-w-[...]` values, or
   rename the custom spacing tokens to avoid the collision.
2. **Full page reload instead of client navigation** — the "Chat" toggle
   inside `/architecture` used a raw `<a href="/chat">` instead of Next.js's
   `Link`. Always use `Link` from `next/link` for internal navigation.
3. **Hydration mismatch** — chat page used to read `sessionStorage` inside a
   `useState(() => {...})` initializer, which runs during SSR too (where
   `sessionStorage` doesn't exist), causing server/client render mismatch.
   Fixed by always initializing state as `[]` and restoring from storage
   inside a `useEffect` (client-only, post-hydration). **Any new
   localStorage/sessionStorage reads must follow this same pattern** — never
   read browser storage in a `useState` initializer or during render.
4. **RAG retrieval favoring README over actual code** — fixed with the
   `is_doc` metadata distinction (§3, phase 4) and code-intent query
   filtering (§3, phases 6-8).
5. **Slow / low-quality answers** — fixed by capping context size
   (`max_context_chars`), capping LLM response length (`num_predict`), and
   upgrading the embedding model.

---

## 6. Local dev setup (for reference)

Two terminals required:
```powershell
# Terminal 1 — backend
cd repogpt-backend
venv\Scripts\activate
uvicorn app.main:app --reload --port 8000

# Terminal 2 — frontend
cd repogpt-ui
npm run dev
```
Ollama must be running locally (`llama3.1:8b` pulled) for `/chat` to work.
Backend requires a GPU-capable machine for reasonable response times (tested
on RTX 2050, 16GB RAM — works well).

---

## 7. Recently completed — "New Branch" button + "Previous Chats" sidebar

✅ **Done.** Both features implemented and verified with a clean
`npm run build` (zero errors).

### A. "New Branch" button → navigates to `/`
`components/Sidebar.js` — the button now calls `router.push("/")`,
taking the user back to the landing page to paste a new repo URL.

### B. "Previous Chats" section in the left sidebar
`components/Sidebar.js` — a new section between the CTA and main nav,
rendered from `localStorage["repogpt_repo_history"]` (read inside a
`useEffect`, hydration-safe). Each entry is a `<Link>` to
`/chat?repo_id=...`. Labels are derived from the GitHub URL
(`owner/repo`). Visual style matches the existing sidebar exactly
(same spacing classes, hover states, font sizes, glass-panel).

### Files changed
| File | Change |
|---|---|
| `lib/chatHistory.js` | **[NEW]** — centralised `localStorage` helpers (`getRepoHistory`, `upsertRepoHistory`, `touchRepoHistory`, `getRepoMessages`, `setRepoMessages`, `clearRepoMessages`) |
| `components/Sidebar.js` | Wired "New Branch" to `/`, added "Previous Chats" list |
| `app/chat/page.js` | Switched from single-key `sessionStorage` to per-repo `localStorage` keys via `chatHistory.js`; calls `touchRepoHistory` on load |
| `app/processing/page.js` | Calls `upsertRepoHistory` after successful ingest |

---

## 8. Recently completed — Smart redirect on `/` for returning users

✅ **Done.** Verified with a clean `npm run build` (zero errors).

### Behaviour
- **Returning user** (has entries in `localStorage["repogpt_repo_history"]`):
  visiting `/` auto-redirects to `/chat?repo_id=<most recent repo>`
  via `router.replace()` — they land straight in their last conversation.
- **New user** (no history, or `localStorage` cleared): sees the existing
  "Talk to your codebase" landing page — no redirect, no change to UI.
- **"New Branch" button**: navigates to `/?new=true`, which forces the
  landing page to display regardless of existing history.

### Implementation details
- `app/page.js` — added a `useEffect` (hydration-safe) that reads
  `getRepoHistory()` on mount. If history exists and `?new=true` is
  absent, calls `router.replace("/chat?repo_id=...")`. A `ready` state
  flag prevents a flash of the landing page while the check runs. The
  inner component is wrapped in `<Suspense>` because `useSearchParams`
  requires it in Next.js App Router.
- `components/Sidebar.js` — "New Branch" `onClick` changed from
  `router.push("/")` to `router.push("/?new=true")`.

### Files changed
| File | Change |
|---|---|
| `app/page.js` | Added smart-redirect logic with `useEffect` + `useSearchParams`, `Suspense` wrapper |
| `components/Sidebar.js` | "New Branch" now navigates to `/?new=true` |

---

## 9. Recently completed — Delete chat from sidebar

✅ **Done.** Verified with a clean `npm run build` (zero errors).

### Behaviour
- Each item in the **Previous Chats** list shows a **⋮ (kebab) icon** on
  hover (hidden by default so the list stays clean).
- Clicking the kebab opens a small dropdown with a **Delete** option
  (red/error-colored, `Trash2` icon).
- First click on Delete changes the label to **"Confirm delete?"** (inline
  two-click confirmation — no jarring `window.confirm()`). The confirm
  state auto-resets after 3 seconds if the user doesn't follow through.
- Second click deletes the entry from `localStorage["repogpt_repo_history"]`
  and removes `localStorage["repogpt_chat_messages_<repo_id>"]`.
- Clicking outside the dropdown closes it without deleting.
- **If the deleted chat is the one currently open**, the user is redirected
  to the next most recent chat, or to `/?new=true` if no chats remain.
- This is **frontend-only** — the backend's ChromaDB collection for the
  repo is intentionally kept intact so re-adding the same repo later
  doesn't require re-ingesting.

### Implementation details
- `lib/chatHistory.js` — added `deleteRepoHistory(repo_id)` helper that
  removes the entry from the history array, clears the per-repo messages
  key, and returns the updated array.
- `components/Sidebar.js` — added `currentRepoId` prop, kebab menu with
  `MoreVertical` icon (hover-reveal via Tailwind `group/group-hover`),
  dropdown with click-outside detection (`useRef` + `mousedown` listener),
  two-click delete with auto-reset timer.
- `app/chat/page.js` — passes `currentRepoId={repoId}` to `<Sidebar>`.

### Files changed
| File | Change |
|---|---|
| `lib/chatHistory.js` | Added `deleteRepoHistory()` |
| `components/Sidebar.js` | Added `currentRepoId` prop, kebab menu, dropdown, two-click delete, click-outside close |
| `app/chat/page.js` | Passes `currentRepoId={repoId}` to `<Sidebar>` |

---

## 10. NEXT TASK — candidates for what to build next

No specific task has been chosen yet. Candidates, roughly in priority order:

1. **Wire up `/explorer`** — build a backend endpoint that returns the
   filtered file tree for a given `repo_id`, then replace the mock data in
   the frontend.
2. **Wire up `/architecture`** — build a backend endpoint that detects
   frameworks/patterns (already partially described by chunker metadata),
   replace the static page.
3. **Streaming responses** — currently the LLM call is synchronous and
   blocking; switch to SSE or WebSocket streaming so the user sees tokens
   arrive incrementally.
4. **Tree-sitter AST parsing** — extend `ast_parser.py` to handle
   JavaScript/TypeScript/Java/C++ etc. via tree-sitter, replacing the
   current raw-text fallback for non-Python files.


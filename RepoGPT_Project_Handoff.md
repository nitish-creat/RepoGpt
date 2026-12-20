# RepoGPT — Project Handoff / Progress Document

> Purpose: full context for picking up development on this project. Read this
> before making changes — it covers what exists, what's tested, what's
> intentionally left out, and known constraints.

---

## 1. What RepoGPT Is

RepoGPT is an AI-powered code & document intelligence tool that lets a developer:
1. **Chat with a GitHub repository:** User pastes a repo URL → backend clones it, filters noise, parses via AST, embeds via sentence-transformers, and stores in ChromaDB → user asks questions in chat → retrieves code chunks and answers with verified citations.
2. **Chat with uploaded documents:** User uploads PDF, DOCX, TXT, or MD → backend parses pages/paragraphs, chunks, embeds, and serves citations formatted by page number (`filename · p.X`).

Two separate folders, pushed to GitHub as **one monorepo**:

```
RepoGPT/
├── repogpt-ui/        (frontend — Next.js 16 App Router)
└── repogpt-backend/   (backend — FastAPI)
```

---

## 2. Tech Stack

- **Backend:** FastAPI, ChromaDB (vector store), sentence-transformers (`all-mpnet-base-v2`, local embeddings), Ollama (`llama3.1:8b`, local default), Google Gemini API (`gemini-2.5-flash`), Groq API (`llama-3.3-70b-versatile`), GitPython, Python's built-in `ast` module, `pypdf`, `python-docx`, `python-multipart`.
- **Frontend:** Next.js 16 (App Router with Turbopack), Tailwind CSS v4, Lucide React (icons), Three.js (background shaders & particle animations), Vitest (test runner).

---

## 3. Backend Architecture & Pipeline

### Core Services

| Service | File | Purpose |
|---|---|---|
| Repository Clone | `app/services/repo_clone.py` | Idempotent cloning, safe directory deletion with Windows read-only attribute clearing, Git network stall timeouts (`http.lowSpeedLimit`, `http.lowSpeedTime`). |
| File Filtering | `app/services/file_filter.py` | Fast `os.walk` with in-place directory pruning (`.git`, `node_modules`, binaries, lockfiles). |
| AST Parser | `app/services/ast_parser.py` | Parses **Python** files into function/class blocks using `ast`. Catches `(OSError, UnicodeDecodeError, SyntaxError)` safely. |
| Document Loader | `app/services/document_loader.py` | Multi-format text extraction (PDF via `pypdf`, DOCX via `python-docx`, TXT, MD). Rejects encrypted and scanned (empty) PDFs with HTTP 422. |
| Chunker | `app/services/chunker.py` | Slices code/text into embedding chunks. Enforces hard size split on dense code without blank lines. `chunk_document()` partitions documents by page/section with `source_type="document"`. Appends manifest chunk. |
| Embeddings | `app/services/embeddings.py` | Lazy-loaded `SentenceTransformer` (`all-mpnet-base-v2`) singleton with LRU caching and batch embedding. |
| Vector Store | `app/services/vector_store.py` | ChromaDB collection per repo/doc (`repo_{id}`). Number-match boost (+0.5 similarity), doc-vs-code intent filtering, overview mode (evenly distributed sampling when over budget). |
| LLM Abstraction | `app/services/llm.py` | Provider abstraction dispatching on `settings.llm_provider` (`ollama`, `gemini`, `groq`). Lazy SDK imports (`google-genai`, `groq`), JSON mode, typed exceptions (`LLMConfigError`, `LLMRateLimitError`, `LLMUnavailableError`), and automatic Ollama fallback. |
| Query Pipeline | `app/services/query_pipeline.py` | Provider context budgeting (`settings.effective_max_context_chars`), hybrid repo/document prompting with multi-turn history, citation anti-hallucination verification. |
| File Reader | `app/services/file_reader.py` | Path-traversal protected raw file reader with 1MB size limit. Powers the chat source citation viewer. |

### API Endpoints

- `POST /api/ingest/repo` — `{repo_url}` → clones, parses, embeds, returns `{repo_id}`.
- `POST /api/documents/upload` — Multipart file upload (PDF, DOCX, TXT, MD) with 10MB streaming size cap, magic bytes `%PDF-` and `PK\x03\x04` validation, and SHA-1 deduplication.
- `POST /api/query` — `{repo_id, question, top_k}` → retrieves chunks, prompts LLM, verifies citations, returns `{answer, sources, verification}`.
- `GET /api/repo/{repo_id}/file?path=...` — Returns raw file contents for citation viewer.
- `DELETE /api/repo/{repo_id}` — Deletes ChromaDB vector collection and on-disk files.
- `GET /api/llm/status` — Returns active provider, boolean configuration flags, and fallback status (never returns secrets).
- `GET /health` — Health check endpoint.

---

## 4. Frontend — Route & Feature Status

| Route | Status | Notes |
|---|---|---|
| `/` (marketing intro) | ✅ Live | Stitch-matched marketing landing page (Project `11924420774774525971`). Sticky frosted-glass navbar, H1 gradient headline, animated interactive chat mockup with AST call-graph and copyable code snippet, infinite logo marquee with hover pause, 3 count-up stats (`14.2k+`, `3.8M+`, `98.7%`), 6 bento feature cards, 3-step workflow pipeline, customer testimonials, accessible FAQ accordion, and high-impact CTA banner. Does **not** auto-redirect. |
| `/app` (app ingest landing) | ✅ Live | Relocated from `/` with zero UI change. Segmented toggle (`GitHub Repo` \| `Document`). Drag-and-drop file upload with 10MB client check. Smart redirect to last chat via `localStorage`. `?new=true` bypasses redirect. Logo links to `/`. |
| `/processing` | ✅ Live | Ingestion progress tracker with Three.js particle background; handles repos and documents. Fallbacks and abort buttons route to `/app`. |
| `/chat` | ✅ Live | Multi-turn chat with parsed code blocks & copy buttons. Supports `repo` and `document` sources. Formats document citations as `filename · p.X`. Missing `repo_id` fallback routes to `/app`. |
| `/explorer` | 🚧 Preview | Static UI demo with `<PreviewBadge />`. |
| `/architecture` | 🚧 Preview | Static UI demo with `<PreviewBadge />`. |
| `/pr-review` | 🚧 Preview | Static UI demo with `<PreviewBadge />`. |

### Marketing Modular Components (`components/marketing/`)

All marketing landing components are modularized under `components/marketing/`:
- `Navbar.js`: Fixed glass bar (`#07070D/85`), logo + BETA badge, anchor links (`#features`, `#how-it-works`, `#faq`), "Sign in" (disabled "Coming soon"), "Get started" Link (`/app`), mobile drawer menu with Escape key support.
- `Hero.js`: Announcement pill, gradient H1, subtitle, two CTAs ("Start for free" → `/app`, "Watch demo" → `#chat-mockup`), 3 check guarantees.
- `ChatMockup.js`: Interactive mock UI showing query on `astral-sh/uv`, AST citation links, streaming code snippet with copy button, and right-column symbol explorer with highlighted lines.
- `LogoMarquee.js`: Infinite scrolling ticker with `LOGO_MARQUEE`, pause on hover, gradient fades.
- `StatsRow.js`: 3 metric cards with count-up animation when visible (`IntersectionObserver` + `requestAnimationFrame`).
- `Features.js`: 6 bento cards from `FEATURES` with badge, title, description, accent border glows, and hover micro-animations.
- `HowItWorks.js`: 3-step numbered timeline with visual preview cards (repo URL input, indexing progress, verified citation badge).
- `Testimonials.js`: 3 feedback cards with star ratings, quotes, user avatars with initials and gradients.
- `Faq.js`: Accessible accordion (`aria-expanded`, `aria-controls`, animated chevron).
- `FinalCta.js`: High-impact glow banner with "Start indexing for free" (`/app`).
- `Footer.js`: Multi-column links, GitHub link (`https://github.com/nitish-creat/RepoGPT`), back-to-top button, and dev-mode sample data badge.
- `GlassButton.js`: Reusable glossy button with hover shine animation and primary/secondary/ghost variants.
- `Reveal.js`: Scroll-reveal helper with `IntersectionObserver` honoring `prefers-reduced-motion`.
- `lib/marketingContent.js`: Single source of truth for all sample marketing copy, logos, stats, and testimonials with top developer disclaimer.

---

## 5. Non-Negotiables & Hard Lessons (Do Not Regress)

1. **Browser Storage (`localStorage` / `sessionStorage`):**
   - Access **strictly inside `useEffect` or event handlers**. Never read storage in `useState` initializers or during render (prevents Next.js SSR hydration mismatches).
2. **Chat Page History Guard:**
   - In `app/chat/page.js`, the restore effect + persist effect + `skipNextPersistRef` guard must stay intact to prevent conversational history from being overwritten on mount.
3. **Internal Navigation & Route Boundaries:**
   - Always use `next/link` or `useRouter.push/replace`. Never use raw `<a href>` for app routes (causes full page reload).
   - `/` is the public marketing landing page. It must **never** auto-redirect.
   - `/app` is the core repository and document ingest app. It smart-redirects returning users to their most recent active chat, or renders the clean input card when `?new=true` is present.
   - Sidebar "New Branch" button must navigate strictly to `/app?new=true`.
   - Internal app fallbacks (e.g. missing `repo_id` in `/chat` or aborted processing in `/processing`) navigate to `/app`.
   - The top-left brand logo in app headers links back to the public homepage `/`.
4. **Tailwind Container Spacing Collision:**
   - Never use named Tailwind classes `max-w-sm|md|lg|xl` — custom `--spacing-*` tokens hijack them in Tailwind v4. Use arbitrary values (`max-w-[32rem]`, `max-w-[1240px]`).
5. **Next.js `useSearchParams`:**
   - Always wrap components using `useSearchParams()` in `<Suspense>`.
6. **Tokens & Theming:**
   - Reuse existing design tokens in `app/globals.css` (`glass-panel`, `glass-card`, `font-mono`, `marketing-glass-card`). Do not invent new color values or arbitrary token collisions.
7. **Secrets Security:**
   - API keys exist only in the backend environment read via `Settings`. Never expose `NEXT_PUBLIC_*` API keys, never log keys, and never return keys from API endpoints.
8. **Windows Git & Node Quirks:**
   - Git clone: `kill_after_timeout` on Windows raises `GitCommandError`. Use Git environment variables (`http.lowSpeedLimit`, `http.lowSpeedTime`) instead.
   - Turbopack build on Windows requires `BypassSandbox: true` due to Rust IPC child pipes.
10. **Untrusted Code Security:**
   - Never execute user-supplied code (`eval`, `exec`). Never use client-supplied filenames as raw filesystem paths without traversal checks.

---

## 6. Switching LLM Providers

Switching LLM providers only requires editing `repogpt-backend/.env` and restarting:

```bash
# Option 1: Ollama (default local)
LLM_PROVIDER=ollama
OLLAMA_HOST=http://localhost:11434
OLLAMA_MODEL=llama3.1:8b

# Option 2: Google Gemini (cloud)
LLM_PROVIDER=gemini
GEMINI_API_KEY=your_gemini_api_key
GEMINI_MODEL=gemini-3.5-flash-lite
LLM_FALLBACK_TO_OLLAMA=true

# Option 3: Groq (cloud)
LLM_PROVIDER=groq
GROQ_API_KEY=your_groq_api_key
GROQ_MODEL=llama-3.3-70b-versatile
LLM_FALLBACK_TO_OLLAMA=true
```

To list models available to your Gemini API key:
```powershell
python -m app.scripts.list_gemini_models
```

Context budgets are dynamically set:
- Ollama: 6,000 chars
- Gemini: 24,000 chars
- Groq: 6,000 chars (tuned for token-per-minute limits)

---

## 7. Running Tests

### Backend Tests
```powershell
cd repogpt-backend
venv\Scripts\activate
pytest tests/ --cov=app --cov-report=term-missing
```
*Current test suite: 102 tests passed, 90% coverage.*

### Frontend Vitest Tests
```powershell
cd repogpt-ui
npm test
```
*Current suite: passes cleanly (`vitest run --passWithNoTests`).*

### Frontend Production Build
```powershell
cd repogpt-ui
npm run build
```
*Compiles 10/10 static routes (`/`, `/_not-found`, `/app`, `/architecture`, `/chat`, `/explorer`, `/pr-review`, `/processing`) with zero errors.*

### Visual Verification & Screenshot Capture
Headless Edge CDP automation captures 1440px desktop, full-page scrolls, and 375px mobile viewports:
```powershell
node scratch/run_and_capture.js
```
*Artifacts generated in `<appDataDir>/brain/<conversation-id>/`: `marketing_desktop_hero_1440.png`, `marketing_desktop_full_1440.png`, `marketing_mobile_375.png`, `app_landing_verified.png`.*



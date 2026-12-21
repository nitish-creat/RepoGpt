# RepoGPT UI

Next.js (App Router) + Tailwind CSS v4 frontend for RepoGPT, backed by FastAPI (`/api/v1/*`) and Supabase Auth.

## Setup

```bash
npm install
copy .env.local.example .env.local     # Windows
# cp .env.local.example .env.local    # Mac/Linux
npm run dev
```

Open `http://localhost:3000`.

## Environment Variables (`repogpt-ui/.env.local`)

- `NEXT_PUBLIC_API_URL` — FastAPI backend URL (defaults to `http://localhost:8000`)
- `NEXT_PUBLIC_SUPABASE_URL` — Supabase project URL
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` — Supabase client/publishable anon key (never place `service_role` keys here)

## Routes

- `/` — Public marketing landing page (`components/marketing/*`)
- `/login` — Supabase GitHub OAuth sign-in
- `/auth/callback` — Supabase OAuth code-to-session exchange
- `/app` — Authenticated Notebooks dashboard (`NotebooksView`, `Sidebar` on `lg+`, `?create=1` create dialog)
- `/app/notebooks/[id]` — 3-pane Notebook workspace (`Sources` ingest & live status polling, `Chat` Q&A with clickable verified citations, `CitationDrawer` file/page viewer, and `Studio` saved notes)

Route protection is enforced in `proxy.js` (`PROTECTED_PREFIXES = ["/app"]`), redirecting unauthenticated requests to `/login`.

## Key Modules

- `lib/api.js` — FastAPI client attaching Supabase access tokens and mapping errors (`ApiError`)
- `lib/sourceValidation.js` — GitHub URL, document extension/size, and friendly error formatting
- `lib/useSourcePolling.js` — Polls `GET /api/v1/sources/{source_id}/status` with 60s backoff and visibility pause
- `lib/authRedirect.js` — Open-redirect-safe login redirect helper
- `components/notebooks/*` — `NotebookWorkspace`, `SourcesPane`, `ChatPane`, `CitationDrawer`, `SourceStatusChip`, `NotebooksView`
- `components/Sidebar.js` & `components/UserMenu.js` — Persistent notebook list navigation and user session menu

## Scripts

- `npm run dev` — Start Next.js dev server
- `npm run build` — Production build
- `npm run lint` — ESLint
- `npm test` — Vitest unit/component test suite (`vitest run --passWithNoTests`)

# Antigravity Prompt — Day 2: Login (Supabase GitHub OAuth) + Notebooks UI (FRONTEND)

Attached: `docs/ARCHITECTURE.md`, `RepoGPT_Project_Handoff.md`. Read both fully first, then read `repogpt-ui/` current code and `repogpt-backend/app/api/v1/*` (the API contract is already live; do NOT change backend logic except a CORS check below). Role: senior Next.js engineer. Start from `main` (Day 1 merged); create branch `feat/auth-notebooks-ui`.

## Scope
Add login, route protection, an auth-aware API client, a Notebooks list page, and a Notebook workspace shell with working **Notes**. Do NOT build ingestion, retrieval, LLM chat, mind map, or architecture graph (later days). Keep the old repo-chat flow working under a temporary route (see §4).

## Security rules
- Frontend env vars: only `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `NEXT_PUBLIC_API_URL`. The Supabase **secret/service-role key must never appear in frontend code, env, tests or logs**. Add placeholders to `.env.local.example`; never print real values.
- Never log tokens. Don't store tokens manually in localStorage; use Supabase's SSR cookie session.

## 1. Setup
Install `@supabase/supabase-js` and `@supabase/ssr`. Follow the **current** Supabase docs for Next.js App Router SSR auth and the **Next.js 16** convention for request interception (Next 16 renamed `middleware` to `proxy` — verify the correct file name/export in the installed Next version docs before writing it). Create `lib/supabase/{client,server}.js` (browser + server clients using the publishable key).

## 2. Auth flow
- `/login` (public): centered glass card matching the intro page style (dark, glass, violet gradient): logo, headline "Sign in to RepoGPT", one primary glass button **"Continue with GitHub"** (`signInWithOAuth({provider:'github', options:{redirectTo: <origin>/auth/callback?next=...}})`), loading + error states (show friendly error from `?error=`), small privacy note. Already-logged-in users visiting `/login` redirect to `/app`.
- `/auth/callback` route handler: exchange `code` for a session (SSR client), then redirect to `next` (allow only same-origin relative paths; reject open redirects) else `/app`.
- Sign out: `supabase.auth.signOut()` then redirect to `/`.
- **Route protection** (proxy/middleware): require a valid session for `/app/**`, `/legacy/**`, `/chat`, `/processing`; unauthenticated → `/login?next=<path>`. Public: `/`, `/login`, `/auth/**`, static assets. Refresh the session cookie per Supabase SSR guidance.
- Marketing navbar/hero/footer: "Sign in" (was disabled "Coming soon") → `/login`; "Get started" → `/app` (proxy handles the login redirect). Remove the "Coming soon" tooltip.

## 3. API client (`lib/api.js`)
Add `apiFetch(path, opts)`: base `NEXT_PUBLIC_API_URL`; attaches `Authorization: Bearer <access_token>` from the current Supabase session; JSON by default (but don't set Content-Type for FormData); on 401 → sign out and redirect to `/login`; parse errors into a typed `ApiError {status, message}` (friendly messages for 404/409/503). Add helpers for the live v1 API: `getMe`, `listNotebooks`, `createNotebook`, `updateNotebook`, `deleteNotebook`, `listSources`, `updateSource`, `deleteSource`, `listMessages`, `listNotes`, `createNote`, `deleteNote`. Keep the existing legacy helpers (`ingestRepo`, `queryRepo`, etc.) working as they are for now.

## 4. Routes & UI
- **`/app` = Notebooks list** (replaces the old repo-URL landing, which MOVES unchanged to **`/legacy`** as a temporary route; update only the links that must point there; add a small muted "Legacy repo chat (temporary)" link in the notebooks page footer). Notebooks page: header with user avatar/email menu (Sign out), **"New notebook"** button + modal (title, optional description), responsive card grid (title, description, updated time, source count if available, kebab menu: Rename / Delete with inline confirm — reuse the portal-based dropdown pattern from `Sidebar.js`), empty state (illustration/icon, "Create your first notebook", CTA), skeleton loading, error state with Retry, friendly handling of the 10-notebook limit (409). Clicking a card → `/app/notebooks/[id]`.
- **`/app/notebooks/[id]` = workspace shell** (3 panes per ARCHITECTURE.md §8, collapsing to tabs below 1024px): header (back link, editable title, user menu).
  - **Sources pane:** list from API (empty now) with enabled toggle (`PATCH`) and delete; empty state "Adding repos and documents arrives next" — honest placeholder, no fake data.
  - **Chat pane:** renders saved messages from the API (read-only); input disabled with a "Chat with sources arrives on Day 4" notice.
  - **Studio pane:** **Notes fully working** (list, add, delete, optimistic updates, empty/error/loading states); placeholder cards for Overview / Mind map / Architecture marked "Coming soon".
- Sidebar: show user email/avatar + Sign out at the bottom; add a "Notebooks" item → `/app`. Leave the rest of the existing Sidebar (and the legacy Previous Chats list) as is. Keep the portal delete menu intact.
- Visual style: reuse existing tokens/utilities and the intro page's glass look; min font 14px for body; focus-visible rings; AA contrast; fully responsive at 375/768/1440.

## 5. Backend check (the only backend touch)
Verify CORS allows the `Authorization` header and `GET/POST/PATCH/DELETE` from `CORS_ORIGINS`; fix `allow_headers`/`allow_methods` in `main.py` if not, and add a test. Nothing else in the backend.

## Hard rules (project gotchas)
Never use named `max-w-sm/md/lg/xl` (use arbitrary values). Browser storage/`window` only in effects/handlers. Use `Link` for internal nav. Suspense around `useSearchParams`. No hydration warnings. No new heavy deps beyond the two Supabase packages. Never run `npm audit fix --force`.

## Tests & verification
- Vitest: `apiFetch` attaches the bearer token, handles 401 (sign-out + redirect), maps errors; notebooks page renders list/empty/error/loading with mocked fetch; callback `next` param rejects external URLs.
- `npm run build` passes; frontend tests pass; backend `pytest` still passes (≥90% coverage).
- Manual run: `/` public, `/app` redirects to `/login` when logged out. You can't complete GitHub OAuth yourself — verify everything up to the redirect and tell me exactly what to click to test it. After login (by me): create/rename/delete notebook, add/delete note, refresh persists, sign out works, `/legacy` still works for repo chat, no console errors.

## Deliverables
Write `docs/reports/Day2_Report.md`: summary READY/NOT READY · files created/changed · routes map after the change · env var NAMES (set/missing) · tests/build results · "USER must do" (exact steps: add the two NEXT_PUBLIC_SUPABASE_* values to `repogpt-ui/.env.local` from the Supabase **Connect** panel, restart `npm run dev`, test login) · risks. Commit in logical commits, push `feat/auth-notebooks-ui` (normal push, never force, don't merge to main).

# Day 2 Report — RepoGPT (Login + Notebooks UI)

**Branch:** `feat/auth-notebooks-ui`  
**Date:** 2026-12-20  

## 1. Summary
**Status:** **READY** for interactive GitHub OAuth and workspace verification.  
Next.js 16 SSR Supabase auth (`proxy.js`, `/login`, `/auth/callback`), bearer-authenticated `apiFetch` + v1 helpers, `/app` Notebooks dashboard, `/app/notebooks/[id]` 3-pane workspace with optimistic Studio Notes, and `/legacy` migration all build cleanly (`next build` exit 0) and pass all 11 Vitest tests, while backend CORS preflight (`Authorization` + `GET/POST/PATCH/DELETE`) passes in `pytest`.

## 2. Files Created / Changed

### Created
- `repogpt-ui/lib/supabase/client.js` — Browser Supabase SSR client (`createBrowserClient`, publishable key only).
- `repogpt-ui/lib/supabase/server.js` — Server Supabase SSR client (`createServerClient` + Next.js `cookies()`).
- `repogpt-ui/lib/authRedirect.js` — Same-origin relative path sanitizer rejecting external/protocol-relative open redirects.
- `repogpt-ui/proxy.js` — Next.js 16 route protection and session cookie refresh (`/app/**`, `/legacy/**`, `/chat`, `/processing`).
- `repogpt-ui/app/auth/callback/route.js` — OAuth PKCE code exchange handler redirecting safely to `next` or `/app`.
- `repogpt-ui/app/login/page.js` — Public dark-glass GitHub OAuth login page with `?error=` mapping and `Suspense`.
- `repogpt-ui/app/legacy/page.js` — Unchanged copy of the legacy repo-URL / document upload landing page.
- `repogpt-ui/app/app/notebooks/[id]/page.js` — Dynamic Notebook workspace route page.
- `repogpt-ui/components/UserMenu.js` — Shared user avatar/email + Sign out menu (`header` and `sidebar` variants) + `useAuthUser` hook.
- `repogpt-ui/components/notebooks/NotebooksView.js` — Notebooks list/grid, Create/Rename modal, portal kebab Delete confirm, 409 limit handling, skeleton/empty/error states, and `/legacy` footer link.
- `repogpt-ui/components/notebooks/NotebookWorkspace.js` — 3-pane workspace (Sources toggle/delete + placeholder, read-only Chat + Day 4 notice, Studio placeholders + optimistic Notes CRUD) with `<1024px` tabs.
- `repogpt-ui/vitest.config.mjs` — Vitest `@` alias + JSX-in-`.js` transform configuration.
- `repogpt-ui/test/authRedirect.test.js` — Unit tests for callback `next` open-redirect rejection.
- `repogpt-ui/test/api.test.js` — Unit tests for `apiFetch` bearer injection, FormData handling, 401 sign-out/redirect, and error mapping.
- `repogpt-ui/test/notebooksView.test.js` — Component render tests for loading, empty, list, and error states with mocked `fetch`.

### Modified
- `repogpt-ui/package.json`, `repogpt-ui/package-lock.json` — Added `@supabase/supabase-js` and `@supabase/ssr`.
- `repogpt-ui/.env.local.example` — Added `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` placeholders.
- `repogpt-ui/lib/api.js` — Added `apiFetch`, `ApiError` status mapping (`401`/`404`/`409`/`503`), and v1 helpers (`getMe`, `listNotebooks`, `createNotebook`, `getNotebook`, `updateNotebook`, `deleteNotebook`, `listSources`, `updateSource`, `deleteSource`, `listMessages`, `listNotes`, `createNote`, `deleteNote`); preserved legacy helpers.
- `repogpt-ui/app/app/page.js` — Replaced legacy landing with `NotebooksView`.
- `repogpt-ui/components/Sidebar.js` — Added `Notebooks` (`/app`) nav item, bottom `UserMenu` (email/avatar + Sign out), and updated `New Branch` / last-chat delete fallback to `/legacy?new=true`.
- `repogpt-ui/components/marketing/Navbar.js`, `repogpt-ui/components/marketing/Footer.js` — Replaced disabled `"Sign in"` + `"Coming soon"` tooltip with `<Link href="/login">`.
- `repogpt-ui/app/chat/page.js`, `repogpt-ui/app/processing/page.js` — Updated empty-state / abort redirects from `/app` to `/legacy`.
- `repogpt-backend/tests/test_v1_api.py` — Added `test_cors_allows_authorization_and_v1_methods` verifying CORS preflight for `Authorization` and `GET/POST/PATCH/DELETE` (the only backend file touched; `app/main.py` already allowed `*` methods/headers from `CORS_ORIGINS`).

## 3. Route Map After Change
| Route | Access | Purpose |
| --- | --- | --- |
| `/` | Public | Marketing landing page (`Sign in` → `/login`, `Get started` → `/app`) |
| `/login` | Public (redirects authenticated users → `/app`) | GitHub OAuth sign-in via Supabase |
| `/auth/callback` | Public | Exchanges OAuth `code` for SSR cookie session; rejects external `next` URLs |
| `/app` | Protected (`proxy.js` → `/login?next=/app`) | Notebooks list dashboard (`10`-notebook limit, create/rename/delete) |
| `/app/notebooks/[id]` | Protected | 3-pane Notebook workspace (Sources, Chat preview, Studio + Notes CRUD) |
| `/legacy` | Protected | Temporary home of previous Repo URL / Document upload landing |
| `/chat` | Protected | Legacy repo/document chat page |
| `/processing` | Protected | Legacy repository ingestion progress page |
| `/explorer`, `/architecture`, `/pr-review` | Unchanged | Static preview/mock pages |

## 4. Environment Variable Names (`repogpt-ui/.env.local`)
- `NEXT_PUBLIC_API_URL`: `SET`
- `NEXT_PUBLIC_SUPABASE_URL`: `SET`
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`: `SET`
- Zero secret/service-role keys present anywhere in frontend code, tests, or `.env.local.example`.

## 5. Tests & Build Results
| Check | Result | Output Summary |
| --- | --- | --- |
| `npm --prefix repogpt-ui test` | **PASS** | `3 passed (3)` files, `11 passed (11)` tests |
| `npm --prefix repogpt-ui run build` | **PASS** | `next build` compiled cleanly (`exit 0`), `ƒ Proxy (Middleware)` active |
| Live server route probe (`next start -p 3099`) | **PASS** | `/` `200`, `/login` `200`, `/app` `307 /login?next=%2Fapp`, `/app/notebooks/123` `307`, `/legacy` `307`, `/chat` `307`, `/processing` `307`, `/auth/callback` `307 /login?error=missing_code` |
| `pytest -q tests/test_v1_api.py` | **PASS** | `6 passed, 1 skipped` (includes new CORS preflight test) |
| `pytest -q --cov=app` | **PARTIAL** | `116 passed, 1 skipped, 1 failed`, `91%` coverage (1 pre-existing failure: `tests/test_query_pipeline.py::test_assemble_context_stops_once_budget_is_reached`; backend logic untouched per Day 2 scope) |
| `npm --prefix repogpt-ui run lint` | **FAIL (pre-existing)** | ESLint `10.8.0` vs `eslint-config-next` `16.2.12` incompatibility (`scopeManager.addGlobals is not a function`) |

## 6. What USER Must Do Manually
1. Confirm `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` in `repogpt-ui/.env.local` match your Supabase project's **Connect / API** panel (all three `NEXT_PUBLIC_*` variable names are already `SET`).
2. In the **Supabase Dashboard → Authentication → URL Configuration**, set Site URL to `http://localhost:3000` and ensure `http://localhost:3000/auth/callback` is listed under **Redirect URLs** (and GitHub OAuth Client ID/Secret are saved under **Authentication → Providers → GitHub**).
3. Start the backend (`repogpt-backend\venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8000` from `repogpt-backend`) and frontend (`npm --prefix repogpt-ui run dev`), then verify:
   - Logged out: visiting `http://localhost:3000/app` redirects to `/login?next=%2Fapp`.
   - Click **Continue with GitHub**, complete GitHub consent, and confirm landing on `/app`.
   - Create, rename, and delete a notebook; open a notebook, add and delete notes, refresh to confirm Postgres persistence.
   - Open your user menu and click **Sign out** (redirects to `/`).
   - Click **Legacy repo chat (temporary)** in the `/app` footer to verify `/legacy` still works.

## 7. Risks & Open Issues
- **Interactive GitHub OAuth flow:** Redirects and callback path sanitization were verified up to OAuth initiation and live Next.js proxy `307` redirects; the live GitHub browser consent roundtrip requires interactive user login.
- **Pre-existing backend test (`test_assemble_context_stops_once_budget_is_reached`):** Fails when `.env` configures `LLM_PROVIDER=gemini` because `effective_max_context_chars` does not read the monkeypatched `max_context_chars` attribute; left untouched per Day 2 scope.
- **Pre-existing ESLint version mismatch:** `eslint@10.8.0` in `repogpt-ui/package.json` throws `scopeManager.addGlobals is not a function` with `eslint-config-next@16.2.12`.

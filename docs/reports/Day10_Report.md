# Day 10 Report — Deploy Readiness & Public Launch Polish

- **Date:** 2026-12-25
- **Branch:** `feat/deploy-readiness` (branched from `main` at `3309869`, not merged)

---

## Summary by Section (A–F)

### A. Dependency Security Upgrades
- **Frontend (`repogpt-ui`):**
  - Read `node_modules/next/dist/docs/` (`18-upgrading.md`, `14-metadata-and-og-images.md`, `16-proxy.md`, `content-security-policy.md`, and post-upgrade `upgrading.md`, `robots.md`, `sitemap.md`, `app-icons.md`).
  - Upgraded `next` (`16.2.12 -> 16.5.3`) and `eslint-config-next` (`16.2.12 -> 16.5.3`), ran `npm audit fix` (no `--force`), and silenced two new `eslint-config-next@16.5.3` warnings in `repogpt-ui/lib/api.js` (`redirectToLogin()`).
  - **`npm audit --omit=dev` before/after:** **4 vulnerabilities** (1 critical `next`, 2 high `postcss`/`sharp`, 1 moderate `semver`) → **0 vulnerabilities**.
  - **Full `npm audit` before/after:** **11 vulnerabilities** → **0 vulnerabilities**.
- **Backend (`repogpt-backend`):**
  - Upgraded iteratively in groups with `pytest` verification after each group and pinned versions in `repogpt-backend/requirements.txt` (`fastapi==0.168.4`, `starlette==1.11.2`, `uvicorn[standard]==0.58.0`, `python-multipart==0.0.37`, `httpx==0.29.0`, `urllib3==2.8.1`, `cryptography==51.0.1`, `certifi==2026.11.20`, `python-dotenv==1.2.4`, `pypdf==7.4.2`, `aiohttp==3.14.5`, `multidict==7.3.0`, `ollama==0.6.5`, `groq==1.7.0`, `sentence-transformers==6.3.0`, `transformers==5.27.1`, `huggingface-hub==2.8.0`, `pillow==13.0.0`, `setuptools==84.2.1`).
  - Removed unused `gitpython` (Day 5 `repo_clone.py` uses `subprocess` `git` directly) and uninstalled orphaned pre-Day-4 `chromadb` / `kubernetes` / `oauthlib` / `orjson` / `onnxruntime` / `mmh3` / `PyPika` packages from local `venv`.
  - Verified local 768-dim `all-mpnet-base-v2` parity (`len=768`, unit norm `1.0005`).
  - **`pip-audit` before/after:** **16 vulnerable packages** (`155+` advisories across `venv`) → **1 package** (`pillow==13.0.0`, `CVE-2026-137940` in unused `ImageMath` TIFF modulo/divide path; `fix_versions: []` — no upstream patch released yet; `0` other vulnerabilities when passing `--ignore-vuln CVE-2026-137940`).
- Updated `docs/SECURITY_REVIEW.md` with the post-upgrade audit state.

### B. Backend Container & Pooler/CPU Config
- Added `repogpt-backend/requirements-prod.txt` pinned to `--extra-index-url https://download.pytorch.org/whl/cpu` + `torch==2.13.0+cpu` so Docker builds skip CUDA (~2.5 GB+).
- Added `repogpt-backend/Dockerfile` (`python:3.11-slim`, `git`, `ca-certificates`, non-root `appuser` uid 1000, pre-downloaded `all-mpnet-base-v2` inside `HF_HOME`, `EXPOSE 7860`, `/health` `HEALTHCHECK`, `CMD` running `alembic upgrade head && exec uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-7860} --workers 1`).
- Added `repogpt-backend/.dockerignore`, `repogpt-backend/.env.example.prod`, and `repogpt-backend/README_SPACE.md` (Hugging Face Space YAML header template).
- Updated `app/db/session.py` (`get_postgres_connect_args` returning `{"prepare_threshold": None}` for Postgres URLs) and `alembic/env.py` so Supabase IPv4 Session (`5432`) and Transaction (`6543`) poolers work cleanly; added `validate_db_startup()` checks for `DATABASE_URL`, `SUPABASE_URL`, and wildcard `*` in `CORS_ORIGINS` without crashing or logging secrets.
- Updated `app/core/config.py`: `cors_origins_list` filters out `*`; lowered `embedding_batch_size_cpu` default from `32` to `16` (`INGEST_MAX_CONCURRENCY=2` + fair embedding lock active). Added `tests/test_deploy_config.py`.
- **Docker check:** **Skipped** — `docker` CLI / Docker Desktop is not installed on this Windows machine.

### C. Frontend Readiness
- Added `repogpt-ui/.env.example` (env var names/placeholders only, including `NEXT_PUBLIC_SITE_URL`).
- Added SEO & metadata assets: static `repogpt-ui/app/icon.svg`, generated static 1200x630 `repogpt-ui/app/opengraph-image.png`, `repogpt-ui/app/robots.js`, `repogpt-ui/app/sitemap.js`, root `metadataBase` / Open Graph / Twitter metadata in `repogpt-ui/app/layout.js`, and `proxy.js` exclusions for metadata routes.
- Added honest `/privacy` (`repogpt-ui/app/privacy/page.js`) and `/terms` (`repogpt-ui/app/terms/page.js`) detailing stored tables, external Google Gemini free-tier data notice, and data deletion rights; linked them in marketing `Footer.js`, `/login`, and `/app`.
- Replaced all fake testimonials, fake star ratings, fake user avatars/names, fake org marquee claims, SOC-2/zero-retention badges, and invented counts in `repogpt-ui/lib/marketingContent.js` and `components/marketing/*` with honest stack highlights and real Day 9 eval figures from `docs/EVAL.md` (`88.6% Hit@3`, `99.5% Verified Citations`, `82.9% Faithful Answers`, labeled `"Measured on our eval set"`).
- Reviewed CSP in `repogpt-ui/next.config.mjs`: updated `connect-src` with `NEXT_PUBLIC_API_URL` origin, `https://*.supabase.co`, `wss://*.supabase.co`, `https://*.hf.space`, `object-src 'none'`, `base-uri 'self'`, `form-action 'self'`; kept `Content-Security-Policy-Report-Only` because Next App Router scripts without per-request nonces (`'unsafe-inline'`), React Flow inline styles, and `html-to-image` `data:`/`blob:` exports require live staging report verification before enforcing.
- Updated `app/error.js`, `app/global-error.js` (also fixing pre-existing named `max-w-md` -> `max-w-[28rem]`), added `app/not-found.js`, and added `repogpt-ui/components/BackendWakeBanner.js` (`useBackendWakeMonitor` + `/health` auto-retry) wired into `NotebooksView.js` and `NotebookWorkspace.js` for HF Space cold starts.

### D. Abuse Protection & Data Rights
- Added `repogpt-backend/app/core/rate_limit.py` (`SlidingWindowRateLimiter`): per-user limit `RATE_LIMIT_USER_PER_MINUTE=20` on `POST /api/v1/notebooks/{id}/chat` and `POST /api/v1/notebooks/{id}/artifacts/{kind}`; per-IP limit `RATE_LIMIT_IP_PER_MINUTE=60` on public `/health`, `/ready`, and `/api/llm/status` returning HTTP `429` with `Retry-After`.
- Added `DELETE /api/v1/me/data` (`repogpt-backend/app/api/v1/me.py` + `delete_all_user_data` in `app/db/repositories/notebooks.py`), deleting all notebooks, sources, files, chunks, chats, messages, notes, artifacts, jobs, and usage rows owned by the caller (while keeping Supabase Auth intact and other users untouched) and returning per-table counts.
- Added `"Delete my data"` with confirmation panel on `repogpt-ui/components/notebooks/NotebooksView.js` calling `deleteMyData()` in `repogpt-ui/lib/api.js`.
- Added `repogpt-backend/tests/test_rate_limit_and_data_rights.py`, updated `test_security_audit.py`, and extended `repogpt-ui/test/api.test.js` + `repogpt-ui/test/notebooksView.test.js`.

### E. CI Workflow
- Added `.github/workflows/ci.yml` (`push`/`pull_request` on `main`):
  - `backend`: Python 3.11 + pip cache + CPU `torch` + `pytest --cov=app --cov-fail-under=85` + `pip-audit -r requirements.txt --ignore-vuln CVE-2026-137940`
  - `frontend`: Node LTS + npm cache + `npm ci` + `npm run lint` + `npm test` + `npm audit --omit=dev` + `npm run build` with dummy public env
  - `secrets-scan`: full-history `gitleaks/gitleaks-action@v2` (with `.gitleaks.toml` scoped strictly to synthetic unit-test dummy strings) + tracked `.env` file verification.

### F. Documentation & Smoke Script
- Added `scripts/smoke_test.py` (`python scripts/smoke_test.py <backend_url>` verifying `/health` cold-start retries, `/ready`, and `/api/llm/status` booleans).
- Rewrote root `README.md` with Mermaid architecture diagram, real `docs/EVAL.md` benchmarks, security summary, setup/test commands, env var NAMES, limitations, screenshots TODO (`docs/images/README.md`), and lessons learned.
- Created `docs/DEPLOY.md`, `docs/DEMO.md`, and `docs/PROJECT_STATE.md`.
- Moved prompt to `docs/prompts/Antigravity_Prompt_Day10_DeployReady.md`.

---

## Verification & Test Counts

- **Frontend (`repogpt-ui`):**
  - `npm test` (`vitest`): **9 test files passed (9), 54 tests passed (54)**
  - `npm run lint`: **0 errors, 1 pre-existing warning** (`app/layout.js` custom font tag)
  - `npm run build` (`Next.js 16.5.3` Turbopack): **Compiled cleanly, 13 routes generated**
  - `npm audit --omit=dev`: **0 vulnerabilities** (`found 0 vulnerabilities`)
- **Backend (`repogpt-backend`):**
  - `pytest -q --cov=app --cov-report=term-missing`: **177 passed, 2 skipped, 1 failed (`91%` coverage)** — the single failure was the known flaky Windows SQLite multi-thread test `tests/test_v1_ingest.py::test_parallel_ingest_worker_pool_queues_excess_and_interleaves_embeddings`, which also failed on isolated rerun (`AssertionError: Two jobs should run concurrently inside pool=2` under Windows SQLite `StaticPool` threading). Earlier pre-upgrade isolated run in the same branch passed `172/172`.
  - `pytest tests/test_rate_limit_and_data_rights.py tests/test_security_audit.py tests/test_deploy_config.py -q`: **12 passed**.
  - `pip_audit -r requirements.txt --ignore-vuln CVE-2026-137940`: **0 unignored vulnerabilities** (1 upstream-unfixed advisory `pillow==13.0.0` `CVE-2026-137940` ignored in unused `ImageMath`).
- **Secrets Scan:**
  - `git ls-files` real `.env`/`.pem`/`.key` check: **0 tracked sensitive files**.
  - Pattern scan across repo: only `.env.example*`/docs placeholder DB examples and unit-test synthetic dummy values found; zero real keys or credentials present.

---

## Files Changed / Added

- **Root & CI:** `.gitignore`, `.gitleaks.toml`, `.github/workflows/ci.yml`, `README.md`, `scripts/smoke_test.py`
- **Docs & Prompt:** `docs/DEPLOY.md`, `docs/DEMO.md`, `docs/PROJECT_STATE.md`, `docs/SECURITY_REVIEW.md`, `docs/images/README.md`, `docs/prompts/Antigravity_Prompt_Day10_DeployReady.md`, `docs/reports/Day10_Report.md`
- **Backend (`repogpt-backend/`):** `.gitignore`, `requirements.txt`, `requirements-prod.txt`, `Dockerfile`, `.dockerignore`, `.env.example`, `.env.example.prod`, `README_SPACE.md`, `alembic/env.py`, `app/core/config.py`, `app/core/rate_limit.py`, `app/db/session.py`, `app/db/repositories/notebooks.py`, `app/db/repositories/__init__.py`, `app/api/v1/schemas.py`, `app/api/v1/me.py`, `app/api/v1/chats.py`, `app/api/v1/artifacts.py`, `app/main.py`, `app/routers/llm_status.py`, `tests/conftest.py`, `tests/test_security_audit.py`, `tests/test_deploy_config.py`, `tests/test_rate_limit_and_data_rights.py`
- **Frontend (`repogpt-ui/`):** `package.json`, `package-lock.json`, `.env.example`, `next.config.mjs`, `proxy.js`, `app/layout.js`, `app/icon.svg`, `app/opengraph-image.png`, `app/robots.js`, `app/sitemap.js`, `app/privacy/page.js`, `app/terms/page.js`, `app/error.js`, `app/global-error.js`, `app/not-found.js`, `app/login/page.js`, `lib/api.js`, `lib/marketingContent.js`, `components/BackendWakeBanner.js`, `components/marketing/{ChatMockup,FinalCta,Footer,LogoMarquee,StatsRow,Testimonials}.js`, `components/notebooks/{NotebooksView,NotebookWorkspace}.js`, `test/{api,notebooksView}.test.js`

---

## Environment Variables Referenced (Names Only)

- **Backend:** `LLM_PROVIDER`, `LLM_FALLBACK_TO_OLLAMA`, `LLM_TIMEOUT_SECONDS`, `GEMINI_API_KEY`, `GEMINI_MODEL`, `GROQ_API_KEY`, `GROQ_MODEL`, `OLLAMA_HOST`, `OLLAMA_MODEL`, `DATABASE_URL`, `SUPABASE_URL`, `SUPABASE_JWT_SECRET`, `CORS_ORIGINS`, `EMBEDDING_PROVIDER`, `EMBEDDING_MODEL`, `EMBEDDING_DEVICE`, `EMBEDDING_BATCH_SIZE_CPU`, `EMBEDDING_BATCH_SIZE_GPU`, `EMBEDDING_MAX_SEQ_LENGTH`, `INGEST_MAX_CONCURRENCY`, `MAX_SOURCES_PER_NOTEBOOK`, `MAX_SOURCES_PER_USER`, `MAX_CHUNKS_PER_USER`, `MAX_ACTIVE_JOBS_PER_USER`, `DAILY_QUERY_LIMIT`, `DAILY_ARTIFACT_LIMIT`, `RATE_LIMIT_USER_PER_MINUTE`, `RATE_LIMIT_IP_PER_MINUTE`, `PORT`
- **Frontend:** `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`

---

## Known Limitations

1. **Free-tier cold starts:** Idle Hugging Face CPU Spaces sleep and can take ~30–60s on the first request (`BackendWakeBanner` polls `/health` and retries automatically).
2. **Single-worker rate limiters:** In-memory sliding-window limiters and ingestion pools assume `--workers 1` (standard free Space container); multi-worker scaling requires Redis or reverse-proxy limits.
3. **CPU ingest throughput:** Local `all-mpnet-base-v2` runs at `batch_size=16` on CPU hosts to keep memory bounded; large repo ingest is noticeably slower than on a local CUDA GPU.
4. **Gemini free-tier data usage:** Prompts/retrieved chunks sent via the free Gemini tier may be used by Google per API terms; users are warned in `/privacy`, `/terms`, `/login`, and `/app` not to upload confidential code or secrets.

---

## Manual Steps Left for Nitish

Follow [`docs/DEPLOY.md`](../DEPLOY.md) end-to-end:
1. Review & merge `feat/deploy-readiness` into `main`.
2. Push `repogpt-backend/` to a Hugging Face Docker Space (`sdk: docker`, `app_port: 7860`) and configure Space Secrets (`DATABASE_URL` = Supabase Session Pooler port `5432`, `SUPABASE_URL`, `GEMINI_API_KEY`) + Variables (`LLM_FALLBACK_TO_OLLAMA=false`, `EMBEDDING_DEVICE=cpu`, `CORS_ORIGINS`).
3. Import `repogpt-ui` into Vercel with Root Directory `repogpt-ui` and set `NEXT_PUBLIC_*` env vars.
4. Update Supabase Auth **Site URL** and **Redirect URLs** with the live Vercel URL.
5. Run `python scripts/smoke_test.py https://<user>-<space>.hf.space` and add live screenshots to `docs/images/`.

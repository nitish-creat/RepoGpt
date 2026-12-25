STANDING RULE: Never start dev servers (npm run dev, next dev, uvicorn) in the foreground or wait on them. If a live check needs the backend, use standalone Python scripts with timeouts, or start the process detached in the background, verify with one quick request, then kill it. Every command that could hang must have a timeout (120s max). Never leave a process running when you finish. For merges and docs tasks, do not start any server at all.

# DAY 10: Deploy-Ready (free tier) + Polish for Public Launch

Branch from latest `main` (3309869 or newer): `git checkout main && git pull && git checkout -b feat/deploy-readiness`. Never force-push, never rewrite history, do NOT merge. Push the branch only.

## Security (unchanged)
- Never print/log/commit real keys, DB URLs, JWTs, client secrets. Reports show env var NAMES only. `.env` git-ignored; only `.env.example` files tracked.
- No `npm audit fix --force`. Do not change the embedding model (768-dim `all-mpnet-base-v2`).
- Secrets scan before the final commit, print `file:line` only.

## Deployment target (decided)
- Backend: Hugging Face Spaces, SDK = Docker (free CPU, 16 GB RAM, port 7860, secrets via Space secrets, no persistent disk needed because all data lives in Supabase).
- Frontend: Vercel (free). DB/Auth: Supabase (existing project, 500 MB limit).
- Embeddings in production: local `all-mpnet-base-v2` on CPU (EMBEDDING_PROVIDER=local). Ingest will be slower than on the dev GPU; keep it working, do not switch providers.
- LLM: Gemini primary. Ollama fallback must be DISABLED in production (`LLM_FALLBACK_TO_OLLAMA=false`).

## A. Dependency security upgrades (do first, test after each group)
1. Frontend: upgrade `next` to the latest patched 16.x (>= 16.5.3 per the Day 9 audit), plus `sharp`, `postcss`, `semver` via normal upgrades or `overrides` in package.json. Read `node_modules/next/dist/docs/` for any breaking changes before and after. Run `npm audit --omit=dev` and show before/after counts. NEVER use `--force`.
2. Backend: upgrade safe packages (`fastapi`, `starlette`, `cryptography`, `urllib3`, others flagged by `pip-audit`) one group at a time; pin in requirements; run the full test suite after each group; if a bump breaks things, revert that bump and document it.
3. Update `docs/SECURITY_REVIEW.md` with the new results.

## B. Backend container
1. `repogpt-backend/Dockerfile` (python 3.11-slim): install `git` (needed for repo clone), build deps only if required, non-root user, install CPU-only torch (use the PyTorch CPU wheel index in a separate `requirements-prod.txt` so the image does not pull CUDA), pre-download the sentence-transformers model at build time into the image so cold start does not download it, `EXPOSE 7860`, `CMD` runs migrations then uvicorn: `alembic upgrade head && uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-7860} --workers 1`. Add `HEALTHCHECK` using a tiny python call to `/health`.
2. `.dockerignore` (venv, .env, tests cache, eval results, node_modules, .git).
3. DB driver: make sure the SQLAlchemy/psycopg setup works with the Supabase pooler (IPv4). Use `prepare_threshold=None` (no prepared statements) so both session and transaction pooler URLs work. Document that DATABASE_URL should be the Supabase "Session pooler" URL (port 5432) for Spaces. Do not print the URL.
4. Config: `CORS_ORIGINS` from env (comma list, no wildcard), `EMBEDDING_PROVIDER=local`, `EMBEDDING_DEVICE=cpu|auto` handled gracefully, `LLM_FALLBACK_TO_OLLAMA=false` default in `.env.example.prod`. Startup must log a clear warning (not secrets) when a required env var is missing instead of crashing with a stack trace.
5. Memory safety on a CPU host: confirm `INGEST_MAX_CONCURRENCY=2` and embedding lock work on CPU; lower embedding batch size automatically on CPU (e.g. 16) so RAM stays low. Add a test for the device/batch selection logic.
6. If Docker is available locally: `docker build` (timeout 600s) and run the container DETACHED with a dummy non-secret env, curl `/health` once, then stop and remove it. If Docker is not available, skip and say so in the report. Never leave containers running.
7. Add `repogpt-backend/README_SPACE.md` containing the Hugging Face Space front-matter block (`sdk: docker`, `app_port: 7860`) as a TEMPLATE the user copies into the Space repo root, plus notes.

## C. Frontend readiness
1. `repogpt-ui/.env.example` with NAMES only (`NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, optional site URL var).
2. Production metadata: title, description, Open Graph + Twitter tags, favicon/app icon, `robots.txt`, `sitemap`. Use a simple generated OG image (static file) consistent with the brand.
3. Add proper `/privacy` and `/terms` pages (short, honest): what is stored (notebooks, sources, chunks, chats, notes), that LLM calls go to Google Gemini and the free tier may use data to improve Google products (so users should not upload confidential data), how to delete data, contact placeholder via GitHub issues. Link them in the footer and login page.
4. Replace ALL fake testimonials, fake user counts and invented stats on the intro/marketing page (`lib/marketingContent.js`) with honest content: real feature highlights and the REAL numbers from `docs/EVAL.md` (hit@3, citation validity, etc.), labeled "measured on our eval set". Remove fake user avatars/names. Keep the visual design.
5. Make the production CSP enforcing only if you can confirm it does not break Next, Supabase, React Flow, and Three.js; otherwise keep report-only and document why.
6. Error and empty states: a friendly global error page, 404 page, and a "backend waking up" message (HF free Spaces sleep after inactivity, first request can take up to ~60s): show a calm loading state with retry on the first failed health check.

## D. Abuse protection and data rights
1. Small per-user rate limiter (in-memory, single worker, documented caveat) on chat and artifact-generation endpoints (e.g. 20 req/min per user) returning 429 with a friendly message; plus a per-IP limiter on unauthenticated endpoints. Tests included.
2. `DELETE /api/v1/me/data`: deletes ALL of the user's notebooks, sources, chunks, chats, notes, artifacts, jobs and usage rows (not the auth user), requires auth, returns counts. Add a "Delete my data" button with confirmation in a small settings area (or on the notebooks list page). Tests: only the caller's rows are deleted, other users untouched.

## E. CI and quality gates
`.github/workflows/ci.yml`: on push/PR to main: backend (python 3.11, install requirements, pytest with coverage, SQLite, no secrets needed), frontend (node LTS, `npm ci`, lint, test, build with dummy public env), and a gitleaks (or equivalent) secrets scan job. Cache dependencies. Keep it fast. No deploy secrets in CI.

## F. Docs
1. Rewrite root `README.md` as a portfolio-grade README: hero + one-line pitch, feature list (notebooks, multi-source, cited chat, overview, suggested questions, notes, briefing, mind map, architecture diagram), a Mermaid architecture diagram of the system, tech stack table, the REAL eval numbers (link `docs/EVAL.md`), security summary (link `docs/SECURITY_REVIEW.md`), local setup, env var names table, deploy link, project structure, limitations/roadmap, screenshot placeholders (`docs/images/` with TODO list of which screenshots to capture), and an honest "What I learned" section.
2. `docs/DEPLOY.md`: step by step for the human (Nitish does these manually): (1) Supabase: confirm migrations, add production Site URL and Redirect URLs for Auth, GitHub OAuth callback stays the Supabase one; (2) Hugging Face: create Space (Docker), push `repogpt-backend/` as the Space repo or use a GitHub-sync workflow, add Space secrets (names table), set `CORS_ORIGINS` to the Vercel URL; (3) Vercel: import repo, root directory `repogpt-ui`, set env vars, deploy; (4) set `NEXT_PUBLIC_API_URL` to the Space URL (`https://<user>-<space>.hf.space`); (5) update Supabase Auth redirect URLs with the Vercel domain; (6) run `scripts/smoke_test.py <backend_url>` (health, ready, llm status booleans; no auth); (7) troubleshooting table (CORS errors, cold start, IPv6/pooler errors, OAuth redirect mismatch, 429s).
3. `docs/DEMO.md`: a 2 minute demo script (which repo + doc to load, which questions to ask, what to click: overview, suggested question, citation click, mind map, architecture diagram, eval numbers), plus 3 suggested public repos/docs that ingest fast and look good.
4. `docs/PROJECT_STATE.md`: current state, how to run locally, the standing rule, what is done and remaining, so any new chat can continue.

## Verification
- Backend `pytest -q --cov=app` all pass (rerun once only for the known flaky Windows SQLite test), coverage >= 90%.
- Frontend `npm test`, `npm run lint` (no new warnings), `npm run build` clean after the Next upgrade.
- `npm audit --omit=dev` before/after; `pip-audit` before/after.
- Docker build/run check if Docker exists (detached, then cleaned up).

## Report
`docs/reports/Day10_Report.md`: what was done per section A to F, before/after audit counts, files changed, env var NAMES, test counts, Docker result, known limitations (free-tier cold start, single worker, CPU ingest speed, Gemini free-tier data note), and the manual steps left for Nitish (point to `docs/DEPLOY.md`).

Copy this prompt to `docs/prompts/Antigravity_Prompt_Day10_DeployReady.md`. Commit in logical commits, push `feat/deploy-readiness`, reply with branch name, commit hash and a 6-line summary. Do not merge.

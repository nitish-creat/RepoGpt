# Antigravity Prompt — Day 1: Database Foundation + Auth Verification (BACKEND ONLY)

Attached: `docs/ARCHITECTURE.md` (source of truth), `RepoGPT_Project_Handoff.md`. Read both fully first. Role: senior backend engineer.
Scope: backend only. No frontend changes, no changes to ingestion/retrieval/Chroma (Day 3). Legacy routes (`/api/ingest`, `/api/query`, `/api/documents`, files) keep working untouched for now.

## Security rules (strict)
- Never print/log/commit real secrets: `DATABASE_URL`, `SUPABASE_*` keys, DB password. Show only `set/missing`. `.env` stays git-ignored; update `.env.example` with placeholders only.
- Service/secret keys are backend-only. Never in frontend or tests.

## 1. Dependencies & config
Add to `requirements.txt` (pinned sensibly): `sqlalchemy>=2`, `alembic`, `psycopg[binary]` (v3), `pgvector`, `pyjwt[crypto]`, `httpx` (if missing). Extend `app/core/config.py` + `.env.example` with: `DATABASE_URL` (format `postgresql+psycopg://USER:PASSWORD@HOST:5432/postgres`; note password must be percent-encoded; recommend Supabase **Session pooler** string if the direct host fails on IPv4-only networks; do NOT use the transaction pooler on port 6543 with prepared statements), `SUPABASE_URL`, `SUPABASE_JWT_SECRET` (optional, legacy HS256 projects), `CORS_ORIGINS` (comma-separated; default localhost:3000; replace the hardcoded list in `main.py`). Startup validation: if `DATABASE_URL` is missing/placeholder, log one clear warning and keep legacy routes working; v1 routes return 503 "database not configured".

## 2. DB layer (`app/db/`)
- `session.py`: engine (pool_pre_ping, sensible pool size), `SessionLocal`, FastAPI dependency `get_db()`.
- `models.py` (SQLAlchemy 2.0 typed style) implementing the tables in ARCHITECTURE.md §4: `notebooks, sources, source_files, chunks, chats, messages, notes, artifacts, jobs, usage`. UUID primary keys (`sqlalchemy.Uuid`, server/default uuid4), `user_id` (UUID) on every table, `created_at/updated_at` timestamps (timezone-aware), FK cascades (deleting a notebook deletes its sources/chunks/chats/messages/notes/artifacts/jobs). `chunks.embedding` = `Vector(768).with_variant(JSON, "sqlite")`; JSONB columns use `.with_variant(JSON, "sqlite")` so tests can run on SQLite. Indexes per §4 (HNSW on embedding cosine applied in the Postgres migration only).
- **Alembic** (`alembic/`, `alembic.ini`, env.py reading `DATABASE_URL` from settings, never hardcoded). First migration `0001_initial`: `CREATE EXTENSION IF NOT EXISTS vector`, all tables, indexes, AND `ALTER TABLE ... ENABLE ROW LEVEL SECURITY` on every table (no public policies; backend connects with the privileged DB role, the Data API must not expose these tables). Provide `alembic upgrade head` / `downgrade -1` working.
- `repositories/`: small functions per entity that ALWAYS take `user_id` and filter by it (notebooks, sources, chats/messages, notes). No query anywhere may fetch by id without `user_id`.

## 3. Auth (`app/auth/`)
- `jwt.py`: verify Supabase access tokens. Primary: asymmetric signing keys via JWKS at `{SUPABASE_URL}/auth/v1/.well-known/jwks.json` (PyJWKClient with caching, RS256/ES256). Fallback: HS256 with `SUPABASE_JWT_SECRET` if set. Check signature, `exp`, `aud == "authenticated"`, and `iss` matches `{SUPABASE_URL}/auth/v1`. Algorithm allow-list only (no `none`, no alg confusion). Verify against current Supabase docs for key/signing details and note any difference in the report.
- `deps.py`: `get_current_user()` reads `Authorization: Bearer`, returns `CurrentUser(id: UUID, email)`; 401 with generic message on any failure (never leak details/tokens). Never log tokens.

## 4. API v1 (`app/api/v1/`, all depend on `get_current_user` + `get_db`)
Implement per ARCHITECTURE.md §6 (metadata only this phase; no ingestion/upload/chat-LLM):
- `GET /api/v1/me`
- Notebooks: `GET, POST /api/v1/notebooks`, `GET/PATCH/DELETE /api/v1/notebooks/{id}`
- Sources (metadata): `GET /api/v1/notebooks/{id}/sources`, `PATCH /api/v1/sources/{sid}` (`enabled`, `title`), `DELETE /api/v1/sources/{sid}`
- Chats/messages: `GET /api/v1/notebooks/{id}/messages`, `POST /api/v1/notebooks/{id}/messages` (store a message row only; LLM wiring comes later)
- Notes: `GET/POST /api/v1/notebooks/{id}/notes`, `DELETE /api/v1/notes/{nid}`
Pydantic request/response schemas with validation (title length, content size caps). Wrong owner or missing id → **404** (don't reveal existence). Limits from §11: max 10 notebooks/user (403/409 with friendly message). Register routers in `main.py`. Keep `/health`; add DB check to a new `/ready` (200 only if DB reachable; no secrets in output).

## 5. Tests (no real network, no real keys)
- Use SQLite in-memory via fixtures; override `get_db` and `get_current_user`.
- Cases: CRUD happy paths; validation errors; notebook limit; cascade delete; **isolation tests: user A cannot list/read/patch/delete user B's notebooks, sources, messages, notes (all → 404)**; unauthenticated → 401 on every v1 route.
- JWT unit tests with locally generated keys: valid RS256/ES256 via mocked JWKS, valid HS256 fallback, expired, wrong audience, wrong issuer, bad signature, `alg=none`, missing header → all rejected except valid. Assert tokens/secrets never appear in logs/responses (use fake `TESTSECRET123`).
- Migration test: `alembic upgrade head` then `downgrade base` on SQLite is not required; instead add an optional integration test gated by env `RUN_DB_INTEGRATION=1` that runs migrations on a real Postgres (skipped by default).
- Keep all 111 existing tests green and total coverage ≥ 90%.

## 6. Live DB step (only if `DATABASE_URL` is set to a real value)
Run `alembic upgrade head` against the Supabase DB, then verify via a read-only query that tables exist and RLS is enabled on each, and the `vector` extension is installed. Do not print the URL/password. If it fails (IPv6/pooler/encoding), diagnose and give the exact fix for the user; if `DATABASE_URL` is missing, skip and list it under "USER must do".

## 7. Report (mandatory) — `docs/reports/Day1_Report.md`
Summary READY/NOT READY · files created/changed · schema tables list · migration result (applied/skipped) · env vars (NAMES + set/missing) · JWT verification approach actually implemented (JWKS/HS256) and any doc discrepancy · test counts + coverage · isolation test results · "USER must do" list (exact steps) · risks/open issues. No secrets anywhere. Then commit in logical commits on a branch `feat/db-auth-foundation` and push (normal push, never force). Do not merge to main; the user reviews first.

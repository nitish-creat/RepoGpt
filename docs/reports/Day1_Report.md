# Day 1 Report — Database Foundation + Auth Verification

**Date:** 2026-12-20  
**Branch:** `feat/db-auth-foundation`  
**Status:** **READY**

---

## 1. Summary

- **Status:** **READY**
- Implemented the full SQLAlchemy 2.0 database layer (10 tables), Alembic migration `0001_initial` with `pgvector` and Row Level Security enabled on every table, per-user repository functions, Supabase JWT verification (JWKS `RS256`/`ES256` primary + `HS256` fallback), `/api/v1/*` metadata endpoints, and `/ready` DB probe.
- Applied `alembic upgrade head` live against the configured Supabase Postgres database and verified all 10 tables, `vector` extension (`0.8.2`), `ix_chunks_embedding_hnsw` index, and `RLS=True` on every table.
- All 116 backend tests pass (1 optional `RUN_DB_INTEGRATION` test skipped) with **91% coverage**, including full cross-user isolation tests (`404`) and unauthenticated checks (`401`).

---

## 2. Files Created & Changed

### Created
- `repogpt-backend/app/db/__init__.py` — DB package exports.
- `repogpt-backend/app/db/session.py` — Lazy SQLAlchemy engine (`pool_pre_ping=True`, `pool_size=5`, `max_overflow=10`), `SessionLocal`, `get_db()` (503 when unconfigured), `validate_db_startup()`, `check_db_connection()`.
- `repogpt-backend/app/db/models.py` — Typed SQLAlchemy 2.0 models for all 10 tables with `JSONB`/`Vector(768)` SQLite test variants and cascade deletes.
- `repogpt-backend/app/db/repositories/__init__.py` — Repository exports.
- `repogpt-backend/app/db/repositories/notebooks.py` — User-scoped notebook CRUD and count.
- `repogpt-backend/app/db/repositories/sources.py` — User-scoped source metadata queries/updates/deletes.
- `repogpt-backend/app/db/repositories/chats.py` — User-scoped default chat + message persistence.
- `repogpt-backend/app/db/repositories/notes.py` — User-scoped notes CRUD.
- `repogpt-backend/alembic.ini`, `repogpt-backend/alembic/env.py`, `repogpt-backend/alembic/script.py.mako` — Alembic config reading `settings.database_url`.
- `repogpt-backend/alembic/versions/0001_initial.py` — Initial migration creating `vector` extension, all 10 tables, indexes (`ix_chunks_embedding_hnsw`, `ix_chunks_notebook_source`, `ix_messages_chat_created`), and `ENABLE ROW LEVEL SECURITY`.
- `repogpt-backend/app/auth/__init__.py`, `repogpt-backend/app/auth/jwt.py`, `repogpt-backend/app/auth/deps.py` — Supabase JWT verification and `get_current_user()` dependency.
- `repogpt-backend/app/api/__init__.py`, `repogpt-backend/app/api/v1/__init__.py`, `repogpt-backend/app/api/v1/schemas.py`, `repogpt-backend/app/api/v1/me.py`, `repogpt-backend/app/api/v1/notebooks.py`, `repogpt-backend/app/api/v1/sources.py`, `repogpt-backend/app/api/v1/chats.py`, `repogpt-backend/app/api/v1/notes.py` — Auth-protected v1 endpoints.
- `repogpt-backend/tests/test_auth_jwt.py` — RS256/ES256/HS256 + rejection + secret non-leakage tests.
- `repogpt-backend/tests/test_v1_api.py` — SQLite in-memory CRUD, validation, 10-notebook limit, cascade delete, 401, cross-user 404 isolation, `/ready` + missing-DB 503 tests, and gated `RUN_DB_INTEGRATION=1` Alembic test.

### Changed
- `repogpt-backend/requirements.txt` — Added `sqlalchemy>=2`, `alembic`, `psycopg[binary]>=3.1`, `pgvector>=0.3`, `pyjwt[crypto]>=2.8`.
- `repogpt-backend/app/core/config.py` — Added `database_url`, `supabase_url`, `supabase_jwt_secret`, `cors_origins`, `is_database_configured`, and `cors_origins_list`.
- `repogpt-backend/.env.example` — Documented `DATABASE_URL`, `SUPABASE_URL`, `SUPABASE_JWT_SECRET`, and `CORS_ORIGINS` with placeholders.
- `repogpt-backend/app/main.py` — Added `validate_db_startup()` in lifespan, env-driven `cors_origins_list`, registered `v1_router`, and added `GET /ready`.

---

## 3. Schema Tables & Migration Result

- **Migration:** **APPLIED** (`alembic upgrade head` → `0001_initial`) against Supabase Postgres.
- **Extension:** `vector` (`0.8.2`) installed.
- **HNSW Index:** `ix_chunks_embedding_hnsw` on `chunks(embedding vector_cosine_ops)` created.
- **Tables Verified (all with `RLS=True` and no public policies):**
  1. `notebooks`
  2. `sources`
  3. `source_files`
  4. `chunks`
  5. `chats`
  6. `messages`
  7. `notes`
  8. `artifacts`
  9. `jobs`
  10. `usage`

---

## 4. Environment Variables (Names Only)

| Variable | Status in `repogpt-backend/.env` | Purpose |
|---|---|---|
| `DATABASE_URL` | `set` | SQLAlchemy + Alembic Postgres connection string |
| `SUPABASE_URL` | `set` | Base URL for JWKS discovery and `iss` validation |
| `SUPABASE_JWT_SECRET` | `missing` *(optional)* | Legacy HS256 fallback secret |
| `CORS_ORIGINS` | `missing` *(uses localhost default)* | Comma-separated allowed frontend origins |
| `LLM_PROVIDER` | `set` | Active LLM provider (`gemini`) |
| `GEMINI_API_KEY` | `set` | Google Gemini API key |

---

## 5. JWT Verification Approach & Supabase Docs Comparison

- **Implemented:** `verify_supabase_jwt()` in `app/auth/jwt.py` enforces an explicit algorithm allow-list (`RS256`, `ES256` via cached `PyJWKClient` fetching `{SUPABASE_URL}/auth/v1/.well-known/jwks.json` with 600s lifespan; `HS256` fallback only when `SUPABASE_JWT_SECRET` is configured). Validates signature, `exp`, `aud == "authenticated"`, `iss == "{SUPABASE_URL}/auth/v1"`, and `sub` UUID. Rejects `alg=none` and unknown algorithms; `get_current_user()` returns generic `401` without logging tokens.
- **Docs verification:** Current Supabase Auth docs confirm newer projects default to asymmetric `RS256`/`ES256` signing keys exposed at `/auth/v1/.well-known/jwks.json` (recommended 10-minute key cache) while legacy projects use `HS256` (`SUPABASE_JWT_SECRET`). No discrepancy found with our implementation.

---

## 6. Test & Isolation Results

- **Command:** `pytest tests/ --cov=app --cov-report=term-missing`
- **Result:** **116 passed, 1 skipped** (`test_alembic_postgres_upgrade_downgrade` gated on `RUN_DB_INTEGRATION=1`), **91% total coverage** (1,781 statements, 156 missed).
- **Isolation & Auth Verification:**
  - All 14 `/api/v1/*` routes return `401` when unauthenticated.
  - Cross-user access (User B accessing User A's notebooks, sources, messages, or notes via list/get/patch/delete) returns `404` (or `[]` on list) across all resources.
  - Creating an 11th notebook returns `409 Conflict`.
  - Deleting a notebook cascades cleanly to `sources`, `chats`, `messages`, and `notes`.
  - Fake secret `TESTSECRET123...` never appears in responses or logs.

---

## 7. What the USER Must Do

1. **Review & Merge:** Review branch `feat/db-auth-foundation` on GitHub and merge into `main` when ready.
2. **Day 2 Prep (Supabase Auth Providers):** In the Supabase Dashboard (**Authentication → Providers**), ensure Google and/or GitHub OAuth providers and redirect URLs (`http://localhost:3000/**`) are enabled before starting Day 2 frontend auth work.
3. **Production CORS (later at deploy):** Set `CORS_ORIGINS` in backend environment variables to include your deployed Vercel URL.

---

## 8. Risks & Open Issues

- Legacy local-disk/Chroma endpoints (`/api/ingest`, `/api/query`, `/api/documents`, `/api/repo`) remain active and untouched until Day 3 (`pgvector` retrieval migration).
- `HS256` fallback is inactive while `SUPABASE_JWT_SECRET` is unset (expected for modern asymmetric Supabase projects using JWKS).
- `alembic/versions/0001_initial.py` enabled RLS on all tables; `alembic_version` also had `rls=True` in Postgres (normal when created in Supabase `public` schema, unaffected by privileged backend role).

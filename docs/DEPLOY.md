# RepoGPT Free-Tier Deployment Guide (Supabase + HF Spaces + Vercel)

Step-by-step manual launch checklist for **Nitish**. Never commit real keys, `DATABASE_URL`, or tokens to git.

---

## Architecture Targets

- **Database & Auth:** Supabase (PostgreSQL + `pgvector`, 500 MB free limit, GitHub OAuth)
- **Backend API:** Hugging Face Spaces (`SDK = Docker`, Free CPU basic 16 GB RAM, port `7860`)
- **Frontend UI:** Vercel Hobby (Free Next.js hosting)

---

## Step 1 — Configure Supabase (DB + Auth)

1. Confirm `alembic upgrade head` has been applied to your Supabase Postgres database (using `0001_initial.py`, `pgvector` extension, and RLS policies on all 11 tables).
2. In **Supabase Dashboard → Project Settings → Database → Connection string**:
   - Select **Session pooler** (port **`5432`**) — Hugging Face Spaces run on IPv4 networks where direct `db.<ref>.supabase.co` IPv6 connections can fail, and Session pooler supports migrations + runtime reliably (`prepare_threshold=None` is already enabled in the backend driver).
   - Format: `postgresql+psycopg://postgres.<project_ref>:URL_ENCODED_PASSWORD@aws-0-<region>.pooler.supabase.com:5432/postgres`
3. In **Supabase Dashboard → Authentication → URL Configuration**:
   - Set **Site URL** (initially `http://localhost:3000`, then update to `https://<your-vercel-app>.vercel.app` in Step 5).
   - Add **Redirect URLs**:
     - `http://localhost:3000/auth/callback`
     - `https://<your-vercel-app>.vercel.app/auth/callback`
4. Keep your GitHub OAuth App callback URL pointing to **Supabase**, NOT Vercel:
   - `https://<project_ref>.supabase.co/auth/v1/callback`

---

## Step 2 — Deploy Backend on Hugging Face Spaces (Docker)

1. Create a new Space on Hugging Face:
   - **SDK:** `Docker` (Blank template)
   - **Hardware:** `CPU basic · 2 vCPU · 16 GB RAM · Free`
   - **Visibility:** Public (or Private if preferred; API works for public Vercel origin via CORS)
2. Prepare the Space repository root from `repogpt-backend/`:
   - Option A (manual push from subtree or folder copy): copy `repogpt-backend/` contents into a Space clone, copying the YAML front-matter at the top of [`repogpt-backend/README_SPACE.md`](../repogpt-backend/README_SPACE.md) into the Space root `README.md` (`sdk: docker`, `app_port: 7860`).
   - Option B (GitHub subtree push): push only `repogpt-backend` prefix (`git subtree push --prefix repogpt-backend <hf-space-remote> main`) once `README.md` with the Space YAML header exists there, or sync manually after releases.
3. In **HF Space Settings → Variables and secrets**, configure:

   **Secrets (masked):**
   | Name | Value Notes |
   |---|---|
   | `DATABASE_URL` | Supabase **Session pooler** IPv4 URL (port `5432`) |
   | `SUPABASE_URL` | `https://<project_ref>.supabase.co` |
   | `GEMINI_API_KEY` | Google AI Studio key |
   | `GROQ_API_KEY` | *(Optional)* Backup Groq API key |
   | `SUPABASE_JWT_SECRET` | *(Optional)* Only for legacy HS256 JWT Supabase projects |

   **Variables (plain config):**
   | Name | Recommended Value |
   |---|---|
   | `LLM_PROVIDER` | `gemini` |
   | `LLM_FALLBACK_TO_OLLAMA` | `false` |
   | `EMBEDDING_PROVIDER` | `local` |
   | `EMBEDDING_DEVICE` | `cpu` |
   | `EMBEDDING_BATCH_SIZE_CPU` | `16` |
   | `INGEST_MAX_CONCURRENCY` | `2` |
   | `CORS_ORIGINS` | `https://<your-vercel-app>.vercel.app` |

4. Wait for the Docker build (installs CPU-only PyTorch + pre-downloads `all-mpnet-base-v2`, runs `alembic upgrade head && uvicorn app.main:app --host 0.0.0.0 --port 7860 --workers 1`).
5. Copy your Space direct URL: `https://<hf-username>-<space-name>.hf.space`.

---

## Step 3 — Deploy Frontend on Vercel

1. Go to **Vercel → Add New → Project** and import `nitish-creat/RepoGpt`.
2. Set **Root Directory** to `repogpt-ui`.
3. Add Environment Variables (`Production` and `Preview`):

   | Name | Value |
   |---|---|
   | `NEXT_PUBLIC_API_URL` | `https://<hf-username>-<space-name>.hf.space` |
   | `NEXT_PUBLIC_SITE_URL` | `https://<your-vercel-app>.vercel.app` |
   | `NEXT_PUBLIC_SUPABASE_URL` | `https://<project_ref>.supabase.co` |
   | `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Supabase anon / publishable key (`sb_publishable_...`) |

4. Deploy and note the live Vercel domain (`https://<your-vercel-app>.vercel.app`).

---

## Step 4 — Wire Origins & Auth Redirects

1. Confirm **HF Space Variable** `CORS_ORIGINS` matches your exact Vercel origin (no trailing slash, no wildcard `*`), e.g. `https://repogpt.vercel.app` (if using preview URLs too, comma-separate them cleanly).
2. In **Supabase Dashboard → Authentication → URL Configuration**:
   - Set **Site URL** = `https://<your-vercel-app>.vercel.app`.
   - Ensure `https://<your-vercel-app>.vercel.app/auth/callback` is listed under **Redirect URLs**.
3. Open `https://<your-vercel-app>.vercel.app`, check `/privacy` and `/terms`, click **Sign in with GitHub**, and confirm redirect lands cleanly on `/app`.

---

## Step 5 — Run Live Backend Smoke Test

From your machine (no secrets needed):

```powershell
python scripts/smoke_test.py https://<hf-username>-<space-name>.hf.space
```

Expected output:
- `[PASS] GET /health` (`200`, retries up to 75s if Space is waking up)
- `[PASS] GET /ready` (`200`, `database: connected`)
- `[PASS] GET /api/llm/status` (`provider: gemini`, `configured: true`, `fallback_enabled: false`)

---

## Troubleshooting

| Symptom | Likely Cause | Fix |
|---|---|---|
| **Browser Console CORS error** on `/api/v1/*` | Trailing slash or mismatched `CORS_ORIGINS` in Space Variables | Set `CORS_ORIGINS=https://your-exact-domain.vercel.app` (no trailing `/`, no `*`) and restart Space |
| **First request hangs or 503** after inactivity | Free Hugging Face Space went to sleep | Expected (~30–60s wake). Frontend shows `BackendWakeBanner` and auto-retries `/health` |
| **DB timeout / `Network unreachable` / prepared statement error** | Direct IPv6 host used instead of Session pooler, or port `6543` issue | Use Supabase **Session Pooler** URL (port `5432`) in `DATABASE_URL`; `prepare_threshold=None` is set automatically |
| **GitHub OAuth redirects to `localhost:3000`** | Supabase **Site URL** still set to localhost | Update Supabase Auth → URL Configuration → Site URL + Redirect URLs to Vercel domain |
| **429 Too Many Requests** | Burst rate limit (`20 AI req/min` per user, `60/min` per IP) or daily quota (`50 queries/day`) | Wait for `Retry-After` window (~1 min) or next UTC day for daily quota |
| **Embedding dimension mismatch error** | Changed `EMBEDDING_MODEL` after indexing sources | Keep `all-mpnet-base-v2` (`768` dims) consistently across local & prod |

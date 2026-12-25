# RepoGPT Project State

Quick continuity reference for any future engineering session.

---

## Non-Negotiable Standing Rule

- **Never start dev servers (`npm run dev`, `next dev`, `uvicorn`) in the foreground or wait on them.** For live checks, use standalone Python scripts with explicit timeouts or start detached in background, probe once, and kill immediately. Never leave background processes running. For merges and docs tasks, start zero servers.

## Current Completion Status (Days 0–10)

| Phase | Branch / Commit | Status | Scope Summary |
|---|---|---|---|
| **Days 0–4** | Merged to `main` | Done | Multi-provider LLM (`gemini`/`groq`/`ollama`), marketing `/` + `/app` split, SQLAlchemy/Alembic/`pgvector`, Supabase Auth (`proxy.js` + JWKS JWT), async ingest, 3-pane notebook UI, legacy cleanup |
| **Day 5 + Mid-sprint** | Merged to `main` | Done | Concurrent ingest pool (`2`), smart sparse clone (`repo_clone.py`), binary `COPY` DB writes, 3-tier citation verification, multi-source routing, 15 sources/notebook & user quotas, chat history trimming |
| **Days 6–8** | Merged to `main` | Done | Auto Overview, Suggested Questions, Notes + Briefing, Clear Chat, React Flow + Dagre Mind Map (PNG + Fit view fix), Deterministic Repo Architecture Diagram |
| **Day 9** | `3309869` (`main`) | Done | Offline/live RAG Eval harness (`docs/EVAL.md`: 88.6% Hit@3, 99.5% verified citations), full Security Review (`docs/SECURITY_REVIEW.md`), CORS & prompt-injection hardening |
| **Day 10** | `feat/deploy-readiness` | Current | Next `16.5.3` (`0` dev-omitted npm vulns), pinned Python upgrades (`fastapi 0.168.4`, `starlette 1.11.2`, `cryptography 51.0.1`, `sentence-transformers 6.3.0`), CPU Docker + `requirements-prod.txt`, `prepare_threshold=None` pooler fix, SEO + `/privacy` + `/terms` + honest landing copy + cold-start banner, per-user/IP rate limiter, `DELETE /api/v1/me/data`, CI workflow, Launch Docs & `scripts/smoke_test.py` |

---

## Local Verification Commands (Windows PowerShell)

```powershell
# Backend tests (expect >= 90% coverage; SQLite in-memory/tmp)
cd repogpt-backend
.\venv\Scripts\python.exe -m pytest -q --cov=app --cov-report=term-missing

# Frontend checks
cd ..\repogpt-ui
npm test
npm run lint
npm run build
```

*Note on Windows SQLite concurrency test:* `tests/test_v1_ingest.py::test_parallel_ingest_worker_pool_queues_excess_and_interleaves_embeddings` uses concurrent threads against a single SQLite engine and can occasionally flake on Windows; rerun once if it alone fails. Postgres in production has no such issue.

---

## Remaining Manual Steps (Production Launch)

Only human account/platform configuration remains in [`docs/DEPLOY.md`](DEPLOY.md):
1. Merge `feat/deploy-readiness` into `main` when reviewed.
2. Push `repogpt-backend/` to a Hugging Face Docker Space and add Space Secrets/Variables.
3. Import `repogpt-ui` into Vercel and configure `NEXT_PUBLIC_*` env vars.
4. Update Supabase Auth Site URL & Redirect URLs with the live Vercel domain.
5. Run `python scripts/smoke_test.py <hf-space-url>` and record the 4 live UI screenshots under `docs/images/`.

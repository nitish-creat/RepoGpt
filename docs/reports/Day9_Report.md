# Day 9 Report — RAG Evaluation + Security Pass + Cleanup

## 1. Summary
- **Status:** READY (with tracked dependency upgrade follow-up in `docs/SECURITY_REVIEW.md`)
- **Branch:** `feat/eval-security` (branched from `main` `8d9b0db`; pushed to origin, **not merged**)
- **Parts completed:**
  - **Part A (RAG Evaluation):** Created `repogpt-backend/eval/` (3 datasets, 3 fixtures, `metrics.py`, `make_synthetic.py`, resilient `run_eval.py`), unit tests (`tests/test_eval_metrics.py`), live run against Supabase + Gemini with 6 retrieval ablations + LLM-as-judge + full DB cleanup (`0/0/0`), committed `eval/results/latest.json` and `docs/EVAL.md`.
  - **Part B (Security Pass):** Completed 10-point audit in `docs/SECURITY_REVIEW.md`, tightened FastAPI CORS headers/methods, added Next.js security headers (`next.config.mjs`), added explicit untrusted-data `SECURITY RULE` to `query_pipeline.py` chat prompts, verified Supabase RLS on all `11/11` tables, scanned full git history for secrets, audited dependencies (`npm audit` + `pip list --outdated`), and added `tests/test_security_audit.py`.
  - **Part C (Cleanup):** Deleted unused `app/models/` and 5 unused Next.js starter SVGs in `repogpt-ui/public/`, removed stale legacy `.pyc` files from `app/routers/__pycache__/`, retained active `app/routers/llm_status.py` (`GET /api/llm/status`), and fixed `_is_entry_point` in `app/services/architecture.py` so library helper files like `lib/supabase/server.js` are no longer tagged as entry points (with unit test).

## 2. Headline Eval Numbers (`docs/EVAL.md`, `eval/results/latest.json`)

| Metric | Value |
|---|---:|
| Overall retrieval `hit@1` (N=35) | **0.800** |
| Overall retrieval `hit@3` / `hit@5` / `hit@8` | **0.886** |
| Overall retrieval `MRR` | **0.838** |
| `repogpt_self` (N=25) `hit@1` / `hit@3` / `MRR` | `0.720` / `0.840` / `0.773` |
| `docs_set` (N=10) `hit@1` / `hit@3` / `MRR` | **`1.000` / `1.000` / `1.000`** |
| Citation quality (198 total citations) | **`99.5%` verified**, `0.5%` exists, **`0.0%` fabricated** |
| Answers with >=1 verified citation | **`100.0%`** |
| LLM-as-judge (43/60 calls, Gemini) | **`82.9%` faithful**, **`80.0%` correct** |
| Unanswerable refusal (N=8) | **`100.0%` judge** / `75.0%` keyword / `12.5%` fabricated citation tag (`un-03`) |
| Latency (retrieval p50 / p95) | `773.8 ms` / `1000.0 ms` |
| Latency (end-to-end p50 / p95) | `4.60 s` / `12.83 s` |

## 3. Ablation Takeaways
- **Rerank boosts are the largest win:** disabling `enable_rerank_boosts` dropped `hit@1` from `0.800 -> 0.657` (`-14.3 pts`) and `MRR` from `0.838 -> 0.726` (`-0.112`).
- **Source diversity tradeoff:** disabling `enable_source_diversity` slightly bumped `hit@8` (`0.886 -> 0.914`) on this repo-heavy dataset (`25` repo vs `10` doc), highlighting the honest slot-reservation tradeoff vs protecting tiny docs.
- **`top_k=8` is saturated:** `top_k=4` hurt `hit@3` (`0.857`), while `top_k=12` matched `top_k=8` identically.
- **Cleanup verified:** `CLEANUP_DELETED={'notebooks': 1, 'sources': 4, 'source_files': 162, 'chunks': 1195, 'jobs': 4, 'usage': 0}`, `LEFT: notebooks=0 sources=0 chunks=0`.

## 4. Security Findings (Fixed vs Left)
- **Fixed:**
  - CORS restricted from `*` to `GET/POST/PATCH/DELETE/OPTIONS` + `Authorization`/`Content-Type` (`app/main.py`).
  - Added Next.js security headers (`X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options`, `Permissions-Policy`, `Content-Security-Policy-Report-Only`) in `repogpt-ui/next.config.mjs`.
  - Added explicit untrusted-data `SECURITY RULE` wrapper to `SYSTEM_PROMPT` and `DOCUMENT_SYSTEM_PROMPT` in `app/services/query_pipeline.py`.
  - Added full-surface auth/isolation/JWT/SSRF/traversal/prompt-injection regression suite (`tests/test_security_audit.py`).
- **Verified PASS:**
  - Supabase RLS enabled on all `11/11` `public` tables (`DB_ROLE_IS_POSTGRES=True`).
  - Working tree secret scan: `TRACKED_REAL_ENV: []`, `SECRET_HITS: 0`.
  - Full git history scan: 2 hits (`c696c71f:tests/test_llm.py:316`, `:520`) — both confirmed dummy test placeholders (`has_dummy_pattern=True`).
  - Zero secret/token logging statements in `repogpt-backend/app/`.
- **Left / Follow-up (High/Medium):**
  - `npm audit --omit=dev`: 4 advisories (`next` critical `16.2.12` -> `16.5.3`, `postcss` high, `sharp` high `0.35.6`, `semver` moderate `7.8.6`). Did **not** run `--force` or bump `next` mid-sprint; schedule a dedicated upgrade branch.
  - `pip list --outdated`: notable outdated packages include `fastapi 0.115.0 -> 0.168.4`, `starlette 0.38.6 -> 1.11.2`, `cryptography 50.0.2 -> 51.0.1`, `urllib3 2.7.0 -> 2.8.1`.
  - Single-worker in-memory executors/timers — pair with reverse-proxy IP rate limiting before public multi-worker launch.

## 5. Cleanup List
- Deleted empty unused `repogpt-backend/app/models/` (`__init__.py`).
- Deleted 5 unused Next.js starter SVGs in `repogpt-ui/public/` (`file.svg`, `globe.svg`, `next.svg`, `vercel.svg`, `window.svg`).
- Deleted stale untracked `.pyc` files for previously removed legacy routers in `repogpt-backend/app/routers/__pycache__/`.
- Kept `repogpt-backend/app/routers/llm_status.py` (actively mounted in `app/main.py` for `GET /api/llm/status`).
- Fixed `_is_entry_point` in `app/services/architecture.py` so `lib/supabase/server.js` and nested `index.*` helpers are no longer flagged as entry points.

## 6. Files Created / Changed
- Backend: `app/main.py`, `app/services/architecture.py`, `app/services/query_pipeline.py`, `app/services/retrieval.py` (minimal ablation flags defaulting `True`), deleted `app/models/__init__.py`.
- Eval: `eval/__init__.py`, `eval/metrics.py`, `eval/run_eval.py`, `eval/make_synthetic.py`, `eval/fixtures/{deployment_guide.md,billing_policy.txt,release_notes.txt}`, `eval/datasets/{repogpt_self,docs_set,unanswerable}.json`, `eval/results/latest.json`.
- Frontend: `repogpt-ui/next.config.mjs`, deleted 5 unused SVGs under `repogpt-ui/public/`.
- Tests: `repogpt-backend/tests/test_eval_metrics.py`, `repogpt-backend/tests/test_security_audit.py`.
- Config & Docs: `.gitignore`, `docs/EVAL.md`, `docs/SECURITY_REVIEW.md`, `docs/prompts/Antigravity_Prompt_Day9_Eval_Security_Cleanup.md`, `docs/reports/Day9_Report.md`.

## 7. Env Var Names Used
`DATABASE_URL`, `SUPABASE_URL`, `SUPABASE_JWT_SECRET`, `GEMINI_API_KEY`, `GEMINI_MODEL`, `GROQ_API_KEY`, `GROQ_MODEL`, `OLLAMA_HOST`, `OLLAMA_MODEL`, `CORS_ORIGINS`, `EVAL_MAX_JUDGE_CALLS`, `DAILY_QUERY_LIMIT`, `DAILY_ARTIFACT_LIMIT`, `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`.

## 8. Test & Build Counts
- **Backend (`pytest -q --cov=app`):** `171 passed, 2 skipped`, total coverage **91%** (`test_parallel_ingest_worker_pool...` passed; `test_ingest_limits_duplicate_active_job_and_repo_size_caps` hit a transient Windows SQLite `StaticPool` race and passed on rerun -> `172/172` non-skipped tests pass).
- **Frontend:** Vitest `9 files / 53 passed`, ESLint `0 errors / 1 pre-existing warning` (`app/layout.js`), `next build` clean (`Next.js 16.2.12 Turbopack`).

## 9. Known Limitations
- LLM-as-judge (`gemini`) is not human annotation.
- `un-03` refused the question yet emitted a fabricated citation bracket (`12.5%` on the 8-item unanswerable set); adding a prompt rule to omit `[source: ...]` on refusals is a quick follow-up.
- `docs_set` uses 3 small clean fixtures (`1.000` ceiling); add larger messy multi-page PDFs for harder document recall benchmarks.

## 10. Manual Checklist
1. From `repogpt-backend/`, re-run `.\venv\Scripts\python.exe -m eval.run_eval --limit 5 --skip-judge` to verify quick reproducibility and `0/0/0` cleanup.
2. Open [EVAL.md](../EVAL.md) and [SECURITY_REVIEW.md](../SECURITY_REVIEW.md).
3. Review the `next@16.5.3` / `sharp@0.35.6` upgrade item before Day 10 deployment.

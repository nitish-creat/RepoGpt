# Antigravity Prompt — Day 5: Parallel Source Ingestion + Faster Indexing + Job Reliability

Attached: `docs/ARCHITECTURE.md`, `RepoGPT_Project_Handoff.md`. Read both, then read `app/services/notebook_ingest.py`, `embeddings.py`, `chunker.py`, `file_filter.py`, `app/api/v1/sources.py`, `app/db/repositories/sources.py`, and the frontend `SourcesPane`, `useSourcePolling`, `lib/sourceValidation.js`. Role: senior full-stack engineer. Start from `main` (Day 4 merged); branch `feat/parallel-fast-ingest`.

## Problems reported by the user
1. Adding a second source while one is processing shows "An ingestion job is already in progress. Wait for it to finish" — the user wants **all sources to start loading at the same time** (no blocking error).
2. Repo indexing is far too slow: ingesting a ~132-file repo (624 chunks) took **161 s** (embedding on CPU). Target: ≤ 60 s for that repo on the user's laptop (RTX 2050, 16 GB), ideally ≤ 30 s.

## Security rules
No secrets in logs/code. Keep SSRF guard, size caps, user scoping, and isolation tests intact. Resource limits must still protect the server.

## Part A — Parallel ingestion (backend + frontend)
- Remove the "1 active job per user" block. Replace it with: `MAX_ACTIVE_JOBS_PER_USER` default = **5** (effectively the per-notebook source cap), and a **global** bounded worker pool (`INGEST_MAX_CONCURRENCY`, default 2) so the server isn't overwhelmed. Sources beyond the pool limit get status `pending` ("queued") and start automatically when a slot frees — never an error. Cloning/parsing/chunking can run in parallel; **GPU/CPU embedding stage is serialized through one shared model with a lock/queue** (a single loaded model; no duplicate model loads) but with large batches so two jobs interleave fairly.
- Make background execution robust: run jobs via a small thread-pool executor (not blocking the event loop), each job in its own DB session, temp dirs unique per source, guaranteed cleanup.
- Status API stays the same; add `queued_position` (optional) and a `stage` field (`cloning | parsing | embedding | saving`) with progress so the UI can show what's happening.
- **Frontend:** remove the blocking message; allow adding repos/documents while others process; each source has its own polling (reuse `useSourcePolling`, ensure N concurrent pollers are cheap and cleaned up); show chip states `Queued`, `Processing (stage, %)`, `Ready`, `Failed`; the add-source box is only disabled for its own in-flight request. Update tests.

## Part B — Make indexing fast (measure first)
1. **Profile** one ingest end-to-end and report a per-stage timing table (clone, filter, parse/chunk, embed, DB insert, file store) with counts. Fix the **actual** bottleneck(s); don't guess.
2. **GPU check:** in the backend venv run `torch.cuda.is_available()` and log the device used by `embeddings.py`. The user has an NVIDIA RTX 2050 — if torch is CPU-only, tell me the exact `pip` command for a CUDA build compatible with this Python/driver and the expected speedup; don't uninstall anything without telling me. Make `embeddings.py` pick `cuda` automatically when available (with `EMBEDDING_DEVICE=auto|cpu|cuda` override) and log which device is used at startup.
3. **Encoding settings:** large `batch_size` (e.g. 64 on GPU, 32 on CPU; configurable), `show_progress_bar=False`, normalize embeddings once, sort/length-bucket texts to reduce padding, reduce `max_seq_length` (e.g. 256) if quality tests show no regression, use fp16 on CUDA, `torch.inference_mode()`.
4. **Fewer, better chunks:** skip generated/vendor/minified/lock/data files and very large files, dedupe identical chunks, cap chunks per source (config `MAX_CHUNKS_PER_SOURCE`, default 2500) with a clear stats note if truncated; keep the manifest chunk and docs/README chunks (they matter for overview questions).
5. **DB insert:** bulk insert in batches (`executemany`/COPY-style via SQLAlchemy bulk), one transaction per batch; avoid per-row commits. Update progress per batch, not per chunk.
6. **Embedding provider abstraction** (`EMBEDDING_PROVIDER=local|gemini`, default `local`): implement a Gemini embeddings option **only after verifying in the current Google docs** the model name, supported output dimensionality (must produce 768-dim vectors to match the `vector(768)` column, or report that a migration would be needed), batch limits, and free-tier/pricing terms. Record `embedding_model` per source (already stored); retrieval must refuse/skip sources whose `embedding_model` differs from the query-time model instead of mixing vectors. Do not switch the default or re-embed existing data; just make it possible and report measured speed + the free-tier/data-use caveat. If verification isn't possible, skip and say why.
7. Quality guard: run the 3 live check queries from Day 3 (code, overview, number-match) before/after and confirm citations still verify and top results are not worse.

## Part C — Job reliability (small)
- On server startup, mark jobs/sources left in `pending/processing` by a previous process as `failed` ("Interrupted by server restart — remove and re-add") — except sources actually queued by the running process. Add a stale-job timeout (config `INGEST_JOB_TIMEOUT_SECONDS`, default 1800) that fails runaway jobs and frees the slot.
- Retry-friendly: deleting a failed source cleans everything.

## Tests
Backend: concurrency (two sources start together; queue beyond pool limit starts when a slot frees; no "already in progress" error), pool/semaphore behavior with mocked embeddings, stage/progress reporting, startup sweep + timeout, chunk cap/dedupe/skip rules, batch insert correctness, embedding device selection (mock `torch`), embedding-model mismatch guard, per-user isolation and limits still enforced, all previous tests green, coverage ≥ 90%. Frontend: multiple concurrent pollers start/stop correctly, no blocking error, chip states render, add-source not blocked by other jobs. `npm run lint`, `npm test`, `npm run build`, `pytest` all pass.

## Live check (real Supabase; throwaway user; never print secrets)
Ingest TWO sources **simultaneously** (the same ~132-file repo used on Day 3 and a small PDF): confirm both start immediately, both reach `ready`, report timings per stage before vs. after, the device used, peak RAM if measurable, and rerun the 3 queries with citation validity. Clean up all test rows afterwards.

## Report `docs/reports/Day5_Report.md`
Summary · before/after timing table per stage · what was the real bottleneck · device used (+ CUDA command if CPU-only) · concurrency model (pool size, queue behavior) · config vars added (names + defaults) · Gemini-embeddings findings (verified facts only, or "skipped") · tests/lint/build results · "USER must do" · risks. Commit in logical commits, push `feat/parallel-fast-ingest` (normal push, never force, don't merge).

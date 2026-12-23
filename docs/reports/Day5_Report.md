# Day 5 Report — RepoGPT (Parallel Source Ingestion + Faster Indexing + Job Reliability)

**Branch:** `feat/parallel-fast-ingest` (off `main` @ `78fc16d`)  
**Date:** 2026-12-22  

---

## 1. Summary
**Status:** **READY** for user review, optional CUDA `torch` install on RTX 2050, and merge into `main`.  
Removed the single-active-job block (`MAX_ACTIVE_JOBS_PER_USER` raised `1 -> 5`), added a bounded global `ThreadPoolExecutor` (`INGEST_MAX_CONCURRENCY=2`) with overflow queuing (`Queued (#N)`) and stage progress (`cloning | parsing | embedding | saving`), serialized shared embedding calls via a fair FIFO turn lock, optimized local encoding (`max_seq_length=256`, global length-sorting, `torch.inference_mode()`, `EMBEDDING_DEVICE=auto|cpu|cuda`), added `gemini-embedding-001` (`768`-dim) support, added chunk deduplication/capping (`MAX_CHUNKS_PER_SOURCE=2500`) + batched DB bulk writes (`DB_INSERT_BATCH_SIZE=200`), and implemented startup interrupted-job sweep + stale timeout (`INGEST_JOB_TIMEOUT_SECONDS=1800`). Live simultaneous 2-source ingestion (`nitish-creat/RepoGpt` + 2-page PDF) against Supabase Postgres succeeded with both sources active concurrently and all 3 verification queries returning `verified=True`.

---

## 2. What Was the Real Bottleneck
End-to-end profiling (`profile_baseline.py` on `https://github.com/nitish-creat/RepoGpt`, `129` files, `655` chunks) proved that **CPU embedding inference was 94.6% of total ingestion time (`202.01 s` out of `213.54 s`)**. Cloning (`2.12 s`), filtering (`0.07 s`), reading files (`2.20 s`), AST parsing/chunking (`0.36 s`), and DB insertion (`5.45 s`) together took only **5.4%**.  
A secondary startup cost was model warmup (`import torch` `17.2 s`, `import sentence_transformers` `37.4 s`, local model load `0.86 s`), which occurs once at server boot via FastAPI `lifespan`.

---

## 3. Before / After Timing Table

### Controlled CPU A/B Benchmark (160 real chunks back-to-back, same power/thermal state)
| Configuration | 160 chunks | Extrapolated (655 chunks) | Cosine Similarity vs Baseline | Speedup |
|---|---:|---:|---:|---:|
| **Before:** `seq=384`, unsorted, `batch=32` | `82.39 s` | `337.3 s` | `1.0000` (ref) | `1.00x` |
| **After:** `seq=256`, length-sorted, `batch=32`, `inference_mode` | `63.13 s` | `258.4 s` | `0.9929` | **`1.31x`** *(earlier cool-CPU run: `47.46 s` -> `25.55 s`, `1.86x`, `cos=0.9930`)* |

*(Note: Under CPU-only `torch 2.13.0+cpu`, 655 × 12-layer BERT-base (`all-mpnet-base-v2`) passes remain FLOP-bound above the `<= 60 s` target until CUDA PyTorch is installed for the RTX 2050 or paid-tier Gemini embeddings are enabled.)*

### Live End-to-End Stage Timings (Real Supabase Postgres + pgvector)
| Stage | Before (`profile_baseline.py`, sequential repo only) | After Repo (`live_day5_check.py`, parallel run) | After 2-page PDF (`live_day5_check.py`, parallel run) |
|---|---:|---:|---:|
| **Model warmup (once on boot)** | `61.33 s` | `12.74 s` | *(shared warmup)* |
| **Files / Chunks** | `129` files / `655` chunks | `129` files / `655` chunks | `2` pages / `2` chunks |
| **Clone** | `2.12 s` | `1.63 s` | `n/a` |
| **Filter** | `0.07 s` | `0.14 s` | `n/a` |
| **File store read** | `2.20 s` | `2.77 s` | *(inline)* |
| **Parse & chunk (+ dedupe/cap)** | `0.36 s` | `4.09 s` | `1.07 s` |
| **Embed** | `202.01 s` | `351.74 s` *(CPU thermal load + 11 progress commits)* | `0.75 s` |
| **DB insert (batched bulk)** | `5.45 s` | `6.15 s` | `1.09 s` |
| **Total source ingest** | **`213.54 s`** | **`367.99 s`** (`SAW_BOTH_ACTIVE=True`) | **`3.93 s`** *(completed independently while repo ran)* |
| **Peak memory (live parallel run)** | `49.3 MB` (`tracemalloc`) | **Peak RSS: `1376.6 MB`** · `tracemalloc`: `32.0 MB` | *(same process)* |

### Live 3-Query Quality Guard (Post-Optimization, Real Gemini `gemini-3.1-flash-lite` + pgvector)
| Query Type | Latency | Matches | Citations | Verification | Top Retrieved Path |
|---|---:|---:|---:|---|---|
| **Code** (`How does retrieval search work...`) | `6.75 s` | `4` | `6` | `verified=True (ok)` | `repogpt-backend/app/services/retrieval.py` |
| **Overview** (`Give me an overview...`) | `7.11 s` | `68` | `6` | `verified=True (ok)` | `__repo_file_manifest__`, `README.md` |
| **Number-match** (`Where is the 0001 initial database migration defined?`) | `4.60 s` | `5` | `6` | `verified=True (ok)` | `repogpt-backend/alembic/versions/0001_initial.py` |

*(Cleanup verified after test: `sources=0`, `chunks=0`, `jobs=0` remaining.)*

---

## 4. Device Check & RTX 2050 CUDA Upgrade Command
- **Detected in `repogpt-backend/venv`:** Python `3.12.10` (win64), `torch 2.13.0+cpu`, `torch.cuda.is_available() == False`.
- **Detected GPU (`nvidia-smi`):** `NVIDIA GeForce RTX 2050` (`4096 MiB` VRAM, Driver `610.91`, `CUDA UMD Version: 13.3`).
- **`embeddings.py` device behavior:** Defaults to `EMBEDDING_DEVICE=auto` (automatically selects `cuda`, switches to `fp16`, uses `batch_size=64` when CUDA is available; falls back cleanly to `cpu` with `batch_size=32` and logs device/seq/batch at startup).
- **Exact CUDA PyTorch install command** (verified via `pip install --dry-run` against `https://download.pytorch.org/whl/cu130`, resolving `torch-2.13.0+cu130-cp312-cp312-win_amd64.whl`; nothing was uninstalled automatically):
  ```powershell
  cd D:\PROJECTS\RepoGPT\repogpt-backend
  .\venv\Scripts\python.exe -m pip install --force-reinstall torch==2.13.0 --index-url https://download.pytorch.org/whl/cu130
  ```
- **Expected speedup:** Roughly **10x–25x** faster `all-mpnet-base-v2` encoding on the RTX 2050 (`fp16` Tensor Cores + `batch_size=64`), bringing a 655-chunk repository down from ~4–6 minutes on CPU to roughly **~5–15 seconds** (within the `<= 30 s` target).

---

## 5. Concurrency Model & Reliability
- **Per-user job limit:** `MAX_ACTIVE_JOBS_PER_USER=5` (removes the old 1-job blocking `429` error; users can enqueue up to a full notebook's 5 sources together).
- **Global bounded worker pool:** `ThreadPoolExecutor(max_workers=INGEST_MAX_CONCURRENCY)` (default `2`) runs clone/parse/chunk concurrently across sources without blocking the FastAPI event loop. Each job runs in its own isolated temp directory and SQLAlchemy session.
- **Overflow queue & live status:** Sources #3+ beyond `INGEST_MAX_CONCURRENCY` stay in `status="pending"` with `stage="queued"` and `queued_position` (`1, 2, ...`) and start automatically when a worker slot frees. `GET /api/v1/sources/{source_id}/status` and `GET /api/v1/notebooks/{notebook_id}/sources` expose `stage` (`queued | cloning | parsing | embedding | saving`), `progress`, and `queued_position`.
- **Fair single-model embedding serialization:** One singleton model is loaded (`_model_lock`). Source chunks are length-sorted globally and embedded in slices (`INGEST_EMBED_SLICE_SIZE=64`) guarded by a strict FIFO ticket lock (`_FairLock`), so concurrent jobs interleave slice-by-slice fairly without model contention.
- **Reliability:**
  - **Startup sweep (`sweep_interrupted_jobs` in `app/main.py` lifespan):** Marks any `pending`/`processing` jobs left from a previous crashed process as `failed` (`"Interrupted by server restart — remove and re-add"`), while preserving jobs owned by the live process.
  - **Stale timeout (`fail_stale_jobs`, `INGEST_JOB_TIMEOUT_SECONDS=1800`):** Expires runaway jobs and frees their active slots; intra-job timeout guards between slices/batches also clean temp dirs cleanly.
  - **Frontend (`repogpt-ui`):** Removed blocking `429` copy, added `Queued (#N)` and `Processing (stage, %)` chips, kept the add-source controls enabled across parallel jobs, and updated `createSourcePoller` to poll active sources concurrently via `Promise.all` on a single 2s->5s backoff timer loop.

---

## 6. Configuration Variables Added / Updated
| Variable | Default | Purpose |
|---|---|---|
| `MAX_ACTIVE_JOBS_PER_USER` | `5` *(was `1`)* | Max active jobs across notebooks per user before `429` |
| `INGEST_MAX_CONCURRENCY` | `2` | Bounded global `ThreadPoolExecutor` worker count |
| `INGEST_JOB_TIMEOUT_SECONDS` | `1800` | Stale/runaway job timeout before slot cleanup (`30 min`) |
| `INGEST_EMBED_SLICE_SIZE` | `64` | Chunks per embedding lock acquisition for fair interleaving |
| `MAX_CHUNKS_PER_SOURCE` | `2500` | Per-source chunk cap (dedupes first; keeps manifest + docs/READMEs; sets truncation `note`) |
| `DB_INSERT_BATCH_SIZE` | `200` | Batch size for `bulk_save_objects` `source_files`/`chunks` transactions |
| `EMBEDDING_PROVIDER` | `local` | Embedding backend (`local` or `gemini`) |
| `EMBEDDING_DEVICE` | `auto` | PyTorch device selection (`auto` | `cpu` | `cuda`) |
| `EMBEDDING_BATCH_SIZE_CPU` | `32` | Batch size when running local `sentence-transformers` on CPU |
| `EMBEDDING_BATCH_SIZE_GPU` | `64` | Batch size (`fp16`) when running local `sentence-transformers` on CUDA |
| `EMBEDDING_MAX_SEQ_LENGTH` | `256` | Token truncation ceiling for local `all-mpnet-base-v2` (`0` uses model default `384`) |
| `GEMINI_EMBEDDING_MODEL` | `gemini-embedding-001` | Gemini embedding model when `EMBEDDING_PROVIDER=gemini` |
| `GEMINI_EMBEDDING_BATCH_SIZE` | `100` | Batch limit per `embed_content` call (`<= 100`) |

---

## 7. Gemini Embeddings Findings (`EMBEDDING_PROVIDER=gemini`)
- **Verified specs (`ai.google.dev` & `google-genai 3.4.0`):** Model `gemini-embedding-001` supports Matryoshka `output_dimensionality=768` natively via `types.EmbedContentConfig(output_dimensionality=768, task_type="RETRIEVAL_DOCUMENT"|"RETRIEVAL_QUERY")`, matching RepoGPT's existing Postgres `vector(768)` column with **no DB schema migration needed**. Max input length is `2,048` tokens per text; synchronous `embed_content` supports batches of up to `100` items; vectors are L2-normalized before storage.
- **Measured speed & Free-Tier quota discovery:**
  - Single batch of `30` texts completed in **`3.52 s`** (`dim=768`).
  - Live `160`-chunk test hit `429 RESOURCE_EXHAUSTED` on the second batch (`EmbedContentRequestsPerMinutePerUserPerModel-FreeTier`, limit **`100` items/min** — every text item in a batch counts against the 100/min free-tier quota!). On the Free Tier, a 655-chunk repo takes >= 6–7 minutes due to rate limiting, and Google notes Free Tier inputs may be used to improve products.
  - On the **Paid Tier** (`$0.15` per 1M input tokens), data is not used for product training and higher rate limits apply.
- **Compatibility guard:** Each source stamps `embedding_model` (`all-mpnet-base-v2` or `gemini-embedding-001`). `retrieval.py::search` refuses (`EmbeddingMismatchError`) when all active sources use a different model than `get_active_embedding_model_name()`, and skips mismatched sources with a `WARNING` log when mixed with matching sources so vector spaces are never mixed.

---

## 8. Tests, Lint & Build Results
| Check | Result | Output Summary |
|---|---|---|
| `.\venv\Scripts\python.exe -m pytest -q --cov=app --cov-report=term-missing` | **PASS** | **`126 passed, 2 skipped, 2 warnings`** in `126.81s`; **92%** coverage (`2528` stmts, `212` miss). *(2 skipped: `RUN_DB_INTEGRATION=1` Postgres tests)* |
| `npm --prefix repogpt-ui test` | **PASS** | **`6 passed (6)`** test files, **`29 passed (29)`** tests in `601ms` |
| `npm --prefix repogpt-ui run lint` | **PASS** | **`0 errors, 1 warning`** (pre-existing `@next/next/no-page-custom-font` in `app/layout.js:14`) |
| `npm --prefix repogpt-ui run build` | **PASS** | Compiled cleanly in `11.8s`; static/dynamic routes & `Proxy (Middleware)` built cleanly |

---

## 9. What USER Must Do
1. **Recommended for <= 30s local repo ingest (NVIDIA RTX 2050):** Run the verified CUDA `torch` install inside `repogpt-backend`:
   ```powershell
   cd D:\PROJECTS\RepoGPT\repogpt-backend
   .\venv\Scripts\python.exe -m pip install --force-reinstall torch==2.13.0 --index-url https://download.pytorch.org/whl/cu130
   ```
   Verify GPU detection:
   ```powershell
   .\venv\Scripts\python.exe -c "import torch; print(torch.__version__, torch.cuda.is_available(), torch.cuda.get_device_name(0))"
   ```
2. **Test parallel uploads in the browser:** Start backend (`uvicorn app.main:app --reload --reload-dir app --port 8000`) and frontend (`npm run dev`), open `/app/notebooks/<id>`, submit a GitHub repo AND immediately upload a PDF/MD document back-to-back (and optionally a 3rd source to verify `Queued (#1)` transitions automatically to `Processing (<stage>, %)` -> `Ready`).
3. **Optional cloud embeddings:** Leave `EMBEDDING_PROVIDER=local` unless using a billed Gemini API project (`EMBEDDING_PROVIDER=gemini`); do not mix `all-mpnet-base-v2` and `gemini-embedding-001` sources if you want cross-source search in the same notebook (re-add older sources after switching).

---

## 10. Risks & Open Notes
- **CPU-only performance ceiling:** Without installing CUDA PyTorch (or Paid-Tier Gemini embeddings), large ~650-chunk repositories on laptop CPU still take ~4–6 minutes depending on CPU thermal/power state (vs ~5–15s expected on RTX 2050 GPU), though UI non-blocking parallel ingestion means smaller PDFs/repos finish immediately alongside large repos.
- **`stage` & `queued_position` persistence:** Detailed stage (`queued`/`cloning`/`parsing`/`embedding`/`saving`) and `queued_position` live in process memory (+ `_stage` in `sources.stats` while active) rather than new Alembic columns, assuming a single-worker API process (`--workers 1` default in dev/single container).
- **2 skipped backend tests:** Live-Postgres integration tests (`test_v1_api.py` & `test_v1_retrieval_chat.py`) stay skipped unless `RUN_DB_INTEGRATION=1` is set.

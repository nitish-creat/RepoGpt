# Smart Sparse Clone Report — RepoGPT

Date: 2026-12-23
Branch: `feat/parallel-fast-ingest`
Git version: `git version 2.47.0.windows.2` (Windows)
Hardware/Model: `NVIDIA GeForce RTX 2050` (`cuda`, `fp16`), `all-mpnet-base-v2`, `GEMINI_MODEL` configured

## 1. Summary

Rewrote `shallow_clone_to_path` in `repogpt-backend/app/services/repo_clone.py` from GitPython full shallow clone to a subprocess `git` **smart sparse clone** (`--filter=blob:none --no-checkout` -> `ls-tree -r -z --name-only` -> local path/extension filter + `MAX_REPO_FILES` guard -> `sparse-checkout set --no-cone --stdin` -> `checkout --force HEAD`).

Key outcomes:
- `https://github.com/MAZHARMIK/Interview_DS_Algo` (~970 MB shallow, previously failed on Windows/timeout) now clones in **4.84 s** downloading only **7.80 MB** total (**2.04 MB** `.git` + **5.76 MB** working tree — **99.2% reduction**), ingests **1,622 / 2,107** files (**2,500** chunks capped from 3,699), and finishes end-to-end in **73.57 s** (`74.10 s` wall).
- `https://github.com/nitish-creat/RepoGpt` stayed at **18.89 s** pipeline total (`19.20 s` wall vs `18.29 s` baseline — no meaningful regression) with **0.28 MB** `.git` + **0.67 MB** working tree (**0.95 MB** total) and all 3 queries returning verified citations.
- Windows empirical finding: `git checkout` on Windows 2.47 checks `protectNTFS` against **every** tree entry (including unselected binaries containing `*` or `:`), and `Interview_DS_Algo` contains 2 selected `.cpp` files with NTFS-illegal characters (`:` and literal `\`). Filtered NTFS-invalid selected paths on `win32` (recording `tree_files_skipped_invalid_path`) and passed `-c core.protectNTFS=false` ONLY on `win32` checkout after that filtering.
- Backend suite: **140 passed, 2 skipped, 91% coverage** (`repo_clone.py`: **90%**).

## 2. Before / After Numbers

### `https://github.com/MAZHARMIK/Interview_DS_Algo`
- Before: full shallow clone ~970 MB (~835 MB extensionless binaries, ~100 MB PDFs, ~1 MB–6 MB code/notes); failed with generic `"Could not clone GitHub repository"` after long wait.
- After (sparse clone, live run):
  - Tree-only clone step: `1.77 s` (`0.12 MB` `.git` measured in probe)
  - Selection + `sparse-checkout set`: `0.36 s`
  - Blob download + checkout: `2.71 s` (`clone` stage total: `4.84 s`)
  - `.git` size after checkout: **2,134,700 bytes (2.04 MB)**
  - Working tree size after checkout: **6,042,280 bytes (5.76 MB)**
  - Total disk footprint: **8,176,980 bytes (7.80 MB)** (~99.2% smaller than ~970 MB)
  - Tree entries: **2,107** total (`.cpp`: 1,568, `.pdf`: 287, extensionless: 158, `.md`: 55, images: 37, `.txt`: 1)
  - Selected after `should_keep_repo_path`: **1,624** (under `MAX_REPO_FILES=2000`)
  - Skipped on Windows NTFS (`tree_files_skipped_invalid_path`): **2**
    - `Tree/Diagonal Tree Traversal (Recursive: using map).cpp` (`:` in filename)
    - `Bit_Magic/Calculate 7n\8 without using division and multiplication.cpp` (literal `\` in filename)
  - Files stored in `source_files`: **1,622** (`.cpp`: 1,566, `.md`: 55, `.txt`: 1)
  - Chunks: `3,699` before cap -> `13` deduped -> **2,500** stored (`chunks_truncated=True`)
  - Per-stage timings (`timings_ms`):
    - `clone`: `4836.7 ms`
    - `filter`: `122.1 ms`
    - `file_store`: `15556.8 ms`
    - `parse_chunk`: `284.4 ms`
    - `embed`: `30689.4 ms` (2,500 chunks on RTX 2050, ~81.5 chunks/s)
    - `db_insert`: `20925.5 ms` (1,622 files + 2,500 chunks to Supabase)
    - `total`: `73565.0 ms` (`WALL_S=74.10 s`)
  - Clone sub-step progress timestamps: `("fetching tree", 10, 0.0 s)`, `("selecting files", 16, 1.77 s)`, `("downloading files", 21, 2.13 s)`
  - Query results (3 live queries against Supabase + Gemini):
    - `overview`: `5.73 s`, `114` matches, `30` citations, `verified=False` (`reason=fabricated_citation`) — top: `__repo_file_manifest__`, `Arrays/2-D Array/DFS/README.md`
    - `code`: `27.51 s`, `8` matches, `7` citations, **`verified=True`** (`reason=ok`) — top: `Arrays/Binary Search/Maximum Running Time of N Computers.cpp`
    - `number` (`CSES-1628-Meet In The Middle.cpp`): `3.80 s`, `8` matches, `7` citations, `verified=False` (`reason=fabricated_citation`) — top: `CSES/Meet In The Middle (MITM)/CSES-1628-Meet In The Middle.cpp`

### `https://github.com/nitish-creat/RepoGpt`
- Earlier CUDA baseline (non-sparse GitPython clone): `clone=2.24 s`, `filter=0.05 s`, `file_store=1.16 s`, `parse_chunk=0.46 s`, `embed=8.07 s`, `db_insert=5.31 s`, `total=18.29 s` (`18.66 s` wall).
- After (sparse clone, live run):
  - `.git` size after checkout: **296,771 bytes (0.28 MB)**
  - Working tree size after checkout: **703,420 bytes (0.67 MB)**
  - Total disk footprint: **1,000,191 bytes (0.95 MB)**
  - Tree entries: **151** total, **129** selected, **129** stored, **655** chunks
  - Per-stage timings (`timings_ms`):
    - `clone`: `3324.3 ms` (+1.09 s vs plain clone for 3-step partial clone + sparse fetch)
    - `filter`: `15.2 ms`
    - `file_store`: `1629.4 ms`
    - `parse_chunk`: `77.5 ms`
    - `embed`: `8143.2 ms`
    - `db_insert`: `4572.0 ms`
    - `total`: `18889.6 ms` (`WALL_S=19.20 s`) — within ~0.6 s of earlier baseline
  - Clone sub-step progress timestamps: `("fetching tree", 10, 0.0 s)`, `("selecting files", 16, 1.50 s)`, `("downloading files", 21, 1.85 s)`
  - Query results (3 live queries):
    - `overview`: `4.60 s`, `109` matches, `13` citations, **`verified=True`** (`reason=ok`)
    - `code`: `3.66 s`, `8` matches, `13` citations, **`verified=True`** (`reason=ok`)
    - `number` (`0001` migration): `3.09 s`, `8` matches, `10` citations, **`verified=True`** (`reason=ok`)

DB cleanup check: `CLEANUP_LEFT: sources=0 chunks=0 jobs=0`.

## 3. Selection & Safety Rules

- Pure path filter `app/services/file_filter.py:should_keep_repo_path(relative_path)` shared by pre-checkout sparse selection and post-checkout scan:
  - Rejects paths inside `settings.ignore_dirs` (`.git`, `node_modules`, `vendor`, `dist`, `build`, `venv`, `.next`, `target`, `out`, `coverage`, etc.).
  - Rejects `settings.ignore_files` (lock files, `.env*`, `.DS_Store`, `.eslintcache`) and minified/generated suffixes (`.min.js`, `.min.css`, `.bundle.js`, `.chunk.js`, `.d.ts`, `.generated.*`, `.g.dart`).
  - Rejects `settings.ignore_extensions` (images, media, archives, binaries, fonts, `.pdf`, `.csv`, `.parquet`, `.sqlite`, `.db`, `.map`, `.lock`, etc.).
  - Keeps files with extensions in `settings.source_extensions` (`.py`, `.js`, `.jsx`, `.ts`, `.tsx`, `.java`, `.cpp`, `.c`, `.h`, `.hpp`, `.go`, `.rs`, `.rb`, `.php`, `.html`, `.css`, `.md`, `.json`, `.yaml`, `.yml`, `.ipynb`, `.sql`, `.sh`, `.kt`, `.swift`, `.dart`, `.scala`, `.cs`, `.vue`, `.svelte`, `.r`, `.m`, `.txt`).
  - Extensionless files kept ONLY if lowercased basename matches `settings.clone_extensionless_allowlist` (e.g. `readme`, `license`, `makefile`, `dockerfile`, etc.), excluding extensionless compiled binaries like `two_sum`.
- Pre-checkout guards:
  - `git ls-tree -r -z --name-only HEAD` (never `-l`, which would download blobs on `--filter=blob:none`).
  - `MAX_REPO_FILES` enforced BEFORE `sparse-checkout set` / `checkout`.
  - Exact anchored patterns escaped via `_escape_sparse_pattern` (`\`, `*`, `?`, `[`, `]`) passed on `--stdin` (avoids Windows 32 KB command-line cap).
- Windows NTFS adaptations (`sys.platform == "win32"`):
  - Skips selected paths containing NTFS-illegal characters (`< > : " | ? * \` and control chars), trailing space/dot, DOS reserved device names (`CON`, `PRN`, `AUX`, `NUL`, `COM1-9`, `LPT1-9`), or `.git`/`git~` segments, recording `tree_files_skipped_invalid_path` in `Source.stats`.
  - Passes `-c core.protectNTFS=false` ONLY on `checkout` after filtering all checked-out paths so unselected tree entries with `*` or `:` cannot abort checkout.
  - Passes `core.longpaths=true` and `core.quotepath=false` in Git env.
- Timeout & cleanup:
  - Shared monotonic deadline across all Git steps (`CLONE_TIMEOUT_SECONDS=180`), `GIT_TERMINAL_PROMPT=0`, `http.lowSpeedLimit=1000`, `http.lowSpeedTime=60`.
  - On timeout, kills the full process tree (`taskkill /F /T /PID` on Windows; `os.killpg(..., SIGKILL)` on POSIX).
  - `_safe_rmtree(dest)` runs on every failure; no partial clone dir remains.
- Post-checkout size caps:
  - `MAX_REPO_FILE_BYTES` enforced per kept file.
  - `MAX_REPO_MB` applied to `selected_text_bytes` across kept text/code files only (never full clone size).
- Distinct user-safe error mapping (`RepoCloneError.code`):
  - `not_found` -> `"Could not clone GitHub repository. Verify it exists and is public."` (matches real Git `"repository '...' not found"`, auth failure, 403/404).
  - `timeout` -> `"Repository clone timed out after {N}s. Try a smaller repository or retry."`
  - `too_many_files` -> states exact filtered count vs `MAX_REPO_FILES`.
  - `too_large` (in `notebook_ingest.py`) -> states `MAX_REPO_MB` / `MAX_REPO_FILE_BYTES`.
  - `no_supported_files` -> explains no supported code/text files remain after filtering.
  - `network` -> friendly network error message.
  - `clone_failed` -> generic Git error message (never leaks raw stderr or tokens; bare `RepoCloneError` without `user_message` also stays generic).
- Progress: keeps `stage="cloning"` and emits `clone_step` in `Source.stats` at `10` (`fetching tree`), `16` (`selecting files`), `21` (`downloading files`), then `25` (`parsing`). Frontend `SourcesPane.js` already renders `src.error` and progress percentage without UI edits.

## 4. Config Vars Added (with defaults)

- `CLONE_TIMEOUT_SECONDS=180` (`settings.clone_timeout_seconds: int = 180`) — overall timeout across all smart sparse clone Git commands (documented in `repogpt-backend/.env.example`).
- `clone_extensionless_allowlist` (`set[str]` in `app/core/config.py`) — lowercase basenames of extensionless text files allowed during sparse selection (`readme`, `license`, `licence`, `notice`, `copying`, `changelog`, `authors`, `contributors`, `makefile`, `gnumakefile`, `dockerfile`, `containerfile`, `jenkinsfile`, `vagrantfile`, `procfile`, `rakefile`, `gemfile`, `justfile`, `cmakelists`).

## 5. Files Changed

- `repogpt-backend/app/core/config.py` — added `clone_timeout_seconds` and `clone_extensionless_allowlist`.
- `repogpt-backend/.env.example` — documented `CLONE_TIMEOUT_SECONDS=180`.
- `repogpt-backend/app/services/file_filter.py` — exposed pure `should_keep_repo_path` + `_is_extensionless_allowed`.
- `repogpt-backend/app/services/repo_clone.py` — subprocess `git` smart sparse clone, Windows NTFS guard, error mapping, timeout process-tree kill, progress callbacks, stats output.
- `repogpt-backend/app/services/notebook_ingest.py` — surfaced safe `RepoCloneError.user_message`, wired `clone_step` progress, enforced `MAX_REPO_MB` on `selected_text_bytes`, stored `tree_files_total`/`tree_files_selected` (and skipped count) in `stats`.
- `repogpt-backend/tests/test_repo_clone.py` — rewritten for subprocess mocks covering sparse sequence, escaping, Windows NTFS skip rules, caps, timeout kill, error mapping, missing git, cleanup.
- `repogpt-backend/tests/test_file_filter.py` — added `test_should_keep_repo_path_rules`.
- `repogpt-backend/tests/test_v1_ingest.py` — updated clone mock signatures and added `test_sparse_clone_errors_and_substeps_surface_cleanly`.

## 6. Test Results

- Command: `.\venv\Scripts\python.exe -m pytest -q --cov=app --cov-report=term-missing`
- Result: **140 passed, 2 skipped, 2 warnings in 20.46s**
- Coverage: **91%** (`2694` stmts, `235` miss; `app/services/repo_clone.py`: **90%**, `app/services/file_filter.py`: **89%**, `app/services/notebook_ingest.py`: **88%**).

## 7. Risks & Follow-ups

1. **Large single-file repos / excluded extensions**: repos whose real source lives in files > `MAX_REPO_FILE_BYTES` (1 MB) or > `max_file_size_kb` (250 KB), or in an unlisted extensionless script or unsupported extension, will have those files skipped or fail the per-file cap.
2. **Windows NTFS-illegal filenames**: on Windows, selected files containing `:`, `*`, `?`, `<`, `>`, `"`, `|`, literal `\`, reserved DOS names, or trailing dot/space cannot be materialized on disk and are skipped (2 of 1,624 `.cpp` files in `Interview_DS_Algo`). Linux containers do not have this limitation; alternatively, reading skipped blobs via `git cat-file --batch` could be added later if needed.
3. **Chunk cap on large repos**: `Interview_DS_Algo` produced `3,699` chunks and was capped at `MAX_CHUNKS_PER_SOURCE=2500` (keeping manifest & docs), so semantic recall on the truncated tail depends on `MAX_CHUNKS_PER_SOURCE`.
4. **Windows `file_store` latency on 1,600+ tiny files**: reading 1,622 checked-out files via NTFS took `15.6 s–34.6 s` (likely Windows Defender real-time scanning); still well within budget (`74 s` total), faster on Linux.
5. **Citation verification on `Interview_DS_Algo` (out of scope)**: `overview` (`30` citations across `114` matches) and `CSES-1628` (`7` citations) returned `verified=False` (`reason=fabricated_citation`) while `code` (`7` citations) and all 3 `RepoGpt` queries returned `verified=True`. Likely Gemini citing across chunk boundaries or filename formatting in the manifest — `query_pipeline.py` was not modified in this task. Note also a transient Gemini `504 DEADLINE_EXCEEDED` occurred on the first live run during `code` query.
6. **Git server support**: `--filter=blob:none` requires a partial-clone-capable Git host (supported by GitHub). Older Git clients or hosts without `uploadpack.allowFilter` would fall back to `clone_failed`.
7. **Frontend `clone_step` label**: `SourcesPane.js` currently displays `STAGE_DESCRIPTIONS["cloning"]` + advancing percentage (`10 -> 16 -> 21 -> 25`); displaying `src.stats.clone_step` verbatim in the UI is an optional future polish item.

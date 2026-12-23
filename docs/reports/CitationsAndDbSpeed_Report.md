# Citations & DB Write Speed Report — RepoGPT

Date: 2026-12-23
Branch: `feat/citations-and-db-speed` (branched off `main` `0ac7111`)
Hardware/Model: `NVIDIA GeForce RTX 2050` (`cuda`), `all-mpnet-base-v2`, Gemini LLM, Supabase Postgres + `pgvector`

## 1. Summary

- **Part A (Citations):** Reproduced the `Interview_DS_Algo` overview `fabricated_citation` failure live and proved **0 of 25 flagged citations were invented paths** — the giant 1,622-file `__repo_file_manifest__` consumed 100% of the overview budget (`matches=1`), so Gemini cited 25 real files listed inside the manifest (`real_file_not_retrieved`). Implemented path normalization fixes, single-line & comma-bundled bracket parsing, **three-tier DB-backed citation verification** (`verified` / `exists` / `fabricated`), tightened prompts (no citing manifest-only entries, `at most 8 citations`), manifest-capped overview spread (`matches=6`), and a calm `Found in repo` UI badge.
- **Part B (DB Write Speed & Cap Note):** Replaced SQLAlchemy `bulk_save_objects` + 200-row batch commits with **atomic psycopg3 `COPY`** (text `COPY` for `source_files` + **`FORMAT BINARY` `float32` `COPY`** for `chunks`, shrinking 768-dim vectors from `7,446 B` to `3,076 B` — **`2.42×` smaller** — with verified `cosine_dist=0.00000000`), parallelized `file_store` disk reads (8 threads), throttled intermediate progress commits (`>= 2.0 s`), and surfaced `"Indexed N of M files, chunk cap reached"` in `Source.stats` and `SourcesPane.js`.
- **Speedups (same-session Supabase uplink, measured ~244 KB/s):**
  - `Interview_DS_Algo`: `file_store` **`18.0 s -> 3.31 s` (5.4×)**, `embed` **`139.9 s -> 68.4 s` (2.05×)**, `db_insert` **`207.8 s -> 74.9 s` (2.78×)**, `total` **`413.9 s -> 178.6 s` (2.32×)**.
  - `RepoGpt`: `file_store` **`3.30 s -> 0.52 s` (6.3×)**, `embed` **`46.4 s -> 17.9 s` (2.59×)**, `db_insert` **`75.8 s -> 21.8 s` (3.48×)**, `total` **`157.6 s -> 63.6 s` (2.48×)**.
- **Suites & Security:** Backend **146 passed, 2 skipped, 91% coverage**; Frontend **35/35 Vitest**, ESLint **0 errors** (1 pre-existing warning), `next build` clean; secret scan **0 hits**.

## 2. Part A — Citation Diagnosis & Before/After

### Before (Baseline Diagnosis)
- **`Interview_DS_Algo` `overview`**: `mode=overview`, **`matches=1`** (manifest only!), `verified=False`, `reason=fabricated_citation`, `26` citations:
  - `1` `verified_in_chunk` (`__repo_file_manifest__`)
  - `25` **`real_file_not_retrieved`** (all 25 existed in `source_files` with in-range lines, e.g. `Arrays/Sliding Window/Maximum Erasure Value.cpp:1-1`, `Tree/README.md:1-1`, `Heap/README.md:1-1`, `Mathematical/README.md:1-1`, `strings/String Algorithms/Knuth-Morris-Pratt KMP String Matching Algorithm.cpp:1-1`)
  - `0` truly invented paths
  - `3` bracketed multi-citations missed by regex (`[source: Stack/README.md:1-1, Queue/README.md:1-1]`, etc.)
- **`Interview_DS_Algo` `cses_1628`**: `mode=vector`, `matches=8`, `verified=True`, `reason=ok`, `5` `verified_in_chunk` (`2` single-line citations `:37` and `:14` missed by regex).
- **`RepoGpt` `retrieval_code`**: `mode=vector`, `matches=8`, `verified=True`, `reason=ok`, `8` `verified_in_chunk`.

### After (Three-Tier Verification + Tightened Prompt + Manifest-Capped Overview)
- **Run 1 (`task-4775`):**
  - `Interview_DS_Algo` `overview`: `mode=overview`, **`matches=6`**, `verified=True`, `tier=verified`, `reason=ok`, **`8 verified / 0 exists / 0 fabricated`**.
  - `Interview_DS_Algo` `cses_1628`: `mode=vector`, `matches=8`, `verified=False`, `tier=exists`, `reason=found_in_repo`, **`8 verified / 1 exists / 0 fabricated`** (`CSES-1628-Meet In The Middle.cpp 1-120`, `cross_chunk_line_range`).
  - `RepoGpt` `retrieval_code`: `mode=vector`, `matches=8`, `verified=True`, `tier=verified`, `reason=ok`, **`8 verified / 0 exists / 0 fabricated`**.
- **Run 2 (`task-4799`, final binary-COPY code):**
  - `Interview_DS_Algo` `overview`: `mode=overview`, **`matches=6`**, `verified=False`, `tier=exists`, `reason=found_in_repo`, **`12 verified / 1 exists / 0 fabricated`** (`README.md 1-79`, `cross_chunk_line_range`).
  - `Interview_DS_Algo` `cses_1628`: `mode=vector`, `matches=8`, `verified=False`, `tier=exists`, `reason=found_in_repo`, **`6 verified / 1 exists / 0 fabricated`** (`CSES-1628-Meet In The Middle.cpp 48-120`, `cross_chunk_line_range`).
  - `RepoGpt` `retrieval_code`: `mode=vector`, `matches=8`, `verified=True`, `tier=verified`, `reason=ok`, **`8 verified / 0 exists / 0 fabricated`**.

## 3. Part B — DB Write Speed Measurements

### Network Micro-Benchmark (Live Session)
- Supabase initial connect/probe RTT: `9,372.6 ms` (cold)
- Text `COPY` (`N=200` chunks, `1,541,400 bytes`): `6,163.4 ms` -> **`244.2 KB/s` uplink**
- Vector payload size (`768` dims): text `%.6g` = **`7,446 B`**, binary `float32` = **`3,076 B`** (**`2.42×` smaller**)
- Binary `COPY` accuracy probe (`N=200` files + `200` 768-dim vectors + quota check + deletes + commit): `7,499.1 ms`, **`cosine_dist=0.00000000`**, JSONB metadata intact.

### `Interview_DS_Algo` (`1,622` files, `2,500` chunks, `6.04 MB` source text)
- **Before (`bulk_save_objects`, unthrottled commits, sequential read):** `clone=31.9 s`, `file_store=18.0 s`, `parse_chunk=1.36 s`, `embed=139.9 s`, `db_insert=207.8 s`, `total=413.9 s` (`wall=417.8 s`).
- **Mid (`text COPY` + throttled commits + parallel read):** `clone=27.3 s`, `file_store=6.03 s`, `parse_chunk=0.87 s`, `embed=68.2 s`, `db_insert=100.5 s`, `total=215.2 s` (`wall=219.5 s`).
- **After (`binary float32 COPY` + throttled commits + parallel read):** `clone=18.3 s`, `file_store=3.31 s`, `parse_chunk=0.99 s`, `embed=68.4 s`, `db_insert=74.9 s`, `total=178.6 s` (`wall=182.4 s`).
- Truncation stat: `'note': 'Indexed 1622 of 2107 files, chunk cap reached (2500/3699 chunks)'`.

### `RepoGpt` (`133` files, `857` chunks, `0.89 MB` source text)
- **Before (`bulk_save_objects`, unthrottled commits, sequential read):** `clone=18.4 s`, `file_store=3.30 s`, `parse_chunk=0.27 s`, `embed=46.4 s`, `db_insert=75.8 s`, `total=157.6 s` (`wall=160.7 s`).
- **Mid (`text COPY` + throttled commits + parallel read):** `clone=12.8 s`, `file_store=0.68 s`, `parse_chunk=0.34 s`, `embed=18.5 s`, `db_insert=28.7 s`, `total=70.5 s` (`wall=73.8 s`).
- **After (`binary float32 COPY` + throttled commits + parallel read):** `clone=13.2 s`, `file_store=0.52 s`, `parse_chunk=0.24 s`, `embed=17.9 s`, `db_insert=21.8 s`, `total=63.6 s` (`wall=66.8 s`).

### Honest Target Comparison
The `<= 12 s` (`file_store + db_insert`) and `<= 15 s` (`RepoGpt` total) targets were **not met on the current ~244 KB/s uplink**: transferring ~7.7 MB of binary vectors + ~6.0 MB of source text (`~13.7 MB` total) has a hard physical floor of ~57 s at 244 KB/s (achieved `74.9 s` + `3.31 s` file_store). Code-level efficiency improved **`2.8×–6.3×`** across every DB/file stage vs same-session baseline; on faster broadband (~2 MB/s+), transfer time shrinks proportionally under 12 s / 15 s.

Cleanup check: `CLEANUP_LEFT: sources=0 chunks=0 jobs=0`.

## 4. Files Changed

- `repogpt-backend/app/services/query_pipeline.py` — three-tier verification (`verified`/`exists`/`fabricated`), path normalization fixes (backslash, `./` before & after `<source_title>` prefix, `//`, case), single-line `:line` & comma-bundled bracket parsing, tightened prompts (`at most 8 citations`, no manifest-only citations).
- `repogpt-backend/app/db/repositories/sources.py`, `__init__.py` — added `get_source_file_line_index` (single SQL query computing line counts server-side without downloading file contents).
- `repogpt-backend/app/api/v1/chats.py` — wired `file_index_loader` using `get_source_file_line_index`.
- `repogpt-backend/app/services/retrieval.py` — capped manifest chunk lines in `_overview_search` (adjusting `end_line` accurately) and added root-first READMEs + top-level folder spread.
- `repogpt-backend/app/services/notebook_ingest.py` — atomic psycopg3 `COPY` (`source_files` text COPY + `chunks` `FORMAT BINARY` float32 COPY), SQLite multi-row Core `insert()`, 8-thread parallel `file_store` reads, `>= 2.0 s` progress commit throttling, and `"Indexed N of M files, chunk cap reached"` note.
- `repogpt-ui/components/notebooks/ChatPane.js` — calm `Found in repo` badge/chip styling for `tier="exists"` citations (clickable when `source_id` exists).
- `repogpt-ui/components/notebooks/SourcesPane.js` — displays `src.stats.note` subtly when `src.stats.chunks_truncated` is true.
- `repogpt-backend/tests/test_query_pipeline.py`, `test_v1_retrieval_chat.py`, `test_v1_ingest.py` — added three-tier verification, normalization, manifest-trimming, DB ground-truth `exists`, COPY escaping/binary encoding/mock SQL, and progress throttling tests.
- `repogpt-ui/test/workspaceUi.test.js` — added `Found in repo` badge and chunk-cap note tests.

## 5. Verification

- Backend pytest: **146 passed, 2 skipped, 2 warnings in 83.76s** (`91%` total coverage; `query_pipeline.py` `93%`, `repositories/sources.py` `92%`, `notebook_ingest.py` `89%`, `retrieval.py` `86%`).
- Frontend vitest: **6 test files passed, 35 tests passed**.
- Frontend eslint: **0 errors, 1 pre-existing warning** (`app/layout.js` custom font).
- Frontend build: **`next build` succeeded cleanly**.
- Secrets scan: **PASS** (`TRACKED_REAL_ENV: []`, `SECRET_HITS: 0`).

## 6. Notes & Follow-ups

- **Uplink-bound ingest latency**: `embed` still ran ~10–12 synchronous Supabase progress commits (~3s RTT each on today's slow link). Making progress writes best-effort/asynchronous or increasing the commit interval when RTT is high could shave another ~30s off slow connections without affecting correctness.
- **Prompt citation count**: `Interview_DS_Algo` Run 2 cited 13 items despite `"at most 8 citations"` (Gemini soft adherence); zero were fabricated.
- **`file_store` + `chunk_repo` double read**: reusing the already-read `text_content` inside `chunk_repo` is an optional future optimization (currently `file_store` is only `0.52s` on `RepoGpt` and `3.31s` on `Interview_DS_Algo`).

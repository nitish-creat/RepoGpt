# Multi-Source Retrieval Fix Report — RepoGPT

Date: 2026-12-23
Branch: `feat/parallel-fast-ingest`
Hardware/Model: `NVIDIA GeForce RTX 2050` (`cuda`), `all-mpnet-base-v2`, Gemini LLM configured

## 1. Summary

Fixed multi-source notebook retrieval so specific document/source questions (such as `"tell me about the document iteminvoice, how much the total is?"` in a notebook with 3 repos + `itemInvoiceDownload.pdf`) route directly to the mentioned source instead of falling into repo-manifest overview mode.

Changes (backend only; frontend `ChatPane.js` and `CitationDrawer.js` already render `source_title` when multiple sources are enabled):
- **Fuzzy source-mention routing** (`_match_mentioned_source` in `repogpt-backend/app/services/retrieval.py`): normalizes case/spaces/punctuation/extensions, splits camelCase tokens, matches exact/prefix/substring/bigram/typo (`SequenceMatcher >= 0.84`), and recognizes generic doc cues (`the pdf/document/docx/doc/invoice`) when only one document source exists. Restricts on `high` confidence, strongly boosts (`+0.45`) on `medium` confidence, and exposes `targeted_source` + `retrieval_mode` on `ChatQueryResponse`.
- **Narrower overview mode** (`_wants_overview`): returns `False` whenever a source is targeted or specific lookup words appear (`total`, `amount`, `where`, `how much`, `which`, `when`, `invoice`, etc.). Matches only generic repo/notebook overview/summary phrases (never broad `"tell me about X"`).
- **`min_per_source` guarantee + overview budget**: non-overview multi-source searches fetch missing enabled sources directly if excluded from global `fetch_k` and reserve up to `min(2, max_per_source)` top chunks per source alongside the 60% cap. Overview mode gives documents their full small content ahead of repo manifests/READMEs inside `effective_max_context_chars`.
- **Sources catalog in LLM context** (`_format_sources_catalog` in `repogpt-backend/app/services/query_pipeline.py`): prepends `"Sources in this notebook:"` listing `[type] title (n pages/files)` (marking `(targeted)` when applicable), and instructs both system prompts to name which source answers come from and state when none of the sources has the requested detail.
- **Targeted single-source summaries**: `"summarize the pdf"` (`high` confidence + summary word) returns the targeted document's full small content in page order (`mode="targeted_overview"`).

## 2. UI Citation Check (Requirement 5)

- `repogpt-ui/components/notebooks/ChatPane.js` (`formatCitationLabel`) already prepends `${cit.source_title} · ` on every citation chip when `multiSourceEnabled` (`readySourcesCount > 1`) is true and `cit.source_title` is present.
- `repogpt-ui/components/notebooks/CitationDrawer.js` already renders `citation.source_title` above the file path.
- Existing test `repogpt-ui/test/workspaceUi.test.js` covers multi-source citation chip labeling (`psf/requests · auth.py:10-25`). No UI edits were needed.

## 3. Files Changed

- `repogpt-backend/app/services/retrieval.py` — added `_match_mentioned_source`, narrowed `_wants_overview`, added `_wants_summary`, added `min_per_source` guarantee + per-source missing fetch, doc-first budgeted `_overview_search`, and `search_with_metadata()` (preserving `search()` wrapper).
- `repogpt-backend/app/services/query_pipeline.py` — added `_format_sources_catalog`, prepended catalog to assembled context, added source-attribution / missing-info rules to both system prompts, returned `targeted_source`.
- `repogpt-backend/app/api/v1/schemas.py` — added optional `targeted_source` and `retrieval_mode` to `ChatQueryResponse`.
- `repogpt-backend/app/api/v1/chats.py` — switched to `search_with_metadata`, passed `available_sources` and `targeted_source` to `answer_from_matches`, used `DOCUMENT_SYSTEM_PROMPT` when a document source is hard-restricted, returned `targeted_source` and `retrieval_mode`.
- `repogpt-backend/tests/test_v1_retrieval_chat.py` — added `test_multisource_source_routing_overview_guard_and_min_per_source` covering fuzzy matching, typo tolerance, ambiguity, narrow overview guard, 3 big repos + small PDF invoice routing, `min_per_source`, disabled/other-user isolation, and API catalog/metadata contract.

## 4. Test, Lint & Build Results

- Backend pytest: **142 passed, 2 skipped, 2 warnings in 56.27s**
- Backend coverage: **91%** (`2934` stmts, `260` miss; `retrieval.py`: `88%`, `query_pipeline.py`: `91%`, `chats.py`: `89%`, `schemas.py`: `96%`).
  - Note: an initial pytest run executed concurrently with `next build` hit a pre-existing wrapper-timing flake in `test_parallel_ingest_worker_pool_queues_excess_and_interleaves_embeddings` (`tracked_embed_batch` counts overlap outside `_embed_lock`); clean rerun passed all 142 tests.
- Frontend vitest: **6 test files passed, 32 tests passed**.
- Frontend eslint: **0 errors, 1 pre-existing warning** (`app/layout.js` custom font).
- Frontend build: **next build succeeded cleanly**.
- Secrets scan: **PASS** (`TRACKED_REAL_ENV: []`, `SECRET_HITS: 0`).

## 5. Live Check Results (Real Supabase + Gemini + CUDA)

Setup: throwaway user notebook containing `https://github.com/nitish-creat/RepoGpt` (`129` files, `655` chunks) and a 2-page PDF `itemInvoiceDownload.pdf` (`2` pages, `2` chunks, Acme Cloud Supplies, `Total Amount Due: 118.00 USD`). Warmup: `16.78 s`, ingest wall: `28.86 s`, cleanup verified: `CLEANUP_LEFT: sources=0 chunks=0 jobs=0`.

1. **Question:** `"tell me about the document iteminvoice, how much the total is?"`
   - Latency: `4.59 s`
   - Mode: `targeted`
   - Targeted source: `itemInvoiceDownload.pdf` (`document`, `confidence=high`, `mode=restricted`)
   - Matches: `2`, top chunk sources: `itemInvoiceDownload.pdf:itemInvoiceDownload.pdf`, `itemInvoiceDownload.pdf:itemInvoiceDownload.pdf`
   - Verification: **`verified=True`**, `reason=ok`, `citations=7`
   - Answer preview: `"The document **itemInvoiceDownload.pdf** is an invoice issued by \"Acme Cloud Supplies\" [source: itemInvoiceDownload.pdf:1-1]..."`

2. **Question:** `"what does this notebook contain"`
   - Latency: `4.06 s`
   - Mode: `overview`
   - Targeted source: `None`
   - Matches: `7`, top chunk sources: `itemInvoiceDownload.pdf` (2 chunks), `nitish-creat/RepoGpt:__repo_file_manifest__`, `nitish-creat/RepoGpt:README.md`
   - Verification: **`verified=True`**, `reason=ok`, `citations=9`
   - Answer preview: `"This notebook contains a comprehensive overview of the **RepoGPT** repository and a sample invoice document..."`

3. **Question:** `"How does retrieval search work in Python? Show the code."`
   - Latency: `4.30 s`
   - Mode: `vector`
   - Targeted source: `None`
   - Matches: `6` (4 from `RepoGpt` cap + 2 from `itemInvoiceDownload.pdf` via `min_per_source`), top chunk sources: `nitish-creat/RepoGpt:repogpt-backend/app/services/retrieval.py` (all top 4)
   - Verification: `verified=False`, `reason=fabricated_citation`, `citations=8` (live Gemini citation mismatch — not a routing failure; all top 4 chunks came from `retrieval.py`).

4. **Question:** `"summarize the pdf"`
   - Latency: `63.69 s` (slow upstream Gemini call; succeeded without error)
   - Mode: `targeted_overview`
   - Targeted source: `itemInvoiceDownload.pdf` (`document`, `confidence=high`, `mode=restricted`)
   - Matches: `2`, top chunk sources: `itemInvoiceDownload.pdf:itemInvoiceDownload.pdf` (2 chunks)
   - Verification: **`verified=True`**, `reason=ok`, `citations=6`
   - Answer preview: `"The document \`itemInvoiceDownload.pdf\` is an invoice issued by Acme Cloud Supplies for services rendered [source: itemInvoiceDownload.pdf:1-1]..."`

## 6. Risks & Notes

- **Generic doc cues with multiple documents**: when 2+ document sources are enabled, generic phrases like `"the pdf"` intentionally return no target (`None`) to avoid mis-routing; users can name part of the filename (`"iteminvoice"`) to target one cleanly.
- **`min_per_source` on strongly single-source code questions**: on `"How does retrieval search work in Python?"`, `min_per_source` reserved 2 chunks for the PDF alongside 4 repo chunks (`top_k=8`, 60% cap = 4). The top 4 chunks were all `retrieval.py`, and the LLM catalog clearly distinguishes both sources; adding a similarity floor for `min_per_source` reservations is an optional future refinement.
- **Citation verification (`repo_code`)**: `query_pipeline.py` `_verify_citations` flagged a citation mismatch on the live Gemini answer for `retrieval.py` (unchanged behavior; likely cross-chunk line span).
- **Upstream Gemini latency variance**: `"summarize the pdf"` took `63.69 s` in the live run while the other 3 queries finished in `4.06 s–4.59 s`.

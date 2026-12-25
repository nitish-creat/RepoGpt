# RepoGPT — 2-Minute Live Demo Script

A tight, repeatable live walkthrough showcasing grounded multi-source Q&A, clickable citations, deterministic Studio diagrams, and measured RAG quality.

---

## 3 Fast, Great-Looking Sample Inputs

Pre-stage one notebook before recording (optional, since CPU Space ingest takes ~20–60s per small repo) or live-ingest any of these small public repos + docs:

1. **`https://github.com/nitish-creat/RepoGpt`** *(self-host meta demo — ~20–30s ingest)* paired with **`docs/ARCHITECTURE.md`** (upload as Markdown doc)
2. **`https://github.com/pallets/click`** *(clean Python CLI architecture, fast shallow clone, rich `ast` call graph)*
3. **`https://github.com/encode/httpx`** *(well-organized async/sync Python codebase with clear modules)*

---

## Timed Script (2 Minutes Total)

### `0:00 – 0:20` · Workspace Creation & Concurrent Ingestion
- Open `/` -> briefly highlight the hero, measured eval stats (`88.6% Hit@3`, `99.5% Verified Citations`, `82.9% Faithfulness`), and click **Start for free** (signed in with GitHub).
- In `/app`, click **New notebook** -> name it *"RepoGPT Architecture & Docs"*.
- Add `https://github.com/nitish-creat/RepoGpt` in **Sources** and upload `docs/ARCHITECTURE.md` alongside it; point out concurrent progress chips (`Queued` / `Processing` / `Ready`) and source enable toggles.

### `0:20 – 0:40` · Auto Overview & Suggested Questions
- In **Studio** (right pane), show the automatically generated **Overview** summary covering both sources.
- Click one **Suggested Question** pill (e.g., *"How does three-tier citation verification validate LLM links?"*) to fire a grounded query directly into Chat.

### `0:40 – 1:15` · Cited Multi-Source Chat + Citation Drawer
- Point to the `Verified` badge on the reply and click a **`[source: ...]`** citation chip (e.g., `query_pipeline.py` lines `105-145`).
- Show the **Citation Drawer** sliding open with the exact indexed lines highlighted (`found in retrieved chunk` / `verified`).
- Ask a document-targeted follow-up (*"According to ARCHITECTURE.md, what is stored in artifacts?"*) to demonstrate multi-source routing + page/section citations.

### `1:15 – 1:45` · Mind Map & Deterministic Architecture Diagram
- Switch to **Mind Map** in Studio, click **Generate**, open full-screen view, collapse/expand nodes, and click **Fit view**.
- Switch to **Architecture**, generate for the GitHub repo, highlight **deterministic edges** (Python `ast` / static imports, not LLM-invented arrows), filter layers, click a module node -> drill down to its file list -> click a file to inspect source or click **Ask about module**.

### `1:45 – 2:00` · Notes, Briefing & Engineering Rigor Close
- Pin the best answer via **Save to Notes**, click **Generate Briefing** across saved notes, and close by pointing to `/privacy`, one-click **Delete my data**, and the Day 9 benchmark numbers (`88.6% Hit@3`, `99.5% Verified Citations`, `0% fabricated on answerable set` in `docs/EVAL.md`).

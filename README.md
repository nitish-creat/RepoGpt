# RepoGPT

Chat with GitHub repos and documents; source-grounded answers with file/line citations.

---

## Features

- **Repository Chat with Verified Citations:** Paste any public GitHub repository URL, ask questions in natural language, and click `[source: file:start-end]` citations to inspect the exact source file.
- **Document Analyzer:** Upload PDF, DOCX, TXT, or Markdown files (up to 10 MB) and ask factual or analytical questions with page/section-pinned citations (`filename · p.X`).
- **Multi-Provider LLM Layer:** Supports local **Ollama**, **Google Gemini**, and **Groq** with configurable context budgets, overload failover, and automatic Ollama fallback.
- **In-App Source File Viewer:** Inspect full repository files with line numbers and copy support directly alongside the chat and 3D knowledge graph.
- **Persistent Chat History:** Client-side conversation history per repository/document with instant switching and full backend + storage cleanup on delete.

---

## Tech Stack

- **Frontend (`repogpt-ui`):** Next.js 16 (App Router, Turbopack), React 19, Tailwind CSS v4, Lucide React, Three.js
- **Backend (`repogpt-backend`):** FastAPI, Pydantic Settings, ChromaDB, `sentence-transformers` (`all-mpnet-base-v2`), GitPython, `pypdf`, `python-docx`, `ollama`, `google-genai`, `groq`
- **Testing:** `pytest` + `pytest-cov` (backend), `vitest` (frontend)

---

## Architecture Overview

```text
GitHub URL / Document (PDF, DOCX, TXT, MD)
  │
  ▼
Ingest & Filter (GitPython / pypdf / python-docx)
  │
  ▼
AST Parse (Python) & Chunking
  │
  ▼
Local Embeddings (all-mpnet-base-v2) ──▶ ChromaDB (per-source collection)
                                              │
User Question + Chat History ─────────────────┴──▶ Similarity Search + Context Assembly
                                                          │
                                                          ▼
                                             LLM Provider (Ollama / Gemini / Groq)
                                                          │
                                                          ▼
                                             Citation Verification ──▶ Chat UI
```

---

## Local Setup (Windows PowerShell)

### 1. Backend (`repogpt-backend`)

```powershell
cd repogpt-backend
python -m venv venv
.\venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env
```

Edit `repogpt-backend/.env` to choose your LLM provider (defaults to local Ollama), then start the API server:

```powershell
.\venv\Scripts\uvicorn.exe app.main:app --reload --reload-dir app --port 8000
```

- API docs: `http://localhost:8000/docs`
- Health check: `http://localhost:8000/health`
- Provider status: `GET http://localhost:8000/api/llm/status`

### 2. Frontend (`repogpt-ui`)

```powershell
cd repogpt-ui
npm install
Copy-Item .env.local.example .env.local
npm run dev
```

Open `http://localhost:3000`.

---

## Environment Variables

See [repogpt-backend/.env.example](repogpt-backend/.env.example) and [repogpt-ui/.env.local.example](repogpt-ui/.env.local.example) for full templates and defaults. Never commit `.env` or `.env.local`.

- **Backend (`repogpt-backend/.env`):** `LLM_PROVIDER`, `LLM_FALLBACK_TO_OLLAMA`, `LLM_TIMEOUT_SECONDS`, `OLLAMA_HOST`, `OLLAMA_MODEL`, `GEMINI_API_KEY`, `GEMINI_MODEL`, `GROQ_API_KEY`, `GROQ_MODEL`, `MAX_CONTEXT_CHARS`, `MAX_CONTEXT_CHARS_GEMINI`, `MAX_CONTEXT_CHARS_GROQ`, `REPOS_STORAGE_DIR`, `DOCUMENTS_STORAGE_DIR`, `CHROMA_PERSIST_DIRECTORY`, `MAX_UPLOAD_MB`, `EMBEDDING_MODEL`
- **Frontend (`repogpt-ui/.env.local`):** `NEXT_PUBLIC_API_URL`

---

## Running Tests

### Backend
```powershell
cd repogpt-backend
.\venv\Scripts\pytest.exe tests\ --cov=app --cov-report=term-missing
```

### Frontend
```powershell
cd repogpt-ui
npm test
npm run build
```

---

## Project Structure

```text
RepoGPT/
├── README.md
├── RepoGPT_Project_Handoff.md
├── docs/
│   ├── prompts/
│   └── reports/
├── repogpt-backend/
│   ├── app/
│   │   ├── core/          # Settings and environment configuration
│   │   ├── routers/       # ingest, documents, query, files, llm_status
│   │   ├── scripts/       # Utility CLI helpers
│   │   └── services/      # clone, filter, AST, chunker, embeddings, vector store, LLM, RAG
│   ├── storage/           # Local repos, uploaded docs, ChromaDB (gitignored)
│   └── tests/             # pytest suite
└── repogpt-ui/
    ├── app/               # Marketing landing (/), ingest (/app), /processing, /chat, previews
    ├── components/        # Marketing components, Sidebar, TopNav, MessageContent, backgrounds
    └── lib/               # API client, chatHistory, Three.js scene hook, marketing content
```

---

## Roadmap

- Persistent database + user authentication
- Interactive notebook workspace
- Mind map & live architecture graph generation
- Production cloud deployment

---

## License

MIT License (placeholder — add `LICENSE` file before public distribution).

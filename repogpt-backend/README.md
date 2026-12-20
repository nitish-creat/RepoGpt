# RepoGPT Backend

FastAPI backend implementing the full RAG pipeline for RepoGPT — code repository ingestion, multi-format document analysis, and multi-provider LLM generation.

## Setup

```bash
python -m venv venv
venv\Scripts\activate      # Windows  OR  source venv/bin/activate (Mac/Linux)
pip install -r requirements.txt
copy .env.example .env     # Windows  OR  cp .env.example .env     (Mac/Linux)
```

## LLM Provider Setup

RepoGPT supports **Ollama** (default local model), **Google Gemini**, and **Groq**. Switching `LLM_PROVIDER` in `.env` is all that is required.

### 1. Ollama (Default — 100% Local & Free)
1. Install Ollama: https://ollama.com/download
2. Pull the model: `ollama pull llama3.1:8b`
3. In `.env`:
   ```bash
   LLM_PROVIDER=ollama
   OLLAMA_HOST=http://localhost:11434
   OLLAMA_MODEL=llama3.1:8b
   ```

### 2. Google Gemini (Cloud)
1. Obtain an API key from Google AI Studio (free tier available).
2. In `.env`:
   ```bash
   LLM_PROVIDER=gemini
   GEMINI_API_KEY=your_gemini_api_key_here
   GEMINI_MODEL=gemini-2.5-flash
   LLM_FALLBACK_TO_OLLAMA=true
   ```

### 3. Groq (Cloud — Fast Inference)
1. Obtain an API key from Groq Console (free tier available).
2. In `.env`:
   ```bash
   LLM_PROVIDER=groq
   GROQ_API_KEY=your_groq_api_key_here
   GROQ_MODEL=llama-3.3-70b-versatile
   LLM_FALLBACK_TO_OLLAMA=true
   ```

*Note: With `LLM_FALLBACK_TO_OLLAMA=true`, transient rate-limit (429) or cloud provider downtime (503) errors will automatically retry once on local Ollama.*

---

## Run

```bash
# Recommended (watches app/ directory only, avoiding infinite reload loops on storage/):
uvicorn app.main:app --reload --reload-dir app --port 8000

# Or via the runner script:
python run.py
```

- Server: `http://localhost:8000`
- Interactive docs: `http://localhost:8000/docs`
- Health check: `http://localhost:8000/health`
- LLM provider status: `GET /api/llm/status`

---

## Structure

```
app/
  main.py                    - FastAPI app entrypoint, CORS, router registration
  core/
    config.py                - all settings, provider budgets & ignore rules in one place
  routers/
    ingest.py                - POST /api/ingest/repo  (clone, filter, AST parse, embed, store)
    documents.py             - POST /api/documents/upload (PDF, DOCX, TXT, MD with 10MB streaming cap)
    query.py                 - POST /api/query        (similarity search, context build, citation check)
    files.py                 - GET /api/repo/{id}/file, DELETE /api/repo/{id}
    llm_status.py            - GET /api/llm/status    (reports active provider & configuration status)
  services/
    repo_clone.py            - Clones GitHub repo locally (idempotent, Git stall timeout)
    file_filter.py           - Filters out noise (.git, node_modules, lockfiles)
    ast_parser.py            - Parses Python into function/class blocks via AST
    document_loader.py       - Extracts clean text from PDF (pypdf), DOCX (python-docx), TXT, MD
    chunker.py               - Turns AST blocks or document pages into chunks
    embeddings.py            - Text to vectors via sentence-transformers (shared singleton)
    vector_store.py          - ChromaDB storage & search (per-repo isolation, number-match boost, overview mode)
    llm.py                   - Multi-provider abstraction (Ollama, Gemini, Groq) with fallback
    query_pipeline.py        - Context assembly, LLM prompting, anti-hallucination citation verification
    file_reader.py           - Path-traversal protected file viewer reader
```

---

## API Upload Limits & Security Controls

- **Document Ingest (`POST /api/documents/upload`):**
  - **10 MB streaming size cap:** Streamed chunk-by-chunk to disk without loading entire payloads into memory. Rejects files larger than 10MB with HTTP 413.
  - **Magic-byte verification:** Rejects disguised executables/scripts. Validates `%PDF-` for PDFs and `PK\x03\x04` for DOCX.
  - **Encrypted/Scanned PDF guard:** Rejects password-protected PDFs and image-only (scanned) PDFs with HTTP 422.
  - **Deduplication:** Uses SHA-1 hash of file content to prevent redundant vector storage.
- **Repository File Viewer (`GET /api/repo/{id}/file`):**
  - Path traversal protection (resolves symlinks and ensures paths remain inside repo boundaries). 1 MB size cap.

---

## Running Tests

Install test requirements:
```bash
pip install -r requirements.txt
```

Run test suite:
```bash
pytest tests/ -v
```

With coverage report (target ≥ 90%):
```bash
pytest tests/ --cov=app --cov-report=term-missing
```

**Current:** 98 tests, 90% coverage. Heavy ML dependencies (`torch`, `sentence-transformers`, `chromadb`, cloud SDKs) are mocked in `tests/conftest.py` — tests verify business logic, security guards, citation verification, and error mappings in seconds.

Test coverage mapping:
- `test_repo_clone.py` — Idempotency, shallow clone, Windows read-only file cleanup
- `test_file_filter.py` — Directory and extension noise filtering
- `test_ast_parser.py` — Function/class AST extraction, unreadable file handling
- `test_chunker.py` — Oversized block splitting, `is_doc` distinction, document page chunking
- `test_embeddings.py` — Embedding cache and batching
- `test_vector_store.py` — ChromaDB collection isolation, number-match boost, overview sampling
- `test_query_pipeline.py` — Context budgets, citation verification, document system prompt
- `test_file_reader.py` — Path traversal security and file size caps
- `test_routers.py` — Real FastAPI route integration tests
- `test_llm.py` — Multi-provider dispatch, error hierarchy (429/503), Ollama fallback
- `test_documents.py` — PDF/DOCX/TXT/MD extraction, magic bytes, 10MB cap, deduplication

# RepoGPT — Gemini LLM Setup & Verification Report

**Date:** November 17, 2026  
**Scope:** Backend LLM Configuration, Google Gemini Integration & Verification  
**Status:** **READY**

---

## 1. Summary

- **Status:** **READY**
- The Google Gemini LLM provider layer is fully configured, tested, and verified live with the user's Google AI Studio API key.
- Live generation smoke test succeeded using `gemini-3.5-flash-lite`, returning clean answers with zero errors.
- All 111 backend tests pass with **90% coverage**, including comprehensive tests for placeholder key rejection, 401/403/404 error handling, Ollama fallback, and zero key leakage.
- The user's `.env` currently has the valid Gemini API key and provider set to `gemini`. The only pending cleanup is setting `GEMINI_MODEL=gemini-3.5-flash-lite` explicitly in `.env` (our code already sanitizes placeholder strings to `gemini-3.5-flash-lite` automatically as a safety measure).

---

## 2. Environment Variables Audit Table

| Variable Name | Read by Code? | Default Value | Present in User `.env`? | Status / Action Taken |
|---|---|---|---|---|
| `LLM_PROVIDER` | Yes (`app/core/config.py`) | `"ollama"` | Yes (`gemini`) | **Active:** Configured to dispatch to Google Gemini. |
| `GEMINI_API_KEY` | Yes (`app/core/config.py`) | `None` | Yes (Set) | **Verified:** Key validated against Google AI Studio API. Key never printed or leaked. |
| `GEMINI_MODEL` | Yes (`app/core/config.py`) | `"gemini-3.5-flash-lite"` | Yes (Placeholder) | **Sanitized:** Field validator detects `<...>` and defaults safely to `gemini-3.5-flash-lite`. User should set explicitly. |
| `LLM_FALLBACK_TO_OLLAMA` | Yes (`app/core/config.py`) | `True` | Yes (`true`) | **Active:** Automatically falls back to local Ollama on 404, 429, or 503 errors. |
| `LLM_TIMEOUT_SECONDS` | Yes (`app/core/config.py`) | `60` | Yes (`60`) | **Active:** 60-second request timeout. |
| `GROQ_API_KEY` | Yes (`app/core/config.py`) | `None` | No | **Safe:** Handled with `is_valid_key()`; no error unless `LLM_PROVIDER=groq`. |
| `GROQ_MODEL` | Yes (`app/core/config.py`) | `"llama-3.3-70b-versatile"` | No | **Safe:** Default retained. |
| `OLLAMA_HOST` | Yes (`app/core/config.py`) | `"http://localhost:11434"` | No (uses default) | **Active:** Local Ollama endpoint for default/fallback. |
| `OLLAMA_MODEL` | Yes (`app/core/config.py`) | `"llama3.1:8b"` | No (uses default) | **Active:** Local model tag for fallback. |
| `REPOS_STORAGE_DIR` / `REPO_STORAGE_PATH` | Yes (`app/core/config.py`) | `"./storage/repos"` | No (uses default) | **Alias Added:** Both legacy and modern names supported via `AliasChoices` and property aliases. |
| `DOCUMENTS_STORAGE_DIR` / `DOCUMENT_STORAGE_PATH` | Yes (`app/core/config.py`) | `"./storage/documents"` | No (uses default) | **Alias Added:** Both legacy and modern names supported via `AliasChoices` and property aliases. |
| `CHROMA_PERSIST_DIRECTORY` / `CHROMA_DB_PATH` | Yes (`app/core/config.py`) | `"./storage/chroma"` | No (uses default) | **Alias Added:** Both legacy and modern names supported via `AliasChoices` and property aliases. |
| `MAX_UPLOAD_MB` | Yes (`app/core/config.py`) | `10` | No (uses default) | **Active:** Document upload limit (10MB). |
| `MAX_CONTEXT_CHARS_GEMINI` | Yes (`app/core/config.py`) | `24000` | No (uses default) | **Active:** Expands context budget to 24,000 characters for Gemini. |
| `EMBEDDING_MODEL` | Yes (`app/core/config.py`) | `"all-mpnet-base-v2"` | No (uses default) | **Preserved:** Kept strictly at `all-mpnet-base-v2`. Changing this breaks ChromaDB vectors. |

---

## 3. What the USER Must Do Manually

1. **Update `GEMINI_MODEL` in `.env`:**  
   Open `repogpt-backend/.env` and replace the placeholder text with the verified model ID:
   ```env
   GEMINI_MODEL=gemini-3.5-flash-lite
   ```
2. **Restart the Backend Server:**  
   Stop any running uvicorn instance and start it clean:
   ```powershell
   cd d:\PROJECTS\RepoGPT\repogpt-backend
   venv\Scripts\activate
   uvicorn app.main:app --reload --port 8000
   ```
3. *(Optional)* **Inspect Available Gemini Models Anytime:**  
   You can verify all models available to your Google AI Studio account without exposing your API key by running:
   ```powershell
   cd d:\PROJECTS\RepoGPT\repogpt-backend
   venv\Scripts\python.exe -m app.scripts.list_gemini_models
   ```

---

## 4. Security Checks

| Check | Expected Result | Actual Result | Status |
|---|---|---|---|
| `.gitignore` Protection | `.env` ignored in root and backend | `repogpt-backend/.gitignore:8:.env` matches | **PASS** |
| Git History Audit | Zero `.env` files tracked in git | `git ls-files \| findstr -i "\.env"` returns only `.env.example` files | **PASS** |
| API Key Leakage | No keys returned in endpoints | `/api/llm/status` returns only `{provider, model, configured, fallback_enabled}` | **PASS** |
| Frontend Exposure | No `NEXT_PUBLIC_*` secret leaks | `repogpt-ui` checked: zero API keys or secrets in client code | **PASS** |
| Startup Validation | Placeholder detection without crashing | Logs clean warning if key is a placeholder (`your_...`, `<...>`) | **PASS** |

---

## 5. Code & Config Changes

- **`repogpt-backend/app/core/config.py`**: Added `is_valid_key()` helper, added `@field_validator("gemini_model")` to sanitize placeholder strings, added backward-compatible `AliasChoices` and properties for storage path variables (`repos_storage_dir`, `documents_storage_dir`, `chroma_persist_directory`), and updated default Gemini model to `gemini-3.5-flash-lite`.
- **`repogpt-backend/app/services/llm.py`**: Added `validate_llm_startup()` for safe startup logging, updated `_generate_gemini` and `_generate_groq` to enforce `is_valid_key()`, mapped 401/403 to `LLMConfigError`, mapped 404 model-not-found to `LLMUnavailableError` (which triggers Ollama fallback if enabled), and added candidate safety filter handling.
- **`repogpt-backend/app/routers/llm_status.py`**: Updated status check to use `is_valid_key()` for `configured` flag; strictly never emits key material.
- **`repogpt-backend/app/main.py`**: Registered FastAPI `lifespan` handler executing `validate_llm_startup()`.
- **`repogpt-backend/app/scripts/list_gemini_models.py`**: New CLI utility to safely list available Google AI Studio models using the configured key without printing the key.
- **`repogpt-backend/.env.example`**: Updated with full documentation and placeholders for all supported variables.
- **`repogpt-backend/tests/test_llm.py`**: Added tests for placeholder key rejection, startup validation warnings, 401/403 errors, 404 model not found fallback, safety filters, zero key leakage, storage path aliases, and model listing CLI.
- **`RepoGPT_Project_Handoff.md`**: Synchronized LLM documentation and updated backend test metrics (111 tests, 90% coverage).

---

## 6. Test Results

- **Command:** `pytest tests/ --cov=app --cov-report=term-missing`
- **Result:** **111 passed, 2 warnings in 17.06s**
- **Overall Coverage:** **90%** (1,393 statements, 138 missed)
  - `app/core/config.py`: **100%**
  - `app/routers/llm_status.py`: **100%**
  - `app/services/llm.py`: **95%**
  - `app/main.py`: **91%**
  - `app/scripts/list_gemini_models.py`: **89%**

---

## 7. Live Smoke Test Result

- **Test Execution:** Direct Python generation call via `app.services.llm.generate`
- **Prompt:** `"You are a helpful assistant", "What is 2+2? Answer in one word."`
- **Model Invoked:** `gemini-3.5-flash-lite` (Google AI Studio)
- **Response Received:** `"Four"`
- **Execution Time:** ~1.2s
- **Status:** **Success**

---

## 8. Risks & Open Issues

1. **Gemini Free-Tier Rate Limits:**
   - Free tier quotas on Google AI Studio are typically **15 RPM (Requests Per Minute)**, **1,000,000 TPM (Tokens Per Minute)**, and **1,500 RPD (Requests Per Day)**.
   - If limits are reached (HTTP 429), RepoGPT's fallback mechanism automatically routes queries to local Ollama if `LLM_FALLBACK_TO_OLLAMA=true`.
2. **Free-Tier Data Usage Policy:**
   - Under the Google AI Studio free tier, Google may log and review prompts and responses to improve Google products. For private/proprietary codebases, use local Ollama or upgraded Pay-As-You-Go Gemini keys where data logging is disabled.
3. **Embedding Model Stability:**
   - Do **NOT** change `EMBEDDING_MODEL=all-mpnet-base-v2` in `.env`. Changing embedding models invalidates the vector dimensions in existing ChromaDB collections, requiring all repositories and documents to be re-ingested.


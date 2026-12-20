import os
import threading
from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.routers import ingest, query, files, llm_status, documents
from app.services.embeddings import warmup_embeddings
from app.services.llm import validate_llm_startup


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Perform startup validation (logs warnings for missing keys without crashing)
    validate_llm_startup()
    # Warm up local embeddings in the background when running the live server
    if not os.environ.get("PYTEST_CURRENT_TEST"):
        threading.Thread(target=warmup_embeddings, daemon=True).start()
    yield


app = FastAPI(title="RepoGPT API", version="0.1.0", lifespan=lifespan)

# Allows the Next.js frontend (localhost or 127.0.0.1) to call this API from the browser
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000", "http://127.0.0.1:3000"],
    allow_origin_regex=r"^http://(localhost|127\.0\.0\.1)(:\d+)?$",
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(ingest.router)
app.include_router(query.router)
app.include_router(files.router)
app.include_router(llm_status.router)
app.include_router(documents.router)


@app.get("/health")
def health_check():
    return {"status": "ok"}


if __name__ == "__main__":
    import uvicorn

    uvicorn.run(
        "app.main:app",
        host="0.0.0.0",
        port=8000,
        reload=True,
        reload_dirs=["app"],
    )

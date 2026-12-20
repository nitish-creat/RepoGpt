import logging
import os
import threading
from contextlib import asynccontextmanager
from urllib.parse import urlsplit

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.api.v1 import v1_router
from app.core.config import settings
from app.db.session import check_db_connection, validate_db_startup
from app.routers import documents, files, ingest, llm_status, query
from app.services.embeddings import warmup_embeddings
from app.services.llm import validate_llm_startup

logger = logging.getLogger(__name__)
_LOCAL_CORS_HOSTS = {"localhost", "127.0.0.1", "::1"}


def validate_legacy_cors_startup() -> None:
    """
    Warn loudly if legacy unauthenticated routes remain enabled alongside
    any non-localhost CORS origin.
    """
    if not settings.legacy_routes_enabled:
        return
    non_local = []
    for origin in settings.cors_origins_list:
        host = (urlsplit(origin).hostname or "").lower()
        if host not in _LOCAL_CORS_HOSTS:
            non_local.append(origin)
    if non_local:
        logger.warning(
            "LEGACY_ROUTES_ENABLED=true with non-localhost CORS origins (%s) — disable LEGACY_ROUTES_ENABLED before public production exposure.",
            ", ".join(non_local),
        )


def register_routes(application: FastAPI) -> None:
    """Registers always-on v1/health routes and optionally legacy routes."""
    if settings.legacy_routes_enabled:
        application.include_router(ingest.router)
        application.include_router(query.router)
        application.include_router(files.router)
        application.include_router(documents.router)
    application.include_router(llm_status.router)
    application.include_router(v1_router)


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Perform startup validation (logs warnings for missing keys/DB without crashing)
    validate_llm_startup()
    validate_db_startup()
    validate_legacy_cors_startup()
    # Warm up local embeddings in the background when running the live server
    if not os.environ.get("PYTEST_CURRENT_TEST"):
        threading.Thread(target=warmup_embeddings, daemon=True).start()
    yield


def create_app() -> FastAPI:
    application = FastAPI(title="RepoGPT API", version="0.1.0", lifespan=lifespan)

    # Allows configured frontend origins to call this API from the browser
    application.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins_list,
        allow_origin_regex=r"^http://(localhost|127\.0\.0\.1)(:\d+)?$",
        allow_methods=["*"],
        allow_headers=["*"],
    )

    register_routes(application)

    @application.get("/health")
    def health_check():
        return {"status": "ok"}

    @application.get("/ready")
    def readiness_check():
        if check_db_connection():
            return {"status": "ready", "database": "connected"}
        return JSONResponse(
            status_code=503,
            content={"status": "not_ready", "database": "unavailable"},
        )

    return application


app = create_app()


if __name__ == "__main__":
    import uvicorn

    uvicorn.run(
        "app.main:app",
        host="0.0.0.0",
        port=8000,
        reload=True,
        reload_dirs=["app"],
    )

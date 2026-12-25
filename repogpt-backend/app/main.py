import os
import threading
from contextlib import asynccontextmanager

from fastapi import Depends, FastAPI
from fastapi.encoders import jsonable_encoder
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.api.v1 import v1_router
from app.api.v1.schemas import MAX_QUESTION_CHARS
from app.core.config import settings
from app.core.rate_limit import enforce_public_ip_rate_limit
from app.db.session import check_db_connection, validate_db_startup
from app.routers import llm_status
from app.services.embeddings import warmup_embeddings
from app.services.llm import validate_llm_startup
from app.services.notebook_ingest import sweep_interrupted_jobs


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Perform startup validation (logs warnings for missing keys/DB without crashing)
    validate_llm_startup()
    validate_db_startup()
    # Mark jobs orphaned by a previous server process as failed cleanly
    if settings.is_database_configured and not os.environ.get("PYTEST_CURRENT_TEST"):
        sweep_interrupted_jobs()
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
        allow_methods=["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
        allow_headers=["Authorization", "Content-Type"],
    )

    application.include_router(llm_status.router)
    application.include_router(v1_router)

    @application.exception_handler(RequestValidationError)
    async def validation_exception_handler(_request, exc: RequestValidationError):
        errors = []
        for err in exc.errors():
            if (
                tuple(err.get("loc", ())) == ("body", "question")
                and err.get("type") == "string_too_long"
            ):
                err = {
                    **err,
                    "msg": f"Question is too long (maximum {MAX_QUESTION_CHARS} characters). Please shorten it and try again.",
                }
            errors.append(err)
        return JSONResponse(status_code=422, content={"detail": jsonable_encoder(errors)})

    @application.get("/health", dependencies=[Depends(enforce_public_ip_rate_limit)])
    def health_check():
        return {"status": "ok"}

    @application.get("/ready", dependencies=[Depends(enforce_public_ip_rate_limit)])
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

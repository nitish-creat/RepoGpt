from pathlib import Path
from fastapi import APIRouter, File, HTTPException, UploadFile

from app.core.config import settings
from app.services.chunker import chunk_document
from app.services.document_loader import (
    ALLOWED_UPLOAD_EXTENSIONS,
    DocumentProcessingError,
    UploadValidationError,
    load_document,
    read_validated_upload,
)
from app.services.repo_clone import _safe_rmtree
from app.services.vector_store import store_chunks

router = APIRouter(prefix="/api/documents", tags=["documents"])

ALLOWED_EXTENSIONS = ALLOWED_UPLOAD_EXTENSIONS


@router.post("/upload")
async def upload_document(file: UploadFile = File(...)):
    """
    Upload and ingest a document (.pdf, .docx, .txt, .md).
    Enforces maximum size cap while streaming.
    Performs magic-byte validation for PDF and DOCX.
    Saves file under a generated name in storage/documents/<id>/ (never client's filename).
    Extracts text units, chunks them, and stores them in ChromaDB.
    """
    try:
        clean_name, ext, file_bytes, sha1_hex = await read_validated_upload(
            file, settings.max_upload_mb
        )
    except UploadValidationError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.detail) from exc

    doc_id = f"doc_{sha1_hex[:12]}"
    doc_dir = Path(settings.document_storage_path) / doc_id
    existed_before = doc_dir.exists()
    doc_dir.mkdir(parents=True, exist_ok=True)

    # Generated filename on disk — client's filename is NEVER used as a filesystem path
    disk_file_path = doc_dir / f"content{ext}"
    disk_file_path.write_bytes(file_bytes)

    try:
        units = load_document(disk_file_path, ext)
    except DocumentProcessingError as e:
        if not existed_before:
            _safe_rmtree(doc_dir)
        raise HTTPException(status_code=422, detail=str(e))
    except Exception as e:
        if not existed_before:
            _safe_rmtree(doc_dir)
        raise HTTPException(
            status_code=500, detail=f"Failed to process document: {e}"
        )

    chunks = chunk_document(units, clean_name)
    store_result = store_chunks(doc_id, chunks)

    return {
        "repo_id": doc_id,
        "source_type": "document",
        "filename": clean_name,
        "units": len(units),
        "chunks_stored": store_result["chunks_stored"],
    }


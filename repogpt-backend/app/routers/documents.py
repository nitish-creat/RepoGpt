import hashlib
from pathlib import Path
from fastapi import APIRouter, File, HTTPException, UploadFile

from app.core.config import settings
from app.services.chunker import chunk_document
from app.services.document_loader import DocumentProcessingError, load_document
from app.services.repo_clone import _safe_rmtree
from app.services.vector_store import store_chunks

router = APIRouter(prefix="/api/documents", tags=["documents"])

ALLOWED_EXTENSIONS = {".pdf", ".docx", ".txt", ".md"}


@router.post("/upload")
async def upload_document(file: UploadFile = File(...)):
    """
    Upload and ingest a document (.pdf, .docx, .txt, .md).
    Enforces maximum size cap while streaming.
    Performs magic-byte validation for PDF and DOCX.
    Saves file under a generated name in storage/documents/<id>/ (never client's filename).
    Extracts text units, chunks them, and stores them in ChromaDB.
    """
    raw_filename = file.filename or "document.txt"
    # Never use client filename as path; extract only basename and sanitize for citations
    clean_name = (
        Path(raw_filename).name.replace(":", "_").replace("[", "_").replace("]", "_")
    )
    ext = Path(clean_name).suffix.lower()

    if ext not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported document extension '{ext}'. Allowed: {', '.join(sorted(ALLOWED_EXTENSIONS))}",
        )

    max_bytes = settings.max_upload_mb * 1024 * 1024
    hasher = hashlib.sha1()
    file_chunks: list[bytes] = []
    total_bytes = 0

    chunk_size = 64 * 1024  # 64 KB chunks
    while True:
        chunk = await file.read(chunk_size)
        if not chunk:
            break
        total_bytes += len(chunk)
        if total_bytes > max_bytes:
            raise HTTPException(
                status_code=413,
                detail=f"File exceeds maximum upload size of {settings.max_upload_mb} MB",
            )
        hasher.update(chunk)
        file_chunks.append(chunk)

    if total_bytes == 0:
        raise HTTPException(status_code=400, detail="Uploaded file is empty")

    file_bytes = b"".join(file_chunks)

    # Magic-byte check
    if ext == ".pdf" and not file_bytes.startswith(b"%PDF-"):
        raise HTTPException(
            status_code=400,
            detail="Magic byte mismatch: file does not start with %PDF- header",
        )
    elif ext == ".docx" and not file_bytes.startswith(b"PK\x03\x04"):
        raise HTTPException(
            status_code=400,
            detail="Magic byte mismatch: file does not start with ZIP header",
        )

    doc_id = f"doc_{hasher.hexdigest()[:12]}"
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


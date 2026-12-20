"""
Document Loader Service

Loads and extracts text units from PDF, DOCX, TXT, and MD documents.
PDF returns one unit per page.
DOCX, TXT, and MD return sequential synthetic sections (~2-3K characters).
"""

import hashlib
from pathlib import Path


ALLOWED_UPLOAD_EXTENSIONS = {".pdf", ".docx", ".txt", ".md"}


class DocumentProcessingError(Exception):
    """Raised when a document cannot be processed (e.g. encrypted, scanned, corrupted)."""
    pass


class UploadValidationError(Exception):
    """Raised when an uploaded file fails extension, size, or magic-byte checks."""

    def __init__(self, status_code: int, detail: str):
        super().__init__(detail)
        self.status_code = status_code
        self.detail = detail


def sanitize_upload_filename(raw_filename: str | None) -> tuple[str, str]:
    """Extracts a citation-safe basename and lowercase extension without using raw paths."""
    name = raw_filename or "document.txt"
    clean_name = Path(name).name.replace(":", "_").replace("[", "_").replace("]", "_")
    ext = Path(clean_name).suffix.lower()
    return clean_name, ext


async def read_validated_upload(file, max_upload_mb: int) -> tuple[str, str, bytes, str]:
    """
    Streams an UploadFile with size cap, extension allowlist, non-empty guard,
    and PDF/DOCX magic-byte verification. Returns (clean_name, ext, bytes, sha1_hex).
    """
    clean_name, ext = sanitize_upload_filename(getattr(file, "filename", None))
    if ext not in ALLOWED_UPLOAD_EXTENSIONS:
        raise UploadValidationError(
            400,
            f"Unsupported document extension '{ext}'. Allowed: {', '.join(sorted(ALLOWED_UPLOAD_EXTENSIONS))}",
        )

    max_bytes = max_upload_mb * 1024 * 1024
    hasher = hashlib.sha1()
    file_chunks: list[bytes] = []
    total_bytes = 0
    chunk_size = 64 * 1024

    while True:
        chunk = await file.read(chunk_size)
        if not chunk:
            break
        total_bytes += len(chunk)
        if total_bytes > max_bytes:
            raise UploadValidationError(
                413,
                f"File exceeds maximum upload size of {max_upload_mb} MB",
            )
        hasher.update(chunk)
        file_chunks.append(chunk)

    if total_bytes == 0:
        raise UploadValidationError(400, "Uploaded file is empty")

    file_bytes = b"".join(file_chunks)
    if ext == ".pdf" and not file_bytes.startswith(b"%PDF-"):
        raise UploadValidationError(
            400,
            "Magic byte mismatch: file does not start with %PDF- header",
        )
    if ext == ".docx" and not file_bytes.startswith(b"PK\x03\x04"):
        raise UploadValidationError(
            400,
            "Magic byte mismatch: file does not start with ZIP header",
        )

    return clean_name, ext, file_bytes, hasher.hexdigest()


def load_pdf(file_path: Path) -> list[dict]:
    """
    Extracts text page by page from a PDF using pypdf.
    Raises DocumentProcessingError if encrypted or if 0 text can be extracted (scanned).
    """
    import pypdf

    try:
        reader = pypdf.PdfReader(str(file_path))
    except Exception as e:
        raise DocumentProcessingError(f"Could not read PDF: {e}") from e

    if reader.is_encrypted:
        raise DocumentProcessingError("scanned/encrypted PDFs not supported; OCR is out of scope")

    units = []
    total_chars = 0
    for idx, page in enumerate(reader.pages, start=1):
        try:
            text = (page.extract_text() or "").strip()
        except Exception:
            text = ""
        if text:
            total_chars += len(text)
            units.append({"unit_number": idx, "text": text})

    if total_chars == 0 or not units:
        raise DocumentProcessingError("scanned/encrypted PDFs not supported; OCR is out of scope")

    return units


def load_docx(file_path: Path, section_chars: int = 2500) -> list[dict]:
    """
    Extracts paragraphs and table cells from a DOCX file, grouping them
    into sequential synthetic sections of ~2.5K chars.
    """
    import docx

    try:
        doc = docx.Document(str(file_path))
    except Exception as e:
        raise DocumentProcessingError(f"Could not read DOCX: {e}") from e

    text_parts = []
    for p in doc.paragraphs:
        t = p.text.strip()
        if t:
            text_parts.append(t)
    for table in doc.tables:
        for row in table.rows:
            row_cells = [cell.text.strip() for cell in row.cells if cell.text.strip()]
            if row_cells:
                text_parts.append(" | ".join(row_cells))

    full_text = "\n\n".join(text_parts).strip()
    if not full_text:
        raise DocumentProcessingError("Document contains no readable text")

    units = []
    current_sec = []
    current_len = 0
    sec_num = 1
    for part in text_parts:
        if current_len + len(part) > section_chars and current_sec:
            units.append({"unit_number": sec_num, "text": "\n\n".join(current_sec)})
            sec_num += 1
            current_sec = [part]
            current_len = len(part)
        else:
            current_sec.append(part)
            current_len += len(part)

    if current_sec:
        units.append({"unit_number": sec_num, "text": "\n\n".join(current_sec)})

    return units


def load_text(file_path: Path, section_chars: int = 2500) -> list[dict]:
    """
    Reads plain text or Markdown, grouping paragraphs into sequential
    synthetic sections of ~2.5K chars.
    """
    try:
        content = file_path.read_text(encoding="utf-8", errors="replace").strip()
    except Exception as e:
        raise DocumentProcessingError(f"Could not read text file: {e}") from e

    if not content:
        raise DocumentProcessingError("Document contains no readable text")

    paras = [p.strip() for p in content.split("\n\n") if p.strip()]
    if not paras:
        paras = [content]

    units = []
    current_sec = []
    current_len = 0
    sec_num = 1
    for p in paras:
        if current_len + len(p) > section_chars and current_sec:
            units.append({"unit_number": sec_num, "text": "\n\n".join(current_sec)})
            sec_num += 1
            current_sec = [p]
            current_len = len(p)
        else:
            current_sec.append(p)
            current_len += len(p)

    if current_sec:
        units.append({"unit_number": sec_num, "text": "\n\n".join(current_sec)})

    return units


def load_document(file_path: Path, ext: str) -> list[dict]:
    """
    Dispatches to appropriate loader based on extension.
    Returns list of dicts with keys 'unit_number' (int) and 'text' (str).
    """
    ext = ext.lower()
    if ext == ".pdf":
        return load_pdf(file_path)
    elif ext == ".docx":
        return load_docx(file_path)
    elif ext in (".txt", ".md"):
        return load_text(file_path)
    else:
        raise DocumentProcessingError(f"Unsupported document extension: {ext}")


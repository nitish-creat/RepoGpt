import io
from types import SimpleNamespace
from unittest.mock import MagicMock, patch

import docx
import pypdf
import pytest

from app.services.chunker import chunk_document
from app.services.document_loader import (
    DocumentProcessingError,
    UploadValidationError,
    load_document,
    load_docx,
    load_pdf,
    load_text,
    read_validated_upload,
)

VALID_PDF_BYTES = b"""%PDF-1.4
1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj
2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj
3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj
4 0 obj << /Length 44 >> stream
BT /F1 24 Tf 100 700 Td (Hello RepoGPT Document) Tj ET
endstream endobj
5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj
xref
0 6
0000000000 65535 f 
0000000009 00000 n 
0000000058 00000 n 
0000000115 00000 n 
0000000244 00000 n 
0000000339 00000 n 
trailer << /Size 6 /Root 1 0 R >>
startxref
416
%%EOF"""


def _create_sample_docx_bytes() -> bytes:
    doc = docx.Document()
    doc.add_paragraph("This is the main introduction paragraph.")
    table = doc.add_table(rows=1, cols=2)
    table.rows[0].cells[0].text = "Header A"
    table.rows[0].cells[1].text = "Header B"
    buf = io.BytesIO()
    doc.save(buf)
    return buf.getvalue()


def _create_blank_scanned_pdf_bytes() -> bytes:
    writer = pypdf.PdfWriter()
    writer.add_blank_page(width=200, height=200)
    buf = io.BytesIO()
    writer.write(buf)
    return buf.getvalue()


def _fake_upload(filename: str, content: bytes):
    offset = {"pos": 0}

    async def read(n: int = -1):
        pos = offset["pos"]
        if pos >= len(content):
            return b""
        chunk = content[pos:] if n < 0 else content[pos : pos + n]
        offset["pos"] += len(chunk)
        return chunk

    return SimpleNamespace(filename=filename, read=read)


@pytest.mark.anyio
async def test_read_validated_upload_protections_and_sanitization():
    clean, ext, data, sha1 = await read_validated_upload(
        _fake_upload("../../spec:final[v1].pdf", VALID_PDF_BYTES), max_upload_mb=10
    )
    assert clean == "spec_final_v1_.pdf"
    assert ext == ".pdf"
    assert len(sha1) == 40
    assert data == VALID_PDF_BYTES

    with pytest.raises(UploadValidationError) as exc_ext:
        await read_validated_upload(_fake_upload("script.py", b"x"), max_upload_mb=10)
    assert exc_ext.value.status_code == 400

    with pytest.raises(UploadValidationError) as exc_big:
        await read_validated_upload(
            _fake_upload("huge.txt", b"x" * (1024 * 1024 + 10)), max_upload_mb=1
        )
    assert exc_big.value.status_code == 413

    with pytest.raises(UploadValidationError) as exc_empty:
        await read_validated_upload(_fake_upload("empty.txt", b""), max_upload_mb=10)
    assert exc_empty.value.status_code == 400

    with pytest.raises(UploadValidationError) as exc_pdf:
        await read_validated_upload(_fake_upload("fake.pdf", b"bad"), max_upload_mb=10)
    assert exc_pdf.value.status_code == 400

    with pytest.raises(UploadValidationError) as exc_docx:
        await read_validated_upload(_fake_upload("fake.docx", b"bad"), max_upload_mb=10)
    assert exc_docx.value.status_code == 400


def test_chunk_document_splits_large_pages_within_unit():
    long_unit = {
        "unit_number": 3,
        "text": "\n\n".join(
            [f"Paragraph {i} has detail and information." * 4 for i in range(10)]
        ),
    }
    chunks = chunk_document([long_unit], "report.pdf", max_chunk_chars=300)
    assert len(chunks) > 1
    for c in chunks:
        assert c.start_line == 3
        assert c.end_line == 3
        assert c.file_path == "report.pdf"


def test_document_loader_all_formats_and_exceptions(tmp_path):
    pdf_path = tmp_path / "sample.pdf"
    pdf_path.write_bytes(VALID_PDF_BYTES)
    pdf_units = load_document(pdf_path, ".pdf")
    assert len(pdf_units) == 1
    assert "Hello RepoGPT Document" in pdf_units[0]["text"]

    scanned_path = tmp_path / "scanned.pdf"
    scanned_path.write_bytes(_create_blank_scanned_pdf_bytes())
    with pytest.raises(DocumentProcessingError, match="scanned/encrypted"):
        load_pdf(scanned_path)

    with patch("pypdf.PdfReader") as mock_pdf:
        mock_pdf.return_value = MagicMock(is_encrypted=True)
        with pytest.raises(DocumentProcessingError, match="scanned/encrypted"):
            load_pdf(pdf_path)

    with patch("pypdf.PdfReader", side_effect=Exception("Corrupted")):
        with pytest.raises(DocumentProcessingError, match="Could not read PDF"):
            load_pdf(pdf_path)

    bad_docx = tmp_path / "bad.docx"
    bad_docx.write_bytes(b"PK\x03\x04bad")
    with pytest.raises(DocumentProcessingError, match="Could not read DOCX"):
        load_docx(bad_docx)

    long_txt = tmp_path / "long.txt"
    long_txt.write_text("\n\n".join([f"Paragraph {i}: " + ("x" * 1000) for i in range(5)]))
    units = load_text(long_txt, section_chars=1500)
    assert len(units) > 1

    doc = docx.Document()
    for i in range(6):
        doc.add_paragraph(f"Section {i} " + ("word " * 300))
    big_docx = tmp_path / "big.docx"
    doc.save(big_docx)
    docx_units = load_docx(big_docx, section_chars=1000)
    assert len(docx_units) > 1

    with pytest.raises(DocumentProcessingError, match="Unsupported document extension"):
        load_document(tmp_path / "file.xyz", ".xyz")

import io
from pathlib import Path
from unittest.mock import patch, MagicMock
import pytest
import pypdf
import docx

from app.core.config import settings
from app.services.chunker import chunk_document, Chunk
from app.services.document_loader import (
    DocumentProcessingError,
    load_document,
    load_pdf,
    load_docx,
    load_text,
)
from app.services.vector_store import (
    store_chunks,
    search_chunks,
    _get_document_overview_context,
)
from app.services.query_pipeline import answer_question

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


def test_upload_txt_happy_path(client):
    content = b"Hello, this is a plain text document.\n\nSecond section with details."
    resp = client.post(
        "/api/documents/upload",
        files={"file": ("notes.txt", content, "text/plain")},
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["repo_id"].startswith("doc_")
    assert data["source_type"] == "document"
    assert data["filename"] == "notes.txt"
    assert data["units"] >= 1
    assert data["chunks_stored"] >= 1


def test_upload_docx_happy_path(client):
    docx_bytes = _create_sample_docx_bytes()
    resp = client.post(
        "/api/documents/upload",
        files={"file": ("project_spec.docx", docx_bytes, "application/vnd.openxmlformats-officedocument.wordprocessingml.document")},
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["repo_id"].startswith("doc_")
    assert data["filename"] == "project_spec.docx"
    assert data["units"] >= 1


def test_upload_pdf_happy_path(client):
    resp = client.post(
        "/api/documents/upload",
        files={"file": ("paper.pdf", VALID_PDF_BYTES, "application/pdf")},
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["repo_id"].startswith("doc_")
    assert data["filename"] == "paper.pdf"
    assert data["units"] == 1


def test_upload_wrong_extension(client):
    resp = client.post(
        "/api/documents/upload",
        files={"file": ("script.py", b"print('hello')", "text/x-python")},
    )
    assert resp.status_code == 400
    assert "Unsupported document extension" in resp.json()["detail"]


def test_upload_oversize(client, monkeypatch):
    monkeypatch.setattr(settings, "max_upload_mb", 1)  # 1 MB cap
    huge_data = b"x" * (1024 * 1024 + 100)  # > 1MB
    resp = client.post(
        "/api/documents/upload",
        files={"file": ("huge.txt", huge_data, "text/plain")},
    )
    assert resp.status_code == 413
    assert "exceeds maximum upload size" in resp.json()["detail"]


def test_upload_magic_byte_mismatch(client):
    fake_pdf = b"NOT_A_REAL_PDF_HEADER_JUST_TEXT"
    resp = client.post(
        "/api/documents/upload",
        files={"file": ("fake.pdf", fake_pdf, "application/pdf")},
    )
    assert resp.status_code == 400
    assert "Magic byte mismatch" in resp.json()["detail"]

    fake_docx = b"NOT_A_ZIP_HEADER"
    resp = client.post(
        "/api/documents/upload",
        files={"file": ("fake.docx", fake_docx, "application/vnd.openxmlformats-officedocument.wordprocessingml.document")},
    )
    assert resp.status_code == 400
    assert "Magic byte mismatch" in resp.json()["detail"]


def test_upload_scanned_pdf_returns_422(client):
    scanned_bytes = _create_blank_scanned_pdf_bytes()
    resp = client.post(
        "/api/documents/upload",
        files={"file": ("scanned.pdf", scanned_bytes, "application/pdf")},
    )
    assert resp.status_code == 422
    assert "scanned/encrypted PDFs not supported" in resp.json()["detail"]


def test_path_traversal_filename_stored_safely(client):
    content = b"Safe content"
    resp = client.post(
        "/api/documents/upload",
        files={"file": ("../../evil.txt", content, "text/plain")},
    )
    assert resp.status_code == 200
    doc_id = resp.json()["repo_id"]
    # Verify disk file is safely inside settings.document_storage_path / doc_id / content.txt
    expected_path = Path(settings.document_storage_path) / doc_id / "content.txt"
    assert expected_path.exists()
    assert resp.json()["filename"] == "evil.txt"


def test_filename_with_colons_and_brackets_sanitized_for_citations(client):
    content = b"Content with special filename."
    resp = client.post(
        "/api/documents/upload",
        files={"file": ("spec:final[v1].txt", content, "text/plain")},
    )
    assert resp.status_code == 200
    doc_id = resp.json()["repo_id"]
    sanitized_filename = resp.json()["filename"]
    assert ":" not in sanitized_filename
    assert "[" not in sanitized_filename
    assert "]" not in sanitized_filename
    assert sanitized_filename == "spec_final_v1_.txt"

    # Verify query and citations work with sanitized name
    with patch("app.services.query_pipeline.llm.generate") as mock_gen:
        mock_gen.return_value = f"Answer quoting doc [source: {sanitized_filename}:1-1]."
        res = answer_question(doc_id, "What does it say?")
        assert res["verification"]["verified"] is True


def test_document_search_with_code_intent_still_returns_doc_chunks(isolated_storage):
    doc_id = "doc_test123456"
    chunks = [
        Chunk(
            text="The authentication flow logic is implemented step by step here.",
            file_path="architecture.txt",
            start_line=1,
            end_line=1,
            kind="doc_text",
            name="Section 1",
            metadata={"source_type": "document", "is_doc": True},
        )
    ]
    store_chunks(doc_id, chunks)

    # Query with code intent words: "show me the implementation and logic"
    results = search_chunks(doc_id, "show me the implementation and logic", top_k=5)
    assert len(results) > 0
    assert results[0]["metadata"]["file_path"] == "architecture.txt"


def test_document_overview_samples_beginning_middle_end(isolated_storage, monkeypatch):
    doc_id = "doc_multipage"
    # Create 10 chunks each of 500 characters
    chunks = [
        Chunk(
            text=f"Page {i} content: " + ("word " * 60),
            file_path="big_report.pdf",
            start_line=i,
            end_line=i,
            kind="doc_text",
            name=f"Page {i}",
            metadata={"source_type": "document", "is_doc": True, "start_line": i},
        )
        for i in range(1, 11)
    ]
    store_chunks(doc_id, chunks)

    # Set context budget to fit ~3 chunks (about 1200 chars)
    monkeypatch.setattr(settings, "max_context_chars", 1200)

    overview = _get_document_overview_context(doc_id)
    assert len(overview) >= 2
    # Verify beginning and end are represented
    first_page = overview[0]["metadata"]["start_line"]
    last_page = overview[-1]["metadata"]["start_line"]
    assert first_page == 1
    assert last_page == 10


def test_document_query_end_to_end_with_verified_citations(client):
    content = b"Antigravity Document Analyzer is a high-performance feature.\n\nSection 2 describes performance."
    resp = client.post(
        "/api/documents/upload",
        files={"file": ("guide.txt", content, "text/plain")},
    )
    doc_id = resp.json()["repo_id"]

    with patch("app.services.query_pipeline.llm.generate") as mock_gen:
        mock_gen.return_value = "The document describes Antigravity [source: guide.txt:1-1]."
        res = client.post("/api/query", json={"repo_id": doc_id, "question": "What is Antigravity?"})
        assert res.status_code == 200
        data = res.json()
        assert data["verification"]["verified"] is True


def test_chunk_document_splits_large_pages_within_unit():
    long_unit = {
        "unit_number": 3,
        "text": "\n\n".join([f"Paragraph {i} has lots of detail and interesting information." * 4 for i in range(10)])
    }
    chunks = chunk_document([long_unit], "report.pdf", max_chunk_chars=300)
    assert len(chunks) > 1
    # All subchunks must maintain start_line == end_line == 3
    for c in chunks:
        assert c.start_line == 3
        assert c.end_line == 3
        assert c.file_path == "report.pdf"


def test_document_loader_exceptions(tmp_path):
    # 1. Encrypted PDF
    with patch("pypdf.PdfReader") as mock_pdf:
        mock_inst = MagicMock(is_encrypted=True)
        mock_pdf.return_value = mock_inst
        fake_pdf = tmp_path / "fake.pdf"
        fake_pdf.write_bytes(b"%PDF-1.4 test")
        with pytest.raises(DocumentProcessingError, match="scanned/encrypted"):
            load_pdf(fake_pdf)

    # 2. Corrupted PDF
    with patch("pypdf.PdfReader", side_effect=Exception("Corrupted")):
        with pytest.raises(DocumentProcessingError, match="Could not read PDF"):
            load_pdf(fake_pdf)

    # 3. Corrupted DOCX
    bad_docx = tmp_path / "bad.docx"
    bad_docx.write_bytes(b"PK\x03\x04bad")
    with pytest.raises(DocumentProcessingError, match="Could not read DOCX"):
        load_docx(bad_docx)

    # 4. Large TXT multi-section
    long_txt = tmp_path / "long.txt"
    long_txt.write_text("\n\n".join([f"Paragraph {i}: " + ("x" * 1000) for i in range(5)]))
    units = load_text(long_txt, section_chars=1500)
    assert len(units) > 1

    # 5. Large DOCX multi-section
    doc = docx.Document()
    for i in range(6):
        doc.add_paragraph(f"Section {i} " + ("word " * 300))
    big_docx = tmp_path / "big.docx"
    doc.save(big_docx)
    docx_units = load_docx(big_docx, section_chars=1000)
    assert len(docx_units) > 1

    # 6. Unsupported extension
    with pytest.raises(DocumentProcessingError, match="Unsupported document extension"):
        load_document(tmp_path / "file.xyz", ".xyz")


def test_upload_empty_file_returns_400(client):
    resp = client.post(
        "/api/documents/upload",
        files={"file": ("empty.txt", b"", "text/plain")},
    )
    assert resp.status_code == 400
    assert "empty" in resp.json()["detail"].lower()


from __future__ import annotations

from pathlib import Path
from typing import TYPE_CHECKING, Any

if TYPE_CHECKING:
    from models import Document


class DocumentProcessor:
    def process_document(self, document: Document) -> dict[str, Any]:
        from config import ensure_directories
        from extractor import extract_fields_from_text
        from ocr import process_pdf_with_ocr

        pdf_path = Path(document.filepath)
        if not pdf_path.exists():
            raise FileNotFoundError(f"Document file does not exist: {pdf_path}")

        ensure_directories()
        ocr_text, _, _ = process_pdf_with_ocr(pdf_path)

        if not ocr_text.strip():
            raise RuntimeError("OCR did not produce any text from the PDF.")

        source_name = document.filename or pdf_path.name
        return extract_fields_from_text(source_name, ocr_text)
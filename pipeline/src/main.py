from __future__ import annotations

from pathlib import Path

from config import OUTPUT_EXCEL_PATH, PDF_DIR, ensure_directories
from excel import append_row_to_excel, initialize_excel_file
from extractor import (
    build_empty_result_row,
    extract_fields_from_text,
    get_extraction_json_path,
    initialize_raw_prompt_file,
)
from ocr import process_pdf_with_ocr


def find_pdfs(pdf_dir: Path) -> list[Path]:
    return sorted(pdf_dir.glob("*.pdf"))


def main() -> None:
    ensure_directories()
    pdf_files = find_pdfs(PDF_DIR)

    initialize_excel_file(OUTPUT_EXCEL_PATH)
    raw_prompt_path = initialize_raw_prompt_file()
    print(f"Raw Qwen prompts will be saved to: {raw_prompt_path}")

    if not pdf_files:
        print(f"No PDF files found in: {PDF_DIR}")
        print(f"Created empty Excel file at: {OUTPUT_EXCEL_PATH}")
        return

    for pdf_path in pdf_files:
        print(f"Processing PDF: {pdf_path.name}")

        try:
            ocr_text, image_paths, text_path = process_pdf_with_ocr(pdf_path)
            print(f"Saved {len(image_paths)} image(s) and OCR text to: {text_path}")
        except Exception as error:
            print(f"OCR failed for {pdf_path.name}: {error}")
            row = build_empty_result_row(pdf_path.name)
            append_row_to_excel(row, OUTPUT_EXCEL_PATH)
            print(f"Appended a null row for: {pdf_path.name}")
            continue

        try:
            row = extract_fields_from_text(pdf_path.name, ocr_text)
            json_path = get_extraction_json_path(pdf_path.name)
            if json_path.exists():
                print(f"Saved extraction JSON to: {json_path}")
        except Exception as error:
            print(f"LLM extraction failed for {pdf_path.name}: {error}")
            json_path = get_extraction_json_path(pdf_path.name)
            if json_path.exists():
                print(f"Saved extraction JSON to: {json_path}")
            row = build_empty_result_row(pdf_path.name)

        append_row_to_excel(row, OUTPUT_EXCEL_PATH)
        print(f"Appended extracted row for: {pdf_path.name}")

    print(f"Finished. Excel saved to: {OUTPUT_EXCEL_PATH}")


if __name__ == "__main__":
    main()

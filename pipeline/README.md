# attijari-extraction

Simple OCR + LLM extraction pipeline for scanned PDF documents.

## Project flow

1. Read PDFs from `data/pdfs/`
2. Convert PDF pages to images
3. Run OCR with Tesseract
4. Save OCR text into `data/texts/`
5. Send the OCR text to Qwen through Ollama
6. Save extracted fields into `data/outputs/extraction_results.xlsx`

## Project structure

```text
pipeline/
|-- data/
|   |-- pdfs/
|   |-- images/
|   |-- texts/
|   |-- json/
|   `-- outputs/
|-- prompts/
|   `-- extraction_prompt.txt
|-- src/
|   |-- config.py
|   |-- ocr.py
|   |-- extractor.py
|   |-- excel.py
|   `-- main.py
|-- requirements.txt
`-- README.md
```

## Installation

Install the Python dependencies:

```bash
cd pipeline
pip install -r requirements.txt
```

## External requirements

### 1. Ollama

Install Ollama, then pull a Qwen model:

```bash
ollama pull qwen3:4b
```

### 2. Tesseract OCR

Install Tesseract OCR on your machine.

Make sure the French and Arabic language packs are available:

- `fra`
- `ara`

If `tesseract.exe` is not in your system `PATH`, set its full path in `pipeline/.env`:

```env
TESSERACT_CMD=C:\Program Files\Tesseract-OCR\tesseract.exe
```

### 3. PDF rendering

The project tries PDF conversion in this order:

1. `pdf2image` with Poppler
2. PyMuPDF fallback

If Poppler is already in your system `PATH`, nothing else is needed for `pdf2image`.
If not, you can still run with PyMuPDF only, or add Poppler in `.env`:

```env
POPPLER_PATH=C:\path\to\poppler\Library\bin
```

## Optional `.env`

You can override the default settings in `pipeline/.env` with:

```env
OLLAMA_HOST=http://127.0.0.1:11434
OLLAMA_MODEL=qwen3:4b
OLLAMA_TIMEOUT_SECONDS=120
OLLAMA_TEMPERATURE=0
OCR_LANGUAGES=fra+ara
TESSERACT_CMD=
TESSERACT_CONFIG=--oem 3 --psm 6
PDF_DPI=300
POPPLER_PATH=
```

Notes:

- `OCR_LANGUAGES` also accepts friendly values like `fr+ar`.
- `TESSERACT_CONFIG` lets you tune page segmentation or engine mode if needed.

## Run

Place scanned PDF files in `data/pdfs/`, then run:

```bash
cd pipeline
python src/main.py
```

## Output

- Images: `data/images/<pdf_name>/`
- OCR text: `data/texts/<pdf_name>.txt`
- Extraction JSON: `data/json/<pdf_name>.json`
- Final Excel: `data/outputs/extraction_results.xlsx`

## Notes

- The extractor now uses Qwen-only extraction after OCR, with parsing and normalization handled in Python.
- Re-running the pipeline appends new rows to the Excel file instead of clearing old results.
- Missing fields are written as `null` in the extraction step before export to Excel.
- `Source` is filled from the PDF filename.
- The code is intentionally simple so it is easy to modify later.
- Each processed PDF saves a JSON file with field-level source decisions, the raw Qwen response, parsed JSON, and the final normalized row.
- If OCR fails, the pipeline appends a row with null values and continues.

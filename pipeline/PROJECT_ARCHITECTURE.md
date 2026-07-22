# Project Architecture

## 1. Project Goal

This project is a document processing pipeline for scanned banking and property PDFs.

Its objective is to:

1. read PDF files from `data/pdfs/`
2. convert each PDF page into an image
3. run OCR on each page
4. extract structured business fields from the OCR text
5. save the structured result to Excel
6. keep debug artifacts so the extraction can be reviewed and improved

The project is modular so each stage can be improved independently.

## 2. High-Level Flow

The pipeline runs in this order:

```text
PDF file
  -> page images
  -> OCR text
  -> Qwen extraction through Ollama
  -> JSON parsing
  -> field normalization
  -> JSON debug output
  -> Excel row append
```

Main entry point:

- `src/main.py`

HTTP API entry point:

- `../backend/main.py`

## 3. Folder Structure

```text
attijari-extraction/
|-- backend/       # FastAPI wrapper
|-- .venv/         # local virtual environment
`-- pipeline/
    |-- data/
    |   |-- pdfs/      # input PDFs
    |   |-- images/    # generated page images
    |   |-- texts/     # OCR text files
    |   |-- json/      # extraction debug JSON files
    |   `-- outputs/   # Excel output
    |-- prompts/
    |   `-- extraction_prompt.txt
    |-- src/
    |   |-- config.py
    |   |-- ocr.py
    |   |-- extractor.py
    |   |-- excel.py
    |   `-- main.py
    |-- requirements.txt
    |-- README.md
    `-- PROJECT_ARCHITECTURE.md
```

## 4. Module Responsibilities

### `src/config.py`

This file centralizes shared configuration:

- important paths
- OCR settings
- Ollama settings
- Excel output columns

Why it matters:

- the rest of the code imports configuration from one place
- changing model name, OCR languages, output paths, or DPI does not require editing multiple files

### `src/main.py`

This is the pipeline orchestrator.

Responsibilities:

- ensure required directories exist
- find PDFs in `data/pdfs/`
- initialize the Excel file if it does not exist yet
- process each PDF one by one
- call OCR
- call extraction
- append the final row to Excel
- continue processing even if one file fails

This file coordinates the modules. It does not implement OCR or extraction logic itself.

### `src/ocr.py`

This module is responsible for OCR preparation and OCR execution.

It does three main jobs:

1. convert PDF pages into images
2. run Tesseract OCR on each image
3. combine page text and save it to `data/texts/`

Important implementation details:

- first tries `pdf2image`
- if Poppler is not available, falls back to PyMuPDF
- uses Tesseract through `pytesseract`
- supports French and Arabic OCR language configuration
- saves every page image in `data/images/<pdf_name>/`

Output from this module:

- a single OCR text string for the document
- the list of generated page image paths
- the saved text file path

### `src/extractor.py`

This module is responsible for structured field extraction.

It uses a Qwen-only extraction architecture after OCR:

1. send OCR text to Qwen through Ollama
2. parse the raw Qwen response into JSON
3. normalize keys and values to the project schema
4. save a debug JSON file

#### Qwen extraction

Qwen receives:

- the source filename
- the OCR text
- the extraction prompt from `prompts/extraction_prompt.txt`

Qwen is responsible for producing one JSON object containing the requested business fields.

#### Parsing

The parser handles model output that may contain:

- plain JSON
- JSON wrapped in markdown fences
- extra text around a JSON object

The parser extracts the JSON object and converts it into a Python dictionary.

#### Normalization

Normalization adapts Qwen output to the project schema:

- map returned keys to the exact Excel columns
- tolerate minor naming differences in field names
- trim values
- convert values like `null`, `none`, or `n/a` to Python `None`
- preserve the source filename as the `Source` field

This step is important because even when Qwen returns valid JSON, field names and values may still need cleanup before export.

#### Debug JSON

This module saves a JSON debug file in `data/json/` containing:

- raw Qwen response
- parsed Qwen JSON
- field source decisions
- final normalized row
- error information if needed

This JSON output is important for debugging and improving extraction quality.

### `src/excel.py`

This module is responsible only for Excel output.

Responsibilities:

- create the Excel file if it does not exist
- append a new row for every processed result

Important behavior:

- rerunning the pipeline does not delete older rows
- new results are appended, which makes comparison between runs possible

## 5. Prompt Layer

File:

- `prompts/extraction_prompt.txt`

This prompt tells Qwen how to behave during extraction.

Its role is to:

- force JSON output
- define the expected keys
- reduce hallucinations
- explain ambiguous cases such as `Ref IDC`
- tell Qwen to preserve the address wording exactly as written in the document
- tell Qwen to prefer contract or notary context over noisy OCR fragments

The prompt is part of the architecture because extraction quality depends not only on code, but also on prompt instructions.

## 6. Data Flow Between Modules

The modules are linked like this:

### Step 1: configuration

`config.py` provides paths and runtime settings to all other modules.

### Step 2: orchestration

`main.py` discovers PDFs and starts the processing loop.

### Step 3: OCR

`main.py` calls `process_pdf_with_ocr()` from `ocr.py`.

This produces:

- page images in `data/images/`
- OCR text in memory
- OCR text file in `data/texts/`

### Step 4: extraction

`main.py` sends the OCR text to `extract_fields_from_text()` in `extractor.py`.

Inside `extractor.py`:

1. OCR text is sent to Qwen via Ollama
2. Qwen returns one JSON response
3. the response is parsed
4. the parsed fields are normalized
5. debug JSON is written to `data/json/`

### Step 5: output persistence

`main.py` sends the final structured row to `append_row_to_excel()` in `excel.py`.

This appends one new line into:

- `data/outputs/extraction_results.xlsx`

## 7. Error Handling Strategy

The pipeline is designed to keep running even when one stage fails.

### OCR failure

If OCR fails:

- the error is printed
- a null row is appended to Excel
- the next PDF continues

### LLM extraction failure

If Qwen fails or returns invalid JSON:

- an error debug JSON file is still saved
- the exception is raised back to `main.py`
- `main.py` appends a null row and continues with the next PDF

This makes the pipeline robust for batch processing.

## 8. External Dependencies

The project depends on three main external components:

### Tesseract OCR

Used for OCR on page images.

### Poppler or PyMuPDF

Used to render PDF pages into images.

- Poppler is used through `pdf2image`
- PyMuPDF is the fallback

### Ollama + Qwen

Used for semantic field extraction from OCR text.

Ollama hosts the local LLM, and the project calls it through:

- Ollama Python SDK if available
- HTTP fallback otherwise

## 9. Current Design Choice

The architecture uses a simple OCR plus Qwen extraction strategy because each part has a clear role:

- OCR gives raw text from scanned pages
- Qwen converts raw text into structured business fields
- Python parsing and normalization make the result consistent
- Excel provides business-friendly output
- JSON provides technical traceability

This is the main architectural idea of the project.

## 10. Summary for a Supervisor

In one sentence:

This project is a modular PDF-to-Excel extraction pipeline that combines OCR, local LLM-based field extraction, Python-side parsing and normalization, and debug artifacts for validation and iterative improvement.

In practical terms:

- `main.py` controls the workflow
- `ocr.py` turns scanned PDFs into text
- `extractor.py` sends text to Qwen, parses the response, normalizes it, and builds the final row
- `excel.py` stores the final results
- `config.py` keeps all runtime settings centralized
- `data/` stores both inputs and all generated outputs

This architecture is simple enough to maintain, but flexible enough to improve later, especially through model fine-tuning.

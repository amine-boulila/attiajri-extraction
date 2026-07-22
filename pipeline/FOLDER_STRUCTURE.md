# Folder Structure

This document explains the main folders and files in the `attijari-extraction` workspace.

The project is a PDF extraction pipeline. It reads scanned PDF files, converts them to images, runs OCR with Tesseract, sends the OCR text to a local Qwen model through Ollama, normalizes the extracted fields, and saves the final result to Excel.

## Project Tree

```text
attijari-extraction/
|-- .venv/
|-- backend/
|   |-- .env
|   |-- __init__.py
|   |-- cmd.txt
|   |-- errors.py
|   |-- main.py
|   |-- extraction_service.py
|   |-- README.md
|   `-- requirements.txt
|-- pipeline/
|   |-- data/
|   |   |-- images/
|   |   |-- input/
|   |   |   `-- pdfs/
|   |   |-- json/
|   |   |-- outputs/
|   |   |-- pdfs/
|   |   `-- texts/
|   |-- prompts/
|   |   `-- extraction_prompt.txt
|   |-- src/
|   |   |-- config.py
|   |   |-- excel.py
|   |   |-- extractor.py
|   |   |-- main.py
|   |   `-- ocr.py
|   |-- training/
|   |   |-- attijari_merged_v8_corrected_training.json
|   |   `-- new-version.ipynb
|   |-- .env
|   |-- cmds.txt
|   |-- PLAN.md
|   |-- PROJECT_ARCHITECTURE.md
|   |-- README.md
|   `-- requirements.txt
`-- .gitignore
```

## Main Folders

### `src/`

Contains the core batch extraction pipeline.

- `main.py`: main script for the batch workflow. It finds PDFs, runs OCR, calls extraction, and appends rows to Excel.
- `config.py`: central configuration for paths, OCR settings, Ollama settings, and Excel columns.
- `ocr.py`: converts PDFs to page images and extracts text from images with Tesseract.
- `extractor.py`: sends OCR text to Qwen through Ollama, parses the JSON response, normalizes fields, and writes debug JSON.
- `excel.py`: creates the Excel file and appends extracted rows.

Run this pipeline with:

```bash
python src/main.py
```

### `backend/`

Contains a FastAPI wrapper around the existing `pipeline/src/` pipeline.

- `main.py`: defines the FastAPI app, CORS configuration, `/health`, and `/extract` endpoints.
- `extraction_service.py`: saves uploaded PDFs temporarily, runs OCR and extraction, and cleans temporary artifacts.
- `errors.py`: defines backend-specific exception classes.
- `.env`: points the backend to the pipeline root with `ATTIJARI_PIPELINE_ROOT`.
- `requirements.txt`: backend dependencies. It also includes the pipeline requirements through `-r ../pipeline/requirements.txt`.
- `README.md`: backend usage and API documentation.
- `cmd.txt`: quick command notes for installing and running the backend.

Run the API with:

```bash
uvicorn backend.main:app --reload
```

### `data/`

Stores inputs, generated artifacts, debug files, and final outputs.

- `data/pdfs/`: active input folder for the batch pipeline. Place PDFs here before running `python src/main.py`.
- `data/images/`: generated page images created from each PDF.
- `data/images/_preprocessed/`: optional debug images after OCR preprocessing.
- `data/texts/`: OCR text files saved after processing each PDF.
- `data/json/`: extraction debug JSON files containing raw model output, parsed output, normalized rows, and error details.
- `data/outputs/`: final Excel output files.
- `data/input/pdfs/`: extra input/sample PDF location currently present in the workspace. The active batch config reads from `data/pdfs/`.
- `data/raw_prompt.txt`: generated log of the exact prompts sent to Qwen.
- `data/ollama_usage.log`: generated token usage log for Ollama calls.

The important final output is usually:

```text
data/outputs/extraction_results.xlsx
```

### `prompts/`

Stores prompt instructions used by the LLM extraction step.

- `extraction_prompt.txt`: system prompt that tells Qwen which fields to extract, how to format JSON, and how to handle noisy OCR text.

Changing this file changes extraction behavior without changing Python code.

### `training/`

Stores model training and experimentation materials.

- `attijari_merged_v8_corrected_training.json`: training dataset for Attijari extraction examples.
- `new-version.ipynb`: notebook used for experimentation, data preparation, or model-related work.

This folder is separate from the production pipeline. The main scripts do not need it to process PDFs.

## Root Files

- `README.md`: main pipeline documentation, installation notes, and basic run instructions.
- `PROJECT_ARCHITECTURE.md`: deeper architecture explanation of the OCR, LLM extraction, JSON, and Excel flow.
- `PLAN.md`: planning notes for current or future improvements.
- `requirements.txt`: Python dependencies for the main extraction pipeline.
- `.env`: local pipeline environment configuration such as Ollama model, Tesseract path, Poppler path, OCR options, and timeouts.
- `.gitignore`: files and folders ignored by Git.
- `cmds.txt`: quick command notes for activating the root virtual environment and running the batch pipeline.

## Data Flow

```text
data/pdfs/*.pdf
  -> src/ocr.py
  -> data/images/<pdf_name>/page_001.png
  -> data/texts/<pdf_name>.txt
  -> src/extractor.py
  -> prompts/extraction_prompt.txt
  -> Ollama / Qwen
  -> data/json/<pdf_name>.json
  -> src/excel.py
  -> data/outputs/extraction_results.xlsx
```

For the backend API, the flow is similar, but the PDF comes from an HTTP upload instead of `pipeline/data/pdfs/`.

## Generated vs Source Files

Source files are the files you usually edit:

- `pipeline/src/*.py`
- `backend/*.py`
- `pipeline/prompts/extraction_prompt.txt`
- `pipeline/requirements.txt`
- documentation files such as `README.md` and this file

Generated files are created while the pipeline runs:

- `pipeline/data/images/`
- `pipeline/data/texts/`
- `pipeline/data/json/`
- `pipeline/data/outputs/`
- `pipeline/data/raw_prompt.txt`
- `pipeline/data/ollama_usage.log`

In general, edit source files and prompts manually, but let the pipeline create files inside `data/`.

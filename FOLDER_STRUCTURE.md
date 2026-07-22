# Attijari Extraction Folder Structure

This document explains the current folder layout under `attijari-extraction/`.

The project is now split into two main parts:

- `backend/`: FastAPI HTTP API.
- `pipeline/`: OCR, Ollama/Qwen extraction code, prompts, data folders, and training notes.

## Top-Level Tree

```text
attijari-extraction/
|-- .git/
|-- .venv/
|-- backend/
|-- pipeline/
`-- .gitignore
```

## Top-Level Items

### `.git/`

Git repository metadata. Do not move or edit this folder manually.

### `.venv/`

Local Python virtual environment. It stays outside `pipeline/` and `backend/` so both parts of the project can use the same environment.

### `.gitignore`

Root ignore rules for Python cache files, local env files, and generated pipeline data.

The data ignore rules now target `pipeline/data/`.

## Backend

```text
backend/
|-- .env
|-- .gitignore
|-- __init__.py
|-- cmd.txt
|-- errors.py
|-- main.py
|-- extraction_service.py
|-- README.md
|-- requirements.txt
|-- tmp/
`-- __pycache__/
```

### Important Backend Files

- `main.py`: defines the FastAPI app, CORS settings, `/health`, and `/extract`.
- `extraction_service.py`: receives uploaded PDFs, sends them through the OCR/extraction pipeline, and cleans temporary files.
- `errors.py`: backend-specific exception classes.
- `requirements.txt`: backend dependencies plus the pipeline requirements from `../pipeline/requirements.txt`.
- `.env`: backend path configuration.
- `tmp/`: temporary upload storage used while processing API requests.

### Backend `.env`

The backend finds the pipeline through:

```env
ATTIJARI_PIPELINE_ROOT=../pipeline
```

This path is relative to the `backend/` folder. If the pipeline folder is renamed or moved, update this value.

## Pipeline

```text
pipeline/
|-- .env
|-- cmds.txt
|-- data/
|-- prompts/
|-- src/
|-- training/
|-- FOLDER_STRUCTURE.md
|-- PLAN.md
|-- PROJECT_ARCHITECTURE.md
|-- README.md
`-- requirements.txt
```

### Important Pipeline Files

- `README.md`: main pipeline usage instructions.
- `requirements.txt`: Python dependencies for OCR, Ollama, Excel export, and PDF processing.
- `.env`: runtime configuration for Ollama, Tesseract, Poppler, OCR behavior, and timeouts.
- `cmds.txt`: quick commands for activating the root `.venv` and running the batch pipeline.
- `PROJECT_ARCHITECTURE.md`: detailed explanation of the OCR and extraction flow.
- `PLAN.md`: improvement and planning notes.

## Pipeline Source Code

```text
pipeline/src/
|-- config.py
|-- excel.py
|-- extractor.py
|-- main.py
`-- ocr.py
```

- `config.py`: shared configuration, paths, OCR options, Ollama options, and Excel columns.
- `main.py`: batch pipeline entry point.
- `ocr.py`: PDF-to-image conversion and Tesseract OCR.
- `extractor.py`: sends OCR text to Ollama/Qwen, parses JSON, normalizes fields, and writes debug JSON.
- `excel.py`: creates and appends rows to the output Excel file.

## Pipeline Data

```text
pipeline/data/
|-- images/
|-- input/
|-- json/
|-- outputs/
|-- pdfs/
|-- texts/
|-- ollama_usage.log
`-- raw_prompt.txt
```

- `pdfs/`: active input folder for batch PDF processing.
- `images/`: generated page images from PDFs.
- `texts/`: OCR text output.
- `json/`: extraction debug JSON files.
- `outputs/`: final Excel output files.
- `input/`: extra input/sample area currently present in the workspace.
- `raw_prompt.txt`: generated prompt debug log.
- `ollama_usage.log`: generated Ollama token usage log.

## Pipeline Prompts

```text
pipeline/prompts/
`-- extraction_prompt.txt
```

`extraction_prompt.txt` is the system prompt used for field extraction. Editing it changes extraction behavior without changing Python code.

## Pipeline Training

```text
pipeline/training/
|-- attijari_merged_v8_corrected_training.json
`-- new-version.ipynb
```

Training and experimentation files are kept separate from production extraction code.

## How To Run

### Batch Pipeline

From `attijari-extraction/`:

```bash
cd pipeline
..\.venv\Scripts\activate
python src/main.py
```

If activating the virtual environment manually, use:

```bash
..\.venv\Scripts\activate
```

Then run:

```bash
python src/main.py
```

### Backend API

From `attijari-extraction/`:

```bash
pip install -r backend/requirements.txt
uvicorn backend.main:app --reload
```

Example request:

```bash
curl -X POST http://127.0.0.1:8000/extract -F "file=@pipeline/data/pdfs/example.pdf"
```

## Path Configuration Summary

- Backend pipeline path: `backend/.env`
- Pipeline runtime settings: `pipeline/.env`
- Pipeline source code: `pipeline/src/`
- Batch input PDFs: `pipeline/data/pdfs/`
- API temporary files: `backend/tmp/`

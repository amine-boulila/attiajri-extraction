# FastAPI Backend

This backend exposes the existing Attijari PDF extraction pipeline over HTTP without changing the original `pipeline/src/` code.

## Install

From the project root:

```bash
pip install -r backend/requirements.txt
```

The backend requirements file installs the pipeline dependencies from `pipeline/requirements.txt`.

Tesseract, Poppler or PyMuPDF, and Ollama/Qwen must be configured the same way as the existing batch pipeline.

The backend reads the pipeline location from `backend/.env`:

```env
ATTIJARI_PIPELINE_ROOT=../pipeline
```

If the pipeline folder moves later, update that value only.

## Run

From the project root:

```bash
uvicorn backend.main:app --reload
```

## Endpoints

### `GET /health`

Returns:

```json
{"status": "ok"}
```

### `POST /extract`

Accepts one `.pdf` file in a `multipart/form-data` field named `file`.

Example:

```bash
curl -X POST http://127.0.0.1:8000/extract -F "file=@pipeline/data/pdfs/example.pdf"
```

Returns the same normalized extraction field object produced by the existing pipeline, including the original `Source` filename and the current field names.

## Error Handling

- `400`: missing file
- `415`: non-PDF upload
- `422`: OCR failure or empty OCR text
- `503`: Ollama connection or API failure
- `502`: invalid JSON returned by the model
- `500`: unexpected processing error

Uploaded PDFs are stored only in a backend temporary directory while processing. OCR image/text artifacts generated from that temporary filename are removed after the request finishes.

from __future__ import annotations

import json
import os
import shutil
import sys
import tempfile
import uuid
from pathlib import Path
from typing import Any, BinaryIO

import requests
from dotenv import load_dotenv

from .errors import (
    InvalidModelOutputError,
    OCRProcessingError,
    OllamaConnectionError,
    UnexpectedProcessingError,
)

BACKEND_DIR = Path(__file__).resolve().parent
TMP_DIR = BACKEND_DIR / "tmp"

load_dotenv(BACKEND_DIR / ".env")


def _resolve_backend_path(path_value: str | os.PathLike[str]) -> Path:
    path = Path(path_value).expanduser()
    if not path.is_absolute():
        path = BACKEND_DIR / path
    return path.resolve()


PIPELINE_ROOT = _resolve_backend_path(os.getenv("ATTIJARI_PIPELINE_ROOT", "../pipeline"))
SRC_DIR = PIPELINE_ROOT / "src"

if str(SRC_DIR) not in sys.path:
    sys.path.insert(0, str(SRC_DIR))

try:
    from config import IMAGE_DIR, TEXT_DIR, ensure_directories
    from extractor import extract_fields_from_text
    from ocr import process_pdf_with_ocr
except Exception as import_error:  # pragma: no cover - surfaced at request time/startup checks.
    raise RuntimeError(f"Could not import the existing extraction pipeline from {SRC_DIR}") from import_error


def extract_pdf_upload(upload_stream: BinaryIO, source_name: str) -> dict[str, Any]:
    """Run the existing OCR and Qwen extraction pipeline for one uploaded PDF."""

    ensure_directories()
    TMP_DIR.mkdir(parents=True, exist_ok=True)

    temp_stem = f"upload-{uuid.uuid4().hex}"
    image_paths: list[Path] = []
    text_path: Path | None = None

    with tempfile.TemporaryDirectory(prefix=f"{temp_stem}-", dir=TMP_DIR) as temp_dir_name:
        temp_pdf_path = Path(temp_dir_name) / f"{temp_stem}.pdf"

        try:
            upload_stream.seek(0)
            with temp_pdf_path.open("wb") as destination:
                shutil.copyfileobj(upload_stream, destination)
        except Exception as error:
            raise UnexpectedProcessingError("Could not save the uploaded PDF temporarily.") from error

        try:
            ocr_text, image_paths, text_path = _run_ocr(temp_pdf_path)
            if not ocr_text.strip():
                raise OCRProcessingError("OCR did not produce any text from the PDF.")

            return _run_extraction(source_name, ocr_text)
        finally:
            _cleanup_generated_ocr_artifacts(temp_pdf_path.stem, image_paths, text_path)


def _run_ocr(pdf_path: Path) -> tuple[str, list[Path], Path]:
    try:
        return process_pdf_with_ocr(pdf_path)
    except Exception as error:
        raise OCRProcessingError(str(error) or "OCR processing failed.") from error


def _run_extraction(source_name: str, ocr_text: str) -> dict[str, Any]:
    try:
        return extract_fields_from_text(source_name, ocr_text)
    except requests.exceptions.RequestException as error:
        raise OllamaConnectionError(str(error) or "Could not connect to Ollama.") from error
    except (json.JSONDecodeError, ValueError) as error:
        raise InvalidModelOutputError(str(error) or "Qwen returned invalid JSON.") from error
    except Exception as error:
        raise UnexpectedProcessingError(str(error) or "Unexpected extraction failure.") from error


def _cleanup_generated_ocr_artifacts(
    temp_stem: str,
    image_paths: list[Path],
    text_path: Path | None,
) -> None:
    """Remove OCR artifacts created from the backend's temporary upload filename only."""

    for image_path in image_paths:
        _unlink_if_under(image_path, IMAGE_DIR / temp_stem)

    image_dir = IMAGE_DIR / temp_stem
    if image_dir.exists():
        shutil.rmtree(image_dir, ignore_errors=True)

    generated_text_path = text_path or (TEXT_DIR / f"{temp_stem}.txt")
    _unlink_if_under(generated_text_path, TEXT_DIR)


def _unlink_if_under(path: Path, parent: Path) -> None:
    try:
        resolved_path = path.resolve()
        resolved_parent = parent.resolve()
    except OSError:
        return

    if resolved_path == resolved_parent or resolved_parent in resolved_path.parents:
        try:
            resolved_path.unlink(missing_ok=True)
        except OSError:
            return

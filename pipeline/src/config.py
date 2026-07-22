from __future__ import annotations

import os
from pathlib import Path

from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BASE_DIR / ".env")


def _env_bool(name: str, default: bool) -> bool:
    raw_value = os.getenv(name)
    if raw_value is None:
        return default
    return raw_value.strip().lower() in {"1", "true", "yes", "on", "y"}


def _env_float(name: str, default: float) -> float:
    raw_value = os.getenv(name)
    if raw_value is None:
        return default
    try:
        return float(raw_value)
    except ValueError:
        return default


def _env_int(name: str, default: int) -> int:
    raw_value = os.getenv(name)
    if raw_value is None:
        return default
    try:
        return int(raw_value)
    except ValueError:
        return default


def _env_optional_int(name: str) -> int | None:
    raw_value = os.getenv(name)
    if raw_value is None or not raw_value.strip():
        return None
    try:
        return int(raw_value)
    except ValueError:
        return None


DATA_DIR = BASE_DIR / "data"

PDF_DIR = DATA_DIR / "pdfs"
IMAGE_DIR = DATA_DIR / "images"
TEXT_DIR = DATA_DIR / "texts"
JSON_DIR = DATA_DIR / "json"
OUTPUT_DIR = DATA_DIR / "outputs"

PROMPT_PATH = BASE_DIR / "prompts" / "extraction_prompt.txt"
RAW_PROMPT_PATH = DATA_DIR / "raw_prompt.txt"
OUTPUT_EXCEL_PATH = OUTPUT_DIR / "extraction_results.xlsx"

OLLAMA_HOST = os.getenv("OLLAMA_HOST", "http://127.0.0.1:11434")
OLLAMA_MODEL = os.getenv("OLLAMA_MODEL", "qwen3-attijari-v5")
OLLAMA_TIMEOUT_SECONDS = int(os.getenv("OLLAMA_TIMEOUT_SECONDS", "120"))
OLLAMA_TEMPERATURE = float(os.getenv("OLLAMA_TEMPERATURE", "0"))
OLLAMA_NUM_CTX = _env_optional_int("OLLAMA_NUM_CTX")
OLLAMA_USAGE_LOG_PATH = DATA_DIR / "ollama_usage.log"

OCR_LANGUAGES = os.getenv("OCR_LANGUAGES", os.getenv("OCR_LANGUAGE", "fra+ara"))
TESSERACT_CMD = os.getenv("TESSERACT_CMD") or None
TESSERACT_CONFIG = os.getenv("TESSERACT_CONFIG", "--oem 3 --psm 6")
PDF_DPI = int(os.getenv("PDF_DPI", "300"))
IMAGE_FORMAT = os.getenv("IMAGE_FORMAT", "png")
POPPLER_PATH = os.getenv("POPPLER_PATH") or None

OCR_PREPROCESSING_ENABLED = _env_bool("OCR_PREPROCESSING_ENABLED", True)
OCR_AUTO_ROTATE_ENABLED = _env_bool("OCR_AUTO_ROTATE_ENABLED", True)
OCR_AUTO_ROTATE_MIN_CONFIDENCE = _env_float("OCR_AUTO_ROTATE_MIN_CONFIDENCE", 1.0)
OCR_DESKEW_ENABLED = _env_bool("OCR_DESKEW_ENABLED", True)
OCR_DESKEW_MAX_ANGLE = _env_float("OCR_DESKEW_MAX_ANGLE", 10.0)
OCR_DESKEW_MIN_TEXT_PIXELS = _env_int("OCR_DESKEW_MIN_TEXT_PIXELS", 250)
OCR_DESKEW_MAX_FOREGROUND_RATIO = _env_float("OCR_DESKEW_MAX_FOREGROUND_RATIO", 0.35)
OCR_CONTRAST_ENABLED = _env_bool("OCR_CONTRAST_ENABLED", True)
OCR_CONTRAST_FACTOR = _env_float("OCR_CONTRAST_FACTOR", 1.4)
OCR_DENOISE_ENABLED = _env_bool("OCR_DENOISE_ENABLED", True)
OCR_DENOISE_STRENGTH = _env_float("OCR_DENOISE_STRENGTH", 10.0)
OCR_THRESHOLD_ENABLED = _env_bool("OCR_THRESHOLD_ENABLED", False)
OCR_THRESHOLD_METHOD = os.getenv("OCR_THRESHOLD_METHOD", "adaptive").strip().lower()
OCR_SAVE_PREPROCESSED_IMAGES = _env_bool("OCR_SAVE_PREPROCESSED_IMAGES", False)
OCR_DEBUG_IMAGE_DIR = Path(os.getenv("OCR_DEBUG_IMAGE_DIR", str(IMAGE_DIR / "_preprocessed")))

EXCEL_COLUMNS = [
    "Source",
    "Ref IDC",
    "N° Compte",
    "Montant Prêt",
    "Nature du Bien",
    "Adresse Complète",
    "Étage",
    "Superficie",
    "Composition",
    "Usage",
    "Équipements Spéciaux",
    "Parking/Cellier",
    "Date Construction",
]


def ensure_directories() -> None:
    for directory in (PDF_DIR, IMAGE_DIR, TEXT_DIR, JSON_DIR, OUTPUT_DIR, PROMPT_PATH.parent):
        directory.mkdir(parents=True, exist_ok=True)
    if OCR_SAVE_PREPROCESSED_IMAGES:
        OCR_DEBUG_IMAGE_DIR.mkdir(parents=True, exist_ok=True)

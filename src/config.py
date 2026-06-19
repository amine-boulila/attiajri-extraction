from __future__ import annotations

import os
from pathlib import Path

from dotenv import load_dotenv

load_dotenv()

BASE_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = BASE_DIR / "data"

PDF_DIR = DATA_DIR / "pdfs"
IMAGE_DIR = DATA_DIR / "images"
TEXT_DIR = DATA_DIR / "texts"
JSON_DIR = DATA_DIR / "json"
OUTPUT_DIR = DATA_DIR / "outputs"

PROMPT_PATH = BASE_DIR / "prompts" / "extraction_prompt.txt"
OUTPUT_EXCEL_PATH = OUTPUT_DIR / "extraction_results.xlsx"

OLLAMA_HOST = os.getenv("OLLAMA_HOST", "http://127.0.0.1:11434")
OLLAMA_MODEL = os.getenv("OLLAMA_MODEL", "qwen3:4b")
OLLAMA_TIMEOUT_SECONDS = int(os.getenv("OLLAMA_TIMEOUT_SECONDS", "120"))
OLLAMA_TEMPERATURE = float(os.getenv("OLLAMA_TEMPERATURE", "0"))

OCR_LANGUAGES = os.getenv("OCR_LANGUAGES", os.getenv("OCR_LANGUAGE", "fra+ara"))
TESSERACT_CMD = os.getenv("TESSERACT_CMD") or None
TESSERACT_CONFIG = os.getenv("TESSERACT_CONFIG", "--oem 3 --psm 6")
PDF_DPI = int(os.getenv("PDF_DPI", "300"))
IMAGE_FORMAT = os.getenv("IMAGE_FORMAT", "png")
POPPLER_PATH = os.getenv("POPPLER_PATH") or None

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

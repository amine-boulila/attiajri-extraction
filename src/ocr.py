from __future__ import annotations

from functools import lru_cache
from pathlib import Path
import re
import shutil

from pdf2image import convert_from_path
from pdf2image.exceptions import PDFInfoNotInstalledError
from PIL import Image, ImageOps
import pytesseract

try:
    import fitz
except ImportError:
    fitz = None

from config import (
    IMAGE_DIR,
    IMAGE_FORMAT,
    OCR_LANGUAGES,
    PDF_DPI,
    POPPLER_PATH,
    TESSERACT_CMD,
    TESSERACT_CONFIG,
    TEXT_DIR,
)

TESSERACT_LANGUAGE_ALIASES = {
    "ar": "ara",
    "ara": "ara",
    "fr": "fra",
    "fra": "fra",
    "fre": "fra",
}

@lru_cache(maxsize=1)
def configure_tesseract() -> tuple[str, str]:
    tesseract_cmd = _resolve_tesseract_cmd()
    if tesseract_cmd:
        pytesseract.pytesseract.tesseract_cmd = tesseract_cmd

    return pytesseract.pytesseract.tesseract_cmd, _normalize_tesseract_languages(OCR_LANGUAGES)


def _resolve_tesseract_cmd() -> str | None:
    if TESSERACT_CMD:
        configured_path = Path(TESSERACT_CMD).expanduser()
        if not configured_path.exists():
            raise RuntimeError(f"TESSERACT_CMD is set but the file does not exist: {configured_path}")
        return str(configured_path)

    path_match = shutil.which("tesseract")
    if path_match:
        return path_match

    common_windows_paths = (
        Path(r"C:\Program Files\Tesseract-OCR\tesseract.exe"),
        Path(r"C:\Program Files (x86)\Tesseract-OCR\tesseract.exe"),
    )
    for candidate in common_windows_paths:
        if candidate.exists():
            return str(candidate)

    return None


def _normalize_tesseract_languages(raw_languages: str) -> str:
    tokens = [token.strip().lower() for token in re.split(r"[\s,+]+", raw_languages) if token.strip()]
    normalized_tokens = [TESSERACT_LANGUAGE_ALIASES.get(token, token) for token in tokens]
    return "+".join(dict.fromkeys(normalized_tokens)) or "fra+ara"


def convert_pdf_to_images(pdf_path: Path) -> list[Path]:
    output_dir = IMAGE_DIR / pdf_path.stem
    output_dir.mkdir(parents=True, exist_ok=True)

    try:
        pil_images = convert_from_path(
            str(pdf_path),
            dpi=PDF_DPI,
            fmt=IMAGE_FORMAT,
            poppler_path=POPPLER_PATH,
            use_pdftocairo=True,
        )
    except PDFInfoNotInstalledError:
        pil_images = _convert_pdf_to_images_with_pymupdf(pdf_path)

    image_paths: list[Path] = []
    for page_number, image in enumerate(pil_images, start=1):
        image_path = output_dir / f"page_{page_number:03d}.{IMAGE_FORMAT}"
        image.save(image_path)
        image_paths.append(image_path)

    return image_paths


def _convert_pdf_to_images_with_pymupdf(pdf_path: Path) -> list[Image.Image]:
    if fitz is None:
        raise RuntimeError(
            "PDF conversion failed because Poppler is not available for pdf2image and "
            "PyMuPDF is not installed. Install Poppler or run: pip install PyMuPDF"
        )

    zoom = PDF_DPI / 72
    matrix = fitz.Matrix(zoom, zoom)
    images: list[Image.Image] = []

    with fitz.open(pdf_path) as document:
        for page in document:
            pixmap = page.get_pixmap(matrix=matrix, alpha=False)
            image = Image.frombytes("RGB", [pixmap.width, pixmap.height], pixmap.samples)
            images.append(image)

    return images


def extract_text_from_image(image_path: Path) -> str:
    _, ocr_languages = configure_tesseract()

    try:
        with Image.open(image_path) as image:
            prepared_image = ImageOps.grayscale(image)
            text = pytesseract.image_to_string(
                prepared_image,
                lang=ocr_languages,
                config=TESSERACT_CONFIG,
            )
    except pytesseract.pytesseract.TesseractNotFoundError as error:
        raise RuntimeError(
            "Tesseract executable was not found. Install Tesseract, add it to PATH, "
            "or set TESSERACT_CMD in your .env file. Example: "
            r"TESSERACT_CMD=C:\Program Files\Tesseract-OCR\tesseract.exe"
        ) from error
    except pytesseract.pytesseract.TesseractError as error:
        error_message = str(error)
        if "Error opening data file" in error_message or "Failed loading language" in error_message:
            raise RuntimeError(
                f"Tesseract could not load the configured language pack(s): {ocr_languages}. "
                "Install the matching traineddata files, such as fra and ara."
            ) from error
        raise RuntimeError(f"Tesseract OCR failed for {image_path.name}: {error_message}") from error

    return text.strip()


def save_ocr_text(pdf_path: Path, text: str) -> Path:
    text_path = TEXT_DIR / f"{pdf_path.stem}.txt"
    text_path.write_text(text, encoding="utf-8")
    return text_path


def process_pdf_with_ocr(pdf_path: Path) -> tuple[str, list[Path], Path]:
    image_paths = convert_pdf_to_images(pdf_path)

    page_texts: list[str] = []
    for page_number, image_path in enumerate(image_paths, start=1):
        page_text = extract_text_from_image(image_path)
        page_texts.append(f"--- Page {page_number} ---\n{page_text}".strip())

    full_text = "\n\n".join(page_texts).strip()
    text_path = save_ocr_text(pdf_path, full_text)
    return full_text, image_paths, text_path

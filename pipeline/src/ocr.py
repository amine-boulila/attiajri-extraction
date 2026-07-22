from __future__ import annotations

from functools import lru_cache
import math
from pathlib import Path
import re
import shutil

from pdf2image import convert_from_path
from pdf2image.exceptions import PDFInfoNotInstalledError
from PIL import Image, ImageEnhance, ImageFilter, ImageOps, UnidentifiedImageError
import pytesseract

try:
    import fitz
except ImportError:
    fitz = None

from config import (
    IMAGE_DIR,
    IMAGE_FORMAT,
    OCR_AUTO_ROTATE_ENABLED,
    OCR_AUTO_ROTATE_MIN_CONFIDENCE,
    OCR_CONTRAST_ENABLED,
    OCR_CONTRAST_FACTOR,
    OCR_DEBUG_IMAGE_DIR,
    OCR_DENOISE_ENABLED,
    OCR_DENOISE_STRENGTH,
    OCR_DESKEW_ENABLED,
    OCR_DESKEW_MAX_ANGLE,
    OCR_DESKEW_MAX_FOREGROUND_RATIO,
    OCR_DESKEW_MIN_TEXT_PIXELS,
    OCR_LANGUAGES,
    OCR_PREPROCESSING_ENABLED,
    OCR_SAVE_PREPROCESSED_IMAGES,
    OCR_THRESHOLD_ENABLED,
    OCR_THRESHOLD_METHOD,
    PDF_DPI,
    POPPLER_PATH,
    TESSERACT_CMD,
    TESSERACT_CONFIG,
    TEXT_DIR,
)

RESAMPLE_BICUBIC = getattr(Image, "Resampling", Image).BICUBIC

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


@lru_cache(maxsize=1)
def _load_cv2_and_numpy():
    try:
        import cv2
        import numpy as np
    except ImportError:
        return None, None
    return cv2, np


def preprocess_image_for_ocr(image: Image.Image, image_path: Path | None = None) -> Image.Image:
    if not OCR_PREPROCESSING_ENABLED:
        return ImageOps.grayscale(image)

    prepared_image = image.convert("RGB")

    if OCR_AUTO_ROTATE_ENABLED:
        prepared_image = _apply_preprocessing_step(prepared_image, _auto_rotate_page)

    if OCR_DESKEW_ENABLED:
        prepared_image = _apply_preprocessing_step(prepared_image, _deskew_page)

    if OCR_CONTRAST_ENABLED:
        prepared_image = _apply_preprocessing_step(prepared_image, _enhance_contrast)

    if OCR_DENOISE_ENABLED:
        prepared_image = _apply_preprocessing_step(prepared_image, _denoise_image)

    if OCR_THRESHOLD_ENABLED:
        prepared_image = _apply_preprocessing_step(prepared_image, _threshold_image)
    else:
        prepared_image = ImageOps.grayscale(prepared_image)

    if image_path is not None and OCR_SAVE_PREPROCESSED_IMAGES:
        _save_preprocessed_debug_image(image_path, prepared_image)

    return prepared_image


def _apply_preprocessing_step(image: Image.Image, step) -> Image.Image:
    try:
        processed_image = step(image)
    except Exception:
        return image
    if not isinstance(processed_image, Image.Image):
        return image
    return processed_image


def _auto_rotate_page(image: Image.Image) -> Image.Image:
    osd_image = ImageOps.autocontrast(ImageOps.grayscale(image))
    osd_data = pytesseract.image_to_osd(
        osd_image,
        output_type=pytesseract.Output.DICT,
        config="--psm 0",
    )

    rotate_degrees = int(float(osd_data.get("rotate") or 0)) % 360
    orientation_confidence = float(osd_data.get("orientation_conf") or 0)

    if rotate_degrees not in {90, 180, 270}:
        return image
    if orientation_confidence < OCR_AUTO_ROTATE_MIN_CONFIDENCE:
        return image

    return _rotate_with_white_background(image, rotate_degrees)


def _deskew_page(image: Image.Image) -> Image.Image:
    cv2, np = _load_cv2_and_numpy()
    if cv2 is None or np is None:
        return image

    detection_image = ImageOps.autocontrast(ImageOps.grayscale(image))
    grayscale_array = np.array(detection_image)
    if grayscale_array.size == 0:
        return image

    blurred_array = cv2.GaussianBlur(grayscale_array, (3, 3), 0)
    _, binary_array = cv2.threshold(
        blurred_array,
        0,
        255,
        cv2.THRESH_BINARY_INV + cv2.THRESH_OTSU,
    )

    total_pixels = binary_array.shape[0] * binary_array.shape[1]
    foreground_pixels = cv2.countNonZero(binary_array)
    if total_pixels == 0:
        return image

    foreground_ratio = foreground_pixels / total_pixels
    if foreground_pixels < OCR_DESKEW_MIN_TEXT_PIXELS:
        return image
    if foreground_ratio > OCR_DESKEW_MAX_FOREGROUND_RATIO:
        return image

    coordinates = np.column_stack(np.where(binary_array > 0))
    if coordinates.shape[0] < OCR_DESKEW_MIN_TEXT_PIXELS:
        return image

    raw_angle = cv2.minAreaRect(coordinates)[-1]
    if raw_angle < -45:
        correction_angle = -(90 + raw_angle)
    else:
        correction_angle = -raw_angle

    if not math.isfinite(correction_angle):
        return image
    if abs(correction_angle) < 0.1 or abs(correction_angle) > OCR_DESKEW_MAX_ANGLE:
        return image

    return _rotate_with_white_background(image, correction_angle)


def _enhance_contrast(image: Image.Image) -> Image.Image:
    grayscale_image = ImageOps.grayscale(image)
    cv2, np = _load_cv2_and_numpy()

    if cv2 is not None and np is not None:
        grayscale_array = np.array(grayscale_image)
        if grayscale_array.size == 0:
            return grayscale_image
        clahe = cv2.createCLAHE(clipLimit=2.0, tileGridSize=(8, 8))
        grayscale_image = Image.fromarray(clahe.apply(grayscale_array))

    grayscale_image = ImageOps.autocontrast(grayscale_image)
    contrast_factor = max(0.1, OCR_CONTRAST_FACTOR)
    if not math.isclose(contrast_factor, 1.0):
        grayscale_image = ImageEnhance.Contrast(grayscale_image).enhance(contrast_factor)

    return grayscale_image


def _denoise_image(image: Image.Image) -> Image.Image:
    grayscale_image = ImageOps.grayscale(image)
    if OCR_DENOISE_STRENGTH <= 0:
        return grayscale_image

    cv2, np = _load_cv2_and_numpy()
    if cv2 is not None and np is not None:
        denoised_array = cv2.fastNlMeansDenoising(
            np.array(grayscale_image),
            None,
            h=float(OCR_DENOISE_STRENGTH),
            templateWindowSize=7,
            searchWindowSize=21,
        )
        return Image.fromarray(denoised_array)

    return grayscale_image.filter(ImageFilter.MedianFilter(size=3))


def _threshold_image(image: Image.Image) -> Image.Image:
    grayscale_image = ImageOps.grayscale(image)
    cv2, np = _load_cv2_and_numpy()

    if cv2 is not None and np is not None:
        grayscale_array = np.array(grayscale_image)
        if grayscale_array.size == 0:
            return grayscale_image
        if OCR_THRESHOLD_METHOD == "otsu":
            _, thresholded_array = cv2.threshold(
                grayscale_array,
                0,
                255,
                cv2.THRESH_BINARY + cv2.THRESH_OTSU,
            )
        else:
            thresholded_array = cv2.adaptiveThreshold(
                grayscale_array,
                255,
                cv2.ADAPTIVE_THRESH_GAUSSIAN_C,
                cv2.THRESH_BINARY,
                35,
                11,
            )
        return Image.fromarray(thresholded_array)

    return grayscale_image.point(lambda pixel: 255 if pixel > 180 else 0)


def _rotate_with_white_background(image: Image.Image, angle: float) -> Image.Image:
    fill_color = 255 if image.mode in {"1", "L"} else (255, 255, 255)
    return image.rotate(
        angle,
        resample=RESAMPLE_BICUBIC,
        expand=True,
        fillcolor=fill_color,
    )


def _save_preprocessed_debug_image(image_path: Path, image: Image.Image) -> None:
    try:
        debug_dir = OCR_DEBUG_IMAGE_DIR / image_path.parent.name
        debug_dir.mkdir(parents=True, exist_ok=True)
        debug_path = debug_dir / f"{image_path.stem}_preprocessed.{IMAGE_FORMAT}"
        image.save(debug_path)
    except OSError:
        return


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
            prepared_image = preprocess_image_for_ocr(image, image_path=image_path)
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
    except (UnidentifiedImageError, OSError):
        return ""
    except pytesseract.pytesseract.TesseractError as error:
        error_message = str(error)
        if "Error opening data file" in error_message or "Failed loading language" in error_message:
            raise RuntimeError(
                f"Tesseract could not load the configured language pack(s): {ocr_languages}. "
                "Install the matching traineddata files, such as fra and ara."
            ) from error
        return ""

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

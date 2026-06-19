from __future__ import annotations

import json
import re
import unicodedata
from functools import lru_cache
from pathlib import Path
from typing import Any

import requests

from config import (
    EXCEL_COLUMNS,
    JSON_DIR,
    OLLAMA_HOST,
    OLLAMA_MODEL,
    OLLAMA_TEMPERATURE,
    OLLAMA_TIMEOUT_SECONDS,
    PROMPT_PATH,
)

try:
    from ollama import Client as OllamaClient
except ImportError:
    OllamaClient = None

SOURCE_COLUMN = EXCEL_COLUMNS[0]
REF_IDC_COLUMN = EXCEL_COLUMNS[1]
ACCOUNT_COLUMN = EXCEL_COLUMNS[2]
LOAN_AMOUNT_COLUMN = EXCEL_COLUMNS[3]
NATURE_COLUMN = EXCEL_COLUMNS[4]
ADDRESS_COLUMN = EXCEL_COLUMNS[5]
FLOOR_COLUMN = EXCEL_COLUMNS[6]
AREA_COLUMN = EXCEL_COLUMNS[7]
COMPOSITION_COLUMN = EXCEL_COLUMNS[8]
USAGE_COLUMN = EXCEL_COLUMNS[9]
SPECIAL_EQUIPMENT_COLUMN = EXCEL_COLUMNS[10]
PARKING_COLUMN = EXCEL_COLUMNS[11]
CONSTRUCTION_DATE_COLUMN = EXCEL_COLUMNS[12]

HIGH_CONFIDENCE_HINTS = (
    ("Source", SOURCE_COLUMN),
    ("Ref IDC", REF_IDC_COLUMN),
    ("N° Compte", ACCOUNT_COLUMN),
    ("Montant Prêt", LOAN_AMOUNT_COLUMN),
    ("Superficie", AREA_COLUMN),
)


def build_empty_result_row(source_name: str) -> dict[str, Any]:
    row = {column: None for column in EXCEL_COLUMNS}
    row[SOURCE_COLUMN] = source_name
    return row


def get_extraction_json_path(source_name: str) -> Path:
    return JSON_DIR / f"{Path(source_name).stem}.json"


@lru_cache(maxsize=1)
def load_extraction_prompt() -> str:
    return PROMPT_PATH.read_text(encoding="utf-8").strip()


def _normalize_key(value: str) -> str:
    normalized = unicodedata.normalize("NFKD", value)
    ascii_value = normalized.encode("ascii", "ignore").decode("ascii")
    return re.sub(r"[^a-z0-9]+", "", ascii_value.lower())


def _normalize_compare_token(value: str) -> str:
    return re.sub(r"[^a-z0-9]+", "", value.lower())


def _normalize_value(value: Any) -> Any:
    if value is None:
        return None
    if isinstance(value, str):
        cleaned = value.strip()
        if not cleaned or cleaned.lower() in {"null", "none", "n/a", "unknown"}:
            return None
        return cleaned
    if isinstance(value, (list, dict)):
        return json.dumps(value, ensure_ascii=False)
    return value


def _clean_ocr_text(ocr_text: str) -> str:
    return re.sub(r"\s+", " ", ocr_text).strip()


def _clean_numeric_value(value: str) -> str:
    return re.sub(r"[^\d]", "", value)


def _format_surface_value(number: str, unit: str | None = None) -> str:
    normalized_number = number.replace(",", ".").strip()
    if unit:
        normalized_unit = unit.replace(" ", "").replace("²", "2").lower()
        if normalized_unit in {"m", "m2"}:
            return f"{normalized_number} m2"
    return normalized_number


def _extract_with_patterns(text: str, patterns: list[str], flags: int = re.IGNORECASE) -> str | None:
    for pattern in patterns:
        match = re.search(pattern, text, flags)
        if match:
            value = match.group(1).strip(" :;,.#-")
            if value:
                return value
    return None


def _extract_ref_idc(source_name: str, ocr_text: str) -> str | None:
    text = _clean_ocr_text(ocr_text)
    filename_match = re.search(r"([0-9]{3}-[0-9]{2}-[0-9]{4,5})", source_name)
    filename_value = filename_match.group(1) if filename_match else None

    explicit_patterns = [
        r"(?:Ref\s*IDC|enregistrement|inscription|عدد\s*التسجيل)\s*[:#-]?\s*([A-Z0-9][A-Z0-9\-/]{4,})",
        r"([0-9]{3}-[0-9]{2}-[0-9]{4,5})[#*]?",
    ]
    value = _extract_with_patterns(text, explicit_patterns)
    if value:
        cleaned_value = value.rstrip("#*")
        if filename_value and (
            cleaned_value.startswith(filename_value) or filename_value.startswith(cleaned_value)
        ):
            return filename_value
        return cleaned_value

    return filename_value


def _extract_account_number(ocr_text: str) -> str | None:
    text = _clean_ocr_text(ocr_text)
    value = _extract_with_patterns(
        text,
        [
            r"(?:N[°ºo]\s*DE\s*COMPTE|C/C|compte)\s*[:#-]?\s*([0-9][0-9 .]{5,20})",
        ],
    )
    if not value:
        return None

    digits = _clean_numeric_value(value)
    return digits if len(digits) >= 6 else None


def _extract_loan_amount(ocr_text: str) -> str | None:
    text = _clean_ocr_text(ocr_text)
    patterns = [
        r"montant\s+en\s+principal[^0-9]{0,40}\(\s*([0-9][0-9 .]{2,})\s*DT\s*\)",
        r"(?:montant|credit|crédit|pret|prêt)[^0-9]{0,40}([0-9]{1,3}(?:[ .][0-9]{3})+|[0-9]{5,})\s*(?:DT|dinars?)",
        r"(?:montant|credit|crédit|pret|prêt)[^0-9]{0,40}([0-9]{1,3}(?:[ .][0-9]{3})+|[0-9]{5,})",
    ]
    value = _extract_with_patterns(text, patterns)
    if not value:
        return None

    digits = _clean_numeric_value(value)
    return digits if len(digits) >= 4 else None


def _extract_surface_area(ocr_text: str) -> str | None:
    text = _clean_ocr_text(ocr_text)
    patterns = [
        r"superficie(?:\s+approximative)?[^0-9]{0,30}([0-9]+(?:[.,][0-9]+)?)\s*(m2|m²|m)\b",
        r"prop(?:ri[eé]t[eé])?\s+de\s+sup[^0-9]{0,15}([0-9]+(?:[.,][0-9]+)?)\s*(m2|m²|m)\b",
        r"([0-9]+(?:[.,][0-9]+)?)\s*(m2|m²)\b",
    ]
    for pattern in patterns:
        match = re.search(pattern, text, re.IGNORECASE)
        if match:
            return _format_surface_value(match.group(1), match.group(2))
    return None


def extract_regex_candidates(source_name: str, ocr_text: str) -> dict[str, Any]:
    row = build_empty_result_row(source_name)
    row[REF_IDC_COLUMN] = _extract_ref_idc(source_name, ocr_text)
    row[ACCOUNT_COLUMN] = _extract_account_number(ocr_text)
    row[LOAN_AMOUNT_COLUMN] = _extract_loan_amount(ocr_text)
    row[AREA_COLUMN] = _extract_surface_area(ocr_text)
    return row


def _format_regex_hints(regex_row: dict[str, Any]) -> str:
    hint_lines: list[str] = []
    for display_name, column_name in HIGH_CONFIDENCE_HINTS:
        value = regex_row.get(column_name)
        if value is not None:
            hint_lines.append(f"- {display_name}: {value}")

    if not hint_lines:
        return ""

    return (
        "Deterministic candidate hints for some high-confidence fields.\n"
        "Use them only when they are supported by the OCR context.\n"
        "For Ref IDC specifically, do not copy a candidate blindly if the surrounding context points to another value.\n\n"
        + "\n".join(hint_lines)
    )


def _extract_json_string(raw_response: str) -> str:
    cleaned = raw_response.strip()

    fenced_match = re.search(r"```(?:json)?\s*(.*?)```", cleaned, flags=re.DOTALL | re.IGNORECASE)
    if fenced_match:
        cleaned = fenced_match.group(1).strip()

    try:
        json.loads(cleaned)
        return cleaned
    except json.JSONDecodeError:
        object_match = re.search(r"\{.*\}", cleaned, flags=re.DOTALL)
        if object_match:
            return object_match.group(0)
        raise ValueError("Qwen did not return a valid JSON object.")


def _parse_json_response(raw_response: str) -> dict[str, Any]:
    json_string = _extract_json_string(raw_response)
    data = json.loads(json_string)

    if isinstance(data, list):
        if len(data) == 1 and isinstance(data[0], dict):
            data = data[0]
        else:
            raise ValueError("Expected a single JSON object, but received a list.")

    if not isinstance(data, dict):
        raise ValueError("Expected a JSON object from Qwen.")

    return data


def _resolve_column_name(raw_key: str) -> str | None:
    normalized = _normalize_key(raw_key)

    if normalized == "source":
        return SOURCE_COLUMN
    if normalized == "refidc":
        return REF_IDC_COLUMN
    if normalized in {"ncompte", "nacompte", "numerocompte"}:
        return ACCOUNT_COLUMN
    if normalized.startswith("montant") and ("pret" in normalized or "pre" in normalized or "prt" in normalized):
        return LOAN_AMOUNT_COLUMN
    if normalized.startswith("nature") and "bien" in normalized:
        return NATURE_COLUMN
    if normalized.startswith("adresse"):
        return ADDRESS_COLUMN
    if normalized in {"etage", "tage"} or normalized.endswith("etage"):
        return FLOOR_COLUMN
    if normalized.startswith("superficie"):
        return AREA_COLUMN
    if normalized.startswith("composition"):
        return COMPOSITION_COLUMN
    if normalized.startswith("usage"):
        return USAGE_COLUMN
    if "equipement" in normalized or "speciaux" in normalized:
        return SPECIAL_EQUIPMENT_COLUMN
    if "parking" in normalized or "cellier" in normalized:
        return PARKING_COLUMN
    if normalized.startswith("dateconstruction"):
        return CONSTRUCTION_DATE_COLUMN

    expected_keys = {_normalize_key(column): column for column in EXCEL_COLUMNS}
    return expected_keys.get(normalized)


def _normalize_extracted_data(source_name: str, extracted_data: dict[str, Any]) -> dict[str, Any]:
    normalized_row = build_empty_result_row(source_name)

    for raw_key, raw_value in extracted_data.items():
        column_name = _resolve_column_name(str(raw_key))
        if not column_name or column_name == SOURCE_COLUMN:
            continue
        normalized_row[column_name] = _normalize_value(raw_value)

    return normalized_row


def merge_extraction_results(
    source_name: str,
    regex_row: dict[str, Any],
    qwen_row: dict[str, Any] | None = None,
) -> tuple[dict[str, Any], dict[str, str]]:
    merged_row = build_empty_result_row(source_name)
    field_sources = {column: "empty" for column in EXCEL_COLUMNS}

    merged_row[SOURCE_COLUMN] = source_name
    field_sources[SOURCE_COLUMN] = "system"

    if qwen_row:
        for column in EXCEL_COLUMNS:
            if column == SOURCE_COLUMN:
                continue
            qwen_value = qwen_row.get(column)
            if qwen_value is not None:
                merged_row[column] = qwen_value
                field_sources[column] = "qwen"

    regex_account = regex_row.get(ACCOUNT_COLUMN)
    if regex_account is not None:
        merged_row[ACCOUNT_COLUMN] = regex_account
        field_sources[ACCOUNT_COLUMN] = "regex"

    regex_amount = regex_row.get(LOAN_AMOUNT_COLUMN)
    if regex_amount is not None:
        merged_row[LOAN_AMOUNT_COLUMN] = regex_amount
        field_sources[LOAN_AMOUNT_COLUMN] = "regex"

    regex_surface = regex_row.get(AREA_COLUMN)
    if regex_surface is not None:
        merged_row[AREA_COLUMN] = regex_surface
        field_sources[AREA_COLUMN] = "regex"

    regex_ref_idc = regex_row.get(REF_IDC_COLUMN)
    qwen_ref_idc = qwen_row.get(REF_IDC_COLUMN) if qwen_row else None
    if qwen_ref_idc and regex_ref_idc:
        if _normalize_compare_token(qwen_ref_idc) == _normalize_compare_token(regex_ref_idc):
            merged_row[REF_IDC_COLUMN] = regex_ref_idc
            field_sources[REF_IDC_COLUMN] = "regex_qwen_agree"
        else:
            merged_row[REF_IDC_COLUMN] = qwen_ref_idc
            field_sources[REF_IDC_COLUMN] = "qwen_preferred_over_ambiguous_regex"
    elif qwen_ref_idc:
        merged_row[REF_IDC_COLUMN] = qwen_ref_idc
        field_sources[REF_IDC_COLUMN] = "qwen"
    elif regex_ref_idc:
        merged_row[REF_IDC_COLUMN] = regex_ref_idc
        field_sources[REF_IDC_COLUMN] = "regex"

    return merged_row, field_sources


def save_extraction_json(
    source_name: str,
    *,
    status: str,
    normalized_row: dict[str, Any],
    field_sources: dict[str, str] | None = None,
    regex_candidates: dict[str, Any] | None = None,
    qwen_normalized_row: dict[str, Any] | None = None,
    raw_response: str | None = None,
    parsed_response: dict[str, Any] | None = None,
    error: str | None = None,
) -> Path:
    payload = {
        "source": source_name,
        "status": status,
        "field_sources": field_sources,
        "regex_candidates": regex_candidates,
        "qwen_normalized_row": qwen_normalized_row,
        "raw_response": raw_response,
        "parsed_response": parsed_response,
        "normalized_row": normalized_row,
        "error": error,
    }

    json_path = get_extraction_json_path(source_name)
    json_path.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")
    return json_path


def _call_ollama_via_sdk(messages: list[dict[str, str]]) -> str:
    if OllamaClient is None:
        raise ImportError("ollama package is not installed.")

    client = OllamaClient(host=OLLAMA_HOST)
    response = client.chat(
        model=OLLAMA_MODEL,
        messages=messages,
        format="json",
        options={"temperature": OLLAMA_TEMPERATURE},
    )

    if isinstance(response, dict):
        return response["message"]["content"]

    message = getattr(response, "message", None)
    content = getattr(message, "content", None)
    if content is not None:
        return content

    raise ValueError("Could not read the Ollama SDK response content.")


def _call_ollama_via_http(messages: list[dict[str, str]]) -> str:
    response = requests.post(
        f"{OLLAMA_HOST.rstrip('/')}/api/chat",
        json={
            "model": OLLAMA_MODEL,
            "messages": messages,
            "format": "json",
            "stream": False,
            "options": {"temperature": OLLAMA_TEMPERATURE},
        },
        timeout=OLLAMA_TIMEOUT_SECONDS,
    )
    response.raise_for_status()
    data = response.json()
    return data["message"]["content"]


def call_qwen(source_name: str, ocr_text: str, regex_row: dict[str, Any] | None = None) -> str:
    prompt = load_extraction_prompt()
    hint_block = _format_regex_hints(regex_row or {})

    user_content = f"Source filename: {source_name}\n\n"
    if hint_block:
        user_content += f"{hint_block}\n\n"
    user_content += "Extract the structured fields from the OCR text below.\n\n"
    user_content += ocr_text

    messages = [
        {"role": "system", "content": prompt},
        {"role": "user", "content": user_content},
    ]

    try:
        return _call_ollama_via_sdk(messages)
    except Exception:
        return _call_ollama_via_http(messages)


def extract_fields_from_text(source_name: str, ocr_text: str) -> dict[str, Any]:
    regex_row = extract_regex_candidates(source_name, ocr_text)

    if not ocr_text.strip():
        empty_row, field_sources = merge_extraction_results(source_name, regex_row)
        save_extraction_json(
            source_name,
            status="empty_ocr_text",
            normalized_row=empty_row,
            field_sources=field_sources,
            regex_candidates=regex_row,
        )
        return empty_row

    raw_response: str | None = None

    try:
        raw_response = call_qwen(source_name, ocr_text, regex_row)
        parsed_response = _parse_json_response(raw_response)
        qwen_row = _normalize_extracted_data(source_name, parsed_response)
        normalized_row, field_sources = merge_extraction_results(source_name, regex_row, qwen_row)
    except Exception as error:
        fallback_row, field_sources = merge_extraction_results(source_name, regex_row)
        save_extraction_json(
            source_name,
            status="regex_fallback",
            normalized_row=fallback_row,
            field_sources=field_sources,
            regex_candidates=regex_row,
            raw_response=raw_response,
            error=str(error),
        )
        return fallback_row

    save_extraction_json(
        source_name,
        status="success",
        normalized_row=normalized_row,
        field_sources=field_sources,
        regex_candidates=regex_row,
        qwen_normalized_row=qwen_row,
        raw_response=raw_response,
        parsed_response=parsed_response,
    )
    return normalized_row

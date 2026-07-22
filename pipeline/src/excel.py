from __future__ import annotations

from pathlib import Path
from typing import Any

import pandas as pd

from config import EXCEL_COLUMNS, OUTPUT_EXCEL_PATH


def initialize_excel_file(output_path: Path = OUTPUT_EXCEL_PATH) -> Path:
    output_path.parent.mkdir(parents=True, exist_ok=True)
    if not output_path.exists():
        empty_dataframe = pd.DataFrame(columns=EXCEL_COLUMNS)
        empty_dataframe.to_excel(output_path, index=False, engine="openpyxl")
    return output_path


def append_row_to_excel(row: dict[str, Any], output_path: Path = OUTPUT_EXCEL_PATH) -> Path:
    if output_path.exists():
        dataframe = pd.read_excel(output_path, engine="openpyxl")
    else:
        dataframe = pd.DataFrame(columns=EXCEL_COLUMNS)

    normalized_row = {column: row.get(column) for column in EXCEL_COLUMNS}
    row_dataframe = pd.DataFrame([normalized_row], columns=EXCEL_COLUMNS)
    dataframe = pd.concat([dataframe, row_dataframe], ignore_index=True)
    dataframe.to_excel(output_path, index=False, engine="openpyxl")
    return output_path

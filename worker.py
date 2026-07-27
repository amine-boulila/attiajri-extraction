from __future__ import annotations

import runpy
import sys
from pathlib import Path


ROOT_DIR = Path(__file__).resolve().parent
WORKER_APP_DIR = ROOT_DIR / "worker" / "app"
PIPELINE_SRC_DIR = ROOT_DIR / "pipeline" / "src"

for resolved_path in (str(WORKER_APP_DIR), str(PIPELINE_SRC_DIR)):
    if resolved_path in sys.path:
        sys.path.remove(resolved_path)

sys.path[:0] = [str(WORKER_APP_DIR), str(PIPELINE_SRC_DIR)]


if __name__ == "__main__":
    runpy.run_path(str(WORKER_APP_DIR / "worker.py"), run_name="__main__")
from __future__ import annotations

from enum import Enum


class DocumentStatus(str, Enum):
    pending = "pending"
    processing = "processing"
    done = "done"
    failed = "failed"

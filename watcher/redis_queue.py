from __future__ import annotations

import json

from .config import Settings

try:
    from redis import Redis
    from redis.exceptions import RedisError
except ImportError:  # pragma: no cover - surfaced when the watcher starts without dependencies installed.
    Redis = None

    class RedisError(Exception):
        pass


class RedisQueueProducer:
    def __init__(self, settings: Settings) -> None:
        if Redis is None:
            raise RuntimeError("redis package is not installed. Install watcher requirements before starting the watcher.")

        self._queue_name = settings.redis_queue_name
        self._client = Redis(
            host=settings.redis_host,
            port=settings.redis_port,
            decode_responses=True,
        )

    def connect(self) -> None:
        self._client.ping()

    def enqueue_document(self, document_id: int) -> None:
        payload = json.dumps({"document_id": document_id}, separators=(",", ":"))
        self._client.rpush(self._queue_name, payload)

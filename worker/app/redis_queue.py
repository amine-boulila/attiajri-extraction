from __future__ import annotations

from threading import Event

from worker_config import Settings

try:
    from redis import Redis
    from redis.exceptions import RedisError
except ImportError:  # pragma: no cover - surfaced when the worker starts without dependencies installed.
    Redis = None

    class RedisError(Exception):
        pass


class RedisQueueConsumer:
    def __init__(self, settings: Settings) -> None:
        if Redis is None:
            raise RuntimeError("redis package is not installed. Install worker requirements before starting the worker.")

        self.settings = settings
        self.client = Redis(
            host=settings.redis_host,
            port=settings.redis_port,
            decode_responses=True,
        )

    def connect(self) -> None:
        self.client.ping()

    def wait_for_job(self, stop_event: Event) -> str | None:
        while not stop_event.is_set():
            result = self.client.blpop(self.settings.redis_queue_name, timeout=1)

            if result is None:
                continue

            _, payload = result
            return payload

        return None
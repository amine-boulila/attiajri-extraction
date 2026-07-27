from __future__ import annotations

import logging

from .config import load_settings
from .database import create_database_engine, create_session_factory, initialize_database
from .redis_queue import RedisQueueProducer
from .watcher import WatcherService


def configure_logging(level_name: str) -> None:
    logging.basicConfig(
        level=getattr(logging, level_name, logging.INFO),
        format="%(asctime)s %(levelname)s %(name)s - %(message)s",
    )


def main() -> None:
    settings = load_settings()
    configure_logging(settings.log_level)

    logger = logging.getLogger("watcher")
    logger.info("Starting watcher service")

    engine = create_database_engine(settings.database_url)
    initialize_database(engine)
    session_factory = create_session_factory(engine)

    queue_producer = RedisQueueProducer(settings)
    queue_producer.connect()
    logger.info("Connected to Redis queue %s", settings.redis_queue_name)

    service = WatcherService(settings=settings, session_factory=session_factory, queue_producer=queue_producer)
    service.start()
    service.run_forever()


if __name__ == "__main__":
    main()

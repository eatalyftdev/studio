"""
Celery worker — async voice processing jobs.
Tasks: transcribe_audio, synthesize_speech
"""

import logging
import os

from celery import Celery

logger = logging.getLogger(__name__)

REDIS_URL: str = os.getenv("REDIS_URL", "redis://localhost:6379")

celery_app = Celery(
    "jarvis_voice",
    broker=REDIS_URL,
    backend=REDIS_URL,
)

celery_app.conf.update(
    task_serializer="json",
    result_serializer="json",
    accept_content=["json"],
    timezone="Africa/Douala",
    enable_utc=True,
    task_track_started=True,
    worker_prefetch_multiplier=1,
)


@celery_app.task(bind=True, max_retries=2, default_retry_delay=5)
def transcribe_audio(self, audio_b64: str, language: str | None = None) -> str:
    """Celery task: transcribe base64-encoded audio bytes using Whisper.

    Args:
        audio_b64: Base64-encoded audio bytes.
        language:  Optional BCP-47 language hint.

    Returns:
        Transcribed text string, or empty string on failure.
    """
    import asyncio
    import base64

    from bridge.voice import transcribe

    try:
        audio_bytes = base64.b64decode(audio_b64)
        return asyncio.get_event_loop().run_until_complete(
            transcribe(audio_bytes, language=language)
        )
    except Exception as exc:
        logger.error("transcribe_audio task error: %s", exc)
        try:
            raise self.retry(exc=exc)
        except self.MaxRetriesExceededError:
            return ""


@celery_app.task(bind=True, max_retries=2, default_retry_delay=5)
def synthesize_speech(self, text: str) -> str | None:
    """Celery task: synthesize speech from text using Kokoro TTS.

    Args:
        text: Text to convert to speech (must be ≤ 600 chars).

    Returns:
        Base64-encoded OGG audio bytes, or None if synthesis failed.
    """
    import asyncio
    import base64

    from bridge.voice import synthesize

    try:
        audio_bytes = asyncio.get_event_loop().run_until_complete(synthesize(text))
        if audio_bytes:
            return base64.b64encode(audio_bytes).decode()
        return None
    except Exception as exc:
        logger.error("synthesize_speech task error: %s", exc)
        try:
            raise self.retry(exc=exc)
        except self.MaxRetriesExceededError:
            return None

"""
Voice pipeline — Whisper STT (transcription) + Kokoro TTS (synthesis).
Both operations run in a thread-pool executor so they don't block the event loop.
Gracefully degrades to empty string / None when optional libraries are missing.
"""

import asyncio
import logging
import os
import tempfile
from pathlib import Path

logger = logging.getLogger(__name__)

WHISPER_MODEL_NAME: str = os.getenv("WHISPER_MODEL", "base")
ENABLE_VOICE_REPLY: bool = os.getenv("ENABLE_VOICE_REPLY", "true").lower() == "true"


async def transcribe(audio_bytes: bytes, language: str | None = None) -> str:
    """Convert raw audio bytes (OGG/MP4) to text using OpenAI Whisper.

    Args:
        audio_bytes: Raw bytes of the audio message downloaded from Meta.
        language:    BCP-47 language hint (e.g. "fr", "en"). None = auto-detect.

    Returns:
        Transcribed text, or an empty string on failure.
    """
    try:
        import whisper  # type: ignore
    except ImportError:
        logger.warning("openai-whisper not installed — skipping transcription")
        return ""

    loop = asyncio.get_event_loop()

    def _run() -> str:
        with tempfile.NamedTemporaryFile(suffix=".ogg", delete=False) as tmp:
            tmp.write(audio_bytes)
            tmp_path = tmp.name

        try:
            model = whisper.load_model(WHISPER_MODEL_NAME)
            kwargs: dict = {}
            if language:
                kwargs["language"] = language
            result = model.transcribe(tmp_path, **kwargs)
            return result["text"].strip()
        finally:
            Path(tmp_path).unlink(missing_ok=True)

    try:
        return await loop.run_in_executor(None, _run)
    except Exception as exc:
        logger.error("Whisper transcription error: %s", exc)
        return ""


async def synthesize(text: str) -> bytes | None:
    """Convert a text response to OGG audio bytes using Kokoro TTS.

    Args:
        text: The text to speak. Returns None if text is too long (> 600 chars).

    Returns:
        Raw OGG audio bytes, or None if synthesis is unavailable/failed.
    """
    if not ENABLE_VOICE_REPLY:
        return None

    if len(text) > 600:
        return None

    loop = asyncio.get_event_loop()

    def _run() -> bytes | None:
        try:
            from kokoro import generate  # type: ignore
            import soundfile as sf  # type: ignore
        except ImportError:
            logger.warning("kokoro / soundfile not installed — voice reply disabled")
            return None

        tmp_path: str | None = None
        try:
            audio, sr = generate(text, voice="af_heart")
            with tempfile.NamedTemporaryFile(suffix=".ogg", delete=False) as tmp:
                tmp_path = tmp.name
            sf.write(tmp_path, audio, sr, format="OGG", subtype="VORBIS")
            return Path(tmp_path).read_bytes()
        except Exception as exc:
            logger.error("Kokoro TTS error: %s", exc)
            return None
        finally:
            if tmp_path:
                Path(tmp_path).unlink(missing_ok=True)

    return await loop.run_in_executor(None, _run)

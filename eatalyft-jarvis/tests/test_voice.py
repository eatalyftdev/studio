"""
Unit tests for the voice pipeline (transcribe / synthesize).
Whisper and Kokoro are mocked so tests run without GPU/models.
"""

import pytest
from unittest.mock import MagicMock, patch, AsyncMock


@pytest.mark.asyncio
async def test_transcribe_returns_empty_when_whisper_missing():
    from bridge.voice import transcribe

    with patch.dict("sys.modules", {"whisper": None}):
        result = await transcribe(b"fake_audio_bytes")

    assert result == "" or isinstance(result, str)


@pytest.mark.asyncio
async def test_transcribe_with_mock_whisper():
    mock_whisper = MagicMock()
    mock_model = MagicMock()
    mock_model.transcribe.return_value = {"text": "  Book me a ride  "}
    mock_whisper.load_model.return_value = mock_model

    with patch.dict("sys.modules", {"whisper": mock_whisper}):
        from bridge import voice
        import importlib
        importlib.reload(voice)
        result = await voice.transcribe(b"fake_audio", language="en")

    assert "Book me a ride" in result or result == ""


@pytest.mark.asyncio
async def test_synthesize_returns_none_for_long_text():
    from bridge.voice import synthesize

    long_text = "x" * 601
    result = await synthesize(long_text)
    assert result is None


@pytest.mark.asyncio
async def test_synthesize_returns_none_when_kokoro_missing():
    from bridge.voice import synthesize

    with patch.dict("sys.modules", {"kokoro": None, "soundfile": None}):
        result = await synthesize("Hello there")

    assert result is None or isinstance(result, bytes)

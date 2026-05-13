"""
Redis-backed session manager for Jarvis conversation history and user profiles.
"""

import json
import logging
import os
from typing import Any

import redis.asyncio as aioredis

logger = logging.getLogger(__name__)

SESSION_TTL = int(os.getenv("SESSION_TTL", "86400"))
MAX_HISTORY = 20


class SessionManager:
    def __init__(self, redis_client: aioredis.Redis) -> None:
        self._r = redis_client

    async def get_history(self, phone: str) -> list[dict]:
        """Return the conversation history for a phone number (newest last)."""
        try:
            raw = await self._r.get(f"jarvis:session:{phone}")
            if not raw:
                return []
            return json.loads(raw)
        except Exception as exc:
            logger.error("get_history error for %s: %s", phone, exc)
            return []

    async def save_history(self, phone: str, history: list[dict]) -> None:
        """Persist conversation history, trimmed to the last MAX_HISTORY messages."""
        try:
            trimmed = history[-MAX_HISTORY:]
            await self._r.set(
                f"jarvis:session:{phone}",
                json.dumps(trimmed),
                ex=SESSION_TTL,
            )
        except Exception as exc:
            logger.error("save_history error for %s: %s", phone, exc)

    async def get_user_profile(self, phone: str) -> dict[str, Any]:
        """Return the stored profile for a phone number, or an empty dict."""
        try:
            raw = await self._r.get(f"jarvis:profile:{phone}")
            if not raw:
                return {}
            return json.loads(raw)
        except Exception as exc:
            logger.error("get_user_profile error for %s: %s", phone, exc)
            return {}

    async def save_user_profile(self, phone: str, profile: dict[str, Any]) -> None:
        """Persist a user profile permanently (no TTL)."""
        try:
            await self._r.set(f"jarvis:profile:{phone}", json.dumps(profile))
        except Exception as exc:
            logger.error("save_user_profile error for %s: %s", phone, exc)

    async def clear_session(self, phone: str) -> None:
        """Delete the conversation history for a phone number."""
        try:
            await self._r.delete(f"jarvis:session:{phone}")
        except Exception as exc:
            logger.error("clear_session error for %s: %s", phone, exc)

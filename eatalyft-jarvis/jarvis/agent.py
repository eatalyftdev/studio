"""
EATALYFT Jarvis AI agent.
Primary LLM: Ollama (local).  Fallback: Anthropic Claude API.
"""

import logging
import os
from typing import Any

import httpx

logger = logging.getLogger(__name__)

JARVIS_ENGINE: str = os.getenv("JARVIS_ENGINE", "ollama")
JARVIS_MODEL: str = os.getenv("JARVIS_MODEL", "qwen3:8b")
OLLAMA_BASE_URL: str = os.getenv("OLLAMA_BASE_URL", "http://localhost:11434")
ANTHROPIC_API_KEY: str = os.getenv("ANTHROPIC_API_KEY", "")
ANTHROPIC_MODEL: str = os.getenv("ANTHROPIC_MODEL", "claude-3-5-haiku-20241022")

SYSTEM_PROMPTS: dict[str, str] = {
    "user": (
        "You are Jarvis, the EATALYFT AI assistant. Help users book rides (LyftGo), "
        "order food (Eatz), send and track parcels, and manage their EataPay wallet. "
        "You are on WhatsApp — be brief and friendly. Use simple language. "
        "Respond in the same language the user writes in (French, English, or Pidgin). "
        "Always confirm before taking any irreversible action like booking or payment. "
        "Never make up order IDs, prices, or ETAs — only report what the API returns."
    ),
    "driver": (
        "You are Jarvis, the EATALYFT driver assistant. "
        "Help drivers accept jobs, get navigation, log updates, and check earnings. "
        "Be very short — drivers are on the move. Use bullet points when possible."
    ),
    "admin": (
        "You are Jarvis, the personal AI for the EATALYFT founder and admin team. "
        "Provide system health, business metrics, anomaly alerts, and decision support. "
        "Be direct, precise, and data-driven. You have full access to platform analytics."
    ),
}


class JarvisAgent:
    def __init__(self) -> None:
        logger.info(
            "JarvisAgent initialized: engine=%s model=%s", JARVIS_ENGINE, JARVIS_MODEL
        )

    async def respond(
        self,
        user_input: str,
        role: str,
        phone: str,
        history: list[dict[str, str]],
        user_id: str | None = None,
    ) -> str:
        """Generate a response to the user's message.

        Tries Ollama first; falls back to Anthropic Claude if Ollama is
        unavailable or returns an error.

        Args:
            user_input: The user's latest message text.
            role:       One of "user", "driver", or "admin".
            phone:      The sender's phone (for logging / future tool auth).
            history:    Prior conversation messages (role/content dicts).
            user_id:    Optional Firebase UID for API calls.

        Returns:
            The agent's reply text.
        """
        system_prompt = SYSTEM_PROMPTS.get(role, SYSTEM_PROMPTS["user"])
        messages = self._build_messages(system_prompt, history, user_input)

        if JARVIS_ENGINE == "ollama" or not ANTHROPIC_API_KEY:
            reply = await self._call_ollama(messages)
            if reply:
                return reply
            logger.warning("Ollama unavailable, falling back to Anthropic")

        if ANTHROPIC_API_KEY:
            return await self._call_anthropic(system_prompt, history, user_input)

        return (
            "I'm currently offline. Please try again shortly or contact support."
        )

    def _build_messages(
        self,
        system: str,
        history: list[dict[str, str]],
        user_input: str,
    ) -> list[dict[str, str]]:
        msgs: list[dict[str, str]] = [{"role": "system", "content": system}]
        msgs.extend(history[-10:])
        msgs.append({"role": "user", "content": user_input})
        return msgs

    async def _call_ollama(self, messages: list[dict[str, Any]]) -> str:
        """Call the local Ollama chat endpoint."""
        try:
            async with httpx.AsyncClient(timeout=60) as client:
                resp = await client.post(
                    f"{OLLAMA_BASE_URL}/api/chat",
                    json={"model": JARVIS_MODEL, "messages": messages, "stream": False},
                )
                resp.raise_for_status()
                data = resp.json()
                return data.get("message", {}).get("content", "").strip()
        except Exception as exc:
            logger.error("Ollama call failed: %s", exc)
            return ""

    async def _call_anthropic(
        self,
        system: str,
        history: list[dict[str, str]],
        user_input: str,
    ) -> str:
        """Call Anthropic Claude as the fallback LLM."""
        messages = list(history[-10:]) + [{"role": "user", "content": user_input}]
        try:
            async with httpx.AsyncClient(timeout=60) as client:
                resp = await client.post(
                    "https://api.anthropic.com/v1/messages",
                    headers={
                        "x-api-key": ANTHROPIC_API_KEY,
                        "anthropic-version": "2023-06-01",
                        "content-type": "application/json",
                    },
                    json={
                        "model": ANTHROPIC_MODEL,
                        "max_tokens": 1024,
                        "system": system,
                        "messages": messages,
                    },
                )
                resp.raise_for_status()
                data = resp.json()
                return data["content"][0]["text"].strip()
        except Exception as exc:
            logger.error("Anthropic call failed: %s", exc)
            return "I'm having trouble right now. Please try again in a moment."

"""Environment loading and fail-fast validation for the JARVIS bridge.

Previously each module called ``os.getenv(...)`` with its own default, and
``bridge/meta_api.py`` read two variables with ``os.environ[...]``. A missing
value therefore surfaced as a bare ``KeyError: 'WHATSAPP_TOKEN'`` from deep
inside the lifespan handler, with no indication of what to set or where.

This module centralises loading and validation so the process fails once, up
front, with a list of exactly what is missing.

``.env`` is resolved relative to THIS FILE, not the process cwd. The service
must start identically whether it is launched by uvicorn from the repo root,
from inside ``eatalyft-jarvis/``, or by a container entrypoint.
"""

from __future__ import annotations

import os
import sys
from pathlib import Path

from dotenv import load_dotenv

SERVICE_ROOT = Path(__file__).resolve().parent.parent

#: Variables with no safe default. Missing -> refuse to start.
REQUIRED_VARS: dict[str, str] = {
    "WHATSAPP_TOKEN": "Meta WhatsApp Cloud API permanent system user token",
    "PHONE_NUMBER_ID": "Meta phone number id the messages are sent from",
    "META_APP_SECRET": "Meta App Secret - used to verify X-Hub-Signature-256",
    "WEBHOOK_VERIFY_TOKEN": "random string you choose for the Meta handshake",
    "JARVIS_SERVICE_KEY": "shared secret presented to the Next.js /api/v1 routes",
    "EATALYFT_API_URL": "base URL of the monolith, e.g. https://eatalyft.cm",
    "REDIS_URL": "Redis connection string for session/history storage",
}

#: Variables that only need to exist for optional features.
OPTIONAL_VARS: tuple[str, ...] = (
    "ADMIN_PHONE",
    "ANTHROPIC_API_KEY",
    "ANTHROPIC_MODEL",
    "JARVIS_ENGINE",
    "JARVIS_MODEL",
    "OLLAMA_BASE_URL",
    "EMBEDDING_MODEL",
    "MEMORY_DIR",
    "MEMORY_TOP_K",
    "SESSION_TTL",
    "WHISPER_MODEL",
    "ENABLE_VOICE_REPLY",
    "GOOGLE_APPLICATION_CREDENTIALS",
)


def load_env() -> None:
    """Load ``.env`` / ``.env.local`` from the service root, if present.

    ``.env.local`` wins so a developer override does not require editing the
    shared template. Neither file is ever written or committed.
    """
    load_dotenv(SERVICE_ROOT / ".env")
    load_dotenv(SERVICE_ROOT / ".env.local", override=True)


def missing_required() -> list[str]:
    """Return ``NAME (purpose)`` strings for every required variable that is unset."""
    return [
        f"{name} ({purpose})"
        for name, purpose in REQUIRED_VARS.items()
        if not (os.getenv(name) or "").strip()
    ]


def assert_ready() -> None:
    """Exit the process with an actionable message if config is incomplete."""
    missing = missing_required()
    if not missing:
        return

    lines = [
        "",
        "JARVIS cannot start: required environment variable(s) missing.",
        "",
    ]
    lines += [f"  - {item}" for item in missing]
    lines += [
        "",
        "Set them in eatalyft-jarvis/.env (see .env.example for the full list).",
        f"Expected location: {SERVICE_ROOT / '.env'}",
        "",
    ]
    print("\n".join(lines), file=sys.stderr)
    sys.exit(1)
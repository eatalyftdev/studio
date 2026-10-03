"""Pytest bootstrap for the JARVIS bridge.

`bridge/meta_api.py` reads WHATSAPP_TOKEN and PHONE_NUMBER_ID with
`os.environ[...]`, which raises KeyError at import time when they are unset.
Every other module in this package uses `os.getenv(..., default)`, so the app
otherwise boots fine without secrets.

We set throwaway placeholders here rather than loosening meta_api.py, so
production keeps its fail-fast behaviour: the bridge refuses to start if it
has no Meta credentials, but the webhook contract can still be tested.

These values are deliberately fake. `TestClient` never reaches Meta's API
during these tests; every outbound call is either not exercised or patched.
"""

import os

_PLACEHOLDERS = {
    "WHATSAPP_TOKEN": "test-token-not-real",
    "PHONE_NUMBER_ID": "000000000000000",
    # Keep the lifespan handler from trying to dial a real Redis.
    "REDIS_URL": "redis://localhost:6379",
    # bridge.config.assert_ready() refuses to start without these. The webhook
    # handshake and the X-Hub-Signature-256 check both read them.
    "WEBHOOK_VERIFY_TOKEN": "test-verify-token-not-real",
    "META_APP_SECRET": "test-app-secret-not-real",
    "JARVIS_SERVICE_KEY": "test-service-key-not-real",
    "EATALYFT_API_URL": "http://localhost:5000",
}

for _key, _value in _PLACEHOLDERS.items():
    os.environ.setdefault(_key, _value)

# Must not accidentally shell out to a live LLM during tests.
os.environ.setdefault("JARVIS_ENGINE", "ollama")
os.environ.setdefault("ENABLE_VOICE_REPLY", "false")
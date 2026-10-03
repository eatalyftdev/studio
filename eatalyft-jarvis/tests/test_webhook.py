"""Integration tests for the Meta webhook endpoints.

Signature handling: Meta HMAC-signs the RAW request body with the App Secret
and sends the digest in ``X-Hub-Signature-256``. ``sign()`` reproduces that
exactly so the tests exercise the real verification path rather than bypassing
it.

These tests previously POSTed unsigned payloads and relied on a hardcoded
default verify token - i.e. they encoded the insecure behaviour they should
have been guarding.
"""

import hashlib
import hmac
import json
import os

import pytest
from fastapi.testclient import TestClient

from bridge.main import app


@pytest.fixture
def client():
    with TestClient(app) as c:
        yield c


def sign(payload: dict) -> tuple[bytes, str]:
    """Return (raw_body, signature_header) exactly as Meta would send them."""
    raw = json.dumps(payload).encode("utf-8")
    secret = os.environ["META_APP_SECRET"].encode("utf-8")
    return raw, "sha256=" + hmac.new(secret, raw, hashlib.sha256).hexdigest()


def post_signed(client, payload, signature=None, raw=None):
    """POST with a valid signature unless one is explicitly overridden.

    Pass ``signature=...`` to send a wrong digest. Omit it for a valid one.
    """
    body, sig = sign(payload)
    headers = {"Content-Type": "application/json"}
    headers["X-Hub-Signature-256"] = sig if signature is None else signature
    return client.post("/webhook", content=raw if raw is not None else body, headers=headers)


TEXT_PAYLOAD = {
    "object": "whatsapp_business_account",
    "entry": [
        {
            "id": "WABA_123",
            "changes": [
                {
                    "value": {
                        "messaging_product": "whatsapp",
                        "metadata": {"phone_number_id": "PHONE_123"},
                        "contacts": [{"profile": {"name": "Test User"}, "wa_id": "237600000000"}],
                        "messages": [
                            {
                                "id": "wamid.test123",
                                "from": "237600000000",
                                "timestamp": "1700000000",
                                "type": "text",
                                "text": {"body": "Hello Jarvis"},
                            }
                        ],
                    }
                }
            ],
        }
    ],
}

STATUS_PAYLOAD = {
    "object": "whatsapp_business_account",
    "entry": [{"id": "WABA_123", "changes": [{"value": {"metadata": {}}}]}],
}


def test_webhook_verify_success(client):
    resp = client.get(
        "/webhook",
        params={
            "hub.mode": "subscribe",
            "hub.verify_token": os.environ["WEBHOOK_VERIFY_TOKEN"],
            "hub.challenge": "abc123",
        },
    )
    assert resp.status_code == 200
    assert resp.text == "abc123"


def test_webhook_verify_wrong_token(client):
    resp = client.get(
        "/webhook",
        params={
            "hub.mode": "subscribe",
            "hub.verify_token": "wrong-token",
            "hub.challenge": "abc123",
        },
    )
    assert resp.status_code == 403


def test_webhook_verify_has_no_hardcoded_default(client):
    """The old default `eatalyft-jarvis-verify` must not be accepted."""
    resp = client.get(
        "/webhook",
        params={
            "hub.mode": "subscribe",
            "hub.verify_token": "eatalyft-jarvis-verify",
            "hub.challenge": "abc123",
        },
    )
    assert resp.status_code == 403


def test_webhook_post_text_message(client):
    resp = post_signed(client, TEXT_PAYLOAD)
    assert resp.status_code == 200
    assert resp.json() == {"status": "ok"}


def test_webhook_post_no_messages_returns_ok(client):
    assert post_signed(client, STATUS_PAYLOAD).status_code == 200


def test_webhook_rejects_unsigned_post(client):
    """REGRESSION: an anonymous POST must never reach the message pipeline."""
    resp = client.post("/webhook", json=TEXT_PAYLOAD)
    assert resp.status_code == 401


def test_webhook_rejects_bad_signature(client):
    resp = post_signed(client, STATUS_PAYLOAD, signature="sha256=" + "0" * 64)
    assert resp.status_code == 401


def test_webhook_rejects_tampered_body(client):
    """A valid signature computed over a different body must fail."""
    _raw, sig = sign(STATUS_PAYLOAD)
    resp = post_signed(client, STATUS_PAYLOAD, signature=sig, raw=b'{"hacked":true}')
    assert resp.status_code == 401


def test_verify_meta_signature_helper():
    from bridge.webhook import verify_meta_signature

    secret = "s3cret"
    raw = b'{"a":1}'
    good = "sha256=" + hmac.new(secret.encode(), raw, hashlib.sha256).hexdigest()
    assert verify_meta_signature(raw, good, secret) is True
    assert verify_meta_signature(b'{"a":2}', good, secret) is False
    assert verify_meta_signature(raw, None, secret) is False
    assert verify_meta_signature(raw, good, "") is False
    assert verify_meta_signature(raw, "sha1=deadbeef", secret) is False


def test_health_endpoint(client):
    resp = client.get("/health")
    assert resp.status_code in (200, 207)
    data = resp.json()
    assert "status" in data
    assert "services" in data


def test_health_response_has_no_secrets(client):
    """The health route is public; it must not leak config values."""
    body = client.get("/health").text
    for name in ("WHATSAPP_TOKEN", "META_APP_SECRET", "JARVIS_SERVICE_KEY"):
        assert name not in body
    for value in (
        os.environ["WHATSAPP_TOKEN"],
        os.environ["META_APP_SECRET"],
        os.environ["JARVIS_SERVICE_KEY"],
    ):
        assert value not in body
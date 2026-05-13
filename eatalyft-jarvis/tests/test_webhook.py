"""
Integration tests for the Meta webhook endpoints.
Uses httpx.AsyncClient against a live TestClient.
"""

import pytest
from fastapi.testclient import TestClient
from unittest.mock import AsyncMock, MagicMock, patch

from bridge.main import app


@pytest.fixture
def client():
    with TestClient(app) as c:
        yield c


def test_webhook_verify_success(client):
    resp = client.get(
        "/webhook",
        params={
            "hub.mode": "subscribe",
            "hub.verify_token": "eatalyft-jarvis-verify",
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


def test_webhook_post_text_message(client):
    payload = {
        "object": "whatsapp_business_account",
        "entry": [
            {
                "id": "WABA_123",
                "changes": [
                    {
                        "value": {
                            "messaging_product": "whatsapp",
                            "metadata": {"phone_number_id": "PHONE_123"},
                            "contacts": [
                                {"profile": {"name": "Test User"}, "wa_id": "237600000000"}
                            ],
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
    resp = client.post("/webhook", json=payload)
    assert resp.status_code == 200
    assert resp.json() == {"status": "ok"}


def test_webhook_post_no_messages_returns_ok(client):
    payload = {
        "object": "whatsapp_business_account",
        "entry": [{"id": "WABA_123", "changes": [{"value": {"metadata": {}}}]}],
    }
    resp = client.post("/webhook", json=payload)
    assert resp.status_code == 200


def test_health_endpoint(client):
    resp = client.get("/health")
    assert resp.status_code in (200, 207)
    data = resp.json()
    assert "status" in data
    assert "services" in data

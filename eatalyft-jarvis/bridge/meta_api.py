"""
Meta WhatsApp Cloud API client — Graph API v19.0.
All network calls are async via httpx.
"""

import os
import logging
from pathlib import Path

import httpx

logger = logging.getLogger(__name__)

GRAPH_BASE = "https://graph.facebook.com/v19.0"


class MetaCloudAPI:
    def __init__(self) -> None:
        self.token: str = os.environ["WHATSAPP_TOKEN"]
        self.phone_number_id: str = os.environ["PHONE_NUMBER_ID"]
        self._headers = {
            "Authorization": f"Bearer {self.token}",
            "Content-Type": "application/json",
        }
        self._messages_url = f"{GRAPH_BASE}/{self.phone_number_id}/messages"

    async def send_text(self, to: str, text: str) -> dict:
        """Send a plain-text WhatsApp message."""
        payload = {
            "messaging_product": "whatsapp",
            "recipient_type": "individual",
            "to": to,
            "type": "text",
            "text": {"preview_url": False, "body": text},
        }
        return await self._post(self._messages_url, payload)

    async def send_buttons(self, to: str, body: str, buttons: list[dict]) -> dict:
        """Send an interactive button message (max 3 buttons, titles ≤ 20 chars)."""
        payload = {
            "messaging_product": "whatsapp",
            "to": to,
            "type": "interactive",
            "interactive": {
                "type": "button",
                "body": {"text": body},
                "action": {
                    "buttons": [
                        {"type": "reply", "reply": {"id": btn["id"], "title": btn["title"][:20]}}
                        for btn in buttons[:3]
                    ]
                },
            },
        }
        return await self._post(self._messages_url, payload)

    async def send_audio(self, to: str, audio_path: str) -> dict:
        """Upload an audio file to Meta then send it as a voice message."""
        media_id = await self._upload_media(audio_path)
        payload = {
            "messaging_product": "whatsapp",
            "to": to,
            "type": "audio",
            "audio": {"id": media_id},
        }
        return await self._post(self._messages_url, payload)

    async def download_media(self, media_id: str) -> bytes:
        """Download raw bytes for a media object by its ID."""
        async with httpx.AsyncClient(timeout=30) as client:
            meta_resp = await client.get(
                f"{GRAPH_BASE}/{media_id}",
                headers={"Authorization": f"Bearer {self.token}"},
            )
            meta_resp.raise_for_status()
            media_url = meta_resp.json()["url"]

            dl_resp = await client.get(
                media_url,
                headers={"Authorization": f"Bearer {self.token}"},
            )
            dl_resp.raise_for_status()
            return dl_resp.content

    async def mark_read(self, message_id: str) -> dict:
        """Mark an incoming message as read."""
        payload = {
            "messaging_product": "whatsapp",
            "status": "read",
            "message_id": message_id,
        }
        return await self._post(self._messages_url, payload)

    async def send_template(
        self,
        to: str,
        template_name: str,
        language: str = "en_US",
        components: list | None = None,
    ) -> dict:
        """Send a pre-approved WhatsApp message template."""
        payload = {
            "messaging_product": "whatsapp",
            "to": to,
            "type": "template",
            "template": {
                "name": template_name,
                "language": {"code": language},
                "components": components or [],
            },
        }
        return await self._post(self._messages_url, payload)

    async def _upload_media(self, audio_path: str) -> str:
        """Upload a local file to the Meta media endpoint and return its media ID."""
        upload_url = f"{GRAPH_BASE}/{self.phone_number_id}/media"
        path = Path(audio_path)
        async with httpx.AsyncClient(timeout=30) as client:
            with open(path, "rb") as f:
                resp = await client.post(
                    upload_url,
                    headers={"Authorization": f"Bearer {self.token}"},
                    data={"messaging_product": "whatsapp"},
                    files={"file": (path.name, f, "audio/ogg")},
                )
            resp.raise_for_status()
            return resp.json()["id"]

    async def _post(self, url: str, payload: dict) -> dict:
        try:
            async with httpx.AsyncClient(timeout=15) as client:
                resp = await client.post(url, headers=self._headers, json=payload)
                resp.raise_for_status()
                return resp.json()
        except httpx.HTTPStatusError as exc:
            logger.error("Meta API HTTP error: %s — %s", exc.response.status_code, exc.response.text)
            return {"error": str(exc)}
        except Exception as exc:
            logger.error("Meta API error: %s", exc)
            return {"error": str(exc)}

"""
Meta WhatsApp Cloud API webhook handler.
GET  /webhook — Meta verification handshake
POST /webhook — Incoming message processor
"""

import hashlib
import hmac
import logging
import os
from typing import Any

from fastapi import APIRouter, BackgroundTasks, HTTPException, Request
from fastapi.responses import PlainTextResponse

from bridge.formatter import build_welcome_buttons, button_id_to_text, format_response
from bridge.role_detector import detect_role
from bridge import voice

logger = logging.getLogger(__name__)

# NOTE: no default. A hardcoded fallback token meant anyone who guessed (or read
# the source) could complete the Meta handshake against a deployment whose
# operator had not set one. Required-vars validation in bridge.config now
# refuses to start without it.
WEBHOOK_VERIFY_TOKEN: str = os.environ.get("WEBHOOK_VERIFY_TOKEN", "")

# Meta signs the RAW request body with the App Secret and sends the digest in
# X-Hub-Signature-256. This is distinct from the access token.
META_APP_SECRET: str = os.environ.get("META_APP_SECRET", "")

SIGNATURE_HEADER = "x-hub-signature-256"

webhook_router = APIRouter()


def verify_meta_signature(raw_body: bytes, header: str | None, app_secret: str) -> bool:
    """Validate Meta's ``X-Hub-Signature-256`` HMAC over the raw body.

    Returns False when the header is absent, malformed, or does not match.
    Comparison is constant-time so the endpoint is not a timing oracle.
    """
    if not header or not app_secret:
        return False
    if not header.startswith("sha256="):
        return False

    expected = "sha256=" + hmac.new(
        app_secret.encode("utf-8"), raw_body, hashlib.sha256
    ).hexdigest()
    return hmac.compare_digest(expected, header)


@webhook_router.get("", response_class=PlainTextResponse)
async def verify_webhook(request: Request) -> str:
    """Meta webhook verification handshake."""
    params = request.query_params
    mode = params.get("hub.mode")
    token = params.get("hub.verify_token")
    challenge = params.get("hub.challenge")

    if mode == "subscribe" and token == WEBHOOK_VERIFY_TOKEN:
        logger.info("Webhook verified successfully")
        return challenge or ""

    logger.warning("Webhook verification failed: mode=%s token=%s", mode, token)
    raise HTTPException(status_code=403, detail="Forbidden")


@webhook_router.post("")
async def receive_message(request: Request, background_tasks: BackgroundTasks) -> dict:
    """Receive and immediately acknowledge an incoming WhatsApp message.

    The body is authenticated BEFORE it is parsed or handed to any background
    work. Without this check anyone who learned the public webhook URL could
    drive the whole pipeline - mark-read against Meta, invoke the LLM, and send
    WhatsApp replies to arbitrary phone numbers.
    """
    raw_body = await request.body()

    signature = request.headers.get(SIGNATURE_HEADER)
    if not verify_meta_signature(raw_body, signature, META_APP_SECRET):
        logger.warning(
            "Rejected unsigned/invalid webhook POST (signature present: %s)",
            bool(signature),
        )
        raise HTTPException(status_code=401, detail="Invalid signature")

    try:
        body: dict[str, Any] = await request.json()
    except Exception:
        return {"status": "ok"}

    try:
        value = body["entry"][0]["changes"][0]["value"]
        messages = value.get("messages")
        if not messages:
            return {"status": "ok"}

        msg = messages[0]
        phone_number_id = value["metadata"]["phone_number_id"]
        contacts = value.get("contacts", [{}])
        sender_name = contacts[0].get("profile", {}).get("name", "")
        sender_phone: str = msg["from"]
        message_id: str = msg["id"]
        msg_type: str = msg.get("type", "text")

        background_tasks.add_task(
            process_message,
            request=request,
            msg=msg,
            msg_type=msg_type,
            sender_phone=sender_phone,
            sender_name=sender_name,
            message_id=message_id,
            phone_number_id=phone_number_id,
        )
    except (KeyError, IndexError):
        pass

    return {"status": "ok"}


async def process_message(
    *,
    request: Request,
    msg: dict,
    msg_type: str,
    sender_phone: str,
    sender_name: str,
    message_id: str,
    phone_number_id: str,
) -> None:
    """Full async pipeline: mark-read → detect role → AI response → reply."""
    meta = request.app.state.meta
    session = request.app.state.session
    jarvis_agent = request.app.state.jarvis

    try:
        await meta.mark_read(message_id)
    except Exception as exc:
        logger.warning("mark_read failed: %s", exc)

    role = await detect_role(sender_phone, session)

    is_voice = False
    text: str = ""

    if msg_type == "text":
        text = msg.get("text", {}).get("body", "").strip()

    elif msg_type == "audio":
        audio_id = msg.get("audio", {}).get("id", "")
        if audio_id:
            try:
                audio_bytes = await meta.download_media(audio_id)
                text = await voice.transcribe(audio_bytes)
                is_voice = True
            except Exception as exc:
                logger.error("Audio download/transcribe error: %s", exc)

        if not text:
            await meta.send_text(sender_phone, "Sorry, I couldn't understand that voice note.")
            return

    elif msg_type == "interactive":
        button_id = msg.get("interactive", {}).get("button_reply", {}).get("id", "")
        text = button_id_to_text(button_id)

    if not text:
        return

    history = await session.get_history(sender_phone)
    is_new_user = len(history) == 0

    profile = await session.get_user_profile(sender_phone)
    if sender_name and not profile.get("name"):
        profile["name"] = sender_name
        profile["role"] = role
        await session.save_user_profile(sender_phone, profile)

    try:
        reply_text = await jarvis_agent.respond(
            user_input=text,
            role=role,
            phone=sender_phone,
            history=history,
            user_id=profile.get("user_id"),
        )
    except Exception as exc:
        logger.error("Jarvis respond error: %s", exc)
        reply_text = "I'm having trouble right now. Please try again in a moment."

    history.append({"role": "user", "content": text})
    history.append({"role": "assistant", "content": reply_text})
    await session.save_history(sender_phone, history)

    formatted = format_response(reply_text)

    if is_voice:
        try:
            audio_bytes = await voice.synthesize(formatted)
            if audio_bytes:
                import tempfile
                from pathlib import Path
                with tempfile.NamedTemporaryFile(suffix=".ogg", delete=False) as tmp:
                    tmp.write(audio_bytes)
                    tmp_path = tmp.name
                await meta.send_audio(sender_phone, tmp_path)
                Path(tmp_path).unlink(missing_ok=True)
                if is_new_user:
                    await meta.send_buttons(sender_phone, "What would you like to do?", build_welcome_buttons())
                return
        except Exception as exc:
            logger.warning("Voice reply failed, falling back to text: %s", exc)

    await meta.send_text(sender_phone, formatted)

    if is_new_user:
        await meta.send_buttons(sender_phone, "What would you like to do?", build_welcome_buttons())

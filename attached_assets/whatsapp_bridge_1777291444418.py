"""
EATALYFT Jarvis — WhatsApp Bridge
==================================
Receives webhooks from WAHA (self-hosted WhatsApp gateway),
routes messages through OpenJarvis, and sends responses back.

Stack:
  - FastAPI  (webhook server)
  - HTTPX    (async HTTP to WAHA + Jarvis)
  - Redis    (session memory, voice job queue)
  - Whisper  (local STT for voice notes)
  - Kokoro   (local TTS for voice responses)

Start:
  pip install fastapi uvicorn httpx redis python-dotenv openai-whisper
  uvicorn whatsapp_bridge:app --host 0.0.0.0 --port 8001 --reload
"""

import os
import json
import asyncio
import tempfile
import hashlib
import logging
from pathlib import Path
from typing import Optional
from datetime import datetime

import httpx
import redis.asyncio as aioredis
from fastapi import FastAPI, Request, HTTPException, BackgroundTasks
from fastapi.responses import JSONResponse
from dotenv import load_dotenv

load_dotenv()
logging.basicConfig(level=logging.INFO)
log = logging.getLogger("eatalyft.bridge")

# ─── Config ───────────────────────────────────────────────────────────────────

WAHA_URL        = os.getenv("WAHA_URL",        "http://localhost:3000")
WAHA_SESSION    = os.getenv("WAHA_SESSION",    "eatalyft")
JARVIS_URL      = os.getenv("JARVIS_URL",      "http://localhost:8000")
REDIS_URL       = os.getenv("REDIS_URL",       "redis://localhost:6379")
ADMIN_PHONE     = os.getenv("ADMIN_PHONE",     "")          # e.g. 237XXXXXXXXX
WEBHOOK_SECRET  = os.getenv("WEBHOOK_SECRET",  "change-me")
SESSION_TTL     = int(os.getenv("SESSION_TTL", "86400"))    # 24 h

app = FastAPI(title="EATALYFT Jarvis Bridge", version="1.0.0")
redis_client: Optional[aioredis.Redis] = None

# ─── Lifecycle ────────────────────────────────────────────────────────────────

@app.on_event("startup")
async def startup():
    global redis_client
    redis_client = await aioredis.from_url(REDIS_URL, decode_responses=True)
    log.info("Redis connected")

@app.on_event("shutdown")
async def shutdown():
    if redis_client:
        await redis_client.aclose()

# ─── Health ───────────────────────────────────────────────────────────────────

@app.get("/health")
async def health():
    return {"status": "ok", "service": "eatalyft-jarvis-bridge"}

# ─── Main Webhook (WAHA → Bridge) ────────────────────────────────────────────

@app.post("/webhook/whatsapp")
async def whatsapp_webhook(request: Request, background: BackgroundTasks):
    """
    WAHA posts every incoming WhatsApp event here.
    We handle: text messages, voice notes, button replies.
    """
    payload = await request.json()
    event   = payload.get("event", "")
    data    = payload.get("payload", {})

    if event != "message":
        return JSONResponse({"ok": True})

    sender   = data.get("from", "").replace("@c.us", "")   # phone number
    msg_type = data.get("type", "chat")
    body     = data.get("body", "").strip()
    media_url = data.get("mediaUrl", "")

    if not sender:
        return JSONResponse({"ok": True})

    log.info(f"MSG from={sender} type={msg_type}")

    background.add_task(process_message, sender, msg_type, body, media_url)
    return JSONResponse({"ok": True})

# ─── Message Processing ───────────────────────────────────────────────────────

async def process_message(sender: str, msg_type: str, body: str, media_url: str):
    """Core pipeline: parse → Jarvis → reply."""
    role = detect_role(sender)

    # Voice note → transcribe first
    if msg_type in ("ptt", "audio") and media_url:
        text = await transcribe_voice(media_url, sender)
        if not text:
            await send_text(sender, "Sorry, I could not understand that voice note. Please try again.")
            return
        log.info(f"Transcribed [{sender}]: {text[:80]}")
    else:
        text = body

    if not text:
        return

    # Load conversation history from Redis
    history = await get_session(sender)

    # Call Jarvis
    jarvis_response = await call_jarvis(
        user_input=text,
        role=role,
        phone=sender,
        history=history,
    )

    if not jarvis_response:
        await send_text(sender, "I'm having trouble processing that right now. Please try again in a moment.")
        return

    # Save updated history
    history.append({"role": "user",      "content": text})
    history.append({"role": "assistant", "content": jarvis_response})
    await save_session(sender, history)

    # Reply — voice note gets voice reply, text gets text
    if msg_type in ("ptt", "audio"):
        audio_path = await synthesize_voice(jarvis_response, sender)
        if audio_path:
            await send_voice(sender, audio_path)
            Path(audio_path).unlink(missing_ok=True)
            return

    # Format for WhatsApp and send
    await send_text(sender, format_response(jarvis_response, role))

# ─── Role Detection ───────────────────────────────────────────────────────────

def detect_role(phone: str) -> str:
    """
    Determine caller role from phone number.
    Extend: look up phone in Firestore /users collection for stored role.
    """
    if phone == ADMIN_PHONE:
        return "admin"
    # TODO: check Firestore for driver accounts
    # driver_phones = await get_driver_phones()
    # if phone in driver_phones: return "driver"
    return "user"

# ─── Jarvis Integration ───────────────────────────────────────────────────────

async def call_jarvis(user_input: str, role: str, phone: str, history: list) -> Optional[str]:
    """
    POST to the OpenJarvis FastAPI server.
    The system prompt shapes Jarvis behavior by role.
    """
    system_prompts = {
        "user": (
            "You are Jarvis, the EATALYFT AI assistant. Help users book rides (LyftGo), "
            "order food (Eatz), send parcels, and check wallet balance (EataPay). "
            "Be concise — this is a WhatsApp chat. Use simple language. "
            "Always confirm before taking irreversible actions."
        ),
        "driver": (
            "You are Jarvis, the EATALYFT driver assistant. Help drivers accept jobs, "
            "get navigation instructions, log task updates, and check earnings. "
            "Keep responses very short — drivers are on the move."
        ),
        "admin": (
            "You are Jarvis, the personal AI for the EATALYFT founder. "
            "Provide system health, business metrics, anomaly alerts, driver summaries, "
            "and decision support. Be direct and precise. "
            "You have access to all platform data and can trigger administrative actions."
        ),
    }

    messages = [
        {"role": "system", "content": system_prompts.get(role, system_prompts["user"])},
        *history[-10:],   # last 5 turns
        {"role": "user", "content": user_input},
    ]

    try:
        async with httpx.AsyncClient(timeout=30.0) as client:
            resp = await client.post(
                f"{JARVIS_URL}/v1/chat",
                json={
                    "messages": messages,
                    "phone":    phone,
                    "role":     role,
                    "tools":    get_tools_for_role(role),
                },
            )
            resp.raise_for_status()
            data = resp.json()
            return data.get("response") or data.get("content")

    except httpx.HTTPError as e:
        log.error(f"Jarvis HTTP error: {e}")
        return None
    except Exception as e:
        log.error(f"Jarvis call failed: {e}")
        return None


def get_tools_for_role(role: str) -> list:
    """Return the list of tool names Jarvis should consider for this role."""
    base = ["get_faq", "check_wallet_balance", "track_order", "track_parcel"]
    if role == "user":
        return base + ["book_ride", "order_food", "send_parcel", "get_restaurant_menu"]
    if role == "driver":
        return base + ["accept_job", "update_task_status", "get_earnings_summary"]
    if role == "admin":
        return base + ["get_system_health", "get_daily_report", "get_anomalies",
                       "list_active_drivers", "refund_user", "get_business_metrics"]
    return base

# ─── Session Memory (Redis) ───────────────────────────────────────────────────

SESSION_PREFIX = "jarvis:session:"

async def get_session(phone: str) -> list:
    key = SESSION_PREFIX + phone
    raw = await redis_client.get(key)
    if raw:
        try:
            return json.loads(raw)
        except json.JSONDecodeError:
            pass
    return []

async def save_session(phone: str, history: list):
    key = SESSION_PREFIX + phone
    # Keep last 20 messages to limit token usage
    trimmed = history[-20:]
    await redis_client.setex(key, SESSION_TTL, json.dumps(trimmed))

# ─── Voice Processing ─────────────────────────────────────────────────────────

async def transcribe_voice(media_url: str, phone: str) -> Optional[str]:
    """
    Download audio from WAHA, transcribe with Whisper (local).
    Requires: pip install openai-whisper && pip install ffmpeg-python
    """
    try:
        import whisper

        # Download audio file
        async with httpx.AsyncClient(timeout=30.0) as client:
            resp = await client.get(media_url)
            resp.raise_for_status()

        with tempfile.NamedTemporaryFile(suffix=".ogg", delete=False) as f:
            f.write(resp.content)
            audio_path = f.name

        # Transcribe (runs in thread pool to not block event loop)
        model = whisper.load_model("base")   # use "small" for better accuracy
        loop  = asyncio.get_event_loop()
        result = await loop.run_in_executor(
            None, lambda: model.transcribe(audio_path, language=None)  # auto-detect language
        )
        Path(audio_path).unlink(missing_ok=True)
        return result.get("text", "").strip()

    except ImportError:
        log.warning("Whisper not installed — skipping STT")
        return None
    except Exception as e:
        log.error(f"STT error: {e}")
        return None


async def synthesize_voice(text: str, phone: str) -> Optional[str]:
    """
    Synthesize text to speech with Kokoro TTS (local).
    Falls back to text reply if TTS unavailable.
    Requires: pip install kokoro soundfile
    """
    try:
        import soundfile as sf

        # Truncate for voice (long responses become text)
        if len(text) > 500:
            return None

        # Try Kokoro TTS
        try:
            from kokoro import generate
            loop = asyncio.get_event_loop()
            audio, sr = await loop.run_in_executor(
                None, lambda: generate(text, voice="af_heart", speed=1.0)
            )
            out_path = tempfile.mktemp(suffix=".ogg")
            sf.write(out_path, audio, sr, format="OGG")
            return out_path

        except ImportError:
            log.warning("Kokoro not installed — skipping TTS")
            return None

    except Exception as e:
        log.error(f"TTS error: {e}")
        return None

# ─── WAHA Send Helpers ────────────────────────────────────────────────────────

async def send_text(phone: str, text: str):
    """Send a text message via WAHA."""
    try:
        async with httpx.AsyncClient(timeout=15.0) as client:
            await client.post(
                f"{WAHA_URL}/api/sendText",
                json={
                    "session":  WAHA_SESSION,
                    "chatId":   f"{phone}@c.us",
                    "text":     text,
                },
            )
    except Exception as e:
        log.error(f"send_text failed: {e}")


async def send_voice(phone: str, audio_path: str):
    """Send a voice note via WAHA."""
    try:
        with open(audio_path, "rb") as f:
            audio_bytes = f.read()
        import base64
        b64 = base64.b64encode(audio_bytes).decode()
        async with httpx.AsyncClient(timeout=30.0) as client:
            await client.post(
                f"{WAHA_URL}/api/sendVoice",
                json={
                    "session":  WAHA_SESSION,
                    "chatId":   f"{phone}@c.us",
                    "file":     {"mimetype": "audio/ogg; codecs=opus", "data": b64},
                },
            )
    except Exception as e:
        log.error(f"send_voice failed: {e}")


async def send_buttons(phone: str, text: str, buttons: list[dict]):
    """
    Send quick-reply buttons via WAHA.
    buttons = [{"id": "book_ride", "title": "Book a Ride"}, ...]
    """
    try:
        async with httpx.AsyncClient(timeout=15.0) as client:
            await client.post(
                f"{WAHA_URL}/api/sendButtons",
                json={
                    "session":  WAHA_SESSION,
                    "chatId":   f"{phone}@c.us",
                    "body":     text,
                    "buttons":  buttons,
                },
            )
    except Exception as e:
        log.error(f"send_buttons failed: {e}")

# ─── Response Formatter ───────────────────────────────────────────────────────

def format_response(text: str, role: str) -> str:
    """
    Light formatting for WhatsApp:
    - Strip markdown that renders badly in WA
    - Add emoji prefix per role
    - Trim to WA max length
    """
    prefixes = {"admin": "🤖 Jarvis:", "driver": "⚡ Jarvis:", "user": ""}
    prefix   = prefixes.get(role, "")

    # Basic markdown stripping for WhatsApp
    import re
    clean = re.sub(r"\*\*(.*?)\*\*", r"*\1*", text)   # ** → * (WA bold)
    clean = re.sub(r"#{1,6}\s", "",          clean)    # remove headings
    clean = re.sub(r"`{1,3}(.*?)`{1,3}", r"\1", clean) # strip code blocks

    out = f"{prefix}\n{clean}".strip() if prefix else clean.strip()
    return out[:4096]   # WhatsApp max message length

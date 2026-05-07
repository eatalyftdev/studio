# EATALYFT Jarvis v2.0

WhatsApp AI assistant for the EATALYFT super-app — built on the official Meta WhatsApp Cloud API.

## What it does

- Lets customers book rides, order food, track parcels, and check their wallet over WhatsApp
- Gives drivers a voice/text assistant for job updates and earnings
- Gives the admin team a private AI for live metrics and anomaly alerts
- Supports text, voice notes (Whisper STT), and interactive button menus
- Optionally replies by voice (Kokoro TTS)

## Architecture

```
Meta WhatsApp Cloud API
        │
        ▼
  FastAPI Bridge  ──► JarvisAgent (Ollama → Claude fallback)
        │                    │
        ▼                    ▼
  SessionManager         Skill Functions
  (Redis short-term)   (rides / food / parcels / wallet / admin)
        │
        ▼
  VectorMemory (FAISS long-term — optional)
        │
        ▼
  Celery Worker (async voice jobs)
```

## Quick start (local)

```bash
# 1. Clone and enter
git clone https://github.com/eatalyft/jarvis.git
cd eatalyft-jarvis

# 2. Copy env
cp .env.example .env
# Fill in WHATSAPP_TOKEN, PHONE_NUMBER_ID, WEBHOOK_VERIFY_TOKEN

# 3. Install dependencies
pip install -r requirements.txt

# 4. Start Redis (Docker)
docker run -d -p 6379:6379 redis:7-alpine

# 5. Start Ollama and pull the model
ollama serve &
ollama pull qwen3:8b

# 6. Run the FastAPI server
uvicorn bridge.main:app --reload --port 8000

# 7. Expose to Meta via ngrok (for local testing)
ngrok http 8000
# Set Webhook URL in Meta dashboard: https://<ngrok-url>/webhook
# Set Verify Token to match WEBHOOK_VERIFY_TOKEN in .env

# 8. Start Celery worker (optional — for async voice jobs)
celery -A workers.voice_worker.celery_app worker --loglevel=info

# 9. Run tests
pytest

# 10. Check health
curl http://localhost:8000/health
```

## Deploy on Railway.app

```bash
# 1. Install Railway CLI
npm install -g @railway/cli

# 2. Login
railway login

# 3. Create project
railway init

# 4. Set environment variables
railway variables set WHATSAPP_TOKEN=... PHONE_NUMBER_ID=... WEBHOOK_VERIFY_TOKEN=...

# 5. Deploy
railway up --dockerfile deploy/Dockerfile
```

## Environment variables

See `.env.example` for the full list with descriptions.

## Voice setup (optional)

To enable voice replies, install Kokoro TTS:

```bash
pip install -r requirements-voice.txt
```

Set `ENABLE_VOICE_REPLY=true` in your `.env`.

## Project structure

```
eatalyft-jarvis/
├── bridge/       FastAPI app, webhook handler, Meta API client, voice, session
├── jarvis/       AI agent, FAISS memory, tool registry
├── skills/       Service skill functions (rides, food, parcels, wallet, admin)
├── workers/      Celery voice worker
├── tests/        pytest test suite
├── deploy/       Docker Compose, Dockerfile, Railway config, NGINX
└── configs/      jarvis.yaml agent configuration
```

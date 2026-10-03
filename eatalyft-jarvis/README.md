# EATALYFT Jarvis v2.0

> ## ⏸️ PAUSED — NOT DEPLOYED
>
> **This service is paused as of 2026-10-03. It is merged as source code only.
> It is not deployed, not hosted, and not wired to any environment.**
>
> - There is **no live JARVIS host**. `jarvis.eatalyft.cm` does not resolve
>   (DNS NXDOMAIN), and no Railway/Fly/Render/Vercel deployment target is
>   configured in this repo. Do not point the monolith at a JARVIS URL until a
>   host is deliberately provisioned.
> - `.vercelignore` excludes `eatalyft-jarvis/` from the web deployment, and the
>   folder contains no `.ts`/`.tsx`, so it cannot affect the Next.js build.
> - **The webhook signature fix IS in this branch and is NOT deployed.**
>   Before this branch, `POST /webhook` accepted unauthenticated requests and
>   `GET /webhook` accepted a hardcoded default token. Both are fixed here and
>   verified against a locally booted instance (anonymous POST → 401, default
>   token → 403, correct token → 200). That fix reaches production only when a
>   JARVIS host is stood up from this code.
> - Hosting decision and rationale: `docs/JARVIS-HOSTING.md`
>   (recommends a separate always-on host; `torch` alone is a 528.9 MB wheel
>   against Vercel's 500 MB Python function limit).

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

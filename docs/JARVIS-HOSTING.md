# JARVIS Hosting Decision

**Decision: Option A — a separate always-on host (Railway, using the existing
`deploy/Dockerfile` + `deploy/railway.toml`).**

Status: documented only. Nothing was deployed.

## What the service actually is

| Property | Value |
|---|---|
| Framework | FastAPI + uvicorn |
| App object | `bridge.main:app` |
| Working directory | **must be `eatalyft-jarvis/`** — the skill modules load by relative path, so pytest from the repo root fails every skill test |
| Endpoints | `GET /health`, `GET /webhook` (Meta handshake), `POST /webhook` (inbound WhatsApp) |
| Inbound callers | Meta WhatsApp Cloud API (webhook only). No Next.js route calls into JARVIS. |
| Outbound callers | JARVIS → monolith `EATALYFT_API_URL/api/v1/*` and `/api/admin/*` with `Authorization: Bearer $JARVIS_SERVICE_KEY` |
| Reads/writes | Redis (session history + profiles). No Firestore. No Supabase. No SQLite. |
| External APIs | Meta Graph API v19.0; Ollama (self-hosted LLM) or Anthropic |
| Models | `openai-whisper` (STT, optional), Kokoro (TTS, optional), `sentence-transformers` + `faiss-cpu` (long-term memory, optional) |
| Background work | FastAPI `BackgroundTasks` for message processing; a separate Celery worker (`workers/voice_worker.py`) |
| Websockets | none |

## Why not Option B (Vercel serverless)

Measured against Vercel's published Fluid compute limits:

| Limit | Value |
|---|---|
| Python bundle, uncompressed | **500 MB** (250 MB for Node) |
| Large Functions beta | up to 5 GB (beta) |
| Memory | Hobby 2 GB, Pro/Enterprise 4 GB |
| Max duration | Hobby 300 s; Pro 300 s default / 800 s max / 1800 s extended (beta) |

PyPI wheel sizes, fetched live:

```
torch                  528.9 MB
faiss-cpu               18.7 MB
transformers            12.0 MB
onnxruntime             22.5 MB
sentence-transformers    0.7 MB
openai-whisper           0.8 MB
```

**`torch` alone (528.9 MB) exceeds Vercel's entire 500 MB Python bundle limit.**
`sentence-transformers`, `openai-whisper` and `faiss-cpu` all pull torch in, so
the current `requirements.txt` cannot be deployed to a standard Vercel Python
function at all. Only the 5 GB Large Functions beta could hold it, and that
route is disqualified for four further reasons:

1. **4 GB memory cap.** Whisper `base` plus a sentence-transformer model in one
   4 GB instance is not realistic.
2. **Ephemeral filesystem.** `jarvis/memory.py` builds a FAISS index in
   `MEMORY_DIR`. It is rebuilt from nothing on every cold start.
3. **Cold starts dominate.** Whisper downloads model weights to a local cache
   on first use. On a serverless instance that cache is empty each time, so
   the first voice message after an idle period pays the full download.
4. **`--workers 2` and `restartPolicyType` are meaningless** — serverless has a
   single invocation model and no long-lived process.

The only thing that would make Vercel viable is stripping `requirements.txt`
down to core-only (fastapi, uvicorn, httpx, redis) and moving STT/TTS/memory to
separate always-on or managed services. That is a rewrite, not a deploy.

## Option A: what to configure

Already committed and ready to use — nothing needs to be authored:

| File | Purpose |
|---|---|
| `eatalyft-jarvis/deploy/Dockerfile` | `python:3.11-slim` + ffmpeg, installs `requirements.txt`, `CMD uvicorn bridge.main:app` |
| `eatalyft-jarvis/deploy/railway.toml` | Dockerfile builder, `healthcheckPath = "/health"`, `--workers 2`, restart on failure |
| `eatalyft-jarvis/deploy/docker-compose.yml` | Full stack: jarvis-bridge + celery-worker + redis (AOF) + ollama + nginx |
| `eatalyft-jarvis/deploy/nginx.conf` | TLS termination |

Railway environment variables (set in the dashboard, never committed):

```
WHATSAPP_TOKEN
PHONE_NUMBER_ID
META_APP_SECRET
WEBHOOK_VERIFY_TOKEN
JARVIS_SERVICE_KEY        # must match the Next.js side
EATALYFT_API_URL
REDIS_URL                 # redis://redis:6379 if using compose, or a managed instance
```

Redis and Ollama need somewhere to live. Either run the full
`docker-compose.yml` on a VPS, or use Railway for the bridge plus a managed
Redis and a separate Ollama host.

## Persistence risks on any host

| What | Where | Risk |
|---|---|---|
| Session history + profiles | Redis (`jarvis:session:*`, `jarvis:profile:*`) | Needs AOF/persistence. compose already sets `--appendonly yes`. |
| FAISS long-term memory | `MEMORY_DIR` on local disk (default `/tmp/jarvis_memory`) | **Lost on restart and on redeploy.** Nothing calls `write_index`, so the index is in-process only and rebuilt empty every boot. This is a design gap, not just a hosting one. |
| Voice temp files | `tempfile` `.ogg` | Transient by design, deleted in `finally`. Fine. |
| Whisper/Kokoro weights | model cache | Rebuilt/downloaded per instance. Needs a warm volume or an always-on host. |

If long-term memory is meant to survive, it has to move to Supabase Postgres
(vector) or Firestore, or be backed by a mounted volume. Today it does not
survive anything.
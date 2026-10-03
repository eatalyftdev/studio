"""
EATALYFT Jarvis — FastAPI application entry point.
Starts all services on startup; shuts them down cleanly on exit.
"""

import logging
import os
from contextlib import asynccontextmanager

import redis.asyncio as aioredis
from fastapi import FastAPI
from fastapi.responses import JSONResponse

from bridge.config import assert_ready, load_env
from bridge.meta_api import MetaCloudAPI
from bridge.session import SessionManager
from bridge.webhook import webhook_router
from jarvis.agent import JarvisAgent

# Load .env BEFORE any module reads os.getenv at import time, and validate
# before the lifespan opens sockets. Previously a missing WHATSAPP_TOKEN
# surfaced as a bare KeyError from MetaCloudAPI's constructor.
load_env()

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(levelname)s %(name)s — %(message)s",
)
logger = logging.getLogger(__name__)

REDIS_URL: str = os.getenv("REDIS_URL", "redis://localhost:6379")


@asynccontextmanager
async def lifespan(app: FastAPI):
    logger.info("Starting EATALYFT Jarvis …")
    assert_ready()
    app.state.redis = await aioredis.from_url(REDIS_URL, decode_responses=True)
    app.state.session = SessionManager(app.state.redis)
    app.state.jarvis = JarvisAgent()
    app.state.meta = MetaCloudAPI()
    logger.info("All services online")
    yield
    logger.info("Shutting down …")
    await app.state.redis.aclose()


app = FastAPI(
    title="EATALYFT Jarvis",
    version="2.0.0",
    description="WhatsApp AI assistant for the EATALYFT super-app",
    lifespan=lifespan,
)

app.include_router(webhook_router, prefix="/webhook", tags=["webhook"])


@app.get("/health", tags=["infra"])
async def health_check() -> JSONResponse:
    """Return the live health status of all internal services."""
    services: dict[str, str] = {}

    try:
        await app.state.redis.ping()
        services["redis"] = "ok"
    except Exception:
        services["redis"] = "error"

    services["jarvis"] = "ok" if app.state.jarvis else "error"
    services["meta_api"] = "ok" if app.state.meta else "error"

    overall = "ok" if all(v == "ok" for v in services.values()) else "degraded"

    return JSONResponse(
        content={"status": overall, "version": "2.0.0", "services": services},
        status_code=200 if overall == "ok" else 207,
    )

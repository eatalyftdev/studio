# 🤖 Jarvis Builder Prompt — Mirror Your Logs to the Eatalyft Command Center

> **Paste this into the prompt window of the builder you used to create
> the Jarvis Python service.** The goal is to make the Python service
> emit its own structured events into the same Firestore collection
> (`jarvis_logs`) that the Eatalyft web admin panel reads from, so the
> **Jarvis Command Center** at `/admin/management/jarvis` becomes a
> single pane of glass over both sides of the bridge.

---

## Context

You are working on the **Jarvis Python service** — the AI brain that:
1. Receives normalised WhatsApp messages from the **Eatalyft Next.js bridge**
   at `POST {JARVIS_BRIDGE_URL}/messages`.
2. Transcribes voice with Whisper, extracts intent (BOOK_RIDE, SEND_PARCEL,
   ORDER_FOOD, TRACK_PARCEL, …) and calls back into Eatalyft via the
   `/api/v1/*` REST contract using `Authorization: Bearer
   $JARVIS_SERVICE_KEY`.

Eatalyft already writes structured events into the Firestore collection
`jarvis_logs` for every:
- Webhook receipt + signature decision
- Outbound bridge forward (success / failure)
- `/api/v1/*` request (route, latency, status, user)
- Bearer / `X-User-Id` rejection
- Per-phone rate-limit hit

**Your job: do the same on the Python side**, so the admin panel shows
the *full* round-trip: Meta → Eatalyft → Jarvis → Eatalyft → Meta.

---

## What to Build

### 1. Add the Firebase Admin SDK to the project

```bash
pip install firebase-admin
```

Use a **dedicated service account** (NOT the same one Eatalyft uses).
Mount its JSON via `GOOGLE_APPLICATION_CREDENTIALS` or accept the path
in `JARVIS_FIREBASE_CREDENTIALS`.

### 2. Create `lib/jarvis_logger.py` with this exact contract

```python
"""
Jarvis activity logger — mirrors src/lib/jarvis-logger.ts on the Eatalyft side.

Writes one document per event into Firestore `jarvis_logs` and bumps
the daily rollup at `jarvis_metrics/{YYYY-MM-DD}`. Never raises.
"""

from __future__ import annotations
import asyncio
import os
from datetime import datetime, timezone
from typing import Any, Literal, Optional, TypedDict

import firebase_admin
from firebase_admin import credentials, firestore

JarvisKind = Literal["webhook", "bridge", "auth", "rate_limit", "api", "intent"]
JarvisLevel = Literal["info", "warn", "error"]
JarvisStatus = Literal["open", "acknowledged", "resolved"]

# ── one-time SDK init ─────────────────────────────────────────────
_app: Optional[firebase_admin.App] = None

def _db() -> Optional[firestore.firestore.Client]:
    global _app
    if _app is None:
        try:
            cred_path = os.getenv("JARVIS_FIREBASE_CREDENTIALS") \
                or os.getenv("GOOGLE_APPLICATION_CREDENTIALS")
            cred = credentials.Certificate(cred_path) if cred_path \
                else credentials.ApplicationDefault()
            _app = firebase_admin.initialize_app(cred, name="jarvis-logger")
        except Exception:
            return None
    try:
        return firestore.client(app=_app)
    except Exception:
        return None


def _today_key() -> str:
    return datetime.now(timezone.utc).date().isoformat()


def log_jarvis_event(
    *,
    kind: JarvisKind,
    level: JarvisLevel,
    message: str,
    route: Optional[str] = None,
    user_id: Optional[str] = None,
    phone: Optional[str] = None,
    intent: Optional[str] = None,
    http_status: Optional[int] = None,
    duration_ms: Optional[int] = None,
    ok: Optional[bool] = None,
    extra: Optional[dict[str, Any]] = None,
) -> None:
    """
    Fire-and-forget. Writes to Firestore in a background task so the
    bridge can return to Meta within the 20-second timeout.
    """
    asyncio.get_event_loop().create_task(
        _write(
            kind=kind, level=level, message=message, route=route,
            user_id=user_id, phone=phone, intent=intent,
            http_status=http_status, duration_ms=duration_ms,
            ok=ok, extra=extra,
        )
    )


async def _write(**entry):
    db = _db()
    if db is None:
        return
    try:
        doc = {
            "kind": entry["kind"],
            "level": entry["level"],
            "message": entry["message"],
            "route": entry.get("route"),
            "userId": entry.get("user_id"),
            "phone": entry.get("phone"),
            "intent": entry.get("intent"),
            "httpStatus": entry.get("http_status"),
            "durationMs": entry.get("duration_ms"),
            "ok": entry.get("ok"),
            "extra": entry.get("extra"),
            "status": "resolved" if entry["level"] == "info" else "open",
            "timestamp": firestore.SERVER_TIMESTAMP,
            # ─ source marker so admins can filter Eatalyft vs Jarvis events ─
            "source": "jarvis",
        }
        # parallel writes
        await asyncio.gather(
            asyncio.to_thread(db.collection("jarvis_logs").add, doc),
            asyncio.to_thread(_bump_metrics, db, entry),
        )
    except Exception:
        # never crash on a logger failure
        pass


def _bump_metrics(db, entry: dict) -> None:
    ref = db.collection("jarvis_metrics").document(_today_key())
    updates: dict[str, Any] = {
        "updatedAt": firestore.SERVER_TIMESTAMP,
        f"total.{entry['kind']}": firestore.Increment(1),
        f"level.{entry['level']}": firestore.Increment(1),
    }
    if entry.get("intent"):
        updates[f"intent.{entry['intent']}"] = firestore.Increment(1)
    if entry.get("ok") is True:
        updates["ok.true"] = firestore.Increment(1)
    if entry.get("ok") is False:
        updates["ok.false"] = firestore.Increment(1)
    if entry.get("duration_ms") is not None:
        updates["latency.sumMs"] = firestore.Increment(entry["duration_ms"])
        updates["latency.count"] = firestore.Increment(1)
    ref.set(updates, merge=True)
```

### 3. Wire it into every Jarvis surface point

Call `log_jarvis_event(...)` at these exact spots:

| Where in Jarvis                                                          | Call                                                                                              |
| ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------- |
| Bridge endpoint received a message from Eatalyft                         | `kind='bridge', level='info', message='received', phone=msg['from']`                              |
| Whisper transcription started / failed                                   | `kind='intent', level='info', message='whisper start'` / `level='error', message='whisper failed'` |
| Intent extraction succeeded                                              | `kind='intent', level='info', message='intent extracted', intent=intent_name, phone=...`          |
| Outbound call to `/api/v1/*` started                                     | start a timer                                                                                     |
| Outbound call to `/api/v1/*` finished                                    | `kind='api', level='info' if ok else 'error', message='outbound', route='/api/v1/...', http_status=resp.status, duration_ms=..., ok=resp.ok, intent=...` |
| Auth rejection from Eatalyft (401)                                       | `kind='auth', level='error', message='eatalyft rejected token', http_status=401`                  |
| Rate-limit hit from Eatalyft (429)                                       | `kind='rate_limit', level='warn', message='eatalyft 429', phone=..., http_status=429`             |
| Final reply sent back to user via WAHA / Meta                            | `kind='intent', level='info', message='reply sent', intent=..., phone=...`                        |

### 4. Convenience decorator

```python
import time
from functools import wraps

def jarvis_logged_api(route: str, intent: Optional[str] = None):
    """Decorator: instrument an outbound /api/v1/* call."""
    def deco(fn):
        @wraps(fn)
        async def wrap(*args, **kwargs):
            start = time.perf_counter()
            try:
                resp = await fn(*args, **kwargs)
                log_jarvis_event(
                    kind="api", level="info" if resp.ok else "warn",
                    message="outbound", route=route, intent=intent,
                    http_status=getattr(resp, "status_code", None),
                    duration_ms=int((time.perf_counter() - start) * 1000),
                    ok=resp.ok,
                )
                return resp
            except Exception as e:
                log_jarvis_event(
                    kind="api", level="error", message=str(e),
                    route=route, intent=intent,
                    duration_ms=int((time.perf_counter() - start) * 1000),
                    ok=False, extra={"error": repr(e)},
                )
                raise
        return wrap
    return deco
```

### 5. Environment variables to expose in your builder

| Var                             | Purpose                                                            |
| ------------------------------- | ------------------------------------------------------------------ |
| `JARVIS_FIREBASE_CREDENTIALS`   | Path to the Jarvis-side service account JSON                       |
| `GOOGLE_APPLICATION_CREDENTIALS`| Fallback for the above (standard Google convention)                |
| `EATALYFT_API_KEY`              | Same value as Eatalyft's `JARVIS_SERVICE_KEY` — outbound auth      |
| `EATALYFT_API_URL`              | Base URL of the Eatalyft Next.js app (e.g. `https://eatalyft.cm`)  |

---

## Firestore Schema (already deployed by Eatalyft)

`jarvis_logs/{auto-id}`
```jsonc
{
  "kind":       "api" | "bridge" | "auth" | "rate_limit" | "webhook" | "intent",
  "level":      "info" | "warn" | "error",
  "status":     "open" | "acknowledged" | "resolved",
  "message":    "free-form one-line summary",
  "route":      "/api/v1/rides/request" | null,
  "userId":     "auth-uid"               | null,
  "phone":      "+237…"                  | null,
  "intent":     "BOOK_RIDE"              | null,
  "httpStatus": 200                      | null,
  "durationMs": 142                      | null,
  "ok":         true | false             | null,
  "extra":      { ... }                  | null,
  "source":     "eatalyft" | "jarvis",
  "timestamp":  <server timestamp>
}
```

`jarvis_metrics/{YYYY-MM-DD}`
```jsonc
{
  "total":   { "api": 412, "bridge": 309, "auth": 4, "rate_limit": 1, "webhook": 309, "intent": 287 },
  "level":   { "info": 980, "warn": 42, "error": 13 },
  "intent":  { "BOOK_RIDE": 142, "SEND_PARCEL": 88, "ORDER_FOOD": 57, ... },
  "ok":      { "true": 962, "false": 73 },
  "latency": { "sumMs": 38421, "count": 412 },
  "updatedAt": <server timestamp>
}
```

## Firestore Security Rules (already deployed by Eatalyft)

```
match /jarvis_logs/{logId} {
  allow create, update, delete: if false;   // Admin SDK only
  allow read: if isAdmin() || isAccountant();
}
match /jarvis_metrics/{bucketId} {
  allow create, update, delete: if false;   // Admin SDK only
  allow read: if isAdmin() || isAccountant();
}
```

The Jarvis service account bypasses these rules (Admin SDK), so writes
will succeed. Client-side writes from any browser are blocked.

## Acceptance Criteria

1. After a single test WhatsApp message, the Eatalyft admin panel at
   `/admin/management/jarvis` shows **at least 4 events** for that
   round-trip:
   - `webhook` (Eatalyft signature pass)
   - `bridge` (Eatalyft → Jarvis forward, source=eatalyft)
   - `bridge` or `intent` (Jarvis received, source=jarvis)
   - `api` (Jarvis → Eatalyft outbound /api/v1/* call, source=jarvis)
2. The "Top Intents" tile reflects the intent that was just executed.
3. The "Avg Latency" tile reflects real outbound call duration.
4. Rate-limit and auth-rejection events surface with `level='warn'` /
   `'error'` and `status='open'` so the operator can acknowledge them.

When all four are visible end-to-end with `source` clearly labelled,
the integration is complete.

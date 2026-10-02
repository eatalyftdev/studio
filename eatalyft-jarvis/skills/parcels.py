"""
Parcel delivery skill functions for EATALYFT Jarvis.
All functions are async, return dicts, and never raise exceptions.
"""

import logging
import os

import httpx

logger = logging.getLogger(__name__)

API_URL: str = os.getenv("EATALYFT_API_URL", "https://api.eatalyft.cm")
SERVICE_KEY: str = os.getenv("JARVIS_SERVICE_KEY", "")
TIMEOUT = 15.0
# All parcel intents go through the monolith Jarvis routes (/api/v1/parcels/*).
V1 = "/api/v1/parcels"


def _headers(user_id: str = "", role: str = "user") -> dict:
    return {
        "Authorization": f"Bearer {SERVICE_KEY}",
        "X-User-Id": user_id,
        "X-User-Role": role,
        "Content-Type": "application/json",
    }


async def book_parcel(
    user_id: str,
    sender_address: str,
    receiver_address: str,
    receiver_phone: str,
    weight_kg: float,
    description: str,
    sender_coords: dict | None = None,
    receiver_coords: dict | None = None,
    price: float | None = None,
) -> dict:
    """Book a parcel delivery.

    Args:
        user_id:          Firebase UID of the sender.
        sender_address:   Full pickup address.
        receiver_address: Full delivery address.
        receiver_phone:   Recipient's phone number (e.g. "237XXXXXXXXX").
        weight_kg:        Approximate weight in kilograms.
        description:      Brief description of the parcel contents.
        sender_coords:    {"lat": float, "lng": float} pickup point.
        receiver_coords:  {"lat": float, "lng": float} drop-off point.
        price:            Pre-quoted price in XAF (required with coords).

    Returns:
        A dict with parcel_id, estimated_cost_xaf, pickup_eta,
        or {"error": "..."}.
    """
    if not sender_coords or not receiver_coords or not price:
        return {"error": "Pickup/drop-off coordinates and a pre-quoted price are required to book."}
    try:
        async with httpx.AsyncClient(timeout=TIMEOUT) as client:
            resp = await client.post(
                f"{API_URL}{V1}/send",
                headers=_headers(user_id),
                json={
                    "sender_address": sender_address,
                    "sender_coords": sender_coords,
                    "receiver_address": receiver_address,
                    "receiver_coords": receiver_coords,
                    "receiver_phone": receiver_phone,
                    "weight_kg": weight_kg,
                    "description": description,
                    "price": price,
                },
            )
            resp.raise_for_status()
            return resp.json()
    except httpx.HTTPStatusError as exc:
        logger.error("book_parcel HTTP error: %s", exc)
        return {"error": f"Parcel booking failed ({exc.response.status_code})."}
    except Exception as exc:
        logger.error("book_parcel error: %s", exc)
        return {"error": "Could not book the parcel right now."}


async def track_parcel(parcel_id: str) -> dict:
    """Get the real-time tracking status of a parcel.

    Args:
        parcel_id: The unique parcel identifier returned by book_parcel.

    Returns:
        A dict with status, current_location, timeline events,
        or {"error": "..."}.
    """
    try:
        async with httpx.AsyncClient(timeout=TIMEOUT) as client:
            resp = await client.get(
                f"{API_URL}{V1}/{parcel_id}/track",
                headers=_headers(),
            )
            resp.raise_for_status()
            return resp.json()
    except httpx.HTTPStatusError as exc:
        logger.error("track_parcel HTTP error: %s", exc)
        return {"error": f"Could not fetch parcel status ({exc.response.status_code})."}
    except Exception as exc:
        logger.error("track_parcel error: %s", exc)
        return {"error": "Could not track the parcel right now."}


async def get_parcel_eta(parcel_id: str) -> dict:
    """Get the estimated delivery time for a parcel.

    Args:
        parcel_id: The unique parcel identifier.

    Returns:
        A dict with eta_minutes and estimated_arrival_time,
        or {"error": "..."}.
    """
    try:
        async with httpx.AsyncClient(timeout=TIMEOUT) as client:
            resp = await client.get(
                f"{API_URL}{V1}/{parcel_id}/eta",
                headers=_headers(),
            )
            resp.raise_for_status()
            return resp.json()
    except httpx.HTTPStatusError as exc:
        logger.error("get_parcel_eta HTTP error: %s", exc)
        return {"error": f"Could not fetch parcel ETA ({exc.response.status_code})."}
    except Exception as exc:
        logger.error("get_parcel_eta error: %s", exc)
        return {"error": "Could not get the delivery estimate right now."}

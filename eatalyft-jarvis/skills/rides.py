"""
LyftGo ride-booking skill functions for EATALYFT Jarvis.
All functions are async, return dicts, and never raise exceptions.
"""

import logging
import os

import httpx

logger = logging.getLogger(__name__)

API_URL: str = os.getenv("EATALYFT_API_URL", "https://api.eatalyft.cm")
SERVICE_KEY: str = os.getenv("JARVIS_SERVICE_KEY", "")
TIMEOUT = 15.0
# All ride intents go through the monolith Jarvis routes (/api/v1/rides/*).
V1 = "/api/v1/rides"


def _headers(user_id: str = "", role: str = "user") -> dict:
    return {
        "Authorization": f"Bearer {SERVICE_KEY}",
        "X-User-Id": user_id,
        "X-User-Role": role,
        "Content-Type": "application/json",
    }


async def book_ride(
    user_id: str,
    origin: str,
    destination: str,
    ride_type: str = "standard",
    origin_coords: dict | None = None,
    destination_coords: dict | None = None,
    fare: float | None = None,
) -> dict:
    """Book a LyftGo ride for a user.

    Args:
        user_id:            Firebase UID of the requesting user.
        origin:             Pickup address.
        destination:        Drop-off address.
        ride_type:          Ride category — "standard", "comfort", or "xl".
        origin_coords:      {"latitude": float, "longitude": float} pickup point.
        destination_coords: {"latitude": float, "longitude": float} drop-off point.
        fare:               Pre-quoted fare in XAF (required with coords).

    Returns:
        A dict with ride_id, estimated_fare_xaf, eta_minutes, driver info,
        or {"error": "..."} on failure.
    """
    if not origin_coords or not destination_coords or not fare:
        return {"error": "Pickup/drop-off coordinates and a pre-quoted fare are required to book."}
    try:
        async with httpx.AsyncClient(timeout=TIMEOUT) as client:
            resp = await client.post(
                f"{API_URL}{V1}/request",
                headers=_headers(user_id),
                json={
                    "origin": {"address": origin, **origin_coords},
                    "destination": {"address": destination, **destination_coords},
                    "ride_type": ride_type,
                    "fare": fare,
                },
            )
            resp.raise_for_status()
            return resp.json()
    except httpx.HTTPStatusError as exc:
        logger.error("book_ride HTTP error: %s", exc)
        return {"error": f"Ride booking failed ({exc.response.status_code}). Please try again."}
    except Exception as exc:
        logger.error("book_ride error: %s", exc)
        return {"error": "Could not connect to the rides service. Please try again."}


async def get_ride_status(ride_id: str, user_id: str) -> dict:
    """Get the current status of an active or recent ride.

    Args:
        ride_id: The unique ride identifier returned by book_ride.
        user_id: Firebase UID of the requesting user.

    Returns:
        A dict with status, driver_location, eta_minutes, or {"error": "..."}.
    """
    try:
        async with httpx.AsyncClient(timeout=TIMEOUT) as client:
            resp = await client.get(
                f"{API_URL}{V1}/{ride_id}/status",
                headers=_headers(user_id),
            )
            resp.raise_for_status()
            return resp.json()
    except httpx.HTTPStatusError as exc:
        logger.error("get_ride_status HTTP error: %s", exc)
        return {"error": f"Could not fetch ride status ({exc.response.status_code})."}
    except Exception as exc:
        logger.error("get_ride_status error: %s", exc)
        return {"error": "Could not connect to the rides service."}


async def cancel_ride(ride_id: str, user_id: str) -> dict:
    """Cancel an active ride booking.

    Args:
        ride_id: The unique ride identifier to cancel.
        user_id: Firebase UID of the user requesting cancellation.

    Returns:
        A dict with cancellation confirmation, or {"error": "..."}.
    """
    try:
        async with httpx.AsyncClient(timeout=TIMEOUT) as client:
            resp = await client.post(
                f"{API_URL}{V1}/{ride_id}/cancel",
                headers=_headers(user_id),
            )
            resp.raise_for_status()
            return resp.json()
    except httpx.HTTPStatusError as exc:
        logger.error("cancel_ride HTTP error: %s", exc)
        return {"error": f"Cancellation failed ({exc.response.status_code})."}
    except Exception as exc:
        logger.error("cancel_ride error: %s", exc)
        return {"error": "Could not cancel the ride right now."}


async def get_nearby_drivers(lat: float, lng: float) -> dict:
    """Query available drivers near a coordinate.

    Args:
        lat: Latitude of the search centre.
        lng: Longitude of the search centre.

    Returns:
        A dict with a list of nearby drivers and their ETAs, or {"error": "..."}.
    """
    try:
        async with httpx.AsyncClient(timeout=TIMEOUT) as client:
            resp = await client.get(
                f"{API_URL}{V1}/nearby",
                headers=_headers(),
                params={"lat": lat, "lng": lng},
            )
            resp.raise_for_status()
            return resp.json()
    except httpx.HTTPStatusError as exc:
        logger.error("get_nearby_drivers HTTP error: %s", exc)
        return {"error": f"Could not fetch nearby drivers ({exc.response.status_code})."}
    except Exception as exc:
        logger.error("get_nearby_drivers error: %s", exc)
        return {"error": "Could not check for nearby drivers."}

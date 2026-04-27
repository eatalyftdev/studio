"""
EATALYFT Jarvis Skills
=======================
Custom OpenJarvis skills for all EATALYFT services.
Each function is a tool that Jarvis discovers and calls autonomously.

Register in your jarvis config:
  skills:
    - path: ./skills/eatalyft_skills.py

Each function MUST:
  - Have a Google-style docstring (Jarvis uses it as the tool description)
  - Return a string or dict (Jarvis narrates it)
  - Handle errors gracefully (never raise — return an error message)
"""

import os
import httpx
from typing import Optional

EATALYFT_API   = os.getenv("EATALYFT_API_URL", "https://api.eatalyft.com")
JARVIS_API_KEY = os.getenv("JARVIS_SERVICE_KEY", "")   # service-to-service key

_headers = lambda: {
    "Authorization": f"Bearer {JARVIS_API_KEY}",
    "Content-Type":  "application/json",
    "X-Service":     "jarvis",
}

# ─── Rides — LyftGo ──────────────────────────────────────────────────────────

async def book_ride(
    user_id:     str,
    origin:      str,
    destination: str,
    ride_type:   str = "standard",
) -> dict:
    """
    Book a ride for a user through LyftGo.

    Args:
        user_id:     The authenticated user's ID.
        origin:      Pickup location (address or lat,lng string).
        destination: Drop-off location (address or lat,lng string).
        ride_type:   Ride category — 'standard', 'premium', or 'moto'.

    Returns:
        Ride confirmation with estimated arrival time, driver name, and fare.
    """
    try:
        async with httpx.AsyncClient(timeout=15.0) as c:
            r = await c.post(
                f"{EATALYFT_API}/v1/rides/request",
                headers=_headers(),
                json={"user_id": user_id, "origin": origin,
                      "destination": destination, "ride_type": ride_type},
            )
            r.raise_for_status()
            d = r.json()
            return {
                "ride_id":     d["id"],
                "driver":      d.get("driver", {}).get("name", "Assigning..."),
                "eta_minutes": d.get("eta_minutes", "?"),
                "fare_xaf":    d.get("fare_estimate_xaf", "?"),
                "status":      d.get("status", "requested"),
            }
    except Exception as e:
        return {"error": f"Could not book ride: {str(e)}"}


async def get_ride_status(ride_id: str, user_id: str) -> dict:
    """
    Get the current status and live location of an active ride.

    Args:
        ride_id: The ride booking ID.
        user_id: The user's ID (for authorization).

    Returns:
        Ride status, driver location, and updated ETA.
    """
    try:
        async with httpx.AsyncClient(timeout=10.0) as c:
            r = await c.get(
                f"{EATALYFT_API}/v1/rides/{ride_id}/status",
                headers=_headers(),
                params={"user_id": user_id},
            )
            r.raise_for_status()
            return r.json()
    except Exception as e:
        return {"error": f"Could not get ride status: {str(e)}"}


async def cancel_ride(ride_id: str, user_id: str) -> dict:
    """
    Cancel an active ride booking.

    Args:
        ride_id: The ride booking ID to cancel.
        user_id: The user's ID (must match booking owner).

    Returns:
        Cancellation confirmation and any applicable cancellation fee.
    """
    try:
        async with httpx.AsyncClient(timeout=10.0) as c:
            r = await c.post(
                f"{EATALYFT_API}/v1/rides/{ride_id}/cancel",
                headers=_headers(),
                json={"user_id": user_id},
            )
            r.raise_for_status()
            return r.json()
    except Exception as e:
        return {"error": f"Could not cancel ride: {str(e)}"}

# ─── Food — Eatz ─────────────────────────────────────────────────────────────

async def get_restaurant_menu(
    restaurant_id: Optional[str] = None,
    query:         Optional[str] = None,
    city:          Optional[str] = None,
) -> dict:
    """
    Browse restaurants or fetch a specific restaurant's menu.

    Args:
        restaurant_id: If provided, return full menu for that restaurant.
        query:         Search restaurants by name or cuisine (e.g. 'pizza', 'KFC').
        city:          Filter by city (e.g. 'Douala', 'Yaounde').

    Returns:
        List of matching restaurants with ratings, delivery time, and menu items.
    """
    try:
        params: dict = {}
        if restaurant_id:
            params["id"] = restaurant_id
        if query:
            params["q"] = query
        if city:
            params["city"] = city

        async with httpx.AsyncClient(timeout=10.0) as c:
            endpoint = (
                f"{EATALYFT_API}/v1/restaurants/{restaurant_id}/menu"
                if restaurant_id
                else f"{EATALYFT_API}/v1/restaurants"
            )
            r = await c.get(endpoint, headers=_headers(), params=params)
            r.raise_for_status()
            return r.json()
    except Exception as e:
        return {"error": f"Could not get restaurants: {str(e)}"}


async def order_food(
    user_id:       str,
    restaurant_id: str,
    items:         list[dict],
    delivery_address: str,
) -> dict:
    """
    Place a food delivery order from a restaurant.

    Args:
        user_id:          The authenticated user's ID.
        restaurant_id:    ID of the restaurant to order from.
        items:            List of items: [{"item_id": "...", "quantity": 2}, ...]
        delivery_address: Full delivery address.

    Returns:
        Order confirmation with order ID, total, and estimated delivery time.
    """
    try:
        async with httpx.AsyncClient(timeout=15.0) as c:
            r = await c.post(
                f"{EATALYFT_API}/v1/orders",
                headers=_headers(),
                json={
                    "user_id":          user_id,
                    "restaurant_id":    restaurant_id,
                    "items":            items,
                    "delivery_address": delivery_address,
                    "payment_method":   "wallet",
                },
            )
            r.raise_for_status()
            d = r.json()
            return {
                "order_id":      d["id"],
                "total_xaf":     d.get("total_xaf"),
                "eta_minutes":   d.get("eta_minutes"),
                "status":        d.get("status"),
            }
    except Exception as e:
        return {"error": f"Could not place order: {str(e)}"}


async def track_order(order_id: str, user_id: str) -> dict:
    """
    Track the live status of a food delivery order.

    Args:
        order_id: The food order ID.
        user_id:  The user's ID (for authorization).

    Returns:
        Order status, current step (preparing / picked up / on the way), and ETA.
    """
    try:
        async with httpx.AsyncClient(timeout=10.0) as c:
            r = await c.get(
                f"{EATALYFT_API}/v1/orders/{order_id}/track",
                headers=_headers(),
                params={"user_id": user_id},
            )
            r.raise_for_status()
            return r.json()
    except Exception as e:
        return {"error": f"Could not track order: {str(e)}"}

# ─── Parcels ──────────────────────────────────────────────────────────────────

async def send_parcel(
    user_id:          str,
    sender_address:   str,
    receiver_address: str,
    receiver_phone:   str,
    weight_kg:        float,
    description:      str,
) -> dict:
    """
    Book a parcel delivery.

    Args:
        user_id:           The authenticated user's ID.
        sender_address:    Parcel pickup address.
        receiver_address:  Parcel delivery address.
        receiver_phone:    Receiver's phone number for notification.
        weight_kg:         Parcel weight in kilograms.
        description:       Brief description of the contents.

    Returns:
        Booking confirmation with tracking ID and price estimate.
    """
    try:
        async with httpx.AsyncClient(timeout=15.0) as c:
            r = await c.post(
                f"{EATALYFT_API}/v1/parcels/send",
                headers=_headers(),
                json={
                    "user_id": user_id,
                    "sender_address": sender_address,
                    "receiver_address": receiver_address,
                    "receiver_phone": receiver_phone,
                    "weight_kg": weight_kg,
                    "description": description,
                },
            )
            r.raise_for_status()
            return r.json()
    except Exception as e:
        return {"error": f"Could not book parcel: {str(e)}"}


async def track_parcel(parcel_id: str) -> dict:
    """
    Track the live status of a parcel shipment.

    Args:
        parcel_id: The parcel tracking ID (e.g. EAT-2026-XXXX).

    Returns:
        Current location, status (picked up / in transit / delivered), and ETA.
    """
    try:
        async with httpx.AsyncClient(timeout=10.0) as c:
            r = await c.get(
                f"{EATALYFT_API}/v1/parcels/{parcel_id}/track",
                headers=_headers(),
            )
            r.raise_for_status()
            return r.json()
    except Exception as e:
        return {"error": f"Could not track parcel: {str(e)}"}

# ─── Wallet — EataPay ─────────────────────────────────────────────────────────

async def check_wallet_balance(user_id: str) -> dict:
    """
    Check the user's EataPay wallet balance.

    Args:
        user_id: The authenticated user's ID.

    Returns:
        Current balance in XAF and last transaction summary.
    """
    try:
        async with httpx.AsyncClient(timeout=10.0) as c:
            r = await c.get(
                f"{EATALYFT_API}/v1/wallet/balance",
                headers=_headers(),
                params={"user_id": user_id},
            )
            r.raise_for_status()
            d = r.json()
            return {
                "balance_xaf": d.get("balance_xaf"),
                "currency":    "XAF",
                "last_tx":     d.get("last_transaction"),
            }
    except Exception as e:
        return {"error": f"Could not fetch balance: {str(e)}"}

# ─── Admin / Analytics ────────────────────────────────────────────────────────

async def get_system_health() -> dict:
    """
    Get a real-time health overview of all EATALYFT services.

    Returns:
        Status of rides, food, parcels, and wallet APIs, plus any active incidents.
    """
    try:
        async with httpx.AsyncClient(timeout=10.0) as c:
            r = await c.get(f"{EATALYFT_API}/v1/admin/health", headers=_headers())
            r.raise_for_status()
            return r.json()
    except Exception as e:
        return {"error": f"Could not get system health: {str(e)}"}


async def get_daily_report(date: Optional[str] = None) -> dict:
    """
    Fetch the daily business performance report.

    Args:
        date: Report date in YYYY-MM-DD format. Defaults to today.

    Returns:
        Total rides, orders, parcels, revenue, and key metrics for the day.
    """
    try:
        params = {"date": date} if date else {}
        async with httpx.AsyncClient(timeout=10.0) as c:
            r = await c.get(
                f"{EATALYFT_API}/v1/admin/reports/daily",
                headers=_headers(),
                params=params,
            )
            r.raise_for_status()
            return r.json()
    except Exception as e:
        return {"error": f"Could not get daily report: {str(e)}"}


async def get_anomalies(severity: str = "all") -> dict:
    """
    Fetch active system anomalies and alerts.

    Args:
        severity: Filter level — 'critical', 'warning', or 'all'.

    Returns:
        List of anomalies with service, type, count, and first occurrence.
    """
    try:
        async with httpx.AsyncClient(timeout=10.0) as c:
            r = await c.get(
                f"{EATALYFT_API}/v1/admin/anomalies",
                headers=_headers(),
                params={"severity": severity},
            )
            r.raise_for_status()
            return r.json()
    except Exception as e:
        return {"error": f"Could not get anomalies: {str(e)}"}


async def get_business_metrics(period: str = "7d") -> dict:
    """
    Fetch key business metrics for a time period.

    Args:
        period: Time window — '1d', '7d', '30d', or '90d'.

    Returns:
        GMV, active users, ride count, food orders, parcel volume, and growth rates.
    """
    try:
        async with httpx.AsyncClient(timeout=10.0) as c:
            r = await c.get(
                f"{EATALYFT_API}/v1/admin/metrics",
                headers=_headers(),
                params={"period": period},
            )
            r.raise_for_status()
            return r.json()
    except Exception as e:
        return {"error": f"Could not get metrics: {str(e)}"}

"""
Eatz food ordering skill functions for EATALYFT Jarvis.
All functions are async, return dicts, and never raise exceptions.
"""

import logging
import os

import httpx

logger = logging.getLogger(__name__)

API_URL: str = os.getenv("FOOD_API_URL", "https://eatalyft-food-service-production.up.railway.app")
SERVICE_KEY: str = os.getenv("JARVIS_SERVICE_KEY", "")
TIMEOUT = 15.0


def _headers(user_id: str = "", role: str = "user") -> dict:
    return {
        "Authorization": f"Bearer {SERVICE_KEY}",
        "X-User-Id": user_id,
        "X-User-Role": role,
        "Content-Type": "application/json",
    }


async def search_restaurants(
    query: str | None = None,
    city: str | None = None,
    cuisine: str | None = None,
) -> dict:
    """Search for restaurants by name, city, or cuisine type.

    Args:
        query:   Free-text search term (restaurant name or keyword).
        city:    Filter by city name (e.g. "Douala", "Yaoundé").
        cuisine: Filter by cuisine type (e.g. "African", "Chinese", "Fast food").

    Returns:
        A dict with a list of matching restaurants, or {"error": "..."}.
    """
    params: dict = {}
    if query:
        params["q"] = query
    if city:
        params["city"] = city
    if cuisine:
        params["cuisine"] = cuisine

    try:
        async with httpx.AsyncClient(timeout=TIMEOUT) as client:
            resp = await client.get(
                f"{API_URL}/api/restaurants",
                headers=_headers(),
                params=params,
            )
            resp.raise_for_status()
            return resp.json()
    except httpx.HTTPStatusError as exc:
        logger.error("search_restaurants HTTP error: %s", exc)
        return {"error": f"Could not search restaurants ({exc.response.status_code})."}
    except Exception as exc:
        logger.error("search_restaurants error: %s", exc)
        return {"error": "Could not connect to the food service."}


async def get_menu(restaurant_id: str) -> dict:
    """Fetch the full menu for a restaurant.

    Args:
        restaurant_id: The unique ID of the restaurant.

    Returns:
        A dict with menu categories and items, or {"error": "..."}.
    """
    try:
        async with httpx.AsyncClient(timeout=TIMEOUT) as client:
            resp = await client.get(
                f"{API_URL}/api/restaurants/{restaurant_id}/menu",
                headers=_headers(),
            )
            resp.raise_for_status()
            return resp.json()
    except httpx.HTTPStatusError as exc:
        logger.error("get_menu HTTP error: %s", exc)
        return {"error": f"Could not fetch the menu ({exc.response.status_code})."}
    except Exception as exc:
        logger.error("get_menu error: %s", exc)
        return {"error": "Could not load the menu right now."}


async def place_order(
    user_id: str,
    restaurant_id: str,
    items: list[dict],
    delivery_address: str,
) -> dict:
    """Place a food order at a restaurant.

    Args:
        user_id:          Firebase UID of the ordering user.
        restaurant_id:    ID of the restaurant.
        items:            List of {"item_id": str, "quantity": int} dicts.
        delivery_address: Full delivery address string.

    Returns:
        A dict with order_id, total_xaf, estimated_delivery_minutes,
        or {"error": "..."}.
    """
    try:
        async with httpx.AsyncClient(timeout=TIMEOUT) as client:
            resp = await client.post(
                f"{API_URL}/api/orders",
                headers=_headers(user_id),
                json={
                    "restaurant_id": restaurant_id,
                    "items": items,
                    "delivery_address": delivery_address,
                },
            )
            resp.raise_for_status()
            return resp.json()
    except httpx.HTTPStatusError as exc:
        logger.error("place_order HTTP error: %s", exc)
        return {"error": f"Order placement failed ({exc.response.status_code})."}
    except Exception as exc:
        logger.error("place_order error: %s", exc)
        return {"error": "Could not place your order right now."}


async def track_order(order_id: str) -> dict:
    """Get the live status of a food order.

    Args:
        order_id: The unique order identifier returned by place_order.

    Returns:
        A dict with status, rider location, eta_minutes, or {"error": "..."}.
    """
    try:
        async with httpx.AsyncClient(timeout=TIMEOUT) as client:
            resp = await client.get(
                f"{API_URL}/api/orders/{order_id}/track",
                headers=_headers(),
            )
            resp.raise_for_status()
            return resp.json()
    except httpx.HTTPStatusError as exc:
        logger.error("track_order HTTP error: %s", exc)
        return {"error": f"Could not fetch order status ({exc.response.status_code})."}
    except Exception as exc:
        logger.error("track_order error: %s", exc)
        return {"error": "Could not track the order right now."}


async def cancel_order(order_id: str, user_id: str) -> dict:
    """Cancel a food order (only possible before preparation starts).

    Args:
        order_id: The unique order identifier to cancel.
        user_id:  Firebase UID of the user requesting cancellation.

    Returns:
        A dict with cancellation confirmation, or {"error": "..."}.
    """
    try:
        async with httpx.AsyncClient(timeout=TIMEOUT) as client:
            resp = await client.post(
                f"{API_URL}/api/orders/{order_id}/cancel",
                headers=_headers(user_id),
            )
            resp.raise_for_status()
            return resp.json()
    except httpx.HTTPStatusError as exc:
        logger.error("cancel_order HTTP error: %s", exc)
        return {"error": f"Order cancellation failed ({exc.response.status_code})."}
    except Exception as exc:
        logger.error("cancel_order error: %s", exc)
        return {"error": "Could not cancel the order right now."}

"""
EataPay wallet skill functions for EATALYFT Jarvis.
All functions are async, return dicts, and never raise exceptions.
"""

import logging
import os

import httpx

logger = logging.getLogger(__name__)

API_URL: str = os.getenv("EATALYFT_API_URL", "https://api.eatalyft.cm")
SERVICE_KEY: str = os.getenv("JARVIS_SERVICE_KEY", "")
TIMEOUT = 15.0


def _headers(user_id: str = "", role: str = "user") -> dict:
    return {
        "Authorization": f"Bearer {SERVICE_KEY}",
        "X-User-Id": user_id,
        "X-User-Role": role,
        "Content-Type": "application/json",
    }


async def get_balance(user_id: str) -> dict:
    """Fetch the current EataPay wallet balance for a user.

    Args:
        user_id: Firebase UID of the user.

    Returns:
        A dict with balance_xaf and currency, or {"error": "..."}.
    """
    try:
        async with httpx.AsyncClient(timeout=TIMEOUT) as client:
            resp = await client.get(
                f"{API_URL}/api/v1/wallet/balance",
                headers=_headers(user_id),
                params={"user_id": user_id},
            )
            resp.raise_for_status()
            return resp.json()
    except httpx.HTTPStatusError as exc:
        logger.error("get_balance HTTP error: %s", exc)
        return {"error": f"Could not fetch wallet balance ({exc.response.status_code})."}
    except Exception as exc:
        logger.error("get_balance error: %s", exc)
        return {"error": "Could not connect to the wallet service."}


async def get_transactions(user_id: str, limit: int = 5) -> dict:
    """Fetch recent wallet transactions for a user.

    Args:
        user_id: Firebase UID of the user.
        limit:   Maximum number of transactions to return (default 5).

    Returns:
        A dict with a list of transactions (amount, type, date, description),
        or {"error": "..."}.
    """
    try:
        async with httpx.AsyncClient(timeout=TIMEOUT) as client:
            resp = await client.get(
                f"{API_URL}/api/v1/wallet/transactions",
                headers=_headers(user_id),
                params={"user_id": user_id, "limit": limit},
            )
            resp.raise_for_status()
            return resp.json()
    except httpx.HTTPStatusError as exc:
        logger.error("get_transactions HTTP error: %s", exc)
        return {"error": f"Could not fetch transactions ({exc.response.status_code})."}
    except Exception as exc:
        logger.error("get_transactions error: %s", exc)
        return {"error": "Could not load transaction history."}

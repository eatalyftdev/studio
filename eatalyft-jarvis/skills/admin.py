"""
Admin analytics skill functions for EATALYFT Jarvis.
All functions are async, return dicts, and never raise exceptions.
Admin role only.
"""

import logging
import os
from datetime import date

import httpx

logger = logging.getLogger(__name__)

API_URL: str = os.getenv("EATALYFT_API_URL", "https://api.eatalyft.cm")
SERVICE_KEY: str = os.getenv("JARVIS_SERVICE_KEY", "")
TIMEOUT = 15.0


def _headers() -> dict:
    return {
        "Authorization": f"Bearer {SERVICE_KEY}",
        "X-User-Role": "admin",
        "Content-Type": "application/json",
    }


async def get_system_health() -> dict:
    """Get the health status of all EATALYFT backend services.

    Returns:
        A dict mapping service names to "ok" or "error", or {"error": "..."}.
    """
    try:
        async with httpx.AsyncClient(timeout=TIMEOUT) as client:
            resp = await client.get(f"{API_URL}/api/admin/health", headers=_headers())
            resp.raise_for_status()
            return resp.json()
    except Exception as exc:
        logger.error("get_system_health error: %s", exc)
        return {"error": "Could not fetch system health."}


async def get_daily_report(report_date: str | None = None) -> dict:
    """Get the daily business report for a specific date.

    Args:
        report_date: ISO date string "YYYY-MM-DD". Defaults to today.

    Returns:
        A dict with rides, orders, revenue, new_users counts, or {"error": "..."}.
    """
    params: dict = {}
    if report_date:
        params["date"] = report_date
    try:
        async with httpx.AsyncClient(timeout=TIMEOUT) as client:
            resp = await client.get(
                f"{API_URL}/api/admin/reports/daily",
                headers=_headers(),
                params=params,
            )
            resp.raise_for_status()
            return resp.json()
    except Exception as exc:
        logger.error("get_daily_report error: %s", exc)
        return {"error": "Could not fetch the daily report."}


async def get_weekly_report() -> dict:
    """Get the rolling 7-day business summary.

    Returns:
        A dict with weekly totals for rides, orders, revenue, and growth %,
        or {"error": "..."}.
    """
    try:
        async with httpx.AsyncClient(timeout=TIMEOUT) as client:
            resp = await client.get(
                f"{API_URL}/api/admin/reports/weekly", headers=_headers()
            )
            resp.raise_for_status()
            return resp.json()
    except Exception as exc:
        logger.error("get_weekly_report error: %s", exc)
        return {"error": "Could not fetch the weekly report."}


async def get_anomalies(severity: str = "all") -> dict:
    """Retrieve flagged anomalies from the platform monitoring system.

    Args:
        severity: Filter by severity — "all", "critical", "high", "medium", "low".

    Returns:
        A dict with a list of anomaly events, or {"error": "..."}.
    """
    try:
        async with httpx.AsyncClient(timeout=TIMEOUT) as client:
            resp = await client.get(
                f"{API_URL}/api/admin/anomalies",
                headers=_headers(),
                params={"severity": severity},
            )
            resp.raise_for_status()
            return resp.json()
    except Exception as exc:
        logger.error("get_anomalies error: %s", exc)
        return {"error": "Could not fetch anomaly data."}


async def get_active_drivers() -> dict:
    """Get a list of all currently online drivers and agents.

    Returns:
        A dict with driver list (id, name, location, status), or {"error": "..."}.
    """
    try:
        async with httpx.AsyncClient(timeout=TIMEOUT) as client:
            resp = await client.get(
                f"{API_URL}/api/admin/drivers/active", headers=_headers()
            )
            resp.raise_for_status()
            return resp.json()
    except Exception as exc:
        logger.error("get_active_drivers error: %s", exc)
        return {"error": "Could not fetch active drivers."}


async def get_business_metrics(period: str = "7d") -> dict:
    """Get key business metrics for a time period.

    Args:
        period: Time window — "1d", "7d", "30d", "90d", or "ytd".

    Returns:
        A dict with GMV, rides, orders, DAU, retention, or {"error": "..."}.
    """
    try:
        async with httpx.AsyncClient(timeout=TIMEOUT) as client:
            resp = await client.get(
                f"{API_URL}/api/admin/metrics",
                headers=_headers(),
                params={"period": period},
            )
            resp.raise_for_status()
            return resp.json()
    except Exception as exc:
        logger.error("get_business_metrics error: %s", exc)
        return {"error": "Could not fetch business metrics."}


async def get_top_routes(limit: int = 5) -> dict:
    """Get the most popular ride and delivery routes.

    Args:
        limit: Number of top routes to return (default 5).

    Returns:
        A dict with ranked route list (origin, destination, count), or {"error": "..."}.
    """
    try:
        async with httpx.AsyncClient(timeout=TIMEOUT) as client:
            resp = await client.get(
                f"{API_URL}/api/admin/analytics/top-routes",
                headers=_headers(),
                params={"limit": limit},
            )
            resp.raise_for_status()
            return resp.json()
    except Exception as exc:
        logger.error("get_top_routes error: %s", exc)
        return {"error": "Could not fetch top routes."}


async def refund_user(user_id: str, amount_xaf: int, reason: str) -> dict:
    """Issue a manual refund to a user's EataPay wallet.

    Args:
        user_id:    Firebase UID of the user to refund.
        amount_xaf: Refund amount in XAF (Central African Francs).
        reason:     Human-readable reason for the refund (for audit log).

    Returns:
        A dict with transaction_id and new_balance_xaf, or {"error": "..."}.
    """
    try:
        async with httpx.AsyncClient(timeout=TIMEOUT) as client:
            resp = await client.post(
                f"{API_URL}/api/admin/wallet/refund",
                headers=_headers(),
                json={"user_id": user_id, "amount_xaf": amount_xaf, "reason": reason},
            )
            resp.raise_for_status()
            return resp.json()
    except httpx.HTTPStatusError as exc:
        logger.error("refund_user HTTP error: %s", exc)
        return {"error": f"Refund failed ({exc.response.status_code})."}
    except Exception as exc:
        logger.error("refund_user error: %s", exc)
        return {"error": "Could not process the refund right now."}

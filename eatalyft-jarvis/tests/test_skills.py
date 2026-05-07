"""
Unit tests for EATALYFT skill functions.
All external HTTP calls are mocked.
"""

import pytest
from unittest.mock import AsyncMock, patch, MagicMock


@pytest.mark.asyncio
async def test_book_ride_success():
    from skills.rides import book_ride

    mock_resp = MagicMock()
    mock_resp.raise_for_status = MagicMock()
    mock_resp.json.return_value = {
        "ride_id": "ride_001",
        "estimated_fare_xaf": 3500,
        "eta_minutes": 7,
    }

    with patch("httpx.AsyncClient") as mock_client:
        mock_client.return_value.__aenter__.return_value.post = AsyncMock(
            return_value=mock_resp
        )
        result = await book_ride("user_123", "Akwa, Douala", "Bonaberi, Douala")

    assert result["ride_id"] == "ride_001"
    assert "estimated_fare_xaf" in result


@pytest.mark.asyncio
async def test_book_ride_http_error():
    import httpx
    from skills.rides import book_ride

    with patch("httpx.AsyncClient") as mock_client:
        mock_resp = MagicMock()
        mock_resp.status_code = 503
        mock_resp.text = "Service Unavailable"
        mock_client.return_value.__aenter__.return_value.post = AsyncMock(
            side_effect=httpx.HTTPStatusError("err", request=MagicMock(), response=mock_resp)
        )
        result = await book_ride("user_123", "A", "B")

    assert "error" in result


@pytest.mark.asyncio
async def test_get_balance_success():
    from skills.wallet import get_balance

    mock_resp = MagicMock()
    mock_resp.raise_for_status = MagicMock()
    mock_resp.json.return_value = {"balance_xaf": 12500, "currency": "XAF"}

    with patch("httpx.AsyncClient") as mock_client:
        mock_client.return_value.__aenter__.return_value.get = AsyncMock(
            return_value=mock_resp
        )
        result = await get_balance("user_123")

    assert result["balance_xaf"] == 12500


@pytest.mark.asyncio
async def test_search_restaurants_success():
    from skills.food import search_restaurants

    mock_resp = MagicMock()
    mock_resp.raise_for_status = MagicMock()
    mock_resp.json.return_value = {
        "restaurants": [{"id": "r1", "name": "Chez Maman", "cuisine": "African"}]
    }

    with patch("httpx.AsyncClient") as mock_client:
        mock_client.return_value.__aenter__.return_value.get = AsyncMock(
            return_value=mock_resp
        )
        result = await search_restaurants(city="Douala")

    assert len(result["restaurants"]) == 1


@pytest.mark.asyncio
async def test_track_parcel_error_handled():
    from skills.parcels import track_parcel

    with patch("httpx.AsyncClient") as mock_client:
        mock_client.return_value.__aenter__.return_value.get = AsyncMock(
            side_effect=Exception("Connection refused")
        )
        result = await track_parcel("parcel_xyz")

    assert "error" in result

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
        post = AsyncMock(return_value=mock_resp)
        mock_client.return_value.__aenter__.return_value.post = post
        result = await book_ride(
            "user_123", "Akwa, Douala", "Bonaberi, Douala",
            origin_coords={"latitude": 4.05, "longitude": 9.7},
            destination_coords={"latitude": 4.07, "longitude": 9.68},
            fare=3500,
        )

    assert result["ride_id"] == "ride_001"
    assert "estimated_fare_xaf" in result
    called_url = post.call_args[0][0]
    assert called_url.endswith("/api/v1/rides/request")


@pytest.mark.asyncio
async def test_book_ride_needs_coords():
    from skills.rides import book_ride

    result = await book_ride("user_123", "Akwa, Douala", "Bonaberi, Douala")
    assert "error" in result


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
        result = await book_ride(
            "user_123", "A", "B",
            origin_coords={"latitude": 4.0, "longitude": 9.0},
            destination_coords={"latitude": 4.1, "longitude": 9.1},
            fare=2000,
        )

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


@pytest.mark.asyncio
async def test_book_parcel_hits_v1_send():
    from skills.parcels import book_parcel

    mock_resp = MagicMock()
    mock_resp.raise_for_status = MagicMock()
    mock_resp.json.return_value = {"parcel_id": "p1", "status": "requested"}

    with patch("httpx.AsyncClient") as mock_client:
        post = AsyncMock(return_value=mock_resp)
        mock_client.return_value.__aenter__.return_value.post = post
        result = await book_parcel(
            "user_1", "Akwa", "Bonaberi", "237600000000", 1.5, "Books",
            sender_coords={"lat": 4.05, "lng": 9.7},
            receiver_coords={"lat": 4.07, "lng": 9.68},
            price=2500,
        )

    assert result["parcel_id"] == "p1"
    assert post.call_args[0][0].endswith("/api/v1/parcels/send")


@pytest.mark.asyncio
async def test_place_order_hits_v1_orders():
    from skills.food import place_order

    mock_resp = MagicMock()
    mock_resp.raise_for_status = MagicMock()
    mock_resp.json.return_value = {"order_id": "o1"}

    with patch("httpx.AsyncClient") as mock_client:
        post = AsyncMock(return_value=mock_resp)
        mock_client.return_value.__aenter__.return_value.post = post
        result = await place_order(
            "user_1", "r1",
            [{"name": "Ndole", "qty": 2, "price": 1500}],
            "Akwa, Douala",
        )

    assert result["order_id"] == "o1"
    sent = post.call_args[1]["json"]
    assert post.call_args[0][0].endswith("/api/v1/orders")
    assert sent["items"][0]["qty"] == 2

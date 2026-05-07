"""
Tool registry — maps roles to the skill functions they are allowed to call.
"""

from skills import rides, food, parcels, wallet, admin

ROLE_TOOLS: dict[str, list] = {
    "user": [
        rides.book_ride,
        rides.get_ride_status,
        rides.cancel_ride,
        rides.get_nearby_drivers,
        food.search_restaurants,
        food.get_menu,
        food.place_order,
        food.track_order,
        food.cancel_order,
        parcels.book_parcel,
        parcels.track_parcel,
        parcels.get_parcel_eta,
        wallet.get_balance,
        wallet.get_transactions,
    ],
    "driver": [
        rides.get_ride_status,
        wallet.get_balance,
        wallet.get_transactions,
    ],
    "admin": [
        rides.book_ride,
        rides.get_ride_status,
        rides.cancel_ride,
        rides.get_nearby_drivers,
        food.search_restaurants,
        food.get_menu,
        food.place_order,
        food.track_order,
        food.cancel_order,
        parcels.book_parcel,
        parcels.track_parcel,
        parcels.get_parcel_eta,
        wallet.get_balance,
        wallet.get_transactions,
        admin.get_system_health,
        admin.get_daily_report,
        admin.get_weekly_report,
        admin.get_anomalies,
        admin.get_active_drivers,
        admin.get_business_metrics,
        admin.get_top_routes,
        admin.refund_user,
    ],
}


def get_tools_for_role(role: str) -> list:
    """Return the list of callable skill functions available to a given role.

    Args:
        role: One of "user", "driver", or "admin".

    Returns:
        A list of async callables.
    """
    return ROLE_TOOLS.get(role, ROLE_TOOLS["user"])

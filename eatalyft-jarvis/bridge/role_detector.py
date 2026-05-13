"""
Detect the Jarvis role (admin | driver | user) for an incoming WhatsApp message.
Priority: ADMIN_PHONE env var → Redis profile → default "user"
"""

import logging
import os
from typing import TYPE_CHECKING

if TYPE_CHECKING:
    from bridge.session import SessionManager

logger = logging.getLogger(__name__)

ADMIN_PHONE: str = os.getenv("ADMIN_PHONE", "")


async def detect_role(phone: str, session: "SessionManager") -> str:
    """Return the role string for a given phone number.

    Args:
        phone: The caller's WhatsApp phone number (e.g. "237XXXXXXXXX").
        session: An active SessionManager for Redis lookups.

    Returns:
        One of "admin", "driver", or "user".
    """
    if ADMIN_PHONE and phone == ADMIN_PHONE:
        return "admin"

    profile = await session.get_user_profile(phone)
    role = profile.get("role", "user")

    if role not in {"admin", "driver", "vendor", "agent", "user"}:
        role = "user"

    return role

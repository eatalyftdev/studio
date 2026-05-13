"""
WhatsApp message formatter — converts Jarvis text responses into
WhatsApp-friendly strings (emoji bullets, length limits, etc.).
"""

import re

MAX_WA_TEXT = 4096


def format_response(text: str) -> str:
    """Clean and truncate a Jarvis response for WhatsApp delivery.

    Args:
        text: Raw LLM response text.

    Returns:
        A WhatsApp-safe string of at most MAX_WA_TEXT characters.
    """
    text = text.strip()
    text = re.sub(r"\n{3,}", "\n\n", text)
    if len(text) > MAX_WA_TEXT:
        text = text[: MAX_WA_TEXT - 3] + "..."
    return text


def build_welcome_buttons() -> list[dict]:
    """Return the default quick-action buttons for new users."""
    return [
        {"id": "book_ride", "title": "Book a Ride"},
        {"id": "order_food", "title": "Order Food"},
        {"id": "track_order", "title": "Track Order"},
    ]


BUTTON_TO_TEXT: dict[str, str] = {
    "book_ride": "I want to book a ride.",
    "order_food": "I want to order food.",
    "track_order": "I want to track my order.",
    "check_wallet": "Show me my wallet balance.",
    "send_parcel": "I want to send a parcel.",
}


def button_id_to_text(button_id: str) -> str:
    """Convert a WhatsApp button reply ID to a natural-language phrase.

    Args:
        button_id: The interactive button reply ID sent by the user.

    Returns:
        A human-readable sentence the agent can understand.
    """
    return BUTTON_TO_TEXT.get(button_id, button_id.replace("_", " "))

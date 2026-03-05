"""
Pushover notification module.
Sends push notifications with accident frame images to registered devices.
"""

import os
import base64
import requests
from dotenv import load_dotenv

# Load .env from project root (one level up from Backend/)
load_dotenv(os.path.join(os.path.dirname(os.path.dirname(__file__)), ".env"))

PUSHOVER_API = "https://api.pushover.net/1/messages.json"
PUSHOVER_TOKEN = os.getenv("PUSHOVER_TOKEN", "")
PUSHOVER_USER = os.getenv("PUSHOVER_USER", "")

print(f"[notifier] PUSHOVER_TOKEN = '{PUSHOVER_TOKEN[:8]}...' (len={len(PUSHOVER_TOKEN)})")
print(f"[notifier] PUSHOVER_USER  = '{PUSHOVER_USER[:8]}...' (len={len(PUSHOVER_USER)})")


def send_accident_notification(
    image_b64: str,
    latitude: float,
    longitude: float,
    timestamp: str,
    confidence: float,
    frame_number: int,
) -> dict:
    """
    Send a Pushover notification with the accident frame image.

    Returns dict with 'success' boolean and 'message' string.
    """
    if not PUSHOVER_TOKEN or not PUSHOVER_USER:
        print(f"[notifier] ❌ Credentials missing! TOKEN='{PUSHOVER_TOKEN}' USER='{PUSHOVER_USER}'")
        return {"success": False, "message": "Pushover credentials not configured in .env"}

    print(f"[notifier] 📍 Location: {latitude}, {longitude}")
    print(f"[notifier] 🕐 Time: {timestamp}")
    print(f"[notifier] 📊 Confidence: {confidence}")
    print(f"[notifier] 🎞️ Frame: {frame_number}")
    print(f"[notifier] 📷 Image size: {len(image_b64)} chars")

    # Build Google Maps URL
    maps_url = f"https://maps.google.com/?q={latitude},{longitude}"

    # Build HTML message (Pushover supports HTML)
    message = (
        f"🚨 <b>Accident Detected!</b>\n\n"
        f"📍 Location: <b>{latitude:.6f}, {longitude:.6f}</b>\n"
        f"🕐 Time: <b>{timestamp}</b>\n"
        f"📊 Confidence: <b>{confidence:.0%}</b>\n"
        f"🎞️ Frame: #{frame_number}\n\n"
        f"🗺️ <a href=\"{maps_url}\">View on Google Maps</a>"
    )

    # Decode base64 image to bytes for attachment
    image_bytes = base64.b64decode(image_b64)

    try:
        print(f"[notifier] 📤 Sending to Pushover...")
        response = requests.post(
            PUSHOVER_API,
            data={
                "token": PUSHOVER_TOKEN,
                "user": PUSHOVER_USER,
                "message": message,
                "title": "⚠️ Accident Alert",
                "priority": 1,
                "html": 1,
                "url": maps_url,
                "url_title": "Open in Google Maps",
                "sound": "siren",
            },
            files={
                "attachment": ("accident.jpg", image_bytes, "image/jpeg"),
            },
            timeout=10,
        )

        print(f"[notifier] Response status: {response.status_code}")
        print(f"[notifier] Response body: {response.text}")

        if response.status_code == 200 and response.json().get("status") == 1:
            print("[notifier] ✅ Notification sent successfully!")
            return {"success": True, "message": "Notification sent!"}
        else:
            print(f"[notifier] ❌ Pushover error: {response.text}")
            return {"success": False, "message": f"Pushover error: {response.text}"}

    except requests.RequestException as e:
        print(f"[notifier] ❌ Network error: {e}")
        return {"success": False, "message": f"Network error: {str(e)}"}


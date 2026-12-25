import json
import os
import hmac
import hashlib
import base64
from pathlib import Path
from typing import Dict, Any, Optional
from sqlalchemy.orm import Session
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import ec

try:
    from pywebpush import webpush, WebPushException
except ImportError:  # Push delivery is optional in local/test environments.
    webpush = None

    class WebPushException(Exception):
        pass

from app.core.config import settings
from app.models.reminder import PushSubscription

VAPID_KEYS_FILE = Path(__file__).resolve().parent.parent.parent / "vapid_keys.json"
VAPID_CLAIMS = {"sub": os.getenv("VAPID_SUBJECT", "mailto:support@fittrack.ai")}


def _load_or_create_vapid_keys() -> Dict[str, str]:
    env_pub = os.getenv("VAPID_PUBLIC_KEY")
    env_priv = os.getenv("VAPID_PRIVATE_KEY")
    if env_pub and env_priv:
        return {"public_key": env_pub, "private_pem": env_priv}

    if VAPID_KEYS_FILE.exists():
        try:
            with open(VAPID_KEYS_FILE, "r", encoding="utf-8") as f:
                data = json.load(f)
                if data.get("public_key") and data.get("private_pem"):
                    return data
        except Exception:
            pass

    # Generate standards-compatible P-256 VAPID keys using cryptography directly.
    # This keeps API startup and local tests working when optional push delivery
    # packages are not installed; pywebpush is still used when available.
    private_key = ec.generate_private_key(ec.SECP256R1())
    raw_pub = private_key.public_key().public_bytes(
        serialization.Encoding.X962,
        serialization.PublicFormat.UncompressedPoint,
    )
    public_key = base64.urlsafe_b64encode(raw_pub).rstrip(b"=").decode("ascii")
    private_pem = private_key.private_bytes(
        serialization.Encoding.PEM,
        serialization.PrivateFormat.PKCS8,
        serialization.NoEncryption(),
    ).decode("utf-8")

    data = {"public_key": public_key, "private_pem": private_pem}
    try:
        with open(VAPID_KEYS_FILE, "w", encoding="utf-8") as f:
            json.dump(data, f, indent=2)
    except Exception as e:
        print("Warning: could not persist VAPID keys:", e)
    return data


_VAPID_KEYS = _load_or_create_vapid_keys()


def get_vapid_public_key() -> str:
    return _VAPID_KEYS["public_key"]


def create_action_token(user_id: int, reminder_id: int) -> str:
    payload = f"{user_id}:{reminder_id}".encode("utf-8")
    sig = hmac.new(settings.SECRET_KEY.encode("utf-8"), payload, hashlib.sha256).hexdigest().encode("utf-8")
    return base64.urlsafe_b64encode(payload + b"." + sig).decode("utf-8")


def verify_action_token(token: str, user_id: int, reminder_id: int) -> bool:
    try:
        decoded = base64.urlsafe_b64decode(token.encode("utf-8"))
        payload, sig = decoded.split(b".", 1)
        expected_payload = f"{user_id}:{reminder_id}".encode("utf-8")
        if not hmac.compare_digest(payload, expected_payload):
            return False
        expected_sig = hmac.new(settings.SECRET_KEY.encode("utf-8"), payload, hashlib.sha256).hexdigest().encode("utf-8")
        return hmac.compare_digest(sig, expected_sig)
    except Exception:
        return False


def send_push_to_user(db: Session, user_id: int, payload: Dict[str, Any]) -> int:
    subscriptions = db.query(PushSubscription).filter(PushSubscription.user_id == user_id).all()
    if not subscriptions or webpush is None:
        return 0

    sent_count = 0
    stale_ids = []
    private_key_pem = _VAPID_KEYS["private_pem"]

    for sub in subscriptions:
        sub_info = {
            "endpoint": sub.endpoint,
            "keys": {
                "p256dh": sub.p256dh,
                "auth": sub.auth,
            },
        }
        try:
            webpush(
                subscription_info=sub_info,
                data=json.dumps(payload),
                vapid_private_key=private_key_pem,
                vapid_claims=VAPID_CLAIMS.copy(),
                ttl=3600,
            )
            sent_count += 1
        except WebPushException as ex:
            status_code = getattr(getattr(ex, "response", None), "status_code", None)
            if status_code in (404, 410):
                stale_ids.append(sub.id)
            else:
                print(f"WebPush warning for sub {sub.id}: {ex}")
        except Exception as ex:
            print(f"WebPush error for sub {sub.id}: {ex}")

    if stale_ids:
        db.query(PushSubscription).filter(PushSubscription.id.in_(stale_ids)).delete(synchronize_session=False)
        db.commit()

    return sent_count

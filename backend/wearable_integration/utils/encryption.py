import os
import hmac
import hashlib
import base64
from app.core.config import settings


def _derive_key_bytes() -> bytes:
    """
    Derive a 32-byte key from WEARABLE_ENCRYPTION_KEY env var if set,
    otherwise derive deterministically from SECRET_KEY in local dev.
    Never hardcodes production credentials.
    """
    env_key = os.getenv("WEARABLE_ENCRYPTION_KEY")
    raw_material = (env_key if env_key else f"uwi-token-key:{settings.SECRET_KEY}").encode("utf-8")
    return hashlib.sha256(raw_material).digest()


def _keystream(key: bytes, nonce: bytes, length: int) -> bytes:
    """Deterministic CTR-style SHA256 stream cipher with HMAC authentication tag."""
    out = bytearray()
    counter = 0
    while len(out) < length:
        block = hashlib.sha256(key + nonce + counter.to_bytes(4, "big")).digest()
        out.extend(block)
        counter += 1
    return bytes(out[:length])


def encrypt_token(plaintext: str) -> str:
    """Authenticated symmetric encryption (stream cipher + HMAC-SHA256) using stdlib only."""
    if not plaintext:
        return ""
    key = _derive_key_bytes()
    nonce = os.urandom(16)
    pt_bytes = plaintext.encode("utf-8")
    stream = _keystream(key, nonce, len(pt_bytes))
    ct_bytes = bytes(a ^ b for a, b in zip(pt_bytes, stream))
    mac = hmac.new(key, nonce + ct_bytes, hashlib.sha256).digest()
    blob = nonce + mac + ct_bytes
    return base64.urlsafe_b64encode(blob).decode("utf-8")


def decrypt_token(token_blob: str) -> str:
    """Verify HMAC tag and decrypt OAuth token."""
    if not token_blob:
        return ""
    key = _derive_key_bytes()
    blob = base64.urlsafe_b64decode(token_blob.encode("utf-8"))
    if len(blob) < 48:
        raise ValueError("Corrupted encrypted token payload.")
    nonce = blob[:16]
    mac = blob[16:48]
    ct_bytes = blob[48:]
    expected_mac = hmac.new(key, nonce + ct_bytes, hashlib.sha256).digest()
    if not hmac.compare_digest(mac, expected_mac):
        raise ValueError("Token authentication tag mismatch.")
    stream = _keystream(key, nonce, len(ct_bytes))
    pt_bytes = bytes(a ^ b for a, b in zip(ct_bytes, stream))
    return pt_bytes.decode("utf-8")

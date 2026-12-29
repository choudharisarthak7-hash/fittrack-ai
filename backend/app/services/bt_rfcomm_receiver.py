"""
Windows Bluetooth RFCOMM Receiver (Android -> Windows Direct Transport)
-----------------------------------------------------------------------
Uses Python stdlib `socket.AF_BLUETOOTH` / `BTPROTO_RFCOMM` (no pybluez/winrt needed).
This transport is strictly for phone-to-laptop sync and is completely separate from
the smartwatch-to-phone BLE GATT connection.

Security & Idempotency:
  - Length-prefixed UTF-8 JSON framing (4-byte big-endian unsigned int, max 1 MiB).
  - Unauthenticated requests are allowed ONLY for `type="ping"` (read-only probe).
  - All data/device/status/unlink operations require a valid, non-revoked opaque
    `device_token` (`ftd_...`), verified by SHA-256 hash against `wearable_account_links`.
  - Health sync payloads reuse the exact same ingestion & idempotency pipeline as
    HTTP `POST /api/v1/health-sync` with `transport="bluetooth"`.

Note:
  - This installed APK (v0.6.0-phase6-dev) does NOT yet include an RFCOMM client.
    Sending data over Bluetooth requires rebuilding the Android app with a matching
    RFCOMM client.
  - Win32 SDP UUID advertisement via WSASetServiceW is not registered automatically;
    clients can connect directly to the configured RFCOMM channel (default 4) or an
    SDP helper can be added alongside the Android rebuild.

Standalone run:
  cd backend && python -m app.services.bt_rfcomm_receiver --channel 4
"""

from __future__ import annotations

import argparse
import hashlib
import hmac
import json
import os
import signal
import socket
import struct
import threading
import time
from typing import Any, Callable, Dict, Optional

from pydantic import ValidationError
from sqlalchemy.orm import Session

from app.db.session import SessionLocal
from app.models.user import User
from app.models.wearable import WearableAccountLink
from app.services.hybrid_transport import (
    BT_DEFAULT_CHANNEL,
    BT_SERVICE_UUID,
    transport_state,
    utcnow_iso,
)

MAX_FRAME_BYTES = 1_048_576  # 1 MiB safety cap
CLIENT_SOCKET_TIMEOUT_SEC = 30.0
HEADER_STRUCT = struct.Struct("!I")


def _hash_token(raw_token: str) -> str:
    return hashlib.sha256(raw_token.strip().encode("utf-8")).hexdigest()


def encode_frame(payload: Dict[str, Any]) -> bytes:
    raw = json.dumps(payload, separators=(",", ":")).encode("utf-8")
    if len(raw) > MAX_FRAME_BYTES:
        raise ValueError(f"Frame exceeds maximum size of {MAX_FRAME_BYTES} bytes.")
    return HEADER_STRUCT.pack(len(raw)) + raw


def _recv_exact(sock: socket.socket, n: int) -> Optional[bytes]:
    buf = bytearray()
    while len(buf) < n:
        chunk = sock.recv(n - len(buf))
        if not chunk:
            return None if len(buf) == 0 else bytes(buf)
        buf.extend(chunk)
    return bytes(buf)


def read_frame(sock: socket.socket, max_bytes: int = MAX_FRAME_BYTES) -> tuple[Optional[bytes], Optional[str]]:
    """Read one length-prefixed frame. Returns (raw_json_bytes, error_kind)."""
    header = _recv_exact(sock, HEADER_STRUCT.size)
    if header is None:
        return None, "eof"
    if len(header) < HEADER_STRUCT.size:
        return None, "truncated_header"
    (length,) = HEADER_STRUCT.unpack(header)
    if length == 0:
        return None, "empty"
    if length > max_bytes:
        return None, "too_large"
    body = _recv_exact(sock, length)
    if body is None or len(body) < length:
        return None, "truncated_body"
    return body, None


def _authenticate_device_token(db: Session, raw_token: Any) -> tuple[Optional[User], Optional[WearableAccountLink], Optional[str]]:
    if not isinstance(raw_token, str) or not raw_token.strip():
        return None, None, "Authentication device_token is required."
    clean = raw_token.strip()
    token_hash = _hash_token(clean)
    link = (
        db.query(WearableAccountLink)
        .filter(WearableAccountLink.token_hash == token_hash)
        .first()
    )
    if not link or not hmac.compare_digest(link.token_hash, token_hash):
        return None, None, "Invalid or unknown device token."
    if not link.is_active or link.revoked_at is not None:
        return None, None, "Device token has been revoked. Please re-link via QR code."
    user = db.query(User).filter(User.id == link.user_id).first()
    if not user:
        return None, None, "Account not found for device token."
    return user, link, None


def process_bt_envelope(raw_bytes: bytes, db_factory: Callable[[], Session] = SessionLocal) -> Dict[str, Any]:
    """Validate, authenticate, and dispatch a single Bluetooth RFCOMM JSON envelope."""
    try:
        envelope = json.loads(raw_bytes.decode("utf-8"))
    except Exception:
        return {"ok": False, "status": 400, "detail": "Invalid UTF-8 JSON envelope."}

    if not isinstance(envelope, dict):
        return {"ok": False, "status": 400, "detail": "Envelope must be a JSON object."}

    msg_type = str(envelope.get("type") or "").strip().lower()
    if not msg_type:
        return {"ok": False, "status": 400, "detail": "Missing envelope 'type'."}

    if msg_type == "ping":
        return {
            "ok": True,
            "status": 200,
            "transport": "bluetooth",
            "service": "fittrack-ai",
            "api_version": "v1",
            "protocol_version": 1,
            "service_uuid": BT_SERVICE_UUID,
            "timestamp": utcnow_iso(),
        }

    # Import lazily to avoid circular imports with FastAPI router registration.
    from app.routers.wearable_v1 import (
        HealthSyncPayloadIn,
        WearableAuthContext,
        WearableDeviceRequest,
        build_health_sync_status,
        ingest_health_sync_payload,
        revoke_link_for_auth,
        upsert_v1_device,
    )
    from fastapi import HTTPException

    db = db_factory()
    try:
        user, link, auth_err = _authenticate_device_token(db, envelope.get("token"))
        if auth_err is not None or user is None or link is None:
            return {"ok": False, "status": 401, "detail": auth_err or "Unauthorized."}

        auth = WearableAuthContext(user=user, connection=link, via_device_token=True)
        payload = envelope.get("payload")
        if msg_type == "health_sync":
            if not isinstance(payload, dict):
                return {"ok": False, "status": 422, "detail": "'payload' must be a JSON object."}
            try:
                parsed = HealthSyncPayloadIn(**payload)
            except ValidationError as exc:
                return {"ok": False, "status": 422, "detail": f"Invalid health_sync payload: {exc.errors()[:2]}"}
            idem_hdr = envelope.get("idempotency_key")
            idem_str = str(idem_hdr).strip() if isinstance(idem_hdr, str) and idem_hdr.strip() else None
            try:
                res = ingest_health_sync_payload(
                    payload=parsed,
                    idempotency_key_header=idem_str,
                    auth=auth,
                    db=db,
                    transport="bluetooth",
                )
            except HTTPException as exc:
                return {"ok": False, "status": exc.status_code, "detail": str(exc.detail)}
            transport_state.record_activity("bluetooth", reason="bt_health_sync")
            return {"ok": True, "status": 200, "transport": "bluetooth", "data": res}

        if msg_type == "register_device":
            if not isinstance(payload, dict):
                return {"ok": False, "status": 422, "detail": "'payload' must be a JSON object."}
            try:
                dev_req = WearableDeviceRequest(**payload)
            except ValidationError as exc:
                return {"ok": False, "status": 422, "detail": f"Invalid device payload: {exc.errors()[:2]}"}
            try:
                res = upsert_v1_device(payload=dev_req, auth=auth, db=db, transport="bluetooth")
            except HTTPException as exc:
                return {"ok": False, "status": exc.status_code, "detail": str(exc.detail)}
            transport_state.record_activity("bluetooth", reason="bt_register_device")
            return {"ok": True, "status": 200, "transport": "bluetooth", "data": res}

        if msg_type == "status":
            res = build_health_sync_status(user_id=user.id, db=db)
            return {"ok": True, "status": 200, "transport": "bluetooth", "data": res}

        if msg_type == "unlink":
            res = revoke_link_for_auth(auth=auth, db=db)
            return {"ok": True, "status": 200, "transport": "bluetooth", "data": res}

        return {"ok": False, "status": 400, "detail": f"Unsupported envelope type '{msg_type}'."}
    finally:
        db.close()


def handle_framed_stream(
    conn: socket.socket,
    db_factory: Callable[[], Session] = SessionLocal,
    on_frame: Optional[Callable[[bool], None]] = None,
    max_frames: int = 100,
) -> int:
    """Process one or more length-prefixed JSON envelopes on a stream socket."""
    processed = 0
    conn.settimeout(CLIENT_SOCKET_TIMEOUT_SEC)
    while processed < max_frames:
        raw, err = read_frame(conn)
        if err == "eof":
            break
        if err == "too_large":
            resp = {"ok": False, "status": 413, "detail": f"Frame exceeds {MAX_FRAME_BYTES} bytes."}
            conn.sendall(encode_frame(resp))
            if on_frame:
                on_frame(False)
            break
        if err is not None or raw is None:
            resp = {"ok": False, "status": 400, "detail": f"Malformed frame: {err}."}
            conn.sendall(encode_frame(resp))
            if on_frame:
                on_frame(False)
            break

        resp = process_bt_envelope(raw, db_factory=db_factory)
        conn.sendall(encode_frame(resp))
        processed += 1
        if on_frame:
            on_frame(bool(resp.get("ok")))
    return processed


class BluetoothRfcommReceiver:
    """Lifecycle-managed RFCOMM listener thread for Windows Bluetooth sync."""

    def __init__(
        self,
        db_factory: Callable[[], Session] = SessionLocal,
        channel: int = BT_DEFAULT_CHANNEL,
        adapter_address: str = "00:00:00:00:00:00",
    ):
        self._db_factory = db_factory
        self._channel = int(channel)
        self._adapter_address = adapter_address
        self._lock = threading.Lock()
        self._stop_event = threading.Event()
        self._server_sock: Optional[socket.socket] = None
        self._thread: Optional[threading.Thread] = None
        self._bound_address: Optional[str] = None
        self._frames_ok = 0
        self._frames_err = 0
        self._last_client_addr: Optional[str] = None
        self._last_error: Optional[str] = None
        self._started_at: Optional[str] = None

    @staticmethod
    def is_supported() -> bool:
        return hasattr(socket, "AF_BLUETOOTH") and hasattr(socket, "BTPROTO_RFCOMM")

    def status(self) -> Dict[str, Any]:
        with self._lock:
            running = bool(self._thread and self._thread.is_alive() and not self._stop_event.is_set())
            return {
                "supported": self.is_supported(),
                "running": running,
                "service_uuid": BT_SERVICE_UUID,
                "channel": self._channel,
                "adapter_address": self._bound_address,
                "started_at": self._started_at if running else None,
                "frames_ok": self._frames_ok,
                "frames_err": self._frames_err,
                "last_client_addr": self._last_client_addr,
                "last_error": self._last_error,
                "sdp_registered": False,
            }

    def start(self) -> Dict[str, Any]:
        if not self.is_supported():
            with self._lock:
                self._last_error = "This Python/OS environment does not support AF_BLUETOOTH RFCOMM sockets."
            raise RuntimeError(self._last_error)

        with self._lock:
            if self._thread and self._thread.is_alive() and not self._stop_event.is_set():
                return self.status()
            self._stop_event.clear()
            self._last_error = None
            sock = socket.socket(socket.AF_BLUETOOTH, socket.SOCK_STREAM, socket.BTPROTO_RFCOMM)
            try:
                sock.bind((self._adapter_address, self._channel))
                sock.listen(4)
                sock.settimeout(1.0)
                bound = sock.getsockname()
                self._bound_address = bound[0] if isinstance(bound, tuple) else str(bound)
            except OSError as exc:
                sock.close()
                self._last_error = str(exc)
                raise RuntimeError(f"Could not start Bluetooth RFCOMM receiver on channel {self._channel}: {exc}") from exc
            self._server_sock = sock
            self._started_at = utcnow_iso()
            self._thread = threading.Thread(target=self._serve_loop, name="FitTrack-BT-RFCOMM", daemon=True)
            self._thread.start()
        return self.status()

    def stop(self) -> Dict[str, Any]:
        with self._lock:
            self._stop_event.set()
            sock = self._server_sock
            thread = self._thread
            self._server_sock = None
        if sock is not None:
            try:
                sock.close()
            except OSError:
                pass
        if thread is not None and thread.is_alive():
            thread.join(timeout=3.0)
        with self._lock:
            self._thread = None
        return self.status()

    def _record_frame(self, ok: bool) -> None:
        with self._lock:
            if ok:
                self._frames_ok += 1
            else:
                self._frames_err += 1

    def _serve_loop(self) -> None:
        while not self._stop_event.is_set():
            with self._lock:
                sock = self._server_sock
            if sock is None:
                break
            try:
                conn, addr = sock.accept()
            except socket.timeout:
                continue
            except OSError as exc:
                if not self._stop_event.is_set():
                    with self._lock:
                        self._last_error = str(exc)
                break
            client_label = addr[0] if isinstance(addr, tuple) and addr else str(addr)
            with self._lock:
                self._last_client_addr = client_label
            t = threading.Thread(
                target=self._handle_client,
                args=(conn,),
                name=f"FitTrack-BT-Client-{client_label}",
                daemon=True,
            )
            t.start()

    def _handle_client(self, conn: socket.socket) -> None:
        try:
            handle_framed_stream(conn, db_factory=self._db_factory, on_frame=self._record_frame)
        except OSError as exc:
            with self._lock:
                self._last_error = str(exc)
        finally:
            try:
                conn.close()
            except OSError:
                pass


bt_receiver = BluetoothRfcommReceiver(
    db_factory=SessionLocal,
    channel=BT_DEFAULT_CHANNEL,
)


def main() -> None:
    parser = argparse.ArgumentParser(description="FitTrack AI Windows Bluetooth RFCOMM Receiver")
    parser.add_argument("--channel", type=int, default=BT_DEFAULT_CHANNEL, help="RFCOMM channel (1-30)")
    args = parser.parse_args()

    from app.db.session import engine
    from app.services.hybrid_transport import ensure_wearable_transport_upgrades

    ensure_wearable_transport_upgrades(engine)
    receiver = BluetoothRfcommReceiver(db_factory=SessionLocal, channel=args.channel)
    st = receiver.start()
    print(f"Bluetooth RFCOMM receiver listening on {st['adapter_address']} channel {st['channel']} (UUID {st['service_uuid']})")

    stop = False

    def _handle_sig(_sig, _frame):
        nonlocal stop
        stop = True

    signal.signal(signal.SIGINT, _handle_sig)
    if hasattr(signal, "SIGTERM"):
        signal.signal(signal.SIGTERM, _handle_sig)

    try:
        while not stop:
            time.sleep(0.5)
    finally:
        receiver.stop()
        print("Bluetooth RFCOMM receiver stopped.")


if __name__ == "__main__":
    main()

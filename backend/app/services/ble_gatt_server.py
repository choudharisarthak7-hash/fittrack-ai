"""
Windows BLE GATT Health Data Receiver (Android -> Windows Direct Transport)
---------------------------------------------------------------------------
Hosts the canonical FitTrack AI BLE GATT server (`7f8e4a10-6b3c-4d2e-9a51-00f177ac0010`)
using native Windows WinRT `GattServiceProvider` via `winrt-Windows.*` packages.

Requires NO internet, NO Wi-Fi, and NO React dev server. Runs either:
  1. Standalone CLI process: `cd backend && python -m app.services.ble_gatt_server`
  2. Lifecycle-managed background thread inside FastAPI (Start/Stop API or BLE_GATT_ENABLED=1)

Reuses existing FitTrack AI authentication (`WearableAccountLink` SHA-256 device tokens),
validation, deduplication, `WearableHealthRecord`, and `WearableSyncLog`.
"""

from __future__ import annotations

import argparse
import asyncio
import logging
import os
import signal
import sys
import threading
import time
import uuid
from collections import deque
from typing import Any, Callable, Deque, Dict, List, Optional

from sqlalchemy.orm import Session

from app.db.session import SessionLocal
from app.services.ble_gatt_protocol import (
    BLE_GATT_CHAR_ACK_UUID,
    BLE_GATT_CHAR_DEVICE_INFO_UUID,
    BLE_GATT_CHAR_HEALTH_DATA_WRITE_UUID,
    BLE_GATT_CHAR_TRANSFER_STATUS_UUID,
    BLE_GATT_PROTOCOL_VERSION,
    BLE_GATT_SERVICE_UUID,
    BLE_GATT_TRANSPORT,
    ERR_INTERNAL,
    ERR_OK,
    ERR_TRANSFER_TIMEOUT,
    ChunkReassembler,
    build_ack_payload,
    build_device_info_payload,
    build_transfer_status_payload,
    hash_client_id,
    mask_bt_address,
    process_ble_gatt_envelope,
    record_transfer_log,
    serialize_compact_json,
)
from app.services.hybrid_transport import utcnow_iso

logger = logging.getLogger("fittrack.ble_gatt")

# Optional WinRT imports so non-Windows environments & unit tests import cleanly.
WINRT_AVAILABLE = False
_WINRT_IMPORT_ERROR: Optional[str] = None
try:
    if sys.platform == "win32":
        from winrt.windows.devices.bluetooth import BluetoothAdapter, BluetoothError
        from winrt.windows.devices.bluetooth.genericattributeprofile import (
            GattCharacteristicProperties,
            GattLocalCharacteristicParameters,
            GattProtectionLevel,
            GattProtocolError,
            GattServiceProvider,
            GattServiceProviderAdvertisementStatus,
            GattServiceProviderAdvertisingParameters,
        )
        from winrt.windows.devices.radios import RadioState
        from winrt.windows.storage.streams import DataReader, DataWriter

        WINRT_AVAILABLE = True
    else:
        _WINRT_IMPORT_ERROR = "WinRT BLE GATT server is only supported on Windows."
except Exception as exc:  # pragma: no cover - depends on OS packages
    _WINRT_IMPORT_ERROR = f"WinRT Bluetooth packages unavailable: {exc}"

REQUIRE_OS_ENCRYPTION = os.getenv("BLE_GATT_REQUIRE_ENCRYPTION", "").strip().lower() in ("1", "true", "yes")
MONITOR_INTERVAL_SEC = 3.0
RECONNECT_BASE_BACKOFF_SEC = 2.0
RECONNECT_MAX_BACKOFF_SEC = 30.0
MAX_RECENT_ERRORS = 12


def _make_ibuffer(data: bytes):
    writer = DataWriter()
    writer.write_bytes(data)
    return writer.detach_buffer()


def _read_ibuffer(buf) -> bytes:
    if buf is None or getattr(buf, "length", 0) == 0:
        return b""
    reader = DataReader.from_buffer(buf)
    length = int(reader.unconsumed_buffer_length)
    raw = bytearray(length)
    reader.read_bytes(raw)
    return bytes(raw)


def _format_bt_addr_int(addr_int: int) -> str:
    hex_str = f"{int(addr_int):012X}"
    return ":".join(hex_str[i : i + 2] for i in range(0, 12, 2))


def _fit_notification_bytes(payload: Dict[str, Any], max_bytes: int = 180) -> bytes:
    """Keep BLE notifications compact enough for negotiated MTU-3 without dropping critical fields."""
    raw = serialize_compact_json(payload)
    if len(raw) <= max_bytes:
        return raw
    trimmed = dict(payload)
    trimmed.pop("data", None)
    raw = serialize_compact_json(trimmed)
    if len(raw) <= max_bytes:
        return raw
    if "message" in trimmed:
        trimmed["message"] = str(trimmed["message"])[:48]
    if "missing_seqs" in trimmed and len(trimmed["missing_seqs"]) > 6:
        trimmed["missing_seqs"] = trimmed["missing_seqs"][:6]
    return serialize_compact_json(trimmed)[:max_bytes]


async def _probe_windows_adapter_async() -> Dict[str, Any]:
    if not WINRT_AVAILABLE:
        return {
            "library": "winrt-Windows.Devices.Bluetooth.GenericAttributeProfile",
            "supported": False,
            "adapter_available": False,
            "classic_supported": False,
            "low_energy_supported": False,
            "peripheral_role_supported": False,
            "radio_state": "unavailable",
            "adapter_address_masked": None,
            "max_adv_length": None,
            "reason": _WINRT_IMPORT_ERROR or "WinRT unavailable.",
        }

    adapter = await BluetoothAdapter.get_default_async()
    if adapter is None:
        return {
            "library": "winrt-Windows.Devices.Bluetooth.GenericAttributeProfile",
            "supported": False,
            "adapter_available": False,
            "classic_supported": False,
            "low_energy_supported": False,
            "peripheral_role_supported": False,
            "radio_state": "missing",
            "adapter_address_masked": None,
            "max_adv_length": None,
            "reason": "No default Bluetooth adapter detected on this Windows PC.",
        }

    addr_full = _format_bt_addr_int(adapter.bluetooth_address)
    radio_state_str = "unknown"
    try:
        radio = await adapter.get_radio_async()
        if radio is not None:
            st = radio.state
            if st == RadioState.ON:
                radio_state_str = "on"
            elif st == RadioState.OFF:
                radio_state_str = "off"
            elif st == RadioState.DISABLED:
                radio_state_str = "disabled"
    except Exception:
        radio_state_str = "unknown"

    peripheral_ok = bool(adapter.is_peripheral_role_supported)
    le_ok = bool(adapter.is_low_energy_supported)
    reason = None
    if not le_ok:
        reason = "Bluetooth adapter does not report Low Energy (BLE) support."
    elif not peripheral_ok:
        reason = "Bluetooth adapter does not report BLE Peripheral (GATT server) role support."
    elif radio_state_str in ("off", "disabled"):
        reason = "Windows Bluetooth radio is currently turned off. Enable Bluetooth in Windows Settings."

    return {
        "library": "winrt-Windows.Devices.Bluetooth.GenericAttributeProfile",
        "supported": bool(le_ok and peripheral_ok),
        "adapter_available": True,
        "classic_supported": bool(adapter.is_classic_supported),
        "low_energy_supported": le_ok,
        "peripheral_role_supported": peripheral_ok,
        "radio_state": radio_state_str,
        "adapter_address_masked": mask_bt_address(addr_full),
        "max_adv_length": int(adapter.max_advertisement_data_length),
        "reason": reason,
    }


def probe_windows_bt_adapter() -> Dict[str, Any]:
    """Synchronous wrapper for inspecting the laptop's Bluetooth BLE GATT server capabilities."""
    if not WINRT_AVAILABLE:
        return {
            "library": "winrt-Windows.Devices.Bluetooth.GenericAttributeProfile",
            "supported": False,
            "adapter_available": False,
            "classic_supported": False,
            "low_energy_supported": False,
            "peripheral_role_supported": False,
            "radio_state": "unavailable",
            "adapter_address_masked": None,
            "max_adv_length": None,
            "reason": _WINRT_IMPORT_ERROR or "WinRT unavailable.",
        }
    try:
        return asyncio.run(_probe_windows_adapter_async())
    except Exception as exc:
        return {
            "library": "winrt-Windows.Devices.Bluetooth.GenericAttributeProfile",
            "supported": False,
            "adapter_available": False,
            "classic_supported": False,
            "low_energy_supported": False,
            "peripheral_role_supported": False,
            "radio_state": "error",
            "adapter_address_masked": None,
            "max_adv_length": None,
            "reason": f"Adapter probe failed: {exc}",
        }


def _describe_bt_error(err_val) -> str:
    if not WINRT_AVAILABLE:
        return str(err_val)
    mapping = {
        BluetoothError.SUCCESS: "Success",
        BluetoothError.RADIO_NOT_AVAILABLE: "Bluetooth radio is not available or turned off.",
        BluetoothError.RESOURCE_IN_USE: "Bluetooth GATT service UUID is already in use.",
        BluetoothError.DEVICE_NOT_CONNECTED: "Device not connected.",
        BluetoothError.OTHER_ERROR: "Windows Bluetooth stack reported an unexpected error.",
        BluetoothError.DISABLED_BY_POLICY: "Bluetooth is disabled by Windows policy.",
        BluetoothError.NOT_SUPPORTED: "BLE GATT server is not supported by this adapter/driver.",
        BluetoothError.DISABLED_BY_USER: "Bluetooth is disabled by the user in Windows Settings.",
        BluetoothError.CONSENT_REQUIRED: "Windows Bluetooth consent/permission is required.",
        BluetoothError.TRANSPORT_NOT_SUPPORTED: "BLE transport is not supported.",
    }
    return mapping.get(err_val, f"BluetoothError({err_val})")


class BleGattReceiver:
    """Lifecycle-managed Windows WinRT BLE GATT server with chunking, monitoring, and safe auditing."""

    def __init__(
        self,
        db_factory: Callable[[], Session] = SessionLocal,
        require_encryption: bool = REQUIRE_OS_ENCRYPTION,
    ):
        self._db_factory = db_factory
        self._require_encryption = require_encryption
        self._lock = threading.Lock()
        self._stop_event = threading.Event()
        self._ready_event = threading.Event()
        self._thread: Optional[threading.Thread] = None
        self._loop: Optional[asyncio.AbstractEventLoop] = None
        self._start_error: Optional[str] = None

        self._reassembler = ChunkReassembler()
        self._provider = None
        self._char_write = None
        self._char_info = None
        self._char_status = None
        self._char_ack = None
        self._tokens: List[tuple[Any, str, Any]] = []

        self._adapter_info: Dict[str, Any] = {
            "library": "winrt-Windows.Devices.Bluetooth.GenericAttributeProfile",
            "supported": False,
            "adapter_available": False,
            "low_energy_supported": False,
            "peripheral_role_supported": False,
            "radio_state": "unknown",
            "adapter_address_masked": None,
            "reason": None,
        }
        self._state = "stopped"  # stopped | starting | advertising | radio_off | reconnecting | error | unavailable
        self._adv_status = "stopped"
        self._started_at: Optional[str] = None
        self._connected_clients: Dict[str, str] = {}
        self._last_client_masked: Optional[str] = None
        self._last_sync_at: Optional[str] = None
        self._last_error: Optional[str] = None
        self._recent_errors: Deque[Dict[str, str]] = deque(maxlen=MAX_RECENT_ERRORS)
        self._chunks_received = 0
        self._transfers_completed = 0
        self._transfers_failed = 0
        self._records_accepted = 0
        self._reconnect_attempts = 0
        self._reconnect_status = "idle"
        self._last_status_json: bytes = serialize_compact_json(build_transfer_status_payload(state="idle"))
        self._last_ack_json: bytes = serialize_compact_json(
            build_ack_payload(transfer_id=0, status="ok", error_code=ERR_OK, message="Receiver idle.")
        )

    def _record_error(self, code: str, message: str) -> None:
        entry = {"code": code, "message": message[:160], "at": utcnow_iso()}
        with self._lock:
            self._last_error = f"{code}: {message[:120]}"
            self._recent_errors.appendleft(entry)

    def _set_state(self, state: str, *, reconnect_status: Optional[str] = None) -> None:
        with self._lock:
            self._state = state
            if reconnect_status is not None:
                self._reconnect_status = reconnect_status

    def status(self, *, refresh_adapter: bool = False) -> Dict[str, Any]:
        if refresh_adapter and not (self._thread and self._thread.is_alive()):
            probed = probe_windows_bt_adapter()
            with self._lock:
                self._adapter_info = probed

        pending = self._reassembler.pending_summary()
        with self._lock:
            running = bool(self._thread and self._thread.is_alive() and not self._stop_event.is_set())
            adapter = dict(self._adapter_info)
            return {
                "library": adapter.get("library"),
                "protocol_version": BLE_GATT_PROTOCOL_VERSION,
                "transport": BLE_GATT_TRANSPORT,
                "supported": bool(adapter.get("supported", False)),
                "adapter_available": bool(adapter.get("adapter_available", False)),
                "low_energy_supported": bool(adapter.get("low_energy_supported", False)),
                "peripheral_role_supported": bool(adapter.get("peripheral_role_supported", False)),
                "radio_state": adapter.get("radio_state", "unknown"),
                "adapter_address_masked": adapter.get("adapter_address_masked"),
                "adapter_reason": adapter.get("reason"),
                "running": running,
                "state": self._state if running else ("unavailable" if not adapter.get("supported") and adapter.get("adapter_available") is False else "stopped"),
                "advertisement_status": self._adv_status if running else "stopped",
                "require_os_encryption": self._require_encryption,
                "service_uuid": BLE_GATT_SERVICE_UUID,
                "characteristics": {
                    "health_data_write": BLE_GATT_CHAR_HEALTH_DATA_WRITE_UUID,
                    "device_info": BLE_GATT_CHAR_DEVICE_INFO_UUID,
                    "transfer_status": BLE_GATT_CHAR_TRANSFER_STATUS_UUID,
                    "acknowledgement": BLE_GATT_CHAR_ACK_UUID,
                },
                "started_at": self._started_at if running else None,
                "connected_device_count": len(self._connected_clients) if running else 0,
                "connected_devices": list(self._connected_clients.values()) if running else [],
                "last_client_masked": self._last_client_masked,
                "last_sync_at": self._last_sync_at,
                "chunks_received": self._chunks_received,
                "transfers_completed": self._transfers_completed,
                "transfers_failed": self._transfers_failed,
                "records_accepted_session": self._records_accepted,
                "pending_transfers": pending["pending_transfers"],
                "pending_chunks": pending["pending_chunks"],
                "reconnect_attempts": self._reconnect_attempts,
                "reconnect_status": self._reconnect_status if running else "idle",
                "last_error": self._last_error,
                "recent_errors": list(self._recent_errors),
            }

    def start(self, wait_timeout: float = 8.0) -> Dict[str, Any]:
        if not WINRT_AVAILABLE:
            msg = _WINRT_IMPORT_ERROR or "WinRT BLE GATT server is unavailable in this environment."
            self._record_error("ERR_ADAPTER", msg)
            raise RuntimeError(msg)

        with self._lock:
            if self._thread and self._thread.is_alive() and not self._stop_event.is_set():
                return self.status()
            self._stop_event.clear()
            self._ready_event.clear()
            self._start_error = None
            self._state = "starting"
            self._reconnect_attempts = 0
            self._reconnect_status = "initializing"
            self._thread = threading.Thread(target=self._run_thread, name="FitTrack-BLE-GATT", daemon=True)
            self._thread.start()

        if not self._ready_event.wait(timeout=wait_timeout):
            self.stop()
            raise RuntimeError("Timed out starting Windows BLE GATT receiver.")

        with self._lock:
            err = self._start_error
        if err:
            self.stop()
            raise RuntimeError(err)

        return self.status()

    def stop(self) -> Dict[str, Any]:
        with self._lock:
            self._stop_event.set()
            thread = self._thread
            loop = self._loop
        if loop is not None and not loop.is_closed():
            try:
                loop.call_soon_threadsafe(lambda: None)
            except RuntimeError:
                pass
        if thread is not None and thread.is_alive():
            thread.join(timeout=5.0)
        with self._lock:
            self._thread = None
            self._loop = None
            self._state = "stopped"
            self._adv_status = "stopped"
            self._connected_clients.clear()
            self._reconnect_status = "idle"
        return self.status()

    def _run_thread(self) -> None:
        loop = asyncio.new_event_loop()
        asyncio.set_event_loop(loop)
        with self._lock:
            self._loop = loop
        try:
            loop.run_until_complete(self._serve_async())
        except Exception as exc:
            msg = str(exc) or type(exc).__name__
            with self._lock:
                self._start_error = msg
                self._state = "error"
            self._record_error(ERR_INTERNAL, msg)
            self._ready_event.set()
            logger.error("ble_gatt_server_crash err=%s", type(exc).__name__)
        finally:
            try:
                loop.run_until_complete(self._cleanup_gatt_async())
            except Exception:
                pass
            loop.close()

    def _client_key_from_session(self, session) -> str:
        try:
            dev_id = getattr(session, "device_id", None)
            raw_id = getattr(dev_id, "id", None)
            if raw_id:
                return str(raw_id)
        except Exception:
            pass
        return "ble-client"

    def _notify_char_safe(self, char_obj, payload_dict: Dict[str, Any], max_bytes: int = 180) -> None:
        if char_obj is None or self._loop is None or self._loop.is_closed():
            return
        data = _fit_notification_bytes(payload_dict, max_bytes=max_bytes)

        async def _send():
            try:
                if len(char_obj.subscribed_clients) == 0:
                    return
                await char_obj.notify_value_async(_make_ibuffer(data))
            except Exception as exc:
                logger.debug("ble_notify_failed err=%s", type(exc).__name__)

        try:
            asyncio.run_coroutine_threadsafe(_send(), self._loop)
        except Exception:
            pass

    def _update_transfer_status(self, payload: Dict[str, Any]) -> None:
        encoded = serialize_compact_json(payload)
        with self._lock:
            self._last_status_json = encoded
        self._notify_char_safe(self._char_status, payload)

    def _emit_ack(self, ack_payload: Dict[str, Any]) -> None:
        encoded = serialize_compact_json(ack_payload)
        with self._lock:
            self._last_ack_json = encoded
        self._notify_char_safe(self._char_ack, ack_payload)

    def _handle_read_request(self, getter: Callable[[], bytes], _sender, args) -> None:
        deferral = args.get_deferral()
        try:
            req_op = args.get_request_async()
            # Schedule reading inside the event loop cleanly
            async def _respond():
                try:
                    req = await req_op
                    if req is None:
                        return
                    data = getter()
                    offset = int(getattr(req, "offset", 0) or 0)
                    sliced = data[offset:] if offset < len(data) else b""
                    req.respond_with_value(_make_ibuffer(sliced))
                except Exception as exc:
                    logger.warning("ble_read_failed err=%s", type(exc).__name__)
                finally:
                    deferral.complete()

            if self._loop is not None and not self._loop.is_closed():
                self._loop.create_task(_respond())
            else:
                deferral.complete()
        except Exception:
            deferral.complete()

    def _handle_subscribed_changed(self, char_obj, _args) -> None:
        try:
            clients = list(char_obj.subscribed_clients)
            current: Dict[str, str] = {}
            for client in clients:
                ck = self._client_key_from_session(client)
                current[ck] = f"client-{hash_client_id(ck)}"
            with self._lock:
                prev_keys = set(self._connected_clients.keys())
                new_keys = set(current.keys())
                self._connected_clients = current
                if new_keys:
                    newest = next(iter(new_keys))
                    self._last_client_masked = f"ble-{hash_client_id(newest)}"
            disconnected = prev_keys - new_keys
            for dk in disconnected:
                self._reassembler.clear_client(dk, keep_for_reconnect=True)
                logger.info("ble_client_disconnected client=%s", hash_client_id(dk))
            for ck in new_keys - prev_keys:
                logger.info("ble_client_connected client=%s", hash_client_id(ck))
        except Exception as exc:
            logger.debug("ble_subscribed_changed_err err=%s", type(exc).__name__)

    def _handle_write_request(self, _sender, args) -> None:
        deferral = args.get_deferral()
        try:
            req_op = args.get_request_async()
            session = getattr(args, "session", None)
            client_key = self._client_key_from_session(session)

            async def _process():
                responded = False
                try:
                    req = await req_op
                    if req is None:
                        return
                    raw_chunk = _read_ibuffer(req.value)
                    # Acknowledge GATT layer immediately so Android Write With Response stays responsive
                    try:
                        req.respond()
                        responded = True
                    except Exception:
                        pass

                    with self._lock:
                        self._chunks_received += 1
                        self._last_client_masked = f"ble-{hash_client_id(client_key)}"

                    res = self._reassembler.ingest_chunk(client_key, raw_chunk)
                    if res.kind == "error":
                        with self._lock:
                            self._transfers_failed += 1
                        self._record_error(res.error_code, res.message)
                        db = self._db_factory()
                        try:
                            record_transfer_log(
                                db,
                                user_id=None,
                                connection_id=None,
                                client_key=client_key,
                                device_label=None,
                                transfer_id=res.transfer_id,
                                idempotency_key=None,
                                msg_type=None,
                                status="error",
                                total_chunks=res.total_chunks,
                                received_chunks=res.received_chunks,
                                duplicate_chunks=res.duplicate_chunks,
                                payload_bytes=0,
                                error_code=res.error_code,
                                error_summary=res.message,
                                duration_ms=res.duration_ms,
                            )
                        finally:
                            db.close()
                        self._update_transfer_status(
                            build_transfer_status_payload(
                                state="error",
                                transfer_id=res.transfer_id,
                                received_chunks=res.received_chunks,
                                total_chunks=res.total_chunks,
                                missing_seqs=res.missing_seqs,
                                last_error_code=res.error_code,
                            )
                        )
                        self._emit_ack(
                            build_ack_payload(
                                transfer_id=res.transfer_id,
                                seq=res.seq,
                                status="error",
                                error_code=res.error_code,
                                message=res.message,
                                missing_seqs=res.missing_seqs,
                            )
                        )
                        return

                    if res.kind == "duplicate_transfer":
                        self._emit_ack(res.cached_ack or build_ack_payload(
                            transfer_id=res.transfer_id,
                            seq=res.seq,
                            status="duplicate",
                            error_code=ERR_OK,
                            message="Duplicate transfer already processed.",
                            idempotent_replay=True,
                        ))
                        return

                    if res.kind == "chunk_ok":
                        self._update_transfer_status(
                            build_transfer_status_payload(
                                state="receiving",
                                transfer_id=res.transfer_id,
                                received_chunks=res.received_chunks,
                                total_chunks=res.total_chunks,
                                missing_seqs=res.missing_seqs,
                            )
                        )
                        self._emit_ack(
                            build_ack_payload(
                                transfer_id=res.transfer_id,
                                seq=res.seq,
                                status="chunk_ok",
                                error_code=ERR_OK,
                                message=res.message,
                                duplicate_chunk=res.duplicate_chunk,
                                missing_seqs=res.missing_seqs,
                            )
                        )
                        return

                    # res.kind == "complete"
                    self._update_transfer_status(
                        build_transfer_status_payload(
                            state="processing",
                            transfer_id=res.transfer_id,
                            received_chunks=res.received_chunks,
                            total_chunks=res.total_chunks,
                        )
                    )
                    adapter_addr = self._adapter_info.get("adapter_address_masked")
                    ack = await asyncio.to_thread(
                        process_ble_gatt_envelope,
                        res.payload_bytes or b"",
                        client_key=client_key,
                        transfer_id=res.transfer_id,
                        total_chunks=res.total_chunks,
                        received_chunks=res.received_chunks,
                        duplicate_chunks=res.duplicate_chunks,
                        duration_ms=res.duration_ms,
                        db_factory=self._db_factory,
                        adapter_address=adapter_addr,
                    )
                    ack["seq"] = res.seq
                    import zlib
                    payload_crc = zlib.crc32(res.payload_bytes or b"") & 0xFFFFFFFF
                    self._reassembler.record_completed_ack(client_key, res.transfer_id, payload_crc, ack)

                    if ack.get("status") in ("ok", "duplicate", "partial"):
                        with self._lock:
                            self._transfers_completed += 1
                            self._records_accepted += int(ack.get("accepted", 0))
                            if ack.get("accepted", 0) > 0 or ack.get("status") == "duplicate":
                                self._last_sync_at = ack.get("synced_at") or utcnow_iso()
                        final_state = "completed"
                    else:
                        with self._lock:
                            self._transfers_failed += 1
                        self._record_error(str(ack.get("error_code", ERR_INTERNAL)), str(ack.get("message", "Error")))
                        final_state = "error"

                    self._update_transfer_status(
                        build_transfer_status_payload(
                            state=final_state,
                            transfer_id=res.transfer_id,
                            received_chunks=res.received_chunks,
                            total_chunks=res.total_chunks,
                            last_error_code=str(ack.get("error_code", ERR_OK)),
                        )
                    )
                    self._emit_ack(ack)
                except Exception as exc:
                    self._record_error(ERR_INTERNAL, f"Write handler error: {type(exc).__name__}")
                    if not responded:
                        try:
                            req.respond_with_protocol_error(GattProtocolError.UNLIKELY_ERROR)
                        except Exception:
                            pass
                finally:
                    deferral.complete()

            if self._loop is not None and not self._loop.is_closed():
                self._loop.create_task(_process())
            else:
                deferral.complete()
        except Exception:
            deferral.complete()

    def _adv_status_str(self, status_val) -> str:
        mapping = {
            GattServiceProviderAdvertisementStatus.CREATED: "created",
            GattServiceProviderAdvertisementStatus.STOPPED: "stopped",
            GattServiceProviderAdvertisementStatus.STARTED: "started",
            GattServiceProviderAdvertisementStatus.ABORTED: "aborted",
            GattServiceProviderAdvertisementStatus.STARTED_WITHOUT_ALL_ADVERTISEMENT_DATA: "started_partial",
        }
        return mapping.get(status_val, str(status_val))

    def _handle_adv_status_changed(self, _sender, args) -> None:
        st_str = self._adv_status_str(args.status)
        with self._lock:
            self._adv_status = st_str
        if st_str == "aborted":
            if args.error != BluetoothError.SUCCESS:
                err_msg = _describe_bt_error(args.error)
                self._record_error("ERR_ADV_ABORTED", err_msg)
            self._set_state("reconnecting", reconnect_status="advertising_aborted")
        elif st_str in ("started", "started_partial"):
            self._set_state("advertising", reconnect_status="healthy")

    async def _register_gatt_service_async(self) -> None:
        adapter_info = await _probe_windows_adapter_async()
        with self._lock:
            self._adapter_info = adapter_info
        if not adapter_info["supported"]:
            raise RuntimeError(adapter_info.get("reason") or "BLE GATT server not supported on this adapter.")
        if adapter_info.get("radio_state") in ("off", "disabled"):
            raise RuntimeError(adapter_info.get("reason") or "Windows Bluetooth radio is turned off.")

        res = await GattServiceProvider.create_async(uuid.UUID(BLE_GATT_SERVICE_UUID))
        if res.error != BluetoothError.SUCCESS or res.service_provider is None:
            raise RuntimeError(f"GattServiceProvider.CreateAsync failed: {_describe_bt_error(res.error)}")

        provider = res.service_provider
        service = provider.service
        prot = GattProtectionLevel.ENCRYPTION_REQUIRED if self._require_encryption else GattProtectionLevel.PLAIN

        # 1. Health Data Write Characteristic
        p_write = GattLocalCharacteristicParameters()
        p_write.characteristic_properties = (
            GattCharacteristicProperties.WRITE | GattCharacteristicProperties.WRITE_WITHOUT_RESPONSE
        )
        p_write.write_protection_level = prot
        p_write.user_description = "FitTrack AI Health Data Write"
        c_write_res = await service.create_characteristic_async(uuid.UUID(BLE_GATT_CHAR_HEALTH_DATA_WRITE_UUID), p_write)
        if c_write_res.error != BluetoothError.SUCCESS:
            raise RuntimeError(f"Failed creating Write characteristic: {_describe_bt_error(c_write_res.error)}")

        # 2. Device Information Characteristic
        p_info = GattLocalCharacteristicParameters()
        p_info.characteristic_properties = GattCharacteristicProperties.READ
        p_info.read_protection_level = GattProtectionLevel.PLAIN
        p_info.user_description = "FitTrack AI Receiver Info"
        c_info_res = await service.create_characteristic_async(uuid.UUID(BLE_GATT_CHAR_DEVICE_INFO_UUID), p_info)
        if c_info_res.error != BluetoothError.SUCCESS:
            raise RuntimeError(f"Failed creating Device Info characteristic: {_describe_bt_error(c_info_res.error)}")

        # 3. Transfer Status Characteristic
        p_status = GattLocalCharacteristicParameters()
        p_status.characteristic_properties = GattCharacteristicProperties.READ | GattCharacteristicProperties.NOTIFY
        p_status.read_protection_level = GattProtectionLevel.PLAIN
        p_status.user_description = "FitTrack AI Transfer Status"
        c_status_res = await service.create_characteristic_async(uuid.UUID(BLE_GATT_CHAR_TRANSFER_STATUS_UUID), p_status)
        if c_status_res.error != BluetoothError.SUCCESS:
            raise RuntimeError(f"Failed creating Transfer Status characteristic: {_describe_bt_error(c_status_res.error)}")

        # 4. Acknowledgement Characteristic
        p_ack = GattLocalCharacteristicParameters()
        p_ack.characteristic_properties = GattCharacteristicProperties.READ | GattCharacteristicProperties.NOTIFY
        p_ack.read_protection_level = GattProtectionLevel.PLAIN
        p_ack.user_description = "FitTrack AI Acknowledgement"
        c_ack_res = await service.create_characteristic_async(uuid.UUID(BLE_GATT_CHAR_ACK_UUID), p_ack)
        if c_ack_res.error != BluetoothError.SUCCESS:
            raise RuntimeError(f"Failed creating ACK characteristic: {_describe_bt_error(c_ack_res.error)}")

        self._provider = provider
        self._char_write = c_write_res.characteristic
        self._char_info = c_info_res.characteristic
        self._char_status = c_status_res.characteristic
        self._char_ack = c_ack_res.characteristic

        info_bytes = serialize_compact_json(build_device_info_payload(adapter_info.get("adapter_address_masked")))

        t1 = self._char_write.add_write_requested(self._handle_write_request)
        t2 = self._char_info.add_read_requested(lambda s, a: self._handle_read_request(lambda: info_bytes, s, a))
        t3 = self._char_status.add_read_requested(lambda s, a: self._handle_read_request(lambda: self._last_status_json, s, a))
        t4 = self._char_ack.add_read_requested(lambda s, a: self._handle_read_request(lambda: self._last_ack_json, s, a))
        t5 = self._char_status.add_subscribed_clients_changed(self._handle_subscribed_changed)
        t6 = self._char_ack.add_subscribed_clients_changed(self._handle_subscribed_changed)
        t7 = provider.add_advertisement_status_changed(self._handle_adv_status_changed)
        self._tokens = [
            (self._char_write, "remove_write_requested", t1),
            (self._char_info, "remove_read_requested", t2),
            (self._char_status, "remove_read_requested", t3),
            (self._char_ack, "remove_read_requested", t4),
            (self._char_status, "remove_subscribed_clients_changed", t5),
            (self._char_ack, "remove_subscribed_clients_changed", t6),
            (provider, "remove_advertisement_status_changed", t7),
        ]

        adv = GattServiceProviderAdvertisingParameters()
        adv.is_connectable = True
        adv.is_discoverable = True
        provider.start_advertising_with_parameters(adv)
        # Allow WinRT radio stack to transition asynchronously from created/aborted -> started
        for _ in range(10):
            cur_adv = self._adv_status_str(provider.advertisement_status)
            if cur_adv in ("started", "started_partial"):
                break
            await asyncio.sleep(0.1)

        with self._lock:
            self._adv_status = self._adv_status_str(provider.advertisement_status)
            self._started_at = utcnow_iso()
            self._state = "advertising" if self._adv_status in ("started", "started_partial") else "starting"
            self._reconnect_status = "healthy" if self._state == "advertising" else "awaiting_advertisement"
            self._last_error = None

        logger.info("ble_gatt_started service=%s adv=%s", BLE_GATT_SERVICE_UUID, self._adv_status)

    async def _cleanup_gatt_async(self) -> None:
        provider = self._provider
        for obj, rem_method, token in self._tokens:
            try:
                getattr(obj, rem_method)(token)
            except Exception:
                pass
        self._tokens.clear()
        if provider is not None:
            try:
                provider.stop_advertising()
            except Exception:
                pass
        self._provider = None
        self._char_write = None
        self._char_info = None
        self._char_status = None
        self._char_ack = None

    async def _serve_async(self) -> None:
        await self._register_gatt_service_async()
        self._ready_event.set()

        backoff = RECONNECT_BASE_BACKOFF_SEC
        while not self._stop_event.is_set():
            await asyncio.sleep(MONITOR_INTERVAL_SEC)
            if self._stop_event.is_set():
                break

            # 1. Sweep timed-out incomplete chunk buffers
            expired = self._reassembler.expire_stale()
            for item in expired:
                with self._lock:
                    self._transfers_failed += 1
                msg = f"Transfer {item['transfer_id']} timed out ({item['received_chunks']}/{item['total_chunks']} chunks)."
                self._record_error(ERR_TRANSFER_TIMEOUT, msg)
                db = self._db_factory()
                try:
                    record_transfer_log(
                        db,
                        user_id=None,
                        connection_id=None,
                        client_key=item["client_key"],
                        device_label=None,
                        transfer_id=item["transfer_id"],
                        idempotency_key=None,
                        msg_type=None,
                        status="timeout",
                        total_chunks=item["total_chunks"],
                        received_chunks=item["received_chunks"],
                        duplicate_chunks=item["duplicate_chunks"],
                        payload_bytes=item["payload_bytes"],
                        error_code=ERR_TRANSFER_TIMEOUT,
                        error_summary=msg,
                        duration_ms=item["duration_ms"],
                    )
                finally:
                    db.close()
                self._update_transfer_status(
                    build_transfer_status_payload(
                        state="error",
                        transfer_id=item["transfer_id"],
                        received_chunks=item["received_chunks"],
                        total_chunks=item["total_chunks"],
                        last_error_code=ERR_TRANSFER_TIMEOUT,
                    )
                )

            # 2. Monitor adapter/radio & auto-recover advertising if interrupted
            adapter_info = await _probe_windows_adapter_async()
            with self._lock:
                self._adapter_info = adapter_info
                cur_state = self._state

            if not adapter_info["adapter_available"] or adapter_info["radio_state"] in ("off", "disabled"):
                if cur_state != "radio_off":
                    self._set_state("radio_off", reconnect_status="waiting_for_bluetooth_radio")
                    self._record_error("ERR_RADIO_OFF", adapter_info.get("reason") or "Bluetooth radio turned off.")
                await self._cleanup_gatt_async()
                continue

            if self._provider is None or self._adv_status in ("stopped", "aborted"):
                with self._lock:
                    self._reconnect_attempts += 1
                    self._state = "reconnecting"
                    self._reconnect_status = f"restarting_in_{int(backoff)}s"
                await asyncio.sleep(min(backoff, 5.0))
                if self._stop_event.is_set():
                    break
                try:
                    await self._cleanup_gatt_async()
                    await self._register_gatt_service_async()
                    backoff = RECONNECT_BASE_BACKOFF_SEC
                except Exception as exc:
                    self._record_error("ERR_RECONNECT", str(exc))
                    backoff = min(backoff * 2.0, RECONNECT_MAX_BACKOFF_SEC)


ble_gatt_receiver = BleGattReceiver(db_factory=SessionLocal)


def main() -> None:
    logging.basicConfig(
        level=logging.INFO,
        format="%(asctime)s %(levelname)s %(name)s %(message)s",
    )
    parser = argparse.ArgumentParser(description="FitTrack AI Windows BLE GATT Health Data Receiver")
    parser.add_argument("--probe", action="store_true", help="Inspect Bluetooth adapter capabilities and exit")
    parser.add_argument("--require-encryption", action="store_true", help="Require OS-level BLE encryption/bonding")
    args = parser.parse_args()

    if args.probe:
        import json

        print(json.dumps(probe_windows_bt_adapter(), indent=2))
        return

    from app.db.session import engine, Base
    from app.models import wearable as _wearable_models  # noqa: F401
    from app.services.hybrid_transport import ensure_wearable_transport_upgrades

    Base.metadata.create_all(bind=engine)
    ensure_wearable_transport_upgrades(engine)

    receiver = BleGattReceiver(
        db_factory=SessionLocal,
        require_encryption=bool(args.require_encryption or REQUIRE_OS_ENCRYPTION),
    )
    st = receiver.start()
    print(
        f"FitTrack AI BLE GATT receiver active | Service: {st['service_uuid']} | "
        f"Adapter: {st['adapter_address_masked']} | Status: {st['advertisement_status']}"
    )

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
        print("FitTrack AI BLE GATT receiver stopped.")


if __name__ == "__main__":
    main()

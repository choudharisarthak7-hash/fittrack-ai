"""
Shared BLE GATT Health Sync Protocol v1 (Android -> Windows Laptop)
------------------------------------------------------------------
Implements canonical UUIDs, binary chunking/reassembly with CRC32 verification,
duplicate/conflict detection, timeout recovery, strict metric/unit validation,
opaque device-token authentication, and dispatch into the existing FitTrack AI
ingestion pipeline (`ingest_health_sync_payload` with `transport="ble_gatt"`).

Never logs complete health payloads, tokens, or raw Bluetooth identifiers.
"""

from __future__ import annotations

import hashlib
import hmac
import json
import logging
import struct
import threading
import time
import zlib
from collections import OrderedDict
from dataclasses import dataclass, field
from typing import Any, Callable, Dict, List, Optional, Tuple

from pydantic import ValidationError
from sqlalchemy.orm import Session

from app.db.session import SessionLocal
from app.models.user import User
from app.models.wearable import BleGattTransferLog, WearableAccountLink
from app.services.hybrid_transport import transport_state, utcnow_iso

logger = logging.getLogger("fittrack.ble_gatt")

# ------------------------------------------------------------------------------
# Canonical Shared BLE GATT Protocol Constants (matches docs/BLE_GATT_SYNC_PROTOCOL.md)
# ------------------------------------------------------------------------------

BLE_GATT_PROTOCOL_VERSION = 1
BLE_GATT_TRANSPORT = "ble_gatt"

# Extends the existing repo namespace (RFCOMM uses ...0001)
BLE_GATT_SERVICE_UUID = "7f8e4a10-6b3c-4d2e-9a51-00f177ac0010"
BLE_GATT_CHAR_HEALTH_DATA_WRITE_UUID = "7f8e4a10-6b3c-4d2e-9a51-00f177ac0011"
BLE_GATT_CHAR_DEVICE_INFO_UUID = "7f8e4a10-6b3c-4d2e-9a51-00f177ac0012"
BLE_GATT_CHAR_TRANSFER_STATUS_UUID = "7f8e4a10-6b3c-4d2e-9a51-00f177ac0013"
BLE_GATT_CHAR_ACK_UUID = "7f8e4a10-6b3c-4d2e-9a51-00f177ac0014"

# Header: version(u8), flags(u8), transfer_id(u16), crc32(u32), seq(u16), total_chunks(u16)
CHUNK_HEADER_STRUCT = struct.Struct("!BBHIHH")
CHUNK_HEADER_BYTES = CHUNK_HEADER_STRUCT.size  # 12 bytes
FLAG_LAST = 0x01
FLAG_RETRY = 0x04

MAX_PAYLOAD_BYTES = 262_144  # 256 KiB safety cap
MAX_CHUNKS = 2048
TRANSFER_TIMEOUT_SEC = 30.0
MAX_ACTIVE_TRANSFERS = 16
MAX_COMPLETED_CACHE = 64

# Canonical Error Codes
ERR_OK = "OK"
ERR_MALFORMED_HEADER = "ERR_MALFORMED_HEADER"
ERR_UNSUPPORTED_VERSION = "ERR_UNSUPPORTED_VERSION"
ERR_INVALID_SEQ = "ERR_INVALID_SEQ"
ERR_CHUNK_CONFLICT = "ERR_CHUNK_CONFLICT"
ERR_CRC_MISMATCH = "ERR_CRC_MISMATCH"
ERR_PAYLOAD_TOO_LARGE = "ERR_PAYLOAD_TOO_LARGE"
ERR_TRANSFER_TIMEOUT = "ERR_TRANSFER_TIMEOUT"
ERR_TOO_MANY_TRANSFERS = "ERR_TOO_MANY_TRANSFERS"
ERR_INVALID_JSON = "ERR_INVALID_JSON"
ERR_MISSING_TYPE = "ERR_MISSING_TYPE"
ERR_UNSUPPORTED_TYPE = "ERR_UNSUPPORTED_TYPE"
ERR_UNAUTHORIZED = "ERR_UNAUTHORIZED"
ERR_TOKEN_REVOKED = "ERR_TOKEN_REVOKED"
ERR_VALIDATION = "ERR_VALIDATION"
ERR_INTERNAL = "ERR_INTERNAL"

# Explicit unit aliases (strict: rejects mismatched units such as sleep "hours" or kcal "cal")
METRIC_UNIT_ALIASES: Dict[str, Tuple[str, set[str]]] = {
    "heart_rate": ("bpm", {"bpm"}),
    "spo2": ("percent", {"percent", "%", "pct"}),
    "steps": ("count", {"count", "steps"}),
    "active_calories": ("kcal", {"kcal"}),
    "total_calories": ("kcal", {"kcal"}),
    "sleep_session": ("minutes", {"minutes", "min"}),
    "battery_level": ("percent", {"percent", "%", "pct"}),
}

SUPPORTED_METRICS = list(METRIC_UNIT_ALIASES.keys())


# ------------------------------------------------------------------------------
# Privacy-Safe Helpers
# ------------------------------------------------------------------------------


def _hash_token(raw_token: str) -> str:
    return hashlib.sha256(raw_token.strip().encode("utf-8")).hexdigest()


def hash_client_id(raw_client_key: str) -> str:
    """Short non-reversible hash for structured logs (never logs raw MAC/device ID)."""
    return hashlib.sha256((raw_client_key or "unknown").encode("utf-8")).hexdigest()[:12]


def mask_bt_address(raw_addr: Optional[str]) -> str:
    """Mask middle octets of a Bluetooth address for safe DB/UI display."""
    clean = (raw_addr or "").strip().upper()
    if not clean:
        return "unknown"
    parts = clean.replace("-", ":").split(":")
    if len(parts) == 6:
        return f"{parts[0]}:{parts[1]}:**:**:{parts[4]}:{parts[5]}"
    if len(clean) >= 6:
        return f"{clean[:2]}***{clean[-2:]}"
    return "masked"


def build_device_info_payload(adapter_address: Optional[str] = None) -> Dict[str, Any]:
    """Read-only Device Information characteristic JSON (contains zero user/secret data)."""
    return {
        "service": "fittrack-ai",
        "transport": BLE_GATT_TRANSPORT,
        "protocol_version": BLE_GATT_PROTOCOL_VERSION,
        "api_version": "v1",
        "service_uuid": BLE_GATT_SERVICE_UUID,
        "max_payload_bytes": MAX_PAYLOAD_BYTES,
        "chunk_header_bytes": CHUNK_HEADER_BYTES,
        "max_chunks": MAX_CHUNKS,
        "chunk_timeout_sec": int(TRANSFER_TIMEOUT_SEC),
        "auth_required": True,
        "supported_metrics": SUPPORTED_METRICS,
        "adapter_hint": mask_bt_address(adapter_address) if adapter_address else None,
    }


def build_ack_payload(
    *,
    transfer_id: int,
    status: str,
    error_code: str = ERR_OK,
    message: str = "",
    seq: Optional[int] = None,
    duplicate_chunk: bool = False,
    idempotent_replay: bool = False,
    idempotency_key: Optional[str] = None,
    accepted: int = 0,
    duplicate: int = 0,
    rejected: int = 0,
    missing_seqs: Optional[List[int]] = None,
    synced_at: Optional[str] = None,
    data: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    payload: Dict[str, Any] = {
        "v": BLE_GATT_PROTOCOL_VERSION,
        "transfer_id": int(transfer_id),
        "seq": seq,
        "status": status,
        "error_code": error_code,
        "message": message[:160],
        "duplicate_chunk": bool(duplicate_chunk),
        "idempotent_replay": bool(idempotent_replay),
        "idempotency_key": idempotency_key,
        "accepted": int(accepted),
        "duplicate": int(duplicate),
        "rejected": int(rejected),
        "missing_seqs": list((missing_seqs or [])[:32]),
        "synced_at": synced_at or utcnow_iso(),
    }
    if data is not None:
        payload["data"] = data
    return payload


def build_transfer_status_payload(
    *,
    state: str,
    transfer_id: int = 0,
    received_chunks: int = 0,
    total_chunks: int = 0,
    missing_seqs: Optional[List[int]] = None,
    last_error_code: str = ERR_OK,
) -> Dict[str, Any]:
    return {
        "v": BLE_GATT_PROTOCOL_VERSION,
        "state": state,
        "transfer_id": int(transfer_id),
        "received_chunks": int(received_chunks),
        "total_chunks": int(total_chunks),
        "missing_seqs": list((missing_seqs or [])[:32]),
        "last_error_code": last_error_code,
        "updated_at": utcnow_iso(),
    }


def serialize_compact_json(obj: Dict[str, Any]) -> bytes:
    return json.dumps(obj, separators=(",", ":"), ensure_ascii=False).encode("utf-8")


# ------------------------------------------------------------------------------
# Chunk Encoding / Decoding & Reassembly State Machine
# ------------------------------------------------------------------------------


@dataclass(frozen=True)
class ChunkFrame:
    version: int
    flags: int
    transfer_id: int
    crc32: int
    seq: int
    total_chunks: int
    body: bytes


def encode_chunks(
    payload_bytes: bytes,
    transfer_id: int,
    max_chunk_payload: int = 180,
    retry: bool = False,
) -> List[bytes]:
    """Encode a UTF-8 JSON payload into protocol-v1 binary BLE GATT chunks."""
    if not (1 <= transfer_id <= 0xFFFF):
        raise ValueError("transfer_id must be in 1..65535.")
    if len(payload_bytes) == 0:
        raise ValueError("payload_bytes must not be empty.")
    if len(payload_bytes) > MAX_PAYLOAD_BYTES:
        raise ValueError(f"payload_bytes exceeds {MAX_PAYLOAD_BYTES} bytes.")
    if max_chunk_payload < 1:
        raise ValueError("max_chunk_payload must be >= 1.")

    crc = zlib.crc32(payload_bytes) & 0xFFFFFFFF
    slices = [
        payload_bytes[i : i + max_chunk_payload]
        for i in range(0, len(payload_bytes), max_chunk_payload)
    ]
    total = len(slices)
    if total > MAX_CHUNKS:
        raise ValueError(f"Chunk count {total} exceeds MAX_CHUNKS={MAX_CHUNKS}.")

    out: List[bytes] = []
    for seq, body in enumerate(slices):
        flags = 0
        if seq == total - 1:
            flags |= FLAG_LAST
        if retry:
            flags |= FLAG_RETRY
        hdr = CHUNK_HEADER_STRUCT.pack(
            BLE_GATT_PROTOCOL_VERSION,
            flags,
            transfer_id,
            crc,
            seq,
            total,
        )
        out.append(hdr + body)
    return out


def decode_chunk(raw_bytes: bytes) -> Tuple[Optional[ChunkFrame], Optional[Tuple[str, str]]]:
    """Parse and validate a single 12-byte-header BLE GATT chunk."""
    if not isinstance(raw_bytes, (bytes, bytearray, memoryview)):
        return None, (ERR_MALFORMED_HEADER, "Chunk payload must be binary bytes.")
    raw = bytes(raw_bytes)
    if len(raw) <= CHUNK_HEADER_BYTES:
        return None, (ERR_MALFORMED_HEADER, f"Chunk too short ({len(raw)} bytes; header is {CHUNK_HEADER_BYTES} bytes).")

    version, flags, transfer_id, crc32, seq, total_chunks = CHUNK_HEADER_STRUCT.unpack_from(raw, 0)
    if version != BLE_GATT_PROTOCOL_VERSION:
        return None, (ERR_UNSUPPORTED_VERSION, f"Unsupported protocol version {version}; expected {BLE_GATT_PROTOCOL_VERSION}.")
    if transfer_id == 0:
        return None, (ERR_INVALID_SEQ, "transfer_id must be non-zero (1..65535).")
    if total_chunks == 0 or total_chunks > MAX_CHUNKS:
        return None, (ERR_INVALID_SEQ, f"total_chunks {total_chunks} out of valid range (1..{MAX_CHUNKS}).")
    if seq >= total_chunks:
        return None, (ERR_INVALID_SEQ, f"seq {seq} out of range for total_chunks {total_chunks}.")

    body = raw[CHUNK_HEADER_BYTES:]
    return ChunkFrame(
        version=version,
        flags=flags,
        transfer_id=transfer_id,
        crc32=crc32,
        seq=seq,
        total_chunks=total_chunks,
        body=body,
    ), None


@dataclass
class _TransferBuffer:
    client_key: str
    transfer_id: int
    crc32: int
    total_chunks: int
    started_monotonic: float
    updated_monotonic: float
    chunks: Dict[int, bytes] = field(default_factory=dict)
    total_bytes: int = 0
    duplicate_chunks: int = 0

    def missing_seqs(self) -> List[int]:
        return [i for i in range(self.total_chunks) if i not in self.chunks]


@dataclass
class ReassemblyResult:
    kind: str  # "chunk_ok" | "complete" | "duplicate_transfer" | "error"
    transfer_id: int
    seq: Optional[int]
    total_chunks: int = 0
    received_chunks: int = 0
    duplicate_chunks: int = 0
    duplicate_chunk: bool = False
    payload_bytes: Optional[bytes] = None
    cached_ack: Optional[Dict[str, Any]] = None
    missing_seqs: List[int] = field(default_factory=list)
    error_code: str = ERR_OK
    message: str = ""
    duration_ms: int = 0


class ChunkReassembler:
    """Thread-safe chunk reassembler with CRC32, conflict detection, duplicates, and timeouts."""

    def __init__(
        self,
        *,
        max_payload_bytes: int = MAX_PAYLOAD_BYTES,
        timeout_sec: float = TRANSFER_TIMEOUT_SEC,
        max_active_transfers: int = MAX_ACTIVE_TRANSFERS,
        max_completed_cache: int = MAX_COMPLETED_CACHE,
        clock: Callable[[], float] = time.monotonic,
    ):
        self._lock = threading.Lock()
        self._max_payload_bytes = max_payload_bytes
        self._timeout_sec = timeout_sec
        self._max_active_transfers = max_active_transfers
        self._max_completed_cache = max_completed_cache
        self._clock = clock
        self._active: Dict[Tuple[str, int], _TransferBuffer] = {}
        self._completed: "OrderedDict[Tuple[str, int, int], Dict[str, Any]]" = OrderedDict()

    def expire_stale(self) -> List[Dict[str, Any]]:
        """Purge incomplete transfers exceeding timeout_sec and return descriptors for logging."""
        now = self._clock()
        expired: List[Dict[str, Any]] = []
        with self._lock:
            stale_keys = [
                key for key, buf in self._active.items() if (now - buf.updated_monotonic) >= self._timeout_sec
            ]
            for key in stale_keys:
                buf = self._active.pop(key)
                expired.append(
                    {
                        "client_key": buf.client_key,
                        "transfer_id": buf.transfer_id,
                        "total_chunks": buf.total_chunks,
                        "received_chunks": len(buf.chunks),
                        "duplicate_chunks": buf.duplicate_chunks,
                        "payload_bytes": buf.total_bytes,
                        "duration_ms": max(0, int((now - buf.started_monotonic) * 1000)),
                    }
                )
        return expired

    def clear_client(self, client_key: str, *, keep_for_reconnect: bool = True) -> int:
        """Handle client disconnect. Keeps buffers briefly for reconnect unless disabled."""
        if keep_for_reconnect:
            return 0
        with self._lock:
            keys = [k for k in self._active if k[0] == client_key]
            for k in keys:
                self._active.pop(k, None)
            return len(keys)

    def pending_summary(self) -> Dict[str, Any]:
        with self._lock:
            pending_chunks = sum(buf.total_chunks - len(buf.chunks) for buf in self._active.values())
            active_list = [
                {
                    "transfer_id": buf.transfer_id,
                    "received_chunks": len(buf.chunks),
                    "total_chunks": buf.total_chunks,
                }
                for buf in self._active.values()
            ]
            return {
                "pending_transfers": len(self._active),
                "pending_chunks": pending_chunks,
                "active": active_list,
            }

    def record_completed_ack(self, client_key: str, transfer_id: int, crc32: int, ack: Dict[str, Any]) -> None:
        key = (client_key, int(transfer_id), int(crc32))
        with self._lock:
            self._completed[key] = dict(ack)
            self._completed.move_to_end(key)
            while len(self._completed) > self._max_completed_cache:
                self._completed.popitem(last=False)

    def ingest_chunk(self, client_key: str, raw_bytes: bytes) -> ReassemblyResult:
        frame, err = decode_chunk(raw_bytes)
        if err is not None or frame is None:
            code, msg = err or (ERR_MALFORMED_HEADER, "Invalid chunk.")
            return ReassemblyResult(
                kind="error",
                transfer_id=0,
                seq=None,
                error_code=code,
                message=msg,
            )

        now = self._clock()
        tkey = (client_key, frame.transfer_id)
        ckey = (client_key, frame.transfer_id, frame.crc32)

        with self._lock:
            if ckey in self._completed:
                cached = dict(self._completed[ckey])
                cached["idempotent_replay"] = True
                cached["duplicate_chunk"] = True
                cached["seq"] = frame.seq
                return ReassemblyResult(
                    kind="duplicate_transfer",
                    transfer_id=frame.transfer_id,
                    seq=frame.seq,
                    total_chunks=frame.total_chunks,
                    received_chunks=frame.total_chunks,
                    duplicate_chunk=True,
                    cached_ack=cached,
                    message="Transfer already processed.",
                )

            buf = self._active.get(tkey)
            if buf is None:
                if len(self._active) >= self._max_active_transfers:
                    return ReassemblyResult(
                        kind="error",
                        transfer_id=frame.transfer_id,
                        seq=frame.seq,
                        error_code=ERR_TOO_MANY_TRANSFERS,
                        message="Too many concurrent incomplete BLE transfers.",
                    )
                buf = _TransferBuffer(
                    client_key=client_key,
                    transfer_id=frame.transfer_id,
                    crc32=frame.crc32,
                    total_chunks=frame.total_chunks,
                    started_monotonic=now,
                    updated_monotonic=now,
                )
                self._active[tkey] = buf
            else:
                if buf.crc32 != frame.crc32 or buf.total_chunks != frame.total_chunks:
                    # Conflicting reuse of transfer_id while active
                    return ReassemblyResult(
                        kind="error",
                        transfer_id=frame.transfer_id,
                        seq=frame.seq,
                        total_chunks=buf.total_chunks,
                        received_chunks=len(buf.chunks),
                        missing_seqs=buf.missing_seqs(),
                        error_code=ERR_CHUNK_CONFLICT,
                        message="Conflicting transfer metadata for active transfer_id.",
                    )

            buf.updated_monotonic = now

            if frame.seq in buf.chunks:
                if buf.chunks[frame.seq] == frame.body:
                    buf.duplicate_chunks += 1
                    missing = buf.missing_seqs()
                    return ReassemblyResult(
                        kind="chunk_ok",
                        transfer_id=frame.transfer_id,
                        seq=frame.seq,
                        total_chunks=buf.total_chunks,
                        received_chunks=len(buf.chunks),
                        duplicate_chunks=buf.duplicate_chunks,
                        duplicate_chunk=True,
                        missing_seqs=missing,
                        message="Duplicate chunk acknowledged.",
                    )
                return ReassemblyResult(
                    kind="error",
                    transfer_id=frame.transfer_id,
                    seq=frame.seq,
                    total_chunks=buf.total_chunks,
                    received_chunks=len(buf.chunks),
                    missing_seqs=buf.missing_seqs(),
                    error_code=ERR_CHUNK_CONFLICT,
                    message="Duplicate sequence number with different payload bytes.",
                )

            if buf.total_bytes + len(frame.body) > self._max_payload_bytes:
                duration_ms = max(0, int((now - buf.started_monotonic) * 1000))
                self._active.pop(tkey, None)
                return ReassemblyResult(
                    kind="error",
                    transfer_id=frame.transfer_id,
                    seq=frame.seq,
                    total_chunks=buf.total_chunks,
                    received_chunks=len(buf.chunks),
                    duplicate_chunks=buf.duplicate_chunks,
                    error_code=ERR_PAYLOAD_TOO_LARGE,
                    message=f"Reassembled payload exceeds {self._max_payload_bytes} bytes.",
                    duration_ms=duration_ms,
                )

            buf.chunks[frame.seq] = frame.body
            buf.total_bytes += len(frame.body)

            if len(buf.chunks) < buf.total_chunks:
                missing = buf.missing_seqs()
                return ReassemblyResult(
                    kind="chunk_ok",
                    transfer_id=frame.transfer_id,
                    seq=frame.seq,
                    total_chunks=buf.total_chunks,
                    received_chunks=len(buf.chunks),
                    duplicate_chunks=buf.duplicate_chunks,
                    missing_seqs=missing,
                    message="Chunk buffered.",
                )

            # All chunks arrived: verify CRC32 & pop buffer
            assembled = b"".join(buf.chunks[i] for i in range(buf.total_chunks))
            duration_ms = max(0, int((now - buf.started_monotonic) * 1000))
            dup_chunks = buf.duplicate_chunks
            total_chunks = buf.total_chunks
            expected_crc = buf.crc32
            self._active.pop(tkey, None)

        actual_crc = zlib.crc32(assembled) & 0xFFFFFFFF
        if actual_crc != expected_crc:
            return ReassemblyResult(
                kind="error",
                transfer_id=frame.transfer_id,
                seq=frame.seq,
                total_chunks=total_chunks,
                received_chunks=total_chunks,
                duplicate_chunks=dup_chunks,
                error_code=ERR_CRC_MISMATCH,
                message="CRC32 mismatch on reassembled payload.",
                duration_ms=duration_ms,
            )

        return ReassemblyResult(
            kind="complete",
            transfer_id=frame.transfer_id,
            seq=frame.seq,
            total_chunks=total_chunks,
            received_chunks=total_chunks,
            duplicate_chunks=dup_chunks,
            payload_bytes=assembled,
            message="Payload reassembled.",
            duration_ms=duration_ms,
        )


# ------------------------------------------------------------------------------
# Authentication, Strict Validation & Backend Dispatch
# ------------------------------------------------------------------------------


def _authenticate_device_token(
    db: Session,
    raw_token: Any,
) -> Tuple[Optional[User], Optional[WearableAccountLink], Optional[Tuple[str, str]]]:
    if not isinstance(raw_token, str) or not raw_token.strip():
        return None, None, (ERR_UNAUTHORIZED, "Authentication device_token is required.")
    clean = raw_token.strip()
    token_hash = _hash_token(clean)
    link = (
        db.query(WearableAccountLink)
        .filter(WearableAccountLink.token_hash == token_hash)
        .first()
    )
    if not link or not hmac.compare_digest(link.token_hash, token_hash):
        return None, None, (ERR_UNAUTHORIZED, "Invalid or unknown device token.")
    if not link.is_active or link.revoked_at is not None:
        return None, None, (ERR_TOKEN_REVOKED, "Device token has been revoked. Please re-link via QR code.")
    user = db.query(User).filter(User.id == link.user_id).first()
    if not user:
        return None, None, (ERR_UNAUTHORIZED, "Account not found for device token.")
    return user, link, None


def validate_ble_metric_units_and_timestamps(metrics: List[Any]) -> Tuple[List[Dict[str, Any]], List[Dict[str, Any]]]:
    """
    Validate explicit units and presence of original `recorded_at` timestamps before
    handing the batch to the shared `ingest_health_sync_payload` pipeline.
    Never fabricates or replaces timestamps.
    """
    valid: List[Dict[str, Any]] = []
    pre_rejected: List[Dict[str, Any]] = []
    for idx, item in enumerate(metrics):
        if not isinstance(item, dict):
            pre_rejected.append(
                {
                    "index": idx,
                    "client_record_id": None,
                    "type": None,
                    "reason": "Metric item must be a JSON object.",
                }
            )
            continue
        cid = item.get("client_record_id")
        mtype_raw = item.get("type")
        mtype = mtype_raw.strip().lower() if isinstance(mtype_raw, str) else ""
        if mtype not in METRIC_UNIT_ALIASES:
            pre_rejected.append(
                {
                    "index": idx,
                    "client_record_id": str(cid) if cid is not None else None,
                    "type": str(mtype_raw) if mtype_raw is not None else None,
                    "reason": f"Unsupported metric type '{mtype_raw}'.",
                }
            )
            continue

        canonical_unit, allowed_units = METRIC_UNIT_ALIASES[mtype]
        raw_unit = item.get("unit")
        if not isinstance(raw_unit, str) or not raw_unit.strip():
            pre_rejected.append(
                {
                    "index": idx,
                    "client_record_id": str(cid) if cid is not None else None,
                    "type": mtype,
                    "reason": f"Missing required 'unit' for '{mtype}' (expected '{canonical_unit}').",
                }
            )
            continue
        norm_unit = raw_unit.strip().lower()
        if norm_unit not in allowed_units:
            pre_rejected.append(
                {
                    "index": idx,
                    "client_record_id": str(cid) if cid is not None else None,
                    "type": mtype,
                    "reason": f"Invalid unit '{raw_unit}' for '{mtype}'; expected '{canonical_unit}'.",
                }
            )
            continue

        recorded_at = item.get("recorded_at")
        if not isinstance(recorded_at, str) or not recorded_at.strip():
            pre_rejected.append(
                {
                    "index": idx,
                    "client_record_id": str(cid) if cid is not None else None,
                    "type": mtype,
                    "reason": "Missing required original 'recorded_at' ISO-8601 timestamp.",
                }
            )
            continue

        normalized_item = dict(item)
        normalized_item["type"] = mtype
        normalized_item["unit"] = canonical_unit
        valid.append(normalized_item)
    return valid, pre_rejected


def record_transfer_log(
    db: Session,
    *,
    user_id: Optional[int],
    connection_id: Optional[int],
    client_key: str,
    device_label: Optional[str],
    transfer_id: int,
    idempotency_key: Optional[str],
    msg_type: Optional[str],
    status: str,
    total_chunks: int,
    received_chunks: int,
    duplicate_chunks: int,
    payload_bytes: int,
    accepted_count: int = 0,
    duplicate_count: int = 0,
    rejected_count: int = 0,
    error_code: str = ERR_OK,
    error_summary: Optional[str] = None,
    duration_ms: int = 0,
) -> None:
    """Persist privacy-safe BLE GATT transfer metadata (never stores raw health payloads or tokens)."""
    try:
        db.add(
            BleGattTransferLog(
                user_id=user_id,
                connection_id=connection_id,
                client_address_masked=mask_bt_address(client_key),
                device_label=(device_label or None)[:160] if device_label else None,
                transfer_id=int(transfer_id),
                idempotency_key=(idempotency_key or None)[:128] if idempotency_key else None,
                msg_type=(msg_type or None)[:32] if msg_type else None,
                status=status[:32],
                total_chunks=int(total_chunks),
                received_chunks=int(received_chunks),
                duplicate_chunks=int(duplicate_chunks),
                payload_bytes=int(payload_bytes),
                accepted_count=int(accepted_count),
                duplicate_count=int(duplicate_count),
                rejected_count=int(rejected_count),
                error_code=error_code[:48],
                error_summary=(error_summary[:500] if error_summary else None),
                duration_ms=int(duration_ms),
            )
        )
        db.commit()
    except Exception as exc:
        db.rollback()
        logger.warning("ble_transfer_log_write_failed err=%s", type(exc).__name__)


def process_ble_gatt_envelope(
    raw_bytes: bytes,
    *,
    client_key: str,
    transfer_id: int,
    total_chunks: int = 1,
    received_chunks: int = 1,
    duplicate_chunks: int = 0,
    duration_ms: int = 0,
    db_factory: Callable[[], Session] = SessionLocal,
    adapter_address: Optional[str] = None,
) -> Dict[str, Any]:
    """
    Validate, authenticate, dispatch, and audit a complete reassembled BLE GATT JSON envelope.
    Returns an ACK payload dict matching docs/BLE_GATT_SYNC_PROTOCOL.md.
    """
    client_hash = hash_client_id(client_key)
    payload_bytes = len(raw_bytes)

    def _log_and_ack(
        db: Optional[Session],
        *,
        user_id: Optional[int],
        connection_id: Optional[int],
        device_label: Optional[str],
        idem_key: Optional[str],
        msg_type: Optional[str],
        log_status: str,
        ack_status: str,
        error_code: str,
        message: str,
        accepted: int = 0,
        duplicate: int = 0,
        rejected: int = 0,
        idempotent_replay: bool = False,
        synced_at: Optional[str] = None,
        data: Optional[Dict[str, Any]] = None,
    ) -> Dict[str, Any]:
        if db is not None:
            record_transfer_log(
                db,
                user_id=user_id,
                connection_id=connection_id,
                client_key=client_key,
                device_label=device_label,
                transfer_id=transfer_id,
                idempotency_key=idem_key,
                msg_type=msg_type,
                status=log_status,
                total_chunks=total_chunks,
                received_chunks=received_chunks,
                duplicate_chunks=duplicate_chunks,
                payload_bytes=payload_bytes,
                accepted_count=accepted,
                duplicate_count=duplicate,
                rejected_count=rejected,
                error_code=error_code,
                error_summary=message if error_code != ERR_OK or rejected > 0 else None,
                duration_ms=duration_ms,
            )
        logger.info(
            "ble_transfer client=%s tid=%d type=%s status=%s code=%s accepted=%d dup=%d rej=%d bytes=%d ms=%d",
            client_hash,
            transfer_id,
            msg_type or "-",
            ack_status,
            error_code,
            accepted,
            duplicate,
            rejected,
            payload_bytes,
            duration_ms,
        )
        return build_ack_payload(
            transfer_id=transfer_id,
            status=ack_status,
            error_code=error_code,
            message=message,
            idempotent_replay=idempotent_replay,
            idempotency_key=idem_key,
            accepted=accepted,
            duplicate=duplicate,
            rejected=rejected,
            synced_at=synced_at,
            data=data,
        )

    try:
        envelope = json.loads(raw_bytes.decode("utf-8"))
    except Exception:
        db = db_factory()
        try:
            return _log_and_ack(
                db,
                user_id=None,
                connection_id=None,
                device_label=None,
                idem_key=None,
                msg_type=None,
                log_status="error",
                ack_status="error",
                error_code=ERR_INVALID_JSON,
                message="Invalid UTF-8 JSON envelope.",
            )
        finally:
            db.close()

    if not isinstance(envelope, dict):
        db = db_factory()
        try:
            return _log_and_ack(
                db,
                user_id=None,
                connection_id=None,
                device_label=None,
                idem_key=None,
                msg_type=None,
                log_status="error",
                ack_status="error",
                error_code=ERR_INVALID_JSON,
                message="Envelope must be a JSON object.",
            )
        finally:
            db.close()

    ver = envelope.get("v", BLE_GATT_PROTOCOL_VERSION)
    if ver != BLE_GATT_PROTOCOL_VERSION:
        db = db_factory()
        try:
            return _log_and_ack(
                db,
                user_id=None,
                connection_id=None,
                device_label=None,
                idem_key=None,
                msg_type=None,
                log_status="error",
                ack_status="error",
                error_code=ERR_UNSUPPORTED_VERSION,
                message=f"Unsupported envelope version '{ver}'. Expected {BLE_GATT_PROTOCOL_VERSION}.",
            )
        finally:
            db.close()

    msg_type = str(envelope.get("type") or "").strip().lower()
    if not msg_type:
        db = db_factory()
        try:
            return _log_and_ack(
                db,
                user_id=None,
                connection_id=None,
                device_label=None,
                idem_key=None,
                msg_type=None,
                log_status="error",
                ack_status="error",
                error_code=ERR_MISSING_TYPE,
                message="Missing envelope 'type'.",
            )
        finally:
            db.close()

    if msg_type == "ping":
        # Read-only probe: no DB writes, no secrets, no user data.
        return build_ack_payload(
            transfer_id=transfer_id,
            status="ok",
            error_code=ERR_OK,
            message="FitTrack AI BLE GATT receiver ready.",
            data=build_device_info_payload(adapter_address=adapter_address),
        )

    # Lazy import avoids circular import with FastAPI router registration.
    from fastapi import HTTPException
    from app.routers.wearable_v1 import (
        HealthSyncPayloadIn,
        WearableAuthContext,
        WearableDeviceRequest,
        build_health_sync_status,
        ingest_health_sync_payload,
        revoke_link_for_auth,
        upsert_v1_device,
    )

    db = db_factory()
    try:
        user, link, auth_err = _authenticate_device_token(db, envelope.get("token"))
        if auth_err is not None or user is None or link is None:
            code, msg = auth_err or (ERR_UNAUTHORIZED, "Unauthorized.")
            return _log_and_ack(
                db,
                user_id=None,
                connection_id=None,
                device_label=None,
                idem_key=None,
                msg_type=msg_type,
                log_status="unauthorized",
                ack_status="error",
                error_code=code,
                message=msg,
            )

        auth = WearableAuthContext(user=user, connection=link, via_device_token=True)
        device_label = link.device_label
        payload = envelope.get("payload")
        idem_raw = envelope.get("idempotency_key")
        idem_str = str(idem_raw).strip()[:128] if isinstance(idem_raw, str) and idem_raw.strip() else None

        if msg_type == "auth_check":
            return _log_and_ack(
                db,
                user_id=user.id,
                connection_id=link.id,
                device_label=device_label,
                idem_key=idem_str,
                msg_type=msg_type,
                log_status="completed",
                ack_status="ok",
                error_code=ERR_OK,
                message="Device token verified.",
                data={"connection_id": link.id, "device_label": link.device_label},
            )

        if msg_type == "health_sync":
            if not isinstance(payload, dict):
                return _log_and_ack(
                    db,
                    user_id=user.id,
                    connection_id=link.id,
                    device_label=device_label,
                    idem_key=idem_str,
                    msg_type=msg_type,
                    log_status="error",
                    ack_status="error",
                    error_code=ERR_VALIDATION,
                    message="'payload' must be a JSON object.",
                )

            try:
                parsed = HealthSyncPayloadIn(**payload)
            except ValidationError as exc:
                return _log_and_ack(
                    db,
                    user_id=user.id,
                    connection_id=link.id,
                    device_label=device_label,
                    idem_key=idem_str,
                    msg_type=msg_type,
                    log_status="error",
                    ack_status="error",
                    error_code=ERR_VALIDATION,
                    message=f"Invalid health_sync schema ({len(exc.errors())} error(s)).",
                )

            valid_metrics, pre_rejected = validate_ble_metric_units_and_timestamps(parsed.metrics)
            if not valid_metrics and pre_rejected:
                first_reason = pre_rejected[0]["reason"]
                return _log_and_ack(
                    db,
                    user_id=user.id,
                    connection_id=link.id,
                    device_label=parsed.device.device_name or device_label,
                    idem_key=idem_str or parsed.sync.sync_id,
                    msg_type=msg_type,
                    log_status="error",
                    ack_status="error",
                    error_code=ERR_VALIDATION,
                    message=first_reason,
                    rejected=len(pre_rejected),
                )

            filtered_payload = HealthSyncPayloadIn(
                device=parsed.device,
                sync=parsed.sync,
                metrics=valid_metrics,
            )
            try:
                res = ingest_health_sync_payload(
                    payload=filtered_payload,
                    idempotency_key_header=idem_str,
                    auth=auth,
                    db=db,
                    transport=BLE_GATT_TRANSPORT,
                )
            except HTTPException as exc:
                return _log_and_ack(
                    db,
                    user_id=user.id,
                    connection_id=link.id,
                    device_label=parsed.device.device_name or device_label,
                    idem_key=idem_str or parsed.sync.sync_id,
                    msg_type=msg_type,
                    log_status="error",
                    ack_status="error",
                    error_code=ERR_VALIDATION if exc.status_code < 500 else ERR_INTERNAL,
                    message=str(exc.detail),
                )

            transport_state.record_activity(BLE_GATT_TRANSPORT, reason="ble_gatt_health_sync")
            total_rejected = int(res.get("rejected", 0)) + len(pre_rejected)
            accepted_cnt = int(res.get("accepted", 0))
            dup_cnt = int(res.get("duplicate", 0))
            is_replay = bool(res.get("idempotent_replay", False))
            ack_status = (
                "duplicate"
                if is_replay
                else ("partial" if total_rejected > 0 else "ok")
            )
            log_status = "completed" if total_rejected == 0 else "partial"
            msg = (
                "Duplicate sync replayed safely."
                if is_replay
                else (
                    f"Synced {accepted_cnt} accepted, {dup_cnt} duplicate, {total_rejected} rejected."
                )
            )
            return _log_and_ack(
                db,
                user_id=user.id,
                connection_id=link.id,
                device_label=parsed.device.device_name or device_label,
                idem_key=res.get("idempotency_key") or idem_str or parsed.sync.sync_id,
                msg_type=msg_type,
                log_status=log_status,
                ack_status=ack_status,
                error_code=ERR_OK if total_rejected == 0 else ERR_VALIDATION,
                message=msg,
                accepted=accepted_cnt,
                duplicate=dup_cnt,
                rejected=total_rejected,
                idempotent_replay=is_replay,
                synced_at=res.get("synced_at"),
            )

        if msg_type == "register_device":
            if not isinstance(payload, dict):
                return _log_and_ack(
                    db,
                    user_id=user.id,
                    connection_id=link.id,
                    device_label=device_label,
                    idem_key=idem_str,
                    msg_type=msg_type,
                    log_status="error",
                    ack_status="error",
                    error_code=ERR_VALIDATION,
                    message="'payload' must be a JSON object.",
                )
            try:
                dev_req = WearableDeviceRequest(**payload)
            except ValidationError:
                return _log_and_ack(
                    db,
                    user_id=user.id,
                    connection_id=link.id,
                    device_label=device_label,
                    idem_key=idem_str,
                    msg_type=msg_type,
                    log_status="error",
                    ack_status="error",
                    error_code=ERR_VALIDATION,
                    message="Invalid register_device payload.",
                )
            try:
                dev_res = upsert_v1_device(payload=dev_req, auth=auth, db=db, transport=BLE_GATT_TRANSPORT)
            except HTTPException as exc:
                return _log_and_ack(
                    db,
                    user_id=user.id,
                    connection_id=link.id,
                    device_label=device_label,
                    idem_key=idem_str,
                    msg_type=msg_type,
                    log_status="error",
                    ack_status="error",
                    error_code=ERR_VALIDATION,
                    message=str(exc.detail),
                )
            transport_state.record_activity(BLE_GATT_TRANSPORT, reason="ble_gatt_register_device")
            return _log_and_ack(
                db,
                user_id=user.id,
                connection_id=link.id,
                device_label=dev_req.device_name,
                idem_key=idem_str,
                msg_type=msg_type,
                log_status="completed",
                ack_status="ok",
                error_code=ERR_OK,
                message="Device registered.",
                data={"device_id": dev_res.get("id"), "device_name": dev_res.get("device_name")},
            )

        if msg_type == "status":
            st = build_health_sync_status(user_id=user.id, db=db)
            return _log_and_ack(
                db,
                user_id=user.id,
                connection_id=link.id,
                device_label=device_label,
                idem_key=idem_str,
                msg_type=msg_type,
                log_status="completed",
                ack_status="ok",
                error_code=ERR_OK,
                message="Status ready.",
                data=st,
            )

        if msg_type == "unlink":
            res = revoke_link_for_auth(auth=auth, db=db)
            return _log_and_ack(
                db,
                user_id=user.id,
                connection_id=link.id,
                device_label=device_label,
                idem_key=idem_str,
                msg_type=msg_type,
                log_status="completed",
                ack_status="ok",
                error_code=ERR_OK,
                message="Device unlinked.",
                data=res,
            )

        return _log_and_ack(
            db,
            user_id=user.id,
            connection_id=link.id,
            device_label=device_label,
            idem_key=idem_str,
            msg_type=msg_type,
            log_status="error",
            ack_status="error",
            error_code=ERR_UNSUPPORTED_TYPE,
            message=f"Unsupported envelope type '{msg_type}'.",
        )
    except Exception as exc:
        logger.error("ble_envelope_internal_error client=%s tid=%d err=%s", client_hash, transfer_id, type(exc).__name__)
        return build_ack_payload(
            transfer_id=transfer_id,
            status="error",
            error_code=ERR_INTERNAL,
            message="Internal processing error.",
        )
    finally:
        db.close()

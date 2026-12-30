# FitTrack AI — BLE GATT Health Sync Protocol (v1)

Canonical laptop-side Bluetooth Low Energy (BLE) GATT protocol for direct **Android FitTrack AI APK -> Windows Laptop** health data synchronization. Requires **no internet, no Wi-Fi, and no TCP fallback**.

> **Note:** Classic Bluetooth RFCOMM (`7f8e4a10-6b3c-4d2e-9a51-00f177ac0001`, channel 4) remains preserved as a separate optional transport in `backend/app/services/bt_rfcomm_receiver.py`. Both transports reuse the exact same authentication (`device_token` `ftd_...`), validation, deduplication, and `WearableHealthRecord` / `WearableSyncLog` tables.

---

## 1. Identifiers & UUIDs

| Role | UUID | BLE Properties | Auth Required |
| --- | --- | --- | --- |
| **Primary Service** | `7f8e4a10-6b3c-4d2e-9a51-00f177ac0010` | Primary Service | — |
| **Health Data Write** | `7f8e4a10-6b3c-4d2e-9a51-00f177ac0011` | `Write`, `WriteWithoutResponse` | Per inner JSON `token` (`ping` exempt) |
| **Device Information** | `7f8e4a10-6b3c-4d2e-9a51-00f177ac0012` | `Read` | None (no user/secret data exposed) |
| **Transfer Status** | `7f8e4a10-6b3c-4d2e-9a51-00f177ac0013` | `Read`, `Notify` | None (compact transfer state only) |
| **Acknowledgement** | `7f8e4a10-6b3c-4d2e-9a51-00f177ac0014` | `Read`, `Notify` | None (ACK/NACK metadata only) |

- **Protocol Version:** `1`
- **Transport Identifier in Backend DB:** `"ble_gatt"`
- **Recommended Android Write Mode:** `WRITE_TYPE_DEFAULT` (Write With Response) and subscribe to CCCD notifications on both **Transfer Status** and **Acknowledgement** characteristics before transmitting.

---

## 2. Binary Chunking Format (Health Data Write)

Every write to `7f8e4a10-6b3c-4d2e-9a51-00f177ac0011` consists of a **12-byte big-endian header** followed by a UTF-8 JSON body slice:

`struct !BBHIHH` (12 bytes):

| Offset | Size | Field | Type | Description |
| --- | ---: | --- | --- | --- |
| `0` | 1 | `version` | `uint8` | Must be `1` |
| `1` | 1 | `flags` | `uint8` | `0x01` = `FLAG_LAST`, `0x04` = `FLAG_RETRY` |
| `2` | 2 | `transfer_id` | `uint16` | Non-zero ID (`1..65535`), unique per transfer |
| `4` | 4 | `crc32` | `uint32` | IEEE CRC32 of the **entire reassembled UTF-8 JSON payload** |
| `8` | 2 | `seq` | `uint16` | 0-based chunk index (`0..total_chunks-1`) |
| `10` | 2 | `total_chunks` | `uint16` | Total chunks (`1..2048`) |
| `12` | N | `data` | `bytes` | Slice of UTF-8 JSON envelope (`N >= 1`) |

### Limits & Recovery Rules
- **Chunk payload size:** Android should compute `maxChunkPayload = min(negotiatedMtu - 3, 512) - 12` (minimum safe default `168` bytes when MTU is 183 or `20 - 3 - 12 = 5` — request MTU `247` or `517` immediately after connecting!).
- **Max reassembled payload:** `262,144` bytes (256 KiB).
- **Transfer timeout:** `30` seconds of inactivity per `transfer_id` purges incomplete buffers and emits `ERR_TRANSFER_TIMEOUT`.
- **Out-of-order chunks:** Supported within the same `transfer_id`.
- **Duplicate chunk (identical bytes):** Idempotently ignored and acknowledged with `status: "chunk_ok"`, `duplicate_chunk: true`.
- **Conflicting duplicate chunk (different bytes for same `transfer_id` + `seq`):** Rejected with `ERR_CHUNK_CONFLICT`.
- **Interrupted transfer recovery:** Android may resend only `missing_seqs` with `flags = 0x04` (`FLAG_RETRY`) before timeout, or open a new `transfer_id` reusing the same `idempotency_key` (existing `WearableSyncLog` guarantees zero duplicate DB records).

---

## 3. Inner JSON Envelope (Reassembled Payload)

```json
{
  "v": 1,
  "type": "health_sync",
  "token": "ftd_<opaque_device_token>",
  "idempotency_key": "ble-sync-20261230-001",
  "device_id": "android-pixel-or-vivo-id",
  "payload": {
    "device": {
      "device_name": "STORMCALL3_E995",
      "manufacturer": "boAt",
      "device_identifier": "4D:23:05:1E:E9:95",
      "connection_method": "health_connect"
    },
    "sync": {
      "sync_id": "ble-sync-20261230-001",
      "synced_at": "2026-12-30T15:00:00Z",
      "transport": "ble_gatt"
    },
    "metrics": [
      {
        "client_record_id": "hc-hr-unique-001",
        "type": "heart_rate",
        "value": 74,
        "unit": "bpm",
        "recorded_at": "2026-12-30T14:58:12Z",
        "start_time": null,
        "end_time": null,
        "timezone_offset": "+05:30",
        "source": "com.boat.crest",
        "source_label": "boAt Crest",
        "source_record_id": "hc-native-uuid-001"
      }
    ]
  }
}
```

### Supported `type` Values
| Type | Auth | Description |
| --- | --- | --- |
| `ping` | None | Read-only reachability check returning receiver info |
| `auth_check` | `token` | Verifies device token is valid and active |
| `register_device` | `token` | Registers/updates a watch/sensor (`WearableV1Device`) |
| `health_sync` | `token` | Batch-ingests health metrics into `WearableHealthRecord` & `WearableSyncLog` |
| `status` | `token` | Returns sync status summary for the linked account |
| `unlink` | `token` | Revokes the device token |

### Supported Metrics & Strict Unit Validation
| Metric `type` | Allowed `unit` Values | Canonical DB Unit | Valid Range |
| --- | --- | --- | --- |
| `heart_rate` | `bpm` | `bpm` | `1 .. 260` |
| `spo2` | `percent`, `%`, `pct` | `percent` | `> 0 .. 100` |
| `steps` | `count`, `steps` | `count` | `> 0 .. 500000` |
| `active_calories` | `kcal` | `kcal` | `> 0 .. 50000` |
| `total_calories` | `kcal` | `kcal` | `> 0 .. 100000` |
| `sleep_session` | `minutes`, `min` | `minutes` | `> 0 .. 1440` |
| `battery_level` | `percent`, `%`, `pct` | `percent` | `0 .. 100` |

- Original `recorded_at` ISO-8601 timestamp is **required** and preserved verbatim (never replaced with server receipt time).
- Missing or mismatched units are rejected with `ERR_VALIDATION`.

---

## 4. Device Information Characteristic (`...0012`, Read)

```json
{
  "service": "fittrack-ai",
  "transport": "ble_gatt",
  "protocol_version": 1,
  "api_version": "v1",
  "service_uuid": "7f8e4a10-6b3c-4d2e-9a51-00f177ac0010",
  "max_payload_bytes": 262144,
  "chunk_header_bytes": 12,
  "max_chunks": 2048,
  "chunk_timeout_sec": 30,
  "auth_required": true,
  "supported_metrics": ["heart_rate", "spo2", "steps", "active_calories", "total_calories", "sleep_session", "battery_level"]
}
```

---

## 5. Transfer Status Characteristic (`...0013`, Read/Notify)

```json
{
  "v": 1,
  "state": "idle | receiving | processing | completed | error",
  "transfer_id": 42,
  "received_chunks": 3,
  "total_chunks": 5,
  "missing_seqs": [3, 4],
  "last_error_code": "OK",
  "updated_at": "2026-12-30T15:00:01Z"
}
```

---

## 6. Acknowledgement Characteristic (`...0014`, Read/Notify)

```json
{
  "v": 1,
  "transfer_id": 42,
  "seq": 4,
  "status": "chunk_ok | ok | duplicate | partial | error",
  "error_code": "OK",
  "message": "Processed",
  "duplicate_chunk": false,
  "idempotent_replay": false,
  "idempotency_key": "ble-sync-20261230-001",
  "accepted": 12,
  "duplicate": 1,
  "rejected": 0,
  "missing_seqs": [],
  "synced_at": "2026-12-30T15:00:02Z"
}
```

---

## 7. Error Codes

| Code | Meaning |
| --- | --- |
| `OK` | Success |
| `ERR_MALFORMED_HEADER` | Chunk shorter than 12 bytes or empty data slice |
| `ERR_UNSUPPORTED_VERSION` | Header or JSON `v` != `1` |
| `ERR_INVALID_SEQ` | `transfer_id == 0`, `total_chunks == 0`, `total_chunks > 2048`, or `seq >= total_chunks` |
| `ERR_CHUNK_CONFLICT` | Same `(transfer_id, seq)` resent with different bytes or mismatched `crc32`/`total_chunks` |
| `ERR_CRC_MISMATCH` | Reassembled payload CRC32 does not match header |
| `ERR_PAYLOAD_TOO_LARGE` | Reassembled payload exceeds 256 KiB |
| `ERR_TRANSFER_TIMEOUT` | Incomplete transfer exceeded 30s inactivity |
| `ERR_TOO_MANY_TRANSFERS` | Too many concurrent incomplete transfers buffered |
| `ERR_INVALID_JSON` | Reassembled bytes are not valid UTF-8 JSON object |
| `ERR_MISSING_TYPE` | Envelope missing `type` |
| `ERR_UNSUPPORTED_TYPE` | Unknown envelope `type` |
| `ERR_UNAUTHORIZED` | Missing or unknown `device_token` |
| `ERR_TOKEN_REVOKED` | Device token has been revoked (re-link via QR) |
| `ERR_VALIDATION` | Schema, range, timestamp, or unit validation failed |
| `ERR_INTERNAL` | Unexpected server error |

---

## 8. Android Connection Checklist

1. Link the Android APK to your FitTrack AI account first (QR pairing generates `ftd_...` `device_token` via `POST /api/v1/wearables/link` — pair once over USB ADB reverse or HTTPS).
2. Pair the Android phone with the Windows laptop in Windows Bluetooth settings (recommended for stable BLE bonding).
3. Start the receiver on Windows (either standalone `python -m app.services.ble_gatt_server` or from **Smartwatches -> BLE GATT Receiver -> Start**).
4. In Android, scan for service UUID `7f8e4a10-6b3c-4d2e-9a51-00f177ac0010` (note: Windows advertises the 128-bit service UUID while `IsConnectable=true, IsDiscoverable=true`).
5. Connect -> `requestMtu(517)` -> discover services -> read Device Info (`...0012`) -> enable notifications (`CCCD 0x2902`) on Transfer Status (`...0013`) and Acknowledgement (`...0014`).
6. Chunk and write UTF-8 JSON envelopes to Health Data Write (`...0011`) and wait for `status: "ok" | "duplicate" | "partial"` on Acknowledgement (`...0014`).

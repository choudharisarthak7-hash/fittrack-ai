# FitTrack AI — Universal Wearable Integration (UWI) Guide

## 1. Architecture Overview
The **Universal Wearable Integration (UWI)** module is an independent package in both the Python FastAPI backend (`backend/wearable_integration/`) and React frontend (`frontend/src/components/wearables/`, `frontend/src/services/wearable/`), paired with separate native mobile companion gateways (`mobile_gateways/android_health_connect/`, `mobile_gateways/ios_healthkit/`).

```
[Web Bluetooth 0x180D/0x2A37] ----\
[Android Health Connect (Kotlin)] ---> [POST /api/v1/wearables/health-data/batch]
[Apple HealthKit (Swift)] -----------/        |
[OAuth Providers (Fitbit/Garmin/...)]         v
                                     [Data Normalizer & Validator]
                                              | (UTC ISO-8601 + Deduplication + Permissions)
                                              v
                                     [HealthRecord Table + HealthDataRouter]
                                              |
          +-----------------------------------+-----------------------------------+
          v                                   v                                   v
  [SleepTracker / User]             [CalorieTracker / User]             [Dashboard Telemetry]
  sleep_source="wearable"           calories_source="wearable"          HR, SpO2, Steps (UTC)
```

---

## 2. Database Schema & Migrations
- **Additive Migration (`backend/app/db/wearable_migrations.py`)**:
  - Safely inspects SQLite columns on `daily_logs` via `PRAGMA table_info(daily_logs)` and adds:
    - `sleep_source` (`VARCHAR`, default `'manual'`)
    - `calories_source` (`VARCHAR`, default `'manual'`)
    - `wearable_sleep_hrs` (`FLOAT`, default `0.0`)
    - `wearable_active_calories` (`INTEGER`, default `0`)
    - `steps` (`INTEGER`, default `0`)
    - `steps_source` (`VARCHAR`, nullable)
- **New UWI Tables** (`SQLAlchemy Base.metadata.create_all`):
  1. `wearable_devices` (`WearableDevice`): user-owned paired wearables, `gateway_type`, status, battery, firmware, `supported_metrics_json`.
  2. `health_records` (`HealthRecord`): canonical UTC records (`metric_type`, `measurement_kind`, `value`, `unit`, `measured_at`, `end_at`, `received_at`, `source`, `external_record_id`, `quality`, `routed_to_tracker`, `metadata_json`) with unique index `uq_user_source_metric_ext`.
  3. `provider_connections` (`ProviderConnection`): OAuth status, encrypted access/refresh tokens (`encrypted_access_token`, `encrypted_refresh_token`), `sync_cursor`, `granted_scopes_json`.
  4. `sync_histories` (`SyncHistory`): audit trail of `manual`, `background`, `realtime`, and `historical` sync jobs, counts (`records_received`, `records_stored`, `records_duplicates`, `records_invalid`), cursor progression, and `error_message`.
  5. `user_data_permissions` (`UserDataPermission`): granular per-source, per-metric user consent & revocation timestamps.

---

## 3. API Endpoints (`/api/v1`)
All endpoints enforce JWT Bearer auth (`get_current_user`) and strict `user_id` ownership checks:
- **Devices**:
  - `POST /api/v1/wearables/devices` — register/pair a device and initial consent metrics
  - `GET /api/v1/wearables/devices` — list authenticated user's devices
  - `GET /api/v1/wearables/devices/{device_id}` — device details
  - `PATCH /api/v1/wearables/devices/{device_id}` — update connection status / battery / firmware
  - `DELETE /api/v1/wearables/devices/{device_id}` — disconnect/remove device
- **Sync & Ingestion**:
  - `POST /api/v1/wearables/sync` — trigger manual / historical / gateway sync
  - `GET /api/v1/wearables/sync/history` — paginated sync audit history
  - `GET /api/v1/wearables/sync/{sync_id}` — check specific sync run
  - `POST /api/v1/wearables/health-data/batch` — ingest canonical batches (up to 2,000 records per request)
- **Providers & Permissions**:
  - `GET /api/v1/wearables/providers` — catalog + connection status (`fitbit`, `garmin`, `samsung`, `xiaomi`, `boat`, `noise`)
  - `POST /api/v1/wearables/providers/{provider_key}/authorize` — generate OAuth 2.0 URL if configured via env vars
  - `POST /api/v1/wearables/providers/{provider_key}/callback` — store encrypted OAuth tokens
  - `DELETE /api/v1/wearables/providers/{provider_key}/disconnect` — revoke tokens & metric permissions
  - `GET /api/v1/wearables/providers/permissions` / `PUT /api/v1/wearables/providers/permissions` — view/toggle per-metric consent
- **Routed Health Queries & Compatibility Routes (`/api/v1` and `/api/wearables`)**:
  - `GET /api/v1/health/heart-rate` & `GET /api/wearables/heart-rate`
  - `GET /api/v1/health/spo2` & `GET /api/wearables/oxygen`
  - `GET /api/v1/health/sleep` & `GET /api/wearables/sleep`
  - `GET /api/v1/health/calories` & `GET /api/wearables/calories` (keeps `active_energy` and `total_energy` strictly separate)
  - `GET /api/v1/health/steps` & `GET /api/wearables/steps`
  - `GET /api/v1/health/summary` & `GET /api/wearables/status`
  - `POST /api/wearables/connect`, `POST /api/wearables/sync`, `GET /api/wearables/devices`, `DELETE /api/wearables/disconnect`

---

## 4. Environment Variable Configuration
Copy `backend/.env.example` to `backend/.env`:
- `SECRET_KEY`: JWT signing key for FitTrack AI sessions
- `WEARABLE_ENCRYPTION_KEY`: Base secret used by `wearable_integration/utils/encryption.py` for at-rest OAuth token encryption (falls back to `SECRET_KEY` in dev if unset)
- `FITBIT_CLIENT_ID` / `FITBIT_CLIENT_SECRET` (for Fitbit OAuth 2.0)
- `GARMIN_CLIENT_ID` / `GARMIN_CLIENT_SECRET` (for Garmin Health API)
- `ENVIRONMENT`: Set to `production` in deployment (note: mock adapters are labeled `source="mock"` and intended strictly for dev/tests)

---

## 5. Companion Gateways & Manufacturer Integration Matrix
| Gateway / Vendor | Mechanism | Implementation Status | Hardware / Credential Requirement |
|---|---|---|---|
| **Web Bluetooth (BLE)** | Chrome/Edge `navigator.bluetooth` GATT (`0x180D/0x2A37`, `0x180F/0x2A19`, `0x1822/0x2A5F`) | **Implemented & Packet-Tested** | Physical BLE HRM/pulse oximeter exposing standard SIG UUIDs |
| **Android Health Connect** | `mobile_gateways/android_health_connect/` Kotlin + `androidx.health.connect:connect-client` + `WorkManager` | **Source Complete** (not compiled on Windows host without Android SDK) | Android 9+ device, Health Connect APK, Play Console declaration |
| **Apple HealthKit** | `mobile_gateways/ios_healthkit/` Swift `HKHealthStore` + `HKAnchoredObjectQuery` + `HKObserverQuery` | **Source Complete** (not compiled on Windows host without Xcode/macOS) | Apple Developer Account, Xcode HealthKit entitlement, iPhone/Apple Watch |
| **Fitbit / Google Health** | OAuth 2.0 adapter (`FITBIT_CLIENT_ID`) + Android Health Connect | **Adapter Ready** | Official Fitbit developer app credentials |
| **Garmin** | OAuth adapter (`GARMIN_CLIENT_ID`) + Health Connect / HealthKit sync | **Adapter Ready** | Approved Garmin Health Partner API credentials |
| **Samsung** | Android Health Connect bridge (Samsung Health syncs to Health Connect) | **Supported via Health Connect** | Samsung Health SDK Partner approval for direct SDK |
| **Xiaomi / Zepp** | Android Health Connect / Apple HealthKit bridge | **Supported via OS Health Hubs** | Proprietary BLE protocol intentionally not reverse-engineered |
| **boAt / Noise** | Companion app -> Android Health Connect / Apple HealthKit (standard BLE if exposed) | **Supported via OS Health Hubs** | No public official cloud REST API; proprietary GATT not reverse-engineered |

---

## 6. Known Limitations
1. **Tracker UI Scope**: Sleep (`SleepTracker.jsx`) and Calories (`CalorieTracker.jsx`) pre-existed in FitTrack AI and now display source attribution (`manual` vs `wearable`) alongside synced sessions. Dedicated standalone UI subpages for **Heart Rate (BPM)**, **SpO2**, **Steps**, **Respiratory Rate**, and **Skin Temperature** did not exist in the base app; their APIs (`/api/v1/health/*`), `WearableDashboard`, and the Dashboard Telemetry strip expose them without inventing duplicate tracker pages.
2. **Browser Sandbox Restrictions**: Safari & Firefox do not implement Web Bluetooth; Web Bluetooth also requires HTTPS (or `http://localhost` during local development).
3. **Background Sync Guarantees**: Neither Android `WorkManager` nor iOS `HKObserverQuery` guarantees real-time background execution under OEM battery-saver / Doze restrictions.
4. **Medical Disclaimer**: Wearable metrics shown in FitTrack AI are for general fitness and wellness informational tracking only and are not medical diagnoses.

---

## 7. Deployment Instructions
1. Set production secrets in `backend/.env` (`SECRET_KEY`, `WEARABLE_ENCRYPTION_KEY`, OAuth client IDs) and terminate TLS with HTTPS (required for Web Bluetooth and OAuth callbacks).
2. Run backend migrations automatically on startup (`uvicorn app.main:app --host 0.0.0.0 --port 8000` inside `backend/`).
3. Build frontend bundle (`cd frontend && npm run build`) and serve `dist/` behind your reverse proxy routing `/api` -> FastAPI backend.
4. Compile `mobile_gateways/android_health_connect` in Android Studio and `mobile_gateways/ios_healthkit` in Xcode for native Health Connect and Apple Watch connectivity.

"""
Hybrid Connectivity & Transport Detection Service
-------------------------------------------------
Coordinates Wi-Fi / LAN HTTP (preferred), USB ADB reverse loopback (fallback),
and optional direct Android-to-Windows Bluetooth RFCOMM transport.

Preserves all existing /api/v1/* endpoints and v0.6.0 APK compatibility.
"""

from __future__ import annotations

import ipaddress
import os
import shutil
import socket
import subprocess
import threading
from datetime import datetime, timezone
from typing import Any, Callable, Dict, List, Optional
from urllib.parse import urlparse

from sqlalchemy import inspect, text

TRANSPORT_PRIORITY: tuple[str, ...] = ("wifi", "usb", "bluetooth")
EXPLICIT_TRANSPORTS = {"wifi", "usb", "bluetooth", "ble_gatt"}
ALLOWED_TRANSPORTS = {"wifi", "usb", "bluetooth", "ble_gatt", "http"}

DEFAULT_BACKEND_PORT = int(os.getenv("BACKEND_PORT", "8000"))
USB_LOOPBACK_BASE = f"http://127.0.0.1:{DEFAULT_BACKEND_PORT}/"
BT_SERVICE_UUID = "7f8e4a10-6b3c-4d2e-9a51-00f177ac0001"
BT_DEFAULT_CHANNEL = int(os.getenv("BT_RFCOMM_CHANNEL", "4"))


def utcnow_iso() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def ensure_wearable_transport_upgrades(engine) -> None:
    """Safely add nullable transport columns to existing wearable v1 tables."""
    inspector = inspect(engine)
    tables = set(inspector.get_table_names())
    table_columns = {
        "wearable_account_links": {"last_transport": "ALTER TABLE wearable_account_links ADD COLUMN last_transport VARCHAR(32)"},
        "wearable_health_records": {"transport": "ALTER TABLE wearable_health_records ADD COLUMN transport VARCHAR(32)"},
        "wearable_sync_logs": {"transport": "ALTER TABLE wearable_sync_logs ADD COLUMN transport VARCHAR(32)"},
    }
    with engine.begin() as conn:
        for tbl, migrations in table_columns.items():
            if tbl not in tables:
                continue
            existing = {c["name"] for c in inspector.get_columns(tbl)}
            for col_name, ddl in migrations.items():
                if col_name not in existing:
                    conn.execute(text(ddl))


def _is_virtual_subnet(ip_str: str) -> bool:
    # Deprioritize VirtualBox host-only subnet (192.168.56.x) behind real Wi-Fi/LAN NICs.
    return ip_str.startswith("192.168.56.")


def detect_local_ipv4_addresses() -> List[str]:
    """Return sorted non-loopback local IPv4 addresses (primary route / real LAN first)."""
    candidates: set[str] = set()
    primary_ip: Optional[str] = None

    # Best-effort primary outbound interface detection (no network packet transmitted).
    try:
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
            s.settimeout(0.2)
            s.connect(("10.255.255.255", 1))
            ip = s.getsockname()[0]
            if ip and not ip.startswith("127.") and not ip.startswith("169.254."):
                primary_ip = ip
                candidates.add(ip)
    except OSError:
        pass

    try:
        hostname = socket.gethostname()
        for info in socket.getaddrinfo(hostname, None, socket.AF_INET):
            ip = info[4][0]
            if ip and not ip.startswith("127.") and not ip.startswith("169.254."):
                try:
                    parsed = ipaddress.ip_address(ip)
                    if isinstance(parsed, ipaddress.IPv4Address) and parsed.is_private:
                        candidates.add(ip)
                except ValueError:
                    continue
    except OSError:
        pass

    def _sort_key(ip: str) -> tuple[int, int, str]:
        return (
            0 if ip == primary_ip else 1,
            1 if _is_virtual_subnet(ip) else 0,
            ip,
        )

    return sorted(candidates, key=_sort_key)


def normalize_http_base(raw_url: str) -> str:
    candidate = (raw_url or "").strip()
    if not candidate:
        raise ValueError("Backend URL must not be empty.")
    parsed = urlparse(candidate)
    if (parsed.scheme or "").lower() not in ("http", "https") or not parsed.netloc:
        raise ValueError("Backend URL must include http:// or https:// and a host.")
    return candidate if candidate.endswith("/") else candidate + "/"


def _extract_host_only(raw_host_header: Optional[str]) -> str:
    if not raw_host_header:
        return ""
    val = raw_host_header.strip()
    if val.startswith("["):
        end = val.find("]")
        return val[1:end].lower() if end != -1 else val.lower()
    return val.split(":")[0].strip().lower()


def infer_http_transport(
    header_transport: Optional[str] = None,
    body_transport: Optional[str] = None,
    client_host: Optional[str] = None,
    host_header: Optional[str] = None,
) -> str:
    """
    Determine transport for an incoming HTTP request.
    1. Explicit X-FitTrack-Transport header (wifi | usb | bluetooth)
    2. Explicit sync.transport JSON field (wifi | usb | bluetooth)
    3. Loopback client + loopback Host header => usb (ADB reverse tunnel)
    4. Private non-loopback IPv4 client => wifi (LAN)
    5. Otherwise => http
    """
    for explicit in (header_transport, body_transport):
        if isinstance(explicit, str):
            clean = explicit.strip().lower()
            if clean in EXPLICIT_TRANSPORTS:
                return clean

    c_host = (client_host or "").strip().lower()
    h_host = _extract_host_only(host_header)

    if c_host in ("127.0.0.1", "::1", "localhost") and (
        not h_host or h_host in ("127.0.0.1", "::1", "localhost")
    ):
        return "usb"

    if c_host:
        try:
            addr = ipaddress.ip_address(c_host)
            if addr.is_private and not addr.is_loopback:
                return "wifi"
        except ValueError:
            pass

    if h_host:
        try:
            addr = ipaddress.ip_address(h_host)
            if addr.is_private and not addr.is_loopback:
                return "wifi"
        except ValueError:
            pass

    return "http"


def locate_adb_executable() -> Optional[str]:
    """Find adb on PATH or in standard Android SDK platform-tools locations."""
    found = shutil.which("adb")
    if found:
        return found

    candidates: List[str] = []
    if os.name == "nt":
        for env_var in ("LOCALAPPDATA", "ANDROID_HOME", "ANDROID_SDK_ROOT"):
            root = os.getenv(env_var)
            if not root:
                continue
            if env_var == "LOCALAPPDATA":
                candidates.append(os.path.join(root, "Android", "Sdk", "platform-tools", "adb.exe"))
            else:
                candidates.append(os.path.join(root, "platform-tools", "adb.exe"))
    else:
        for env_var in ("ANDROID_HOME", "ANDROID_SDK_ROOT"):
            root = os.getenv(env_var)
            if root:
                candidates.append(os.path.join(root, "platform-tools", "adb"))
        home = os.path.expanduser("~")
        candidates.extend([
            os.path.join(home, "Android", "Sdk", "platform-tools", "adb"),
            os.path.join(home, "Library", "Android", "sdk", "platform-tools", "adb"),
        ])

    for path in candidates:
        if path and os.path.isfile(path):
            return path
    return None


def format_adb_reverse_command(
    port: int = DEFAULT_BACKEND_PORT,
    adb_path: Optional[str] = None,
) -> str:
    """Return a copyable adb reverse command that works even when adb is not in PATH."""
    clean_port = int(port)
    if shutil.which("adb"):
        return f"adb reverse tcp:{clean_port} tcp:{clean_port}"
    exe = adb_path or locate_adb_executable()
    if not exe:
        return f"adb reverse tcp:{clean_port} tcp:{clean_port}"
    if " " in exe:
        if os.name == "nt":
            return f'& "{exe}" reverse tcp:{clean_port} tcp:{clean_port}'
        return f'"{exe}" reverse tcp:{clean_port} tcp:{clean_port}'
    return f"{exe} reverse tcp:{clean_port} tcp:{clean_port}"


def parse_adb_devices(output: str) -> List[Dict[str, Any]]:
    """Parse `adb devices -l` output into structured device records."""
    devices: List[Dict[str, Any]] = []
    for raw_line in (output or "").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("List of devices") or line.startswith("*"):
            continue
        parts = line.split()
        if len(parts) < 2:
            continue
        serial = parts[0]
        state = parts[1].lower()
        model = None
        product = None
        for token in parts[2:]:
            if token.startswith("model:"):
                model = token.split(":", 1)[1].strip() or None
            elif token.startswith("product:"):
                product = token.split(":", 1)[1].strip() or None
        devices.append({
            "serial": serial,
            "state": state,
            "model": model,
            "product": product,
        })
    return devices


def parse_adb_reverse_list(output: str, port: int = DEFAULT_BACKEND_PORT) -> Dict[str, Any]:
    """Parse `adb reverse --list` output and check if tcp:<port> -> tcp:<port> is active."""
    expected = f"tcp:{int(port)}"
    rules: List[str] = []
    active = False
    for raw_line in (output or "").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("*"):
            continue
        rules.append(line)
        parts = line.split()
        if len(parts) >= 3 and parts[1] == expected and parts[2] == expected:
            active = True
    return {"active": active, "rules": rules}


def _run_adb(
    adb_path: str,
    args: List[str],
    runner: Callable[..., Any] = subprocess.run,
    timeout: int = 8,
) -> tuple[bool, str]:
    kwargs: Dict[str, Any] = {
        "capture_output": True,
        "text": True,
        "timeout": timeout,
        "check": False,
    }
    if os.name == "nt":
        # Avoid flashing console windows when invoked from a GUI/server process.
        kwargs["creationflags"] = getattr(subprocess, "CREATE_NO_WINDOW", 0)
    try:
        proc = runner([adb_path, *args], **kwargs)
    except subprocess.TimeoutExpired:
        return False, f"ADB command timed out after {timeout}s."
    except OSError as exc:
        return False, str(exc)

    combined = "\n".join(p.strip() for p in (proc.stdout or "", proc.stderr or "") if p and p.strip())
    return proc.returncode == 0, combined


def get_usb_adb_status(
    port: int = DEFAULT_BACKEND_PORT,
    runner: Callable[..., Any] = subprocess.run,
    adb_path: Optional[str] = None,
) -> Dict[str, Any]:
    """Inspect real USB Android phone connection and adb reverse tcp:<port> tunnel status."""
    clean_port = int(port)
    exe = adb_path if adb_path is not None else locate_adb_executable()
    adb_in_path = bool(shutil.which("adb"))
    cmd = format_adb_reverse_command(clean_port, adb_path=exe)
    base: Dict[str, Any] = {
        "adb_available": bool(exe),
        "adb_in_path": adb_in_path,
        "adb_path": exe,
        "port": clean_port,
        "usb_base": f"http://127.0.0.1:{clean_port}/",
        "adb_reverse_command": cmd,
        "state": "adb_missing",
        "devices": [],
        "device_serial": None,
        "device_model": None,
        "reverse_active": False,
        "reverse_rules": [],
        "ready": False,
        "message": "",
    }
    if not exe:
        base["message"] = (
            "Android Platform Tools (adb) were not found in PATH or standard Android SDK folders. "
            "Install Android SDK Platform-Tools or add adb to PATH."
        )
        return base

    ok, output = _run_adb(exe, ["devices", "-l"], runner=runner)
    if not ok:
        base["state"] = "adb_error"
        base["message"] = output or "Failed to query connected USB devices via adb."
        return base

    devices = parse_adb_devices(output)
    base["devices"] = devices
    if not devices:
        base["state"] = "no_device"
        base["message"] = (
            "No Android phone detected over USB. Connect your phone with a USB data cable and enable USB debugging."
        )
        return base

    authorized = [d for d in devices if d["state"] == "device"]
    unauthorized = [d for d in devices if d["state"] == "unauthorized"]
    offline = [d for d in devices if d["state"] == "offline"]

    if not authorized:
        if unauthorized:
            target = unauthorized[0]
            base["state"] = "unauthorized"
            base["device_serial"] = target["serial"]
            base["device_model"] = target["model"]
            model_txt = f" ({target['model']})" if target["model"] else ""
            base["message"] = (
                f"Phone detected{model_txt}, but USB debugging is unauthorized. "
                "Unlock your phone, tap Allow on the USB debugging prompt (check 'Always allow from this computer'), "
                "then retry."
            )
            return base
        if offline:
            target = offline[0]
            base["state"] = "offline"
            base["device_serial"] = target["serial"]
            base["device_model"] = target["model"]
            base["message"] = "Phone appears offline in ADB. Reconnect the USB cable or toggle USB debugging."
            return base
        base["state"] = "not_ready"
        base["message"] = f"USB device state is '{devices[0]['state']}'. Reconnect your phone with USB debugging enabled."
        return base

    target = authorized[0]
    base["device_serial"] = target["serial"]
    base["device_model"] = target["model"]

    rev_ok, rev_out = _run_adb(exe, ["-s", target["serial"], "reverse", "--list"], runner=runner)
    if not rev_ok:
        base["state"] = "adb_error"
        base["message"] = rev_out or "Phone connected, but failed to inspect ADB reverse rules."
        return base

    rev = parse_adb_reverse_list(rev_out, port=clean_port)
    base["reverse_active"] = rev["active"]
    base["reverse_rules"] = rev["rules"]
    if rev["active"]:
        base["state"] = "ready"
        base["ready"] = True
        model_txt = f" ({target['model']})" if target["model"] else ""
        base["message"] = f"USB ADB reverse active for {target['serial']}{model_txt} on tcp:{clean_port}."
    else:
        base["state"] = "no_reverse"
        model_txt = f" ({target['model']})" if target["model"] else ""
        base["message"] = (
            f"Phone connected{model_txt}, but tcp:{clean_port} reverse tunnel is missing. "
            "Click 'Enable USB Tunnel' or run the ADB reverse command."
        )
    return base


def enable_usb_adb_reverse(
    port: int = DEFAULT_BACKEND_PORT,
    serial: Optional[str] = None,
    runner: Callable[..., Any] = subprocess.run,
    adb_path: Optional[str] = None,
) -> Dict[str, Any]:
    """Configure `adb reverse tcp:<port> tcp:<port>` for an authorized connected Android phone."""
    status = get_usb_adb_status(port=port, runner=runner, adb_path=adb_path)
    if not status["adb_available"] or status["state"] in ("no_device", "unauthorized", "offline", "adb_error", "not_ready"):
        return status

    authorized = [d for d in status["devices"] if d["state"] == "device"]
    if serial:
        matches = [d for d in authorized if d["serial"] == serial]
        if not matches:
            status["state"] = "device_not_found"
            status["ready"] = False
            status["message"] = f"Requested authorized device '{serial}' is not connected."
            return status
        target = matches[0]
    elif len(authorized) > 1:
        status["state"] = "multiple_devices"
        status["ready"] = False
        status["message"] = (
            "Multiple authorized Android devices are connected. Unplug extras or specify which device to use."
        )
        return status
    else:
        target = authorized[0]

    exe = status["adb_path"]
    clean_port = int(port)
    ok, out = _run_adb(
        exe,
        ["-s", target["serial"], "reverse", f"tcp:{clean_port}", f"tcp:{clean_port}"],
        runner=runner,
    )
    if not ok:
        status["state"] = "adb_error"
        status["ready"] = False
        status["reverse_active"] = False
        status["message"] = out or f"Failed to enable adb reverse tcp:{clean_port}."
        return status

    verified = get_usb_adb_status(port=clean_port, runner=runner, adb_path=exe)
    verified["device_serial"] = target["serial"]
    verified["device_model"] = target["model"]
    if not verified["reverse_active"]:
        verified["state"] = "adb_error"
        verified["ready"] = False
        verified["message"] = (
            out or f"Ran adb reverse, but tcp:{clean_port} was not present in `adb reverse --list`."
        )
    return verified


def build_transport_candidates(
    port: int = DEFAULT_BACKEND_PORT,
    preferred_wifi_base: Optional[str] = None,
    bt_status: Optional[Dict[str, Any]] = None,
    ble_gatt_status: Optional[Dict[str, Any]] = None,
) -> List[Dict[str, Any]]:
    """Build ordered transport descriptor list (Wi-Fi -> USB -> Bluetooth)."""
    lan_ips = detect_local_ipv4_addresses()
    wifi_url = None
    if preferred_wifi_base:
        try:
            wifi_url = normalize_http_base(preferred_wifi_base)
        except ValueError:
            wifi_url = None
    if not wifi_url and lan_ips:
        wifi_url = f"http://{lan_ips[0]}:{port}/"

    usb_url = f"http://127.0.0.1:{port}/"
    adb_exe = locate_adb_executable()
    bt = bt_status or {}
    ble = ble_gatt_status or {}

    candidates = [
        {
            "method": "wifi",
            "priority": 1,
            "role": "preferred",
            "label": "Wi-Fi / Local Network",
            "api_base": wifi_url,
            "available_urls": [f"http://{ip}:{port}/" for ip in lan_ips],
            "available": bool(wifi_url),
            "requires_apk_rebuild_for_http": True,
            "note": (
                "Cleartext http://<LAN-IP> is blocked by the installed APK's network_security_config.xml. "
                "Use HTTPS or rebuild the APK to enable LAN cleartext."
            ),
        },
        {
            "method": "usb",
            "priority": 2,
            "role": "fallback",
            "label": "USB / ADB Reverse",
            "api_base": usb_url,
            "available_urls": [usb_url],
            "available": bool(adb_exe),
            "adb_in_path": bool(shutil.which("adb")),
            "setup_command": format_adb_reverse_command(port=port, adb_path=adb_exe),
            "requires_apk_rebuild_for_http": False,
            "note": "Supported immediately by the installed v0.6.0 APK when USB ADB reverse is active.",
        },
        {
            "method": "bluetooth",
            "priority": 3,
            "role": "optional",
            "label": "Bluetooth RFCOMM (Android -> Windows)",
            "service_uuid": bt.get("service_uuid", BT_SERVICE_UUID),
            "rfcomm_channel": bt.get("channel", BT_DEFAULT_CHANNEL),
            "adapter_address": bt.get("adapter_address"),
            "available": bool(bt.get("supported", False)),
            "running": bool(bt.get("running", False)),
            "requires_apk_rebuild_for_http": True,
            "note": (
                "Direct Android-to-Windows Classic Bluetooth RFCOMM transport (separate from watch-to-phone BLE). "
                "Requires an APK rebuild with an RFCOMM client."
            ),
        },
    ]
    if ble_gatt_status is not None:
        candidates.append(
            {
                "method": "ble_gatt",
                "priority": 4,
                "role": "optional",
                "label": "Bluetooth BLE GATT (Android -> Windows)",
                "service_uuid": ble.get("service_uuid"),
                "characteristics": ble.get("characteristics"),
                "protocol_version": ble.get("protocol_version", 1),
                "available": bool(ble.get("supported", False) and ble.get("peripheral_role_supported", False)),
                "running": bool(ble.get("running", False)),
                "requires_apk_rebuild_for_http": True,
                "note": (
                    "Direct Android-to-Windows BLE GATT server (no internet/Wi-Fi required). "
                    "Requires matching Android BLE GATT client implementing docs/BLE_GATT_SYNC_PROTOCOL.md."
                ),
            }
        )
    return candidates


class HybridTransportState:
    """Thread-safe record of server-observed transport usage and transitions."""

    def __init__(self, max_events: int = 25):
        self._lock = threading.Lock()
        self._max_events = max_events
        self._last_transport: Optional[str] = None
        self._last_seen_at: Optional[str] = None
        self._events: List[Dict[str, str]] = []

    def record_activity(self, transport: str, reason: str = "request") -> None:
        clean = (transport or "http").strip().lower()
        if clean not in ALLOWED_TRANSPORTS:
            clean = "http"
        now_iso = utcnow_iso()
        with self._lock:
            changed = self._last_transport is not None and self._last_transport != clean
            self._last_transport = clean
            self._last_seen_at = now_iso
            if changed or not self._events:
                self._events.append(
                    {
                        "from": self._events[-1]["to"] if self._events else "none",
                        "to": clean,
                        "reason": reason,
                        "at": now_iso,
                    }
                )
                if len(self._events) > self._max_events:
                    self._events = self._events[-self._max_events :]

    def snapshot(self) -> Dict[str, Any]:
        with self._lock:
            return {
                "last_transport": self._last_transport,
                "last_seen_at": self._last_seen_at,
                "recent_switches": list(reversed(self._events)),
            }


transport_state = HybridTransportState()

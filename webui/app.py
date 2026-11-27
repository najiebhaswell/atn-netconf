#!/usr/bin/env python3
"""Web-UI untuk Huawei NetEngine/ATN lewat NETCONF: lihat interface dan BGP, serta tambah/ubah/hapus interface.

Perubahan selalu lewat datastore candidate: edit-config -> validate -> confirmed-commit.
Perangkat otomatis rollback kalau commit tidak dikonfirmasi sebelum CONFIRM_TIMEOUT habis.
Jalankan:  .venv/bin/python webui/app.py   (lalu buka http://127.0.0.1:8088)

Konfigurasi lewat environment:
  ATN_HOST (192.0.2.1)  ATN_PORT (830)  ATN_USER (netconf)
  ATN_KEY (~/.ssh/id_rsa_netconf)  ATN_LEGACY_RSA (1)  CACHE_TTL (10 detik)
  WEB_HOST (127.0.0.1)  WEB_PORT (8088)
  ATN_CLI_PORT (22, SSH CLI untuk ping/tracert)  DIAG_MAX_RUNTIME (600 detik)
  CONFIRM_TIMEOUT (120 detik)  PROTECTED_IFS (daftar interface tambahan yang dikunci, pisah koma)
"""
from contextvars import ContextVar
import ipaddress
import json
import os
import re
import threading
import time
from pathlib import Path

from fastapi import FastAPI, HTTPException, Request
from fastapi.staticfiles import StaticFiles
from starlette.concurrency import run_in_threadpool
from fastapi.responses import FileResponse, StreamingResponse
from lxml import etree
from ncclient import manager
from ncclient.operations.rpc import RPCError

import bgpwrite
import cliconf
import diag
import gwcheck
import ifwrite
import nat
import resources
import routes
import rtpolicy

HOST = os.environ.get("ATN_HOST", "192.0.2.1")
PORT = int(os.environ.get("ATN_PORT", "830"))
CLI_PORT = int(os.environ.get("ATN_CLI_PORT", "22"))
USER = os.environ.get("ATN_USER", "netconf")
KEY = os.path.expanduser(os.environ.get("ATN_KEY", "~/.ssh/id_rsa_netconf"))
LEGACY_RSA = os.environ.get("ATN_LEGACY_RSA", "1") == "1"
CACHE_TTL = float(os.environ.get("CACHE_TTL", "10"))
# Setelah koneksi/login gagal, jangan coba lagi sebelum jeda ini lewat.
# VRP memblokir IP sumber (ssh server ip-block) setelah beberapa kali gagal.
CONNECT_BACKOFF = 120
# VRP menerima confirm-timeout 60..65535 detik.
CONFIRM_TIMEOUT = min(65535, max(60, int(os.environ.get("CONFIRM_TIMEOUT", "120"))))
AUDIT_LOG = Path(__file__).parent / "audit.log"
ROUTERS_FILE = Path(os.environ.get("ATN_ROUTERS_FILE", str(Path(__file__).parent / "routers.json")))

if LEGACY_RSA:
    # VRP 8.191 hanya menerima signature ssh-rsa (SHA1); butuh paramiko < 4.
    import paramiko

    _orig_init = paramiko.Transport.__init__

    def _init(self, *a, **kw):
        kw.setdefault("disabled_algorithms", {"pubkeys": ["rsa-sha2-512", "rsa-sha2-256"]})
        _orig_init(self, *a, **kw)

    paramiko.Transport.__init__ = _init

NS_IFM = "urn:huawei:yang:huawei-ifm"
NS_NI = "urn:huawei:yang:huawei-network-instance"
NS_BGP = "urn:huawei:yang:huawei-bgp"
NS_SYS = "urn:huawei:yang:huawei-system"
NS_CFG = "urn:huawei:yang:huawei-cfg"
NS_ND = "urn:huawei:yang:huawei-ipv6-nd"

# Tiap filter adalah tuple elemen subtree (dikirim dalam satu <get>); tuple juga jadi kunci cache.
FILTER_VRF = (f'<network-instance xmlns="{NS_NI}"><instances><instance><name/></instance></instances></network-instance>',)
FILTER_ARP = ('<arp xmlns="urn:huawei:yang:huawei-arp"><query-entries/></arp>',)
FILTER_ND = (f'<ipv6-nd xmlns="{NS_ND}"><ipv6-neighbors/></ipv6-nd>',)
FILTER_SYSTEM = (f'<system xmlns="{NS_SYS}"><system-info/></system>',)
FILTER_STARTUP = (f'<cfg xmlns="{NS_CFG}"><startup-infos/></cfg>',)
# Hanya field yang dipakai web-UI. <interface/> kosong menarik ~400 KB (ARP, cpudefend, statistik LACP, dll.)
# dan butuh ~6,6 detik di ATN 910C; filter ini ~46 KB dan ~1,4 detik.
FILTER_IFM = (f'''<ifm xmlns="{NS_IFM}"><interfaces><interface>
<name/><class/><type/><parent-name/><position/><aggregation-name/><description/><admin-status/><mtu/><vrf-name/>
<dynamic><oper-status/><physical-status/><mtu/><bandwidth/><mac-address/></dynamic>
<common-statistics><in-bit-rate/><out-bit-rate/><in-use-rate/><out-use-rate/></common-statistics>
<mib-statistics><receive-byte/><send-byte/><receive-error-packet/><send-error-packet/><receive-drop-packet/><send-drop-packet/></mib-statistics>
<ipv4 xmlns="urn:huawei:yang:huawei-ip"><addresses/></ipv4>
<ipv6 xmlns="urn:huawei:yang:huawei-ip"><auto-link-local/><addresses/><state><addresses/></state></ipv6>
<ethernet xmlns="urn:huawei:yang:huawei-ethernet"><l3-sub-interface><vlan-type-dot1q/><qinq-termination><tag/><arp-broadcast-enable/><qinq-vids/></qinq-termination></l3-sub-interface></ethernet>
<trunk xmlns="urn:huawei:yang:huawei-ifm-trunk"><work-mode/><hash-type/><min-up-num/><max-up-num/><up-member-num/><member-num/><max-bandwidth/>
  <members><member><name/><status/><weight/><lacp xmlns="urn:huawei:yang:huawei-lacp"><port-negotiate-parameter><status/></port-negotiate-parameter></lacp></member></members>
  <lacp xmlns="urn:huawei:yang:huawei-lacp"><receive-timeout-type/><support-preempt/><preempt-delay/><max-active-num/></lacp>
</trunk>
</interface></interfaces></ifm>''',)
FILTER_BGP = (
    f'<bgp xmlns="{NS_BGP}"><base-process><enable/><as/></base-process></bgp>',
    f'''<network-instance xmlns="{NS_NI}"><instances><instance><name/>
  <bgp xmlns="{NS_BGP}"><base-process><router-id/><effect-router-id/><afs><af><type/></af></afs><peers/></base-process></bgp>
</instance></instances></network-instance>''',
)


def strip_ns(root):
    for el in root.iter():
        if isinstance(el.tag, str) and "}" in el.tag:
            el.tag = el.tag.split("}", 1)[1]
    return root


def txt(el, path, default=None):
    if el is None:
        return default
    v = el.findtext(path)
    return v.strip() if v is not None else default


def num(el, path):
    v = txt(el, path)
    try:
        return int(v)
    except (TypeError, ValueError):
        return None


class Device:
    """Satu sesi NETCONF + CLI SSH terisolasi per router, dengan cache dan pending state sendiri."""

    def __init__(self, router_id="default", name="", host=None, port=None, cli_port=None,
                 user=None, key=None, password=None, legacy_rsa=None, hostkey_verify=True):
        self.router_id = router_id
        self.host = HOST if host is None else host
        self.name = (name or self.host).strip()
        self.port = PORT if port is None else int(port)
        self.cli_port = CLI_PORT if cli_port is None else int(cli_port)
        self.user = USER if user is None else user
        self.key = KEY if key is None else (os.path.expanduser(key) if key else "")
        self.password = password or None
        self.legacy_rsa = LEGACY_RSA if legacy_rsa is None else bool(legacy_rsa)
        self.hostkey_verify = bool(hostkey_verify)
        self.cli = diag.CliRunner(
            self.host, self.cli_port, self.user, self.key,
            self.legacy_rsa, password=self.password, hostkey_verify=self.hostkey_verify,
        )
        self.lock = threading.Lock()
        self.m = None
        self.last_fail = 0.0
        self.last_error = None
        self.cache = {}
        self.tracked_cache = {"ts": 0.0, "routes": [], "error": None}
        self.tracked_lock = threading.Lock()
        self.nat_cache = {"ts": 0.0, "data": None}
        self.nat_lock = threading.Lock()
        self.sys_summary = {}
        # Confirmed-commit yang menunggu konfirmasi: {"summary", "xml", "deadline"}.
        self.pending = None

    def _connect(self):
        if self.m is not None and self.m.connected:
            return
        wait = CONNECT_BACKOFF - (time.time() - self.last_fail)
        if self.last_fail and wait > 0:
            raise HTTPException(503, f"Koneksi gagal sebelumnya ({self.last_error}); coba lagi dalam {int(wait)} detik")
        try:
            kw = {
                "host": self.host, "port": self.port, "username": self.user,
                "allow_agent": False, "look_for_keys": False,
                "hostkey_verify": self.hostkey_verify,
                "device_params": {"name": "huaweiyang"}, "timeout": 60,
            }
            if self.password and not self.key:
                kw["password"] = self.password
            else:
                kw["key_filename"] = self.key
                if self.password:
                    kw["password"] = self.password
            self.m = manager.connect(**kw)
            self.last_fail = 0.0
            self.last_error = None
        except Exception as e:
            self.m = None
            self.last_fail = time.time()
            self.last_error = f"{type(e).__name__}: {e}"
            raise HTTPException(503, f"Gagal konek NETCONF ke {self.host}: {self.last_error}")

    def _drop_session(self):
        # Sesi putus/rusak: tutup supaya request berikutnya konek ulang. Confirmed-commit yang
        # belum dikonfirmasi otomatis di-rollback perangkat begitu sesinya hilang.
        try:
            if self.m is not None:
                self.m.close_session()
        except Exception:
            pass
        self.m = None
        if self.pending and self.pending.get("kind") != "cli":
            audit("rollback", self.pending["summary"], host=self.host, router_id=self.router_id,
                  router_name=self.name, note="sesi NETCONF putus sebelum konfirmasi")
            self.pending = None

    def _expire_pending(self):
        if self.pending and time.time() > self.pending["deadline"]:
            if self.pending.get("session") is not None:
                self.pending["session"].__exit__(None, None, None)
            audit("rollback", self.pending["summary"], host=self.host, router_id=self.router_id,
                  router_name=self.name, note="timeout konfirmasi habis; perangkat rollback otomatis")
            self.pending = None
            self.cache.clear()

    def get(self, flt, max_age=CACHE_TTL):
        now = time.time()
        # cache: flt -> (ts, root)
        hit = self.cache.get(flt)
        if hit and now - hit[0] < max_age:
            return hit[1], hit[0]
        with self.lock:
            hit = self.cache.get(flt)
            if hit and time.time() - hit[0] < max_age:
                return hit[1], hit[0]
            self._connect()
            try:
                reply = self.m.get(filter=list(flt))
            except Exception as e:
                self._drop_session()
                raise HTTPException(502, f"NETCONF get gagal: {type(e).__name__}: {e}")
            root = strip_ns(etree.fromstring(reply.xml.encode()))
            ts = time.time()
            self.cache[flt] = (ts, root)
            return root, ts

    def stage(self, configs, summary, commit):
        """edit-config ke candidate lalu validate. commit=False: discard (uji saja).
        commit=True: confirmed-commit dengan CONFIRM_TIMEOUT, menunggu konfirmasi."""
        with self.lock:
            self._expire_pending()
            if self.pending:
                raise HTTPException(409, "Masih ada perubahan yang menunggu konfirmasi; konfirmasi atau batalkan dulu")
            self._connect()
            m = self.m
            locked = False
            try:
                m.lock(target="candidate")
                locked = True
                m.discard_changes()
                for config in configs:  # beberapa edit-config berurutan, tetap satu validate + commit
                    m.edit_config(target="candidate", config=config)
                m.validate(source="candidate")
                if not commit:
                    m.discard_changes()
                    return {"validated": True}
                m.commit(confirmed=True, timeout=str(CONFIRM_TIMEOUT))
                self.pending = {"summary": summary, "xml": ifwrite.pretty(configs),
                                "deadline": time.time() + CONFIRM_TIMEOUT}
                self.cache.clear()
                audit("commit-confirmed", summary, host=self.host, router_id=self.router_id,
                      router_name=self.name, xml=self.pending["xml"], timeout=CONFIRM_TIMEOUT)
                return {"validated": True, "pending": self.status_dict()}
            except RPCError as e:
                try:
                    m.discard_changes()
                except Exception:
                    pass
                if commit:
                    audit("rejected", summary, host=self.host, router_id=self.router_id,
                          router_name=self.name, error=_rpc_msg(e))
                raise HTTPException(422, f"Ditolak perangkat: {_rpc_msg(e)}")
            except HTTPException:
                raise
            except Exception as e:
                self._drop_session()
                raise HTTPException(502, f"NETCONF gagal: {type(e).__name__}: {e}")
            finally:
                if locked and self.m is not None:
                    try:
                        m.unlock(target="candidate")
                    except Exception:
                        pass

    def confirm(self):
        with self.lock:
            self._expire_pending()
            if not self.pending:
                raise HTTPException(409, "Tidak ada commit yang menunggu konfirmasi (mungkin sudah rollback karena timeout)")
            if self.pending.get("kind") == "cli":
                try:
                    out = cliconf.confirm(self.pending["session"])
                except Exception as e:
                    audit("rollback", self.pending["summary"], host=self.host, router_id=self.router_id,
                          router_name=self.name, via="cli", note=f"konfirmasi trial gagal ({e}); sesi CLI ditutup")
                    self.pending = None
                    self.cache.clear()
                    self.tracked_cache["ts"] = 0.0
                    self.nat_cache["ts"] = 0.0
                    raise HTTPException(502, f"Konfirmasi commit trial gagal; sesi ditutup dan perangkat akan rollback saat waktu habis: {e}")
                audit("confirmed", self.pending["summary"], host=self.host, router_id=self.router_id,
                      router_name=self.name, via="cli", output=out)
                self.pending = None
                self.cache.clear()
                self.tracked_cache["ts"] = 0.0
                self.nat_cache["ts"] = 0.0
                return {"confirmed": True}
            try:
                self.m.commit()
            except Exception as e:
                self._drop_session()
                raise HTTPException(502, f"Konfirmasi gagal, perangkat akan rollback: {type(e).__name__}: {e}")
            audit("confirmed", self.pending["summary"], host=self.host, router_id=self.router_id, router_name=self.name)
            self.pending = None
            self.cache.clear()
            return {"confirmed": True}

    def cancel(self):
        with self.lock:
            self._expire_pending()
            if not self.pending:
                raise HTTPException(409, "Tidak ada commit yang menunggu konfirmasi")
            if self.pending.get("kind") == "cli":
                try:
                    out = cliconf.abort(self.pending["session"])
                except Exception as e:
                    audit("cancelled", self.pending["summary"], host=self.host, router_id=self.router_id,
                          router_name=self.name, via="cli",
                          note=f"abort trial gagal ({e}); sesi CLI ditutup agar perangkat rollback")
                    self.pending = None
                    self.cache.clear()
                    self.tracked_cache["ts"] = 0.0
                    self.nat_cache["ts"] = 0.0
                    return {"cancelled": True, "note": f"abort trial gagal ({e}); sesi CLI ditutup agar perangkat rollback"}
                audit("cancelled", self.pending["summary"], host=self.host, router_id=self.router_id,
                      router_name=self.name, via="cli", output=out)
                self.pending = None
                self.cache.clear()
                self.tracked_cache["ts"] = 0.0
                self.nat_cache["ts"] = 0.0
                return {"cancelled": True}
            try:
                self.m.cancel_commit()
            except Exception as e:
                # Kalau cancel-commit gagal, putuskan sesi: perangkat rollback saat sesi hilang.
                self._drop_session()
                return {"cancelled": True, "note": f"cancel-commit gagal ({e}); sesi diputus agar perangkat rollback"}
            audit("cancelled", self.pending["summary"], host=self.host, router_id=self.router_id, router_name=self.name)
            self.pending = None
            self.cache.clear()
            return {"cancelled": True}

    def stage_cli(self, lines, summary, commit, answer="n"):
        """Jalur CLI two-stage. commit=False: dry-run (diff lalu buang). commit=True: commit trial."""
        with self.lock:
            self._expire_pending()
            if self.pending:
                raise HTTPException(409, "Masih ada perubahan yang menunggu konfirmasi; konfirmasi atau batalkan dulu")
            try:
                if not commit:
                    diff, _ = cliconf.dry_run(self.cli, lines, answer=answer)
                    return {"validated": True, "diff": diff}
                diff, log, session = cliconf.trial(self.cli, lines, CONFIRM_TIMEOUT, answer=answer)
            except cliconf.CliConfigError as e:
                if commit:
                    audit("rejected", summary, host=self.host, router_id=self.router_id, router_name=self.name, via="cli", error=str(e))
                raise HTTPException(422, str(e))
            except Exception as e:
                raise HTTPException(502, f"Sesi CLI gagal: {type(e).__name__}: {e}")
            self.pending = {"summary": summary, "kind": "cli", "session": session, "deadline": time.time() + CONFIRM_TIMEOUT,
                            "xml": "# perintah CLI\n" + "\n".join(lines) + "\n\n# perubahan menurut perangkat\n" + diff}
            self.cache.clear()
            self.tracked_cache["ts"] = 0.0
            self.nat_cache["ts"] = 0.0
            audit("commit-trial", summary, host=self.host, router_id=self.router_id,
                  router_name=self.name, via="cli", lines=lines, diff=diff, timeout=CONFIRM_TIMEOUT)
            return {"validated": True, "diff": diff, "pending": self.status_dict()}

    def rpc(self, elem):
        """Kirim RPC operasional (mis. <test-instance-execution>) di luar datastore candidate."""
        with self.lock:
            self._connect()
            try:
                reply = self.m.dispatch(elem)
                self.cache.clear()
                return reply
            except RPCError as e:
                raise HTTPException(422, f"Ditolak perangkat: {_rpc_msg(e)}")
            except Exception as e:
                self._drop_session()
                raise HTTPException(502, f"NETCONF RPC gagal: {type(e).__name__}: {e}")

    def status_dict(self):
        if not self.pending:
            return None
        return {"summary": self.pending["summary"], "xml": self.pending["xml"],
                "remaining": max(0, int(self.pending["deadline"] - time.time()))}


def _rpc_msg(e):
    msg = getattr(e, "message", None) or str(e)
    return " ".join(msg.split())


def audit(event, summary, **extra):
    d = current_dev() if "dev" in globals() else None
    rec = {
        "time": time.strftime("%Y-%m-%d %H:%M:%S"),
        "router_id": extra.pop("router_id", d.router_id if d else "default"),
        "router_name": extra.pop("router_name", d.name if d else HOST),
        "host": extra.pop("host", d.host if d else HOST),
        "event": event,
        "summary": summary,
        **extra,
    }
    with open(AUDIT_LOG, "a") as f:
        f.write(json.dumps(rec, ensure_ascii=False) + "\n")


_routers_lock = threading.Lock()
_req_router_id: ContextVar[str | None] = ContextVar("router_id", default=None)
ROUTERS: dict[str, Device] = {}
DEFAULT_ROUTER_ID = "default"


def _dev_to_cfg(d: Device):
    return {
        "id": d.router_id, "name": d.name, "host": d.host,
        "port": d.port, "cli_port": d.cli_port, "user": d.user,
        "key": d.key, "password": d.password or "",
        "legacy_rsa": d.legacy_rsa, "hostkey_verify": d.hostkey_verify,
    }


def _dev_public(d: Device):
    return {
        "id": d.router_id,
        "name": d.name,
        "host": d.host,
        "port": d.port,
        "cli_port": d.cli_port,
        "user": d.user,
        "key": d.key,
        "has_password": bool(d.password),
        "legacy_rsa": d.legacy_rsa,
        "hostkey_verify": d.hostkey_verify,
        "connected": bool(d.m is not None and d.m.connected),
        "last_error": d.last_error,
        "pending": d.status_dict(),
        "sys_summary": d.sys_summary,
        "is_default": d.router_id == DEFAULT_ROUTER_ID,
    }


def _save_routers():
    payload = {"default": DEFAULT_ROUTER_ID, "routers": [_dev_to_cfg(d) for d in ROUTERS.values()]}
    tmp = ROUTERS_FILE.with_suffix(".tmp")
    tmp.write_text(json.dumps(payload, indent=2, ensure_ascii=False))
    os.chmod(tmp, 0o600)
    tmp.replace(ROUTERS_FILE)


def _load_routers():
    global DEFAULT_ROUTER_ID
    ROUTERS.clear()
    rows = []
    if ROUTERS_FILE.exists():
        try:
            raw = json.loads(ROUTERS_FILE.read_text())
            rows = raw.get("routers") or []
            if raw.get("default"):
                DEFAULT_ROUTER_ID = str(raw["default"])
        except Exception:
            rows = []
    if not rows:
        rows = [{
            "id": "default", "name": os.environ.get("ATN_NAME", HOST),
            "host": HOST, "port": PORT, "cli_port": CLI_PORT, "user": USER,
            "key": KEY, "password": os.environ.get("ATN_PASSWORD", ""),
            "legacy_rsa": LEGACY_RSA, "hostkey_verify": True,
        }]
    for r in rows:
        rid = str(r.get("id") or "default")
        ROUTERS[rid] = Device(
            router_id=rid, name=r.get("name") or r.get("host") or rid,
            host=r.get("host"), port=r.get("port"), cli_port=r.get("cli_port"),
            user=r.get("user"), key=r.get("key"), password=r.get("password"),
            legacy_rsa=r.get("legacy_rsa"), hostkey_verify=r.get("hostkey_verify", True),
        )
    if DEFAULT_ROUTER_ID not in ROUTERS:
        DEFAULT_ROUTER_ID = next(iter(ROUTERS))


_load_routers()
dev = ROUTERS[DEFAULT_ROUTER_ID]
cli = dev.cli
_tracked_cache = dev.tracked_cache
_nat_cache = dev.nat_cache
app = FastAPI(title="ATN Web-UI")
STATIC = Path(__file__).parent / "static"
app.mount("/assets", StaticFiles(directory=str(STATIC / "assets"), check_dir=False), name="assets")


@app.middleware("http")
async def _router_middleware(request: Request, call_next):
    rid = request.headers.get("X-Router-Id") or request.query_params.get("router") or None
    tok = _req_router_id.set(rid)
    try:
        return await call_next(request)
    finally:
        _req_router_id.reset(tok)


def current_dev() -> Device:
    rid = _req_router_id.get()
    if not rid or rid == DEFAULT_ROUTER_ID:
        return dev
    d = ROUTERS.get(rid)
    if d is None:
        raise HTTPException(404, f"Router {rid!r} tidak ditemukan")
    return d


def _validate_router_req(req, require_secret=True):
    name = (req.get("name") or "").strip()
    host = (req.get("host") or "").strip()
    user = (req.get("user") or "").strip()
    if not name or len(name) > 64:
        raise HTTPException(400, "Nama router wajib diisi (1–64 karakter)")
    if not host:
        raise HTTPException(400, "Host / IP router wajib diisi")
    try:
        ipaddress.ip_address(host)
    except ValueError:
        if not diag.HOST_RE.match(host):
            raise HTTPException(400, f"Host tidak valid: {host!r}")
    if not user or len(user) > 64:
        raise HTTPException(400, "Username SSH/NETCONF wajib diisi")
    try:
        port = int(req.get("port") or 830)
        cli_port = int(req.get("cli_port") or 22)
    except (TypeError, ValueError):
        raise HTTPException(400, "Port NETCONF dan CLI harus angka")
    if not (1 <= port <= 65535 and 1 <= cli_port <= 65535):
        raise HTTPException(400, "Port harus 1–65535")
    key = (req.get("key") or "").strip()
    password = req.get("password") or ""
    if require_secret and not key and not password:
        raise HTTPException(400, "Isi path SSH private key atau password")
    return {
        "name": name, "host": host, "port": port, "cli_port": cli_port, "user": user,
        "key": key, "password": password,
        "legacy_rsa": bool(req.get("legacy_rsa", True)),
        "hostkey_verify": bool(req.get("hostkey_verify", True)),
    }


@app.get("/api/routers")
def list_routers():
    with _routers_lock:
        for d in ROUTERS.values():
            with d.lock:
                d._expire_pending()
        return {"default": DEFAULT_ROUTER_ID, "routers": [_dev_public(d) for d in ROUTERS.values()]}


@app.post("/api/routers")
def add_router(req: dict):
    cfg = _validate_router_req(req, require_secret=True)
    with _routers_lock:
        base = re.sub(r"[^a-z0-9-]+", "-", cfg["name"].lower()).strip("-") or "router"
        rid = base[:32]
        n = 2
        while rid in ROUTERS:
            rid = f"{base[:26]}-{n}"
            n += 1
        d = Device(router_id=rid, **cfg)
        ROUTERS[rid] = d
        _save_routers()
    audit("router-add", f"Tambah router {d.name} ({d.host}:{d.port})", host=d.host, router_id=d.router_id, router_name=d.name)
    return {"router": _dev_public(d)}


@app.put("/api/routers/{rid}")
def update_router(rid: str, req: dict):
    with _routers_lock:
        d = ROUTERS.get(rid)
        if not d:
            raise HTTPException(404, f"Router {rid!r} tidak ditemukan")
        with d.lock:
            d._expire_pending()
            if d.pending:
                raise HTTPException(409, "Router masih punya perubahan menunggu konfirmasi; selesaikan dulu")
            cfg = _validate_router_req(req, require_secret=False)
            pwd = cfg["password"] if "password" in req and req["password"] != "" else ("" if req.get("clear_password") else (d.password or ""))
            if not cfg["key"] and not pwd:
                raise HTTPException(400, "Isi path SSH private key atau password")
            d._drop_session()
            d.name = cfg["name"]
            d.host = cfg["host"]
            d.port = cfg["port"]
            d.cli_port = cfg["cli_port"]
            d.user = cfg["user"]
            d.key = os.path.expanduser(cfg["key"]) if cfg["key"] else ""
            d.password = pwd or None
            d.legacy_rsa = cfg["legacy_rsa"]
            d.hostkey_verify = cfg["hostkey_verify"]
            d.cli = diag.CliRunner(d.host, d.cli_port, d.user, d.key, d.legacy_rsa, password=d.password, hostkey_verify=d.hostkey_verify)
            if d is dev:
                globals()["cli"] = d.cli
            d.last_fail = 0.0
            d.last_error = None
            d.cache.clear()
        _save_routers()
    audit("router-edit", f"Ubah router {d.name} ({d.host}:{d.port})", host=d.host, router_id=d.router_id, router_name=d.name)
    return {"router": _dev_public(d)}


@app.delete("/api/routers/{rid}")
def delete_router(rid: str):
    global DEFAULT_ROUTER_ID, dev, cli, _tracked_cache, _nat_cache
    with _routers_lock:
        if len(ROUTERS) <= 1:
            raise HTTPException(400, "Minimal harus ada 1 router terdaftar")
        d = ROUTERS.get(rid)
        if not d:
            raise HTTPException(404, f"Router {rid!r} tidak ditemukan")
        with d.lock:
            d._expire_pending()
            if d.pending:
                raise HTTPException(409, "Router masih punya perubahan menunggu konfirmasi; selesaikan dulu")
            d._drop_session()
        del ROUTERS[rid]
        if rid == DEFAULT_ROUTER_ID:
            DEFAULT_ROUTER_ID = next(iter(ROUTERS))
            dev = ROUTERS[DEFAULT_ROUTER_ID]
            cli = dev.cli
            _tracked_cache = dev.tracked_cache
            _nat_cache = dev.nat_cache
        _save_routers()
    audit("router-del", f"Hapus router {d.name} ({d.host})", host=d.host, router_id=d.router_id, router_name=d.name)
    return {"deleted": rid, "default": DEFAULT_ROUTER_ID}


@app.post("/api/routers/{rid}/test")
def test_router(rid: str):
    d = ROUTERS.get(rid)
    if not d:
        raise HTTPException(404, f"Router {rid!r} tidak ditemukan")
    d.last_fail = 0.0
    root, _ = d.get(FILTER_SYSTEM, max_age=0)
    si = root.find(".//system-info")
    info = {f.replace("-", "_"): txt(si, f) for f in ("sys-name", "product-name", "product-version", "sys-uptime")}
    d.sys_summary = info
    return {"ok": True, "router": _dev_public(d), "system": info}


@app.get("/")
def index():
    # no-cache: browser selalu cek ulang, jadi versi web-UI terbaru langsung terpakai setelah update.
    return FileResponse(STATIC / "index.html", headers={"Cache-Control": "no-cache"})


@app.get("/api/system")
def system():
    d = current_dev()
    root, ts = d.get(FILTER_SYSTEM)
    si = root.find(".//system-info")
    fields = ["sys-name", "sys-desc", "sys-uptime", "sys-location", "product-name",
              "product-version", "patch-version", "esn", "system-gmt-time"]
    res = {"router_id": d.router_id, "router_name": d.name, "host": d.host, "fetched": ts,
           **{f.replace("-", "_"): txt(si, f) for f in fields}}
    d.sys_summary = {k: res.get(k) for k in ("sys_name", "product_name", "product_version", "sys_uptime")}
    return res


@app.get("/api/interfaces")
def interfaces():
    d = current_dev()
    out, ts = load_interfaces()
    return {"fetched": ts, "interfaces": out, "protected": sorted(ifwrite.protected_names(out, d.host))}


def encap_info(l3):
    """Enkapsulasi L3 sub-interface: dot1q atau QinQ termination."""
    if l3 is None:
        return {"encap": None, "qinq": None}
    if l3.find("vlan-type-dot1q") is not None:
        return {"encap": "dot1q", "qinq": None}
    qt = l3.find("qinq-termination")
    if qt is None:
        return {"encap": None, "qinq": None}
    vids = [tuple(num(v, k) for k in ("pe-vlan-begin", "pe-vlan-end", "ce-vlan-begin", "ce-vlan-end"))
            for v in qt.findall("qinq-vids/qinq-vid")]
    return {"encap": "qinq", "qinq": {
        "tag": txt(qt, "tag"),
        "arp": txt(qt, "arp-broadcast-enable") == "true",
        "vids_raw": vids,
        "vids": ifwrite.qinq_text(vids),
    }}


def trunk_cfg(t):
    """Konfigurasi dan status Eth-Trunk (huawei-ifm-trunk + huawei-lacp)."""
    if t is None:
        return None
    lacp = t.find("lacp")
    return {
        "mode": txt(t, "work-mode"),
        "hash": txt(t, "hash-type"),
        "min_up": num(t, "min-up-num"),
        "max_up": num(t, "max-up-num"),
        "up_members": num(t, "up-member-num"),
        "member_num": num(t, "member-num"),
        "max_bandwidth": num(t, "max-bandwidth"),
        "lacp_timeout": txt(lacp, "receive-timeout-type"),
        "lacp_preempt": txt(lacp, "support-preempt") == "true",
        "lacp_preempt_delay": num(lacp, "preempt-delay"),
        "lacp_max_active": num(lacp, "max-active-num"),
        "members": [{
            "name": txt(m, "name"),
            "status": txt(m, "status"),
            "weight": num(m, "weight"),
            "lacp": txt(m, "lacp/port-negotiate-parameter/status"),
        } for m in t.findall("members/member")],
    }


def load_interfaces(max_age=CACHE_TTL):
    root, ts = current_dev().get(FILTER_IFM, max_age=max_age)
    out = []
    for i in root.iter("interface"):
        dyn = i.find("dynamic")
        cs = i.find("common-statistics")
        ms = i.find("mib-statistics")
        main_ip, sub_ips = None, []
        for a in i.findall("ipv4/addresses/address"):
            ip, mask = txt(a, "ip"), txt(a, "mask")
            if ip:
                plen = sum(bin(int(o)).count("1") for o in mask.split(".")) if mask else None
                cidr = f"{ip}/{plen}" if plen is not None else ip
                # Urutan dari perangkat tidak menjamin alamat main ada di depan; bedakan lewat <type>.
                if txt(a, "type") == "main":
                    main_ip = cidr
                else:
                    sub_ips.append(cidr)
        ips = ([main_ip] if main_ip else []) + sub_ips
        v6_ips = []
        for a in i.findall("ipv6/addresses/address"):
            ip6, plen6 = txt(a, "ip"), num(a, "prefix-length")
            if ip6:
                v6_ips.append(f"{ip6}/{plen6}" if plen6 is not None else ip6)
        v6_ll = []
        for a in i.findall("ipv6/state/addresses/address"):
            if txt(a, "type") in ("link-local", "auto-link-local"):
                ip6, plen6 = txt(a, "ip"), num(a, "prefix-length")
                if ip6:
                    v6_ll.append(f"{ip6}/{plen6}" if plen6 is not None else ip6)
        out.append({
            "name": txt(i, "name"),
            "type": txt(i, "type"),
            "class": txt(i, "class"),
            "parent": txt(i, "parent-name"),
            # Hanya port fisik yang punya <position> (slot/card/port); NULL0, LoopBack, Eth-Trunk tidak.
            "physical": i.find("position") is not None,
            "trunk": txt(i, "aggregation-name"),
            "description": txt(i, "description", ""),
            "admin": txt(i, "admin-status"),
            "oper": txt(dyn, "oper-status"),
            "phys": txt(dyn, "physical-status"),
            "mtu": num(i, "mtu") or num(dyn, "mtu"),
            "vlan": num(i, "ethernet/l3-sub-interface/vlan-type-dot1q/vlan-type-vid"),
            **encap_info(i.find("ethernet/l3-sub-interface")),
            "trunk_cfg": trunk_cfg(i.find("trunk")) if i.findtext("class") == "main-interface" else None,
            "bandwidth": num(dyn, "bandwidth"),
            "mac": txt(dyn, "mac-address"),
            "vrf": txt(i, "vrf-name"),
            "ipv4": ips,
            "ipv4_main": main_ip,
            "ipv4_sub": sub_ips,
            "ipv6": v6_ips,
            "ipv6_auto_ll": txt(i, "ipv6/auto-link-local") == "true",
            "ipv6_ll": v6_ll,
            "in_bps": num(cs, "in-bit-rate"),
            "out_bps": num(cs, "out-bit-rate"),
            "in_use": txt(cs, "in-use-rate"),
            "out_use": txt(cs, "out-use-rate"),
            "rx_bytes": num(ms, "receive-byte"),
            "tx_bytes": num(ms, "send-byte"),
            "rx_err": num(ms, "receive-error-packet"),
            "tx_err": num(ms, "send-error-packet"),
            "rx_drop": num(ms, "receive-drop-packet"),
            "tx_drop": num(ms, "send-drop-packet"),
        })
    return out, ts


@app.get("/api/bgp")
def bgp():
    return load_bgp()


def load_bgp(max_age=CACHE_TTL):
    root, ts = current_dev().get(FILTER_BGP, max_age=max_age)
    g = root.find("data/bgp/base-process")
    instances, peers = [], []
    for inst in root.iter("instance"):
        vrf = txt(inst, "name")
        bp = inst.find("bgp/base-process")
        if bp is None:
            continue
        inst_afs = [txt(a, "type") for a in bp.findall("afs/af") if txt(a, "type")]
        instances.append({"vrf": vrf, "router_id": txt(bp, "effect-router-id") or txt(bp, "router-id"), "afs": inst_afs})
        for p in bp.findall("peers/peer"):
            addr = txt(p, "address")
            afs = []
            af_details = []
            st = None
            imp = exp = None
            rx_pfx = rx_act = tx_pfx = 0
            has_pfx = False
            for af in p.findall("afs/af"):
                aft = txt(af, "type")
                afs.append(aft)
                cur_st = af.find("state")
                if st is None or txt(cur_st, "current-state") == "established":
                    st = cur_st if cur_st is not None else st
                c_imp = c_exp = c_ipfx = c_epfx = c_ias = c_eas = None
                adv_cm = adv_ec = adv_lc = nh_loc = False
                for c in af:
                    if c.tag in ("type", "state"):
                        continue
                    c_imp = c_imp or txt(c, "import-policy")
                    c_exp = c_exp or txt(c, "export-policy")
                    c_ipfx = c_ipfx or txt(c, "import-ip-prefix") or txt(c, "import-ipv6-prefix")
                    c_epfx = c_epfx or txt(c, "export-ip-prefix") or txt(c, "export-ipv6-prefix")
                    c_ias = c_ias or txt(c, "import-as-path-filter")
                    c_eas = c_eas or txt(c, "export-as-path-filter")
                    adv_cm = adv_cm or txt(c, "advertise-community") == "true"
                    adv_ec = adv_ec or txt(c, "advertise-ext-community") == "true"
                    adv_lc = adv_lc or txt(c, "advertise-large-community") == "true"
                    nh_loc = nh_loc or txt(c, "nexthop-configure") == "local"
                imp = imp or c_imp
                exp = exp or c_exp
                rp = num(cur_st, "receive-prefix")
                ra = num(cur_st, "receive-active-prefix")
                tp = num(cur_st, "advertise-prefix")
                if rp is not None or ra is not None or tp is not None:
                    has_pfx = True
                    rx_pfx += rp or 0
                    rx_act += ra or 0
                    tx_pfx += tp or 0
                af_details.append({
                    "type": aft,
                    "state": txt(cur_st, "current-state", "unknown"),
                    "rx_prefix": rp,
                    "rx_active_prefix": ra,
                    "tx_prefix": tp,
                    "import_policy": c_imp,
                    "export_policy": c_exp,
                    "import_ip_prefix": c_ipfx,
                    "export_ip_prefix": c_epfx,
                    "import_as_path_filter": c_ias,
                    "export_as_path_filter": c_eas,
                    "advertise_community": adv_cm,
                    "advertise_ext_community": adv_ec,
                    "advertise_large_community": adv_lc,
                    "nexthop_local": nh_loc,
                })
            bfd = p.find("bfd-parameter")
            peers.append({
                "vrf": vrf,
                "family": 6 if addr and ":" in addr else 4,
                "address": addr,
                "remote_as": txt(p, "remote-as"),
                "description": txt(p, "description", ""),
                "local_if": txt(p, "local-if-name"),
                "ebgp_max_hop": num(p, "ebgp-max-hop"),
                "afs": afs,
                "af_details": af_details,
                "type": txt(st, "type"),
                "state": txt(st, "current-state", "unknown"),
                "last_state": txt(st, "last-state"),
                "uptime": txt(st, "up-down-duration"),
                "remote_router_id": txt(st, "remote-router-id"),
                "hold": num(st, "negotiate-hold-time"),
                "keepalive": num(st, "negotiate-keepalive-time"),
                "msg_rx": num(st, "receive-message"),
                "msg_tx": num(st, "send-message"),
                "upd_rx": num(st, "receive-update-count"),
                "upd_tx": num(st, "send-update-count"),
                "notif_rx": num(st, "receive-notification-count"),
                "out_queue": num(st, "out-queue"),
                "rx_prefix": rx_pfx if has_pfx else None,
                "rx_active_prefix": rx_act if has_pfx else None,
                "tx_prefix": tx_pfx if has_pfx else None,
                "bfd": txt(bfd, "enable") == "true",
                "import_policy": imp,
                "export_policy": exp,
            })
    return {
        "fetched": ts,
        "enabled": txt(g, "enable") == "true",
        "as": txt(g, "as"),
        "instances": instances,
        "peers": peers,
    }


def _bgp_plan(req):
    ifaces, _ = load_interfaces(max_age=0)
    bgp_data = load_bgp(max_age=0)
    try:
        return bgpwrite.plan(req, bgp_data, ifaces, set(load_vrfs()))
    except bgpwrite.BgpError as e:
        raise HTTPException(400, str(e))


@app.post("/api/bgp/plan")
def bgp_plan(req: dict):
    p = _bgp_plan(req)
    res = current_dev().stage(p["configs"], p["summary"], commit=False)
    return {"summary": p["summary"], "warnings": p["warnings"], "xml": ifwrite.pretty(p["configs"]), **res}


@app.post("/api/bgp/apply")
def bgp_apply(req: dict):
    p = _bgp_plan(req)
    res = current_dev().stage(p["configs"], p["summary"], commit=True)
    return {"summary": p["summary"], "warnings": p["warnings"], **res}


def load_rtpolicy(max_age=CACHE_TTL):
    root, ts = current_dev().get(rtpolicy.FILTER_POLICY, max_age=max_age)
    return {"fetched": ts, **rtpolicy.parse_policy(root)}


@app.get("/api/rtpolicy")
def get_rtpolicy(fresh: bool = False):
    return load_rtpolicy(max_age=0 if fresh else CACHE_TTL)


def _rtpolicy_plan(req):
    cur = load_rtpolicy(max_age=0)
    bgp_data = load_bgp(max_age=0) if req.get("action") == "delete" else None
    try:
        return rtpolicy.plan(req, cur, bgp_data)
    except rtpolicy.RtPolicyError as e:
        raise HTTPException(400, str(e))


@app.post("/api/rtpolicy/plan")
def rtpolicy_plan(req: dict):
    p = _rtpolicy_plan(req)
    res = current_dev().stage(p["configs"], p["summary"], commit=False)
    return {"summary": p["summary"], "warnings": p["warnings"], "xml": ifwrite.pretty(p["configs"]), **res}


@app.post("/api/rtpolicy/apply")
def rtpolicy_apply(req: dict):
    p = _rtpolicy_plan(req)
    res = current_dev().stage(p["configs"], p["summary"], commit=True)
    return {"summary": p["summary"], "warnings": p["warnings"], **res}


@app.get("/api/resources")
def get_resources(fresh: bool = False):
    """Resource router: CPU, memori, suhu, fan, PSU, tegangan, storage, & tabel forwarding."""
    root, ts = current_dev().get(resources.FILTER_HW, max_age=0 if fresh else CACHE_TTL)
    return {"fetched": ts, **resources.parse_resources(root)}


def _plan(req):
    # Selalu pakai data segar supaya pengecekan (sudah ada? dilindungi? dampak BGP?) tidak basi.
    d = current_dev()
    ifaces, _ = load_interfaces(max_age=0)
    peers = load_bgp(max_age=0)["peers"]
    try:
        name, configs, warnings, summary = ifwrite.plan(req, ifaces, peers, d.host)
    except ifwrite.PlanError as e:
        raise HTTPException(400, str(e))
    if req.get("action") in ("edit", "delete"):
        warnings += nqa_impact(name, ifaces)
    elif req.get("action") in ("bulk_edit", "bulk_delete"):
        seen_w = set(warnings)
        for n in req.get("names") or []:
            for w in nqa_impact(n, ifaces):
                if w not in seen_w:
                    seen_w.add(w)
                    warnings.append(w)
    return name, configs, warnings, summary


def nqa_impact(name, ifaces):
    """Peringatan kalau interface (atau sub-interface-nya) membawa gateway check NQA / route ber-track."""
    try:
        rows = gw_check()["tests"]
    except Exception:
        return []
    affected = {name} | {i["name"] for i in ifaces if i.get("parent") == name}
    out = []
    for r in rows:
        via = [x for x in r["routes"] if x.get("interface") in affected]
        if r.get("interface") in affected or via:
            routes = ", ".join(f"{x['prefix']}/{x['mask_length']}" for x in r["routes"]) or "tidak ada"
            out.append(f"Gateway check NQA {r['admin']}/{r['name']} (tujuan {r['dest']}, status {r['health']}) lewat "
                       f"{r.get('interface') or name}; route ber-track: {routes}. Perubahan yang memutus konektivitas "
                       f"membuat NQA gagal dan route ditarik. Binding track hanya ada di CLI, jadi tidak ikut dikelola dari sini.")
    return out


@app.post("/api/if/plan")
def if_plan(req: dict):
    """Susun payload lalu uji di perangkat (edit candidate + validate + discard). Tidak ada yang di-commit."""
    name, configs, warnings, summary = _plan(req)
    res = current_dev().stage(configs, summary, commit=False)
    return {"name": name, "summary": summary, "xml": ifwrite.pretty(configs), "warnings": warnings, **res}


@app.post("/api/if/apply")
def if_apply(req: dict):
    """Terapkan dengan confirmed-commit. Harus dikonfirmasi lewat /api/commit/confirm sebelum timeout."""
    name, configs, warnings, summary = _plan(req)
    res = current_dev().stage(configs, summary, commit=True)
    return {"name": name, "summary": summary, "warnings": warnings, **res}


@app.get("/api/commit/status")
def commit_status():
    d = current_dev()
    with d.lock:
        d._expire_pending()
    return {"pending": d.status_dict(), "timeout": CONFIRM_TIMEOUT}


@app.post("/api/commit/confirm")
def commit_confirm():
    return current_dev().confirm()


@app.post("/api/commit/cancel")
def commit_cancel():
    return current_dev().cancel()


def load_vrfs(max_age=60):
    root, _ = current_dev().get(FILTER_VRF, max_age=max_age)
    return sorted({txt(i, "name") for i in root.iter("instance") if txt(i, "name")})


@app.get("/api/vrfs")
def vrfs():
    return {"vrfs": load_vrfs()}


@app.get("/api/diag/spec")
def diag_spec():
    return diag.spec_json()


@app.post("/api/diag/run")
async def diag_run(req: dict, request: Request):
    """Ping/tracert lewat SSH CLI. Output dialirkan apa adanya; browser memutus koneksi untuk menghentikan."""
    d = current_dev()
    ifaces, _ = await run_in_threadpool(load_interfaces)
    vrf_names = await run_in_threadpool(load_vrfs)
    try:
        cmd = diag.build_command(req, {i["name"] for i in ifaces}, set(vrf_names))
    except diag.DiagError as e:
        raise HTTPException(400, str(e))
    audit("diag", cmd, host=d.host, router_id=d.router_id, router_name=d.name)
    stop = threading.Event()
    it = d.cli.stream(cmd, stop)

    def drain():
        # Jalankan generator sampai selesai supaya Ctrl+C terkirim dan sesi SSH ditutup.
        try:
            for _ in it:
                pass
        except ValueError:
            pass  # sedang dijalankan thread lain; thread itu yang akan menutupnya

    async def gen():
        try:
            while True:
                chunk = await run_in_threadpool(next, it, None)
                if chunk is None:
                    break
                if await request.is_disconnected():
                    break
                if chunk:
                    yield chunk
        finally:
            # Browser menekan Hentikan/putus, atau perintah selesai: pastikan sesi CLI ditutup.
            stop.set()
            threading.Thread(target=drain, daemon=True).start()

    return StreamingResponse(gen(), media_type="text/plain; charset=utf-8",
                             headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"})


TRACKED_TTL = 60  # binding track nqa jarang berubah; dibaca ulang lewat CLI paling cepat tiap 60 detik


def _cli_stream_error(out):
    lines = [l.strip() for l in out.splitlines() if l.strip()]
    if "\n[gagal" in out or "\n[dihentikan" in out:
        return lines[-1] if lines else out.strip()
    if out.startswith("Masih ada "):
        return lines[0] if lines else out.strip()
    return None


def load_tracked(fresh=False):
    """Static route ber-track NQA, dibaca dari CLI (tidak ada di YANG VRP 8.191)."""
    d = current_dev()
    c = d.tracked_cache
    if not fresh and time.time() - c["ts"] <= TRACKED_TTL:
        return c["routes"], c["ts"], c["error"]
    with d.tracked_lock:
        if not fresh and time.time() - c["ts"] <= TRACKED_TTL:
            return c["routes"], c["ts"], c["error"]
        out = "".join(d.cli.stream(gwcheck.CLI_TRACKED))
        err = _cli_stream_error(out)
        if err:
            c["error"] = err
        else:
            c["routes"], c["error"] = gwcheck.parse_tracked(out), None
        c["ts"] = time.time()
        return c["routes"], c["ts"], c["error"]


@app.get("/api/gwcheck")
def gw_check(fresh: bool = False):
    """Gateway check read-only: NQA (NETCONF) + route yang men-track-nya (CLI) + status di RIB (NETCONF)."""
    d = current_dev()
    ifaces, _ = load_interfaces()
    nqa_root, ts = d.get(gwcheck.FILTER_NQA, max_age=0 if fresh else CACHE_TTL)
    rib_root, _ = d.get(gwcheck.FILTER_RIB_STATIC, max_age=0 if fresh else CACHE_TTL)
    tracked, tracked_ts, tracked_err = load_tracked(fresh)
    rows, orphans = gwcheck.assemble(gwcheck.parse_nqa(nqa_root), tracked, gwcheck.parse_rib(rib_root), ifaces)
    return {"fetched": ts, "tracked_fetched": tracked_ts, "tracked_error": tracked_err,
            "tests": rows, "orphan_routes": orphans}


def _gwcheck_plan(req):
    d = current_dev()
    ifaces, _ = load_interfaces(max_age=0)
    nqa_root, _ = d.get(gwcheck.FILTER_NQA, max_age=0)
    tracked, _, _ = load_tracked(fresh=True)
    try:
        return gwcheck.plan(req, gwcheck.parse_nqa(nqa_root), tracked, ifaces, set(load_vrfs()))
    except gwcheck.NqaError as e:
        raise HTTPException(400, str(e))


@app.post("/api/gwcheck/plan")
def gwcheck_plan(req: dict):
    """Susun payload NQA lalu uji di perangkat (candidate + validate + discard)."""
    p = _gwcheck_plan(req)
    res = current_dev().stage(p["configs"], p["summary"], commit=False)
    return {"summary": p["summary"], "warnings": p["warnings"], "xml": ifwrite.pretty(p["configs"]), **res}


@app.post("/api/gwcheck/apply")
def gwcheck_apply(req: dict):
    """Terapkan perubahan NQA dengan confirmed-commit; jika diminta, langsung jalankan test-instance-execution."""
    d = current_dev()
    p = _gwcheck_plan(req)
    res = d.stage(p["configs"], p["summary"], commit=True)
    warnings = list(p["warnings"])
    started = False
    if p.get("start_now"):
        try:
            d.rpc(gwcheck.exec_rpc(p["admin"], p["name"], "start"))
            audit("nqa-exec", f"Mulai NQA {p['admin']}/{p['name']}", host=d.host, router_id=d.router_id, router_name=d.name)
            started = True
        except HTTPException as e:
            warnings.append(f"Test NQA sudah dibuat, tetapi gagal memulai otomatis: {e.detail}")
    return {"summary": p["summary"], "warnings": warnings, "started": started, **res}


@app.post("/api/gwcheck/exec")
def gwcheck_exec(req: dict):
    """Jalankan atau hentikan instance NQA lewat RPC <test-instance-execution>."""
    d = current_dev()
    op = req.get("op")
    try:
        el = gwcheck.exec_rpc(req.get("admin"), req.get("name"), op)
    except gwcheck.NqaError as e:
        raise HTTPException(400, str(e))
    d.rpc(el)
    label = "Mulai" if op == "start" else "Hentikan"
    audit("nqa-exec", f"{label} NQA {req.get('admin')}/{req.get('name')}", host=d.host, router_id=d.router_id, router_name=d.name)
    return {"ok": True, "op": op}


def load_static(fresh=False):
    """Static route (NETCONF) + binding track nqa (CLI) + status RIB + status NQA."""
    d = current_dev()
    age = 0 if fresh else CACHE_TTL
    st_root, ts = d.get(routes.FILTER_STATIC, max_age=age)
    rib_root, _ = d.get(routes.rib_filter(protocol="static"), max_age=age)
    tracked, _, tracked_err = load_tracked(fresh)
    try:
        nqa_root, _ = d.get(gwcheck.FILTER_NQA, max_age=age)
        gw_rows = gwcheck.assemble(gwcheck.parse_nqa(nqa_root), tracked, {}, [])[0]
    except Exception:
        gw_rows = []
    rib, _ = routes.parse_rib(rib_root)
    return routes.enrich(routes.parse_static(st_root), tracked, rib, gw_rows), ts, tracked_err


@app.get("/api/routes/static")
def static_routes(fresh: bool = False):
    rows, ts, err = load_static(fresh)
    return {"fetched": ts, "routes": rows, "tracked_error": err}


@app.get("/api/routes/rib")
def rib(vrf: str = "", protocol: str = "", family: int = 0):
    """Tabel routing IPv4/IPv6. Dibatasi RIB_LIMIT entri; filter VRF/protokol/family diterapkan di perangkat."""
    if vrf and vrf not in load_vrfs():
        raise HTTPException(400, f"VRF {vrf!r} tidak ada")
    if protocol and not re.fullmatch(r"[a-z0-9-]{1,20}", protocol):
        raise HTTPException(400, "Protokol tidak valid")
    if family not in (0, 4, 6):
        raise HTTPException(400, "Family harus 0, 4, atau 6")
    root, ts = current_dev().get(routes.rib_filter(vrf or None, protocol or None, family or None))
    rows, total = routes.parse_rib(root)
    return {"fetched": ts, "routes": rows, "total": total, "limit": routes.RIB_LIMIT}


def _route_plan(req):
    d = current_dev()
    ifaces, _ = load_interfaces(max_age=0)
    statics, _, _ = load_static(fresh=True)
    rib_root, _ = d.get(routes.rib_filter(), max_age=0)
    rib_all, _ = routes.parse_rib(rib_root)
    try:
        try:
            nqa_tests = gw_check()["tests"]
        except Exception:
            nqa_tests = []
        return routes.plan(req, statics, ifaces, set(load_vrfs()), d.host, rib_all, nqa_tests)
    except (routes.RouteError, ValueError) as e:
        raise HTTPException(400, str(e))


@app.post("/api/routes/plan")
def route_plan(req: dict):
    """Uji di perangkat tanpa commit: NETCONF (candidate + validate + discard) atau
    CLI (perintah di candidate + display configuration candidate changes + clear)."""
    d = current_dev()
    p = _route_plan(req)
    base = {"summary": p["summary"], "warnings": p["warnings"], "path": p["path"]}
    if p["path"] == "cli":
        res = d.stage_cli(p["lines"], p["summary"], commit=False)
        return {**base, "lines": p["lines"], **res}
    res = d.stage(p["configs"], p["summary"], commit=False)
    return {**base, "xml": ifwrite.pretty(p["configs"]), **res}


@app.post("/api/routes/apply")
def route_apply(req: dict):
    d = current_dev()
    p = _route_plan(req)
    if p["path"] == "cli":
        res = d.stage_cli(p["lines"], p["summary"], commit=True)
    else:
        res = d.stage(p["configs"], p["summary"], commit=True)
    return {"summary": p["summary"], "warnings": p["warnings"], "path": p["path"], **res}


NAT_TTL = 15


def load_nat(fresh=False):
    """Status dan konfigurasi NAT (src-nat & dst-nat), dibaca lewat CLI."""
    d = current_dev()
    c = d.nat_cache
    if not fresh and c["data"] is not None and time.time() - c["ts"] <= NAT_TTL:
        return c["data"], c["ts"]
    ifaces, _ = load_interfaces(max_age=0 if fresh else CACHE_TTL)
    with d.nat_lock:
        if not fresh and c["data"] is not None and time.time() - c["ts"] <= NAT_TTL:
            return c["data"], c["ts"]
        try:
            with cliconf.CliSession(d.cli, read_only=True) as s:
                inst_out = s.cmd(nat.CLI_INSTANCES, 30)
                bind_out = s.cmd(nat.CLI_BINDS, 30)
                acl_out = s.cmd(nat.CLI_ACLS, 30)
                sess_out = s.cmd(nat.CLI_SESSIONS, 60)
                smap_out = s.cmd(nat.CLI_SERVER_MAP, 60)
        except Exception as e:
            raise HTTPException(502, f"Gagal membaca NAT dari CLI: {e}")
        c["data"] = nat.assemble(inst_out, bind_out, acl_out, sess_out, smap_out, ifaces)
        c["ts"] = time.time()
        return c["data"], c["ts"]


@app.get("/api/nat")
def get_nat(fresh: bool = False):
    data, ts = load_nat(fresh)
    return {"fetched": ts, **data}


def _nat_plan(req):
    d = current_dev()
    ifaces, _ = load_interfaces(max_age=0)
    data, _ = load_nat(fresh=True)
    prot = ifwrite.protected_names(ifaces, d.host)
    try:
        return nat.plan(req, data, ifaces, set(load_vrfs()), prot)
    except nat.NatError as e:
        raise HTTPException(400, str(e))


@app.post("/api/nat/plan")
def nat_plan(req: dict):
    """Uji perintah NAT di candidate CLI lalu clear (tanpa commit)."""
    p = _nat_plan(req)
    res = current_dev().stage_cli(p["lines"], p["summary"], commit=False, answer=p.get("answer", "n"))
    return {"summary": p["summary"], "warnings": p["warnings"], "path": "cli", "lines": p["lines"], **res}


@app.post("/api/nat/apply")
def nat_apply(req: dict):
    """Terapkan perubahan NAT lewat commit trial CLI (rollback otomatis jika tidak dikonfirmasi)."""
    p = _nat_plan(req)
    res = current_dev().stage_cli(p["lines"], p["summary"], commit=True, answer=p.get("answer", "n"))
    return {"summary": p["summary"], "warnings": p["warnings"], "path": "cli", "lines": p["lines"], **res}


def _cfg_file_filter(filename):
    return (f'<cfg xmlns="{NS_CFG}"><cfg-files><cfg-file><filename>{filename}</filename></cfg-file></cfg-files></cfg>',)


def load_startup(max_age=CACHE_TTL):
    """Info file startup & selisih terhadap running config (huawei-cfg)."""
    d = current_dev()
    sroot, ts = d.get(FILTER_STARTUP, max_age=max_age)
    si = sroot.find(".//startup-info")
    cur_file = txt(si, "current-cfg-file")
    next_file = txt(si, "next-cfg-file") or cur_file
    fname = (next_file or "").split(":/")[-1].strip()
    size = create_time = None
    changes = []
    if fname and re.fullmatch(r"[A-Za-z0-9_.-]{1,64}", fname):
        froot, ts = d.get(_cfg_file_filter(fname), max_age=max_age)
        cf = froot.find(".//cfg-file")
        if cf is not None:
            size = num(cf, "size")
            create_time = txt(cf, "create-time")
            rows = sorted(
                ((num(c, "index") or 0, (c.findtext("config-change") or "").rstrip("\r\n"))
                 for c in cf.findall("file-current-changes/file-current-change")),
                key=lambda x: x[0],
            )
            changes = [line for _, line in rows if line]
    return {
        "fetched": ts,
        "current_file": cur_file,
        "next_file": next_file,
        "filename": fname or None,
        "size": size,
        "create_time": create_time,
        "changes": changes,
        "unsaved": bool(changes),
    }


@app.get("/api/config/startup")
def config_startup(fresh: bool = False):
    return load_startup(max_age=0 if fresh else CACHE_TTL)


@app.post("/api/config/save")
def config_save():
    """Simpan running configuration ke file startup perangkat lewat CLI `save`."""
    d = current_dev()
    with d.lock:
        d._expire_pending()
        if d.pending:
            raise HTTPException(409, "Masih ada perubahan yang menunggu konfirmasi; konfirmasi atau batalkan dulu sebelum save")
    try:
        info = load_startup(max_age=0)
    except HTTPException:
        info = {"next_file": "startup"}
    target = info.get("next_file") or "startup"
    try:
        with cliconf.CliSession(d.cli, read_only=True) as s:
            out = s.cmd("save", 120, answer="y")
    except Exception as e:
        raise HTTPException(502, f"Gagal menyimpan konfigurasi ke startup: {e}")
    if "Error" in out or "fail" in out.lower():
        raise HTTPException(502, f"Perangkat gagal menyimpan konfigurasi: {out}")
    d.cache.clear()
    audit("save", f"save: running config ditulis ke startup ({target})", host=d.host, router_id=d.router_id, router_name=d.name, via="cli", output=out)
    return {"saved": True, "file": target, "output": out}


@app.get("/api/audit")
def audit_log(limit: int = 300, router: str = ""):
    """Entri audit terbaru lebih dulu (commit, konfirmasi, rollback, diagnostik)."""
    limit = max(1, min(limit, 5000))
    if not AUDIT_LOG.exists():
        return {"entries": [], "total": 0}
    lines = AUDIT_LOG.read_text(encoding="utf-8", errors="replace").splitlines()
    out = []
    for line in reversed(lines):
        try:
            rec = json.loads(line)
        except ValueError:
            continue
        if router and rec.get("router_id") not in (router, None) and rec.get("host") != ROUTERS.get(router, dev).host:
            continue
        out.append(rec)
        if len(out) >= limit:
            break
    return {"entries": out, "total": len(lines)}


@app.get("/api/arp")
def arp():
    d = current_dev()
    root, ts = d.get(FILTER_ARP)
    out = [{
        "family": 4,
        "vrf": txt(e, "ni-name"),
        "ip": txt(e, "ip-addr"),
        "mac": txt(e, "mac-addr"),
        "type": txt(e, "style-type"),
        "state": None,
        "interface": txt(e, "if-name"),
        "expire": num(e, "expire-time"),
        "svlan": num(e, "pe-vlan"),
        "cvlan": num(e, "ce-vlan"),
    } for e in root.iter("query-entry")]
    try:
        nd_root, _ = d.get(FILTER_ND)
        for n in nd_root.iter("ipv6-neighbor"):
            st = txt(n, "state")
            mac = txt(n, "mac-addr")
            out.append({
                "family": 6,
                "vrf": txt(n, "vpn-name") or "_public_",
                "ip": txt(n, "ipv6-addr"),
                "mac": None if st == "incomplete" else mac,
                "type": f"{txt(n, 'static-flag') or 'dynamic'}-nd",
                "state": st,
                "interface": txt(n, "if-name"),
                "expire": num(n, "age"),
                "svlan": num(n, "vlan-id"),
                "cvlan": num(n, "cevid"),
            })
    except HTTPException:
        pass
    return {"fetched": ts, "entries": out}


if __name__ == "__main__":
    import uvicorn

    uvicorn.run(app, host=os.environ.get("WEB_HOST", "127.0.0.1"), port=int(os.environ.get("WEB_PORT", "8088")))

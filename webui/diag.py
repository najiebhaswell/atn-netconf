"""Ping dan traceroute lewat sesi CLI SSH ke perangkat (VRP 8.191).

YANG huawei-diagnostic-tools-ipv4 hanya menyediakan tujuan, VRF, dan jumlah paket, dan
execute-cli tidak tersedia di mode NETCONF YANG, jadi ping/tracert dijalankan di CLI.
Perintah selalu dirakit dari opsi yang tervalidasi (rentang diambil dari help '?' perangkat);
teks bebas dari pengguna tidak pernah dikirim ke CLI.
"""
import ipaddress
import os
import re
import threading
import time

import paramiko

# Jenis nilai opsi: ("int", lo, hi) | ("flag",) | ("ipv4",) | ("ipv6",) | ("hex8",) | ("iface",) | ("vrf",)
# Kunci = nama opsi di API; nilai = (flag CLI, jenis, label, keterangan).
_PING4 = {
    "count":       ("-c", ("int", 1, 4294967295), "Jumlah paket (-c)", "default 5"),
    "size":        ("-s", ("int", 20, 9600), "Ukuran data, byte (-s)", "default 56"),
    "timeout":     ("-t", ("int", 0, 65535), "Timeout per balasan, ms (-t)", "default 2000"),
    "interval":    ("-m", ("int", 1, 10000), "Jeda antar paket, ms (-m)", "default 500"),
    "ttl":         ("-h", ("int", 1, 255), "TTL (-h)", "default 255"),
    "source":      ("-a", ("ipv4",), "Source IP (-a)", "default IP interface keluar"),
    "interface":   ("-i", ("iface",), "Interface keluar (-i)", ""),
    "source_if":   ("-si", ("iface",), "Source interface (-si)", ""),
    "nexthop":     ("-nexthop", ("ipv4",), "Next-hop (-nexthop)", ""),
    "tos":         ("-tos", ("int", 0, 255), "TOS (-tos)", "default 0"),
    "dscp":        ("-dscp", ("int", 0, 63), "DSCP (-dscp)", "default 0"),
    "p8021":       ("-8021p", ("int", 0, 7), "802.1p (-8021p)", "default 0"),
    "pad":         ("-p", ("hex8",), "Pola pad hex (-p)", "maks 8 digit hex, mis. f2"),
    "df":          ("-f", ("flag",), "Don't Fragment (-f)", ""),
    "record":      ("-r", ("flag",), "Record route (-r)", ""),
    "reply_if":    ("-ri", ("flag",), "Tampilkan interface balasan (-ri)", ""),
    "systime":     ("-system-time", ("flag",), "Tampilkan waktu kirim (-system-time)", ""),
    "name":        ("-name", ("flag",), "Tampilkan hostname (-name)", ""),
    "verbose":     ("-v", ("flag",), "Verbose (-v)", ""),
    "quiet":       ("-q", ("flag",), "Quiet, hanya ringkasan (-q)", ""),
    "brief":       ("-brief", ("flag",), "Brief (-brief)", ""),
    "detail":      ("-detail", ("flag",), "Detail (-detail)", ""),
    "debug":       ("-d", ("flag",), "SO_DEBUG (-d)", ""),
    "ignore_mtu":  ("ignore-mtu", ("flag",), "Abaikan MTU interface (ignore-mtu)", ""),
}
_TRACE4 = {
    "first_ttl":   ("-f", ("int", 1, 255), "TTL awal (-f)", "default 1"),
    "max_ttl":     ("-m", ("int", 1, 255), "TTL maksimum (-m)", "default 30"),
    "probes":      ("-q", ("int", 1, 65535), "Probe per hop (-q)", "default 3"),
    "timeout":     ("-w", ("int", 0, 3600000), "Timeout per balasan, ms (-w)", "default 5000"),
    "size":        ("-s", ("int", 12, 9600), "Ukuran paket (-s)", "default 12"),
    "port":        ("-p", ("int", 0, 65535), "Port UDP (-p)", "default 33434"),
    "tos":         ("-tos", ("int", 0, 255), "TOS (-tos)", "default 0"),
    "source":      ("-a", ("ipv4",), "Source IP (-a)", "default IP interface keluar"),
    "interface":   ("-i", ("iface",), "Interface keluar (-i)", ""),
    "nexthop":     ("-nexthop", ("ipv4",), "Next-hop (-nexthop)", ""),
    "name":        ("-name", ("flag",), "Tampilkan hostname tiap hop (-name)", ""),
    "passroute":   ("-passroute", ("flag",), "Lewati tabel routing (-passroute)", ""),
    "mpls":        ("-v", ("flag",), "Tampilkan label MPLS (-v)", ""),
}
_PING6 = {
    "count":       ("-c", ("int", 1, 4294967295), "Jumlah paket (-c)", "default 5"),
    "size":        ("-s", ("int", 20, 9600), "Ukuran data, byte (-s)", "default 56"),
    "timeout":     ("-t", ("int", 0, 65535), "Timeout per balasan, ms (-t)", "default 2000"),
    "interval":    ("-m", ("int", 1, 10000), "Jeda antar paket, ms (-m)", "default 500"),
    "ttl":         ("-h", ("int", 1, 255), "Hop limit (-h)", ""),
    "source":      ("-a", ("ipv6",), "Source IPv6 (-a)", ""),
    "source_if":   ("-si", ("iface",), "Source interface (-si)", ""),
    "tc":          ("-tc", ("int", 0, 255), "Traffic class (-tc)", "default 0"),
    "name":        ("-name", ("flag",), "Tampilkan hostname (-name)", ""),
    "brief":       ("-brief", ("flag",), "Brief (-brief)", ""),
    "ignore_mtu":  ("ignore-mtu", ("flag",), "Abaikan MTU interface (ignore-mtu)", ""),
}
_TRACE6 = {
    "first_ttl":   ("-f", ("int", 1, 255), "Hop limit awal (-f)", "default 1"),
    "max_ttl":     ("-m", ("int", 1, 255), "Hop limit maksimum (-m)", "default 30"),
    "probes":      ("-q", ("int", 1, 65535), "Probe per hop (-q)", "default 3"),
    "timeout":     ("-w", ("int", 1, 65535), "Timeout per balasan, ms (-w)", "default 5000"),
    "size":        ("-s", ("int", 20, 9600), "Ukuran data (-s)", "default 20"),
    "port":        ("-p", ("int", 1, 65535), "Port UDP (-p)", "default 33434"),
    "source":      ("-a", ("ipv6",), "Source IPv6 (-a)", ""),
    "name":        ("-name", ("flag",), "Tampilkan hostname tiap hop (-name)", ""),
    "mpls":        ("-v", ("flag",), "Tampilkan label MPLS (-v)", ""),
}
_ROUTE4 = {
    "protocol":     ("protocol", ("enum", "direct", "static", "rip", "ospf", "isis", "bgp", "unr"), "Protokol (protocol)", ""),
    "longer_match": ("longer-match", ("flag",), "Longest-prefix children (longer-match)", "hanya dengan prefix/mask"),
    "verbose":      ("verbose", ("flag",), "Detail rute (verbose)", ""),
    "statistics":   ("statistics", ("flag",), "Statistik tabel (statistics)", "ringkasan jumlah rute"),
}
_ROUTE6 = {
    "protocol":     ("protocol", ("enum", "direct", "static", "ripng", "ospfv3", "isis", "bgp", "unr"), "Protokol (protocol)", ""),
    "longer_match": ("longer-match", ("flag",), "Longest-prefix children (longer-match)", "hanya dengan prefix/mask"),
    "verbose":      ("verbose", ("flag",), "Detail rute (verbose)", ""),
    "statistics":   ("statistics", ("flag",), "Statistik tabel (statistics)", "ringkasan jumlah rute"),
}
_BGP_ROUTE4 = {
    "peer":            ("peer", ("ipv4",), "Filter Peer BGP (peer)", "opsional: IP peer BGP"),
    "peer_dir":        ("peer-dir", ("enum", "received-routes", "advertised-routes"), "Arah rute peer", ""),
    "longer_prefixes": ("longer-prefixes", ("flag",), "Sub-prefix lebih spesifik (longer-prefixes)", "hanya dengan prefix/mask"),
}
_BGP_ROUTE6 = {
    "peer":            ("peer", ("ipv6",), "Filter Peer BGP (peer)", "opsional: IPv6 peer BGP"),
    "peer_dir":        ("peer-dir", ("enum", "received-routes", "advertised-routes"), "Arah rute peer", ""),
    "longer_prefixes": ("longer-prefixes", ("flag",), "Sub-prefix lebih spesifik (longer-prefixes)", "hanya dengan prefix/mask"),
}
SPECS = {
    ("ping", 4): _PING4,
    ("tracert", 4): _TRACE4,
    ("ping", 6): _PING6,
    ("tracert", 6): _TRACE6,
    ("route", 4): _ROUTE4,
    ("route", 6): _ROUTE6,
    ("bgp_route", 4): _BGP_ROUTE4,
    ("bgp_route", 6): _BGP_ROUTE6,
}

HOST_RE = re.compile(r"^[A-Za-z0-9](?:[A-Za-z0-9.-]{0,253}[A-Za-z0-9])?$")
IFACE_RE = re.compile(r"^[A-Za-z][A-Za-z0-9-]*\d+(?:/\d+)*(?:\.\d+)?$")
VRF_RE = re.compile(r"^[A-Za-z0-9_.-]{1,31}$")
HEX_RE = re.compile(r"^[0-9A-Fa-f]{1,8}$")
# Batas waktu satu perintah; setelah itu dikirim Ctrl+C.
MAX_RUNTIME = int(os.environ.get("DIAG_MAX_RUNTIME", "600"))


class DiagError(ValueError):
    pass


def spec_json():
    """Spesifikasi opsi untuk membangun form di browser."""
    out = {}
    for (tool, fam), spec in SPECS.items():
        out[f"{tool}{fam}"] = [
            {"key": k, "flag": f, "kind": t[0], "min": t[1] if t[0] == "int" else None,
             "max": t[2] if t[0] == "int" else None,
             "choices": list(t[1:]) if t[0] == "enum" else None,
             "label": label, "hint": hint}
            for k, (f, t, label, hint) in spec.items()
        ]
    return out


def _check_vrf(req, vrfs):
    vrf = (req.get("vrf") or "").strip()
    if vrf and vrf != "_public_":
        if not VRF_RE.match(vrf) or vrf not in vrfs:
            raise DiagError(f"VPN instance {vrf!r} tidak ada di perangkat")
        return vrf
    return ""


def _parse_prefix_target(dest, req_family):
    if not dest:
        return (6 if req_family == 6 else 4), None, None
    try:
        if "/" in dest:
            net = ipaddress.ip_network(dest, strict=False)
            return net.version, str(net.network_address), str(net.prefixlen)
        ip = ipaddress.ip_address(dest)
        return ip.version, str(ip), None
    except ValueError:
        raise DiagError("Tujuan harus alamat IPv4/IPv6 atau prefix CIDR, mis. 8.8.8.8 atau 10.0.0.0/24")


def _validate_ip_opt(val, fam, label):
    try:
        ip = ipaddress.ip_address(val)
        if ip.version != fam:
            raise ValueError
        return str(ip)
    except ValueError:
        raise DiagError(f"{label}: harus alamat IPv{fam}")


def _build_lookup_command(tool, req, vrfs):
    """Susun perintah CLI read-only untuk route dan bgp_route."""
    dest = (req.get("dest") or "").strip()
    fam, ip_str, mask_len = _parse_prefix_target(dest, req.get("family"))
    spec = SPECS[(tool, fam)]
    opts = req.get("options") or {}
    unknown = set(opts) - set(spec)
    if unknown:
        raise DiagError(f"Opsi tidak dikenal untuk {tool} IPv{fam}: {', '.join(sorted(unknown))}")

    vrf = _check_vrf(req, vrfs)
    longer = bool(opts.get("longer_match"))
    stats = bool(opts.get("statistics"))

    if tool == "route":
        proto = str(opts.get("protocol") or "").strip()
        verbose = bool(opts.get("verbose"))
        if proto and proto not in spec["protocol"][1][1:]:
            raise DiagError(f"Protokol routing tidak dikenal: {proto!r}")
        if stats and (ip_str or proto or longer or verbose):
            raise DiagError("Opsi statistics tidak dapat digabung dengan tujuan, protokol, longer-match, atau verbose")
        if proto and (ip_str or longer):
            raise DiagError("Filter protocol tidak dapat digabung dengan alamat tujuan atau longer-match")
        if longer and not (ip_str and mask_len is not None):
            raise DiagError("Opsi longer-match memerlukan format prefix/panjang mask, mis. 10.0.0.0/24")
        parts = ["display", "ipv6" if fam == 6 else "ip", "routing-table"]
        if vrf:
            parts += ["vpn-instance", vrf]
        if stats:
            parts.append("statistics")
        elif proto:
            parts += ["protocol", proto] + (["verbose"] if verbose else [])
        else:
            if ip_str:
                parts.append(ip_str)
            if mask_len is not None:
                parts.append(mask_len)
            if longer:
                parts.append("longer-match")
            if verbose:
                parts.append("verbose")
        return " ".join(parts)

    raw_peer = str(opts.get("peer") or "").strip()
    peer_dir = str(opts.get("peer_dir") or "").strip()
    longer_pfx = bool(opts.get("longer_prefixes"))
    peer = _validate_ip_opt(raw_peer, fam, spec["peer"][2]) if raw_peer else ""
    if peer_dir and peer_dir not in spec["peer_dir"][1][1:]:
        raise DiagError(f"Arah rute peer tidak dikenal: {peer_dir!r}")
    if peer_dir and not peer:
        raise DiagError("Isi alamat IP peer BGP untuk menampilkan received-routes / advertised-routes")
    if peer and (ip_str or longer_pfx):
        raise DiagError("Filter peer BGP tidak dapat digabung dengan prefix tujuan atau longer-prefixes")
    if longer_pfx and not (ip_str and mask_len is not None):
        raise DiagError("Opsi longer-prefixes memerlukan format prefix/panjang mask, mis. 111.68.24.0/24")
    if vrf:
        parts = ["display", "bgp", "vpnv6" if fam == 6 else "vpnv4", "vpn-instance", vrf, "routing-table"]
    else:
        parts = ["display", "bgp"] + (["ipv6"] if fam == 6 else []) + ["routing-table"]
    if peer:
        parts += ["peer", peer, peer_dir or "received-routes"]
    else:
        if ip_str:
            parts.append(ip_str)
        if mask_len is not None:
            parts.append(mask_len)
        if longer_pfx:
            parts.append("longer-prefixes")
    return " ".join(parts)


def build_command(req, ifaces, vrfs):
    """req: {tool, dest, vrf?, options{...}, range?{min,max,step}}. Mengembalikan string perintah CLI."""
    tool = req.get("tool")
    if tool in ("route", "bgp_route"):
        return _build_lookup_command(tool, req, vrfs)
    if tool not in ("ping", "tracert"):
        raise DiagError("Tool harus ping, tracert, route, atau bgp_route")
    dest = (req.get("dest") or "").strip()
    if not dest:
        raise DiagError("Tujuan wajib diisi")
    try:
        fam = ipaddress.ip_address(dest).version
    except ValueError:
        if not HOST_RE.match(dest):
            raise DiagError("Tujuan harus alamat IPv4/IPv6 atau hostname")
        fam = 6 if req.get("family") == 6 else 4
    spec = SPECS[(tool, fam)]
    parts = [tool] + (["ipv6"] if fam == 6 else [])

    opts = req.get("options") or {}
    unknown = set(opts) - set(spec)
    if unknown:
        raise DiagError(f"Opsi tidak dikenal untuk {tool} IPv{fam}: {', '.join(sorted(unknown))}")
    if opts.get("brief") and opts.get("detail"):
        raise DiagError("-brief dan -detail tidak bisa dipakai bersamaan")
    if opts.get("quiet") and opts.get("verbose"):
        raise DiagError("-q dan -v tidak bisa dipakai bersamaan")
    for key, (flag, kind, label, _) in spec.items():
        val = opts.get(key)
        if val in (None, "", False):
            continue
        k = kind[0]
        if k == "flag":
            parts.append(flag)
            continue
        val = str(val).strip()
        if k == "int":
            if not val.isdigit() or not kind[1] <= int(val) <= kind[2]:
                raise DiagError(f"{label}: harus angka {kind[1]}–{kind[2]}")
            val = str(int(val))
        elif k in ("ipv4", "ipv6"):
            val = _validate_ip_opt(val, int(k[-1]), label)
        elif k == "hex8":
            if not HEX_RE.match(val):
                raise DiagError(f"{label}: maksimal 8 digit hex")
        elif k == "iface":
            if not IFACE_RE.match(val) or val not in ifaces:
                raise DiagError(f"{label}: interface {val!r} tidak ada di perangkat")
        parts += [flag, val]

    rng = req.get("range") or {}
    if tool == "ping" and fam == 4 and rng.get("enabled"):
        if opts.get("size"):
            raise DiagError("-range tidak bisa dipakai bersama ukuran data (-s)")
        parts.append("-range")
        for key, lo, hi in (("min", 20, 9600), ("max", 20, 9600), ("step", 1, 1000)):
            v = str(rng.get(key) or "").strip()
            if v:
                if not v.isdigit() or not lo <= int(v) <= hi:
                    raise DiagError(f"-range {key}: harus angka {lo}–{hi}")
                parts += [key, v]

    vrf = _check_vrf(req, vrfs)
    if vrf:
        parts += ["vpn-instance" if fam == 6 else "-vpn-instance", vrf]

    parts.append(dest)
    return " ".join(parts)


class CliRunner:
    """Satu sesi SSH CLI per perintah; dibatasi 2 perintah bersamaan."""

    PROMPT = re.compile(rb"\r?\n<[^<>\r\n]+>\s*$")

    def __init__(self, host, port, user, key_path, legacy_rsa, password=None, hostkey_verify=True):
        self.host, self.port, self.user = host, port, user
        self.key_path, self.legacy, self.password = key_path, legacy_rsa, password
        self.hostkey_verify = hostkey_verify
        self.sem = threading.BoundedSemaphore(2)

    def _connect(self):
        c = paramiko.SSHClient()
        if self.hostkey_verify:
            c.load_host_keys(os.path.expanduser("~/.ssh/known_hosts"))
            c.set_missing_host_key_policy(paramiko.RejectPolicy())
        else:
            c.set_missing_host_key_policy(paramiko.AutoAddPolicy())
        kw = {"disabled_algorithms": {"pubkeys": ["rsa-sha2-512", "rsa-sha2-256"]}} if self.legacy else {}
        if self.key_path:
            kw["pkey"] = paramiko.RSAKey.from_private_key_file(self.key_path)
        if self.password:
            kw["password"] = self.password
        c.connect(self.host, port=self.port, username=self.user, allow_agent=False,
                  look_for_keys=False, timeout=15, banner_timeout=15, auth_timeout=15, **kw)
        return c

    def _read_until_prompt(self, ch, limit):
        buf, end = b"", time.time() + limit
        while time.time() < end:
            if ch.recv_ready():
                buf += ch.recv(65535)
                if self.PROMPT.search(buf):
                    return buf
            else:
                time.sleep(0.05)
        return buf

    def stream(self, command, stop=None):
        """Generator teks output. Berhenti (kirim Ctrl+C, tutup sesi) kalau `stop` (threading.Event) di-set
        atau generator ditutup. Saat tidak ada output, yield "" tiap ~0,5 detik supaya pemanggil
        sempat mengecek apakah browser masih terhubung."""
        if not self.sem.acquire(timeout=1):
            yield "Masih ada 2 diagnostik yang berjalan; tunggu salah satunya selesai.\n"
            return
        client = ch = None
        try:
            yield f"<{self.host}> {command}\n"
            client = self._connect()
            ch = client.invoke_shell(width=250, height=1000)
            self._read_until_prompt(ch, 20)
            ch.send("screen-length 0 temporary\n")
            self._read_until_prompt(ch, 10)
            ch.send(command + "\n")
            # buf = potongan baris yang belum lengkap. nl = buf diawali akhir baris sebelumnya;
            # dipakai hanya untuk mencocokkan prompt ("\n<host>"), karena prompt sering datang
            # di paket terpisah setelah baris terakhir sudah dikirim.
            buf, nl, echoed, deadline, last = b"", False, False, time.time() + MAX_RUNTIME, time.time()
            while True:
                if stop is not None and stop.is_set():
                    ch.send("\x03")
                    time.sleep(0.3)
                    break
                if time.time() > deadline:
                    ch.send("\x03")
                    yield f"\n[dihentikan: melewati batas {MAX_RUNTIME} detik]\n"
                    break
                if ch.recv_ready():
                    buf += ch.recv(65535)
                    probe = (b"\n" + buf) if nl else buf
                    if self.PROMPT.search(probe):
                        text = self.PROMPT.sub(b"\n", probe).decode(errors="replace")
                        if nl:
                            text = text[1:]
                        if not echoed:
                            text = text.split("\n", 1)[1] if "\n" in text else ""
                        yield text.replace("\r", "")
                        break
                    # Kirim per baris lengkap; baris pertama (echo perintah) dibuang.
                    if b"\n" in buf:
                        head, buf = buf.rsplit(b"\n", 1)
                        nl = True
                        text = head.decode(errors="replace") + "\n"
                        if not echoed:
                            echoed = True
                            text = text.split("\n", 1)[1] if "\n" in text else ""
                        if text:
                            yield text.replace("\r", "")
                elif ch.exit_status_ready() or ch.closed:
                    break
                else:
                    time.sleep(0.05)
                    if time.time() - last > 0.5:
                        last = time.time()
                        yield ""
        except GeneratorExit:
            if ch is not None and not ch.closed:
                try:
                    ch.send("\x03")
                except Exception:
                    pass
            raise
        except paramiko.AuthenticationException as e:
            yield f"\n[gagal login SSH: {e}]\n"
        except Exception as e:
            yield f"\n[gagal: {type(e).__name__}: {e}]\n"
        finally:
            if client is not None:
                client.close()
            self.sem.release()

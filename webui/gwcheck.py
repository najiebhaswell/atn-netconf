"""Gateway check (NQA + static route yang men-track-nya).

Di VRP 8.191, NQA (konfigurasi + hasil + RPC eksekusi) dan RIB tersedia lewat NETCONF,
tetapi binding `track nqa` di static route tidak ada di YANG huawei-routing (hanya bfd/efm).
Binding itu dibaca dari CLI (`display current-configuration | include track nqa`) lalu digabung.
"""
import ipaddress
import re

from lxml import etree

NC = "urn:ietf:params:xml:ns:netconf:base:1.0"
NS_NQA = "urn:huawei:yang:huawei-nqa"
NS_NI = "urn:huawei:yang:huawei-network-instance"

FILTER_NQA = (f'<nqa xmlns="{NS_NQA}"><instances/><record><results/></record></nqa>',)
FILTER_RIB_STATIC = (
    f'''<network-instance xmlns="{NS_NI}"><instances><instance><name/>
<afs xmlns="urn:huawei:yang:huawei-l3vpn"><af><type>ipv4-unicast</type><routing xmlns="urn:huawei:yang:huawei-routing">
<routing-manage><topologys><topology><name/><routes><ipv4-unicast-routes><ipv4-unicast-route><protocol-type>static</protocol-type>
</ipv4-unicast-route></ipv4-unicast-routes></routes></topology></topologys></routing-manage></routing></af></afs>
</instance></instances></network-instance>''',
    f'''<network-instance xmlns="{NS_NI}"><instances><instance><name/>
<afs xmlns="urn:huawei:yang:huawei-l3vpn"><af><type>ipv6-unicast</type><routing xmlns="urn:huawei:yang:huawei-routing">
<routing-manage><topologys><topology><name/><routes><ipv6-unicast-routes><ipv6-unicast-route><protocol-type>static</protocol-type>
</ipv6-unicast-route></ipv6-unicast-routes></routes></topology></topologys></routing-manage></routing></af></afs>
</instance></instances></network-instance>''',
)
CLI_TRACKED = "display current-configuration | include track nqa"

IP_RE = re.compile(r"^\d{1,3}(?:\.\d{1,3}){3}$")
IFACE_RE = re.compile(r"^[A-Za-z][A-Za-z0-9-]*\d+(?:/\d+)*(?:\.\d+)?$")
NAME_RE = re.compile(r"^[A-Za-z0-9_.-]{1,32}$")
DESC_RE = re.compile(r"^[\x20-\x7e]{1,230}$")
TEST_TYPES = {"icmp-input": "icmp", "tcp-input": "tcp", "jitter-input": "jitter", "icmp-jitter-input": "icmp-jitter",
              "lsp-jitter-input": "lsp-jitter", "pwe3-trace-input": "pwe3-trace"}


class NqaError(ValueError):
    pass


def _t(el, path):
    v = el.findtext(path) if el is not None else None
    return v.strip() if v is not None else None


def _n(el, path):
    try:
        return int(_t(el, path))
    except (TypeError, ValueError):
        return None


def parse_static_line(line):
    """'ip[v6] route-static [vpn-instance V] P M [IF] [NH] ... track nqa A T [description D]' -> dict, atau None."""
    tok = line.split()
    if tok[:2] not in (["ip", "route-static"], ["ipv6", "route-static"]):
        return None
    fam = 6 if tok[0] == "ipv6" else 4
    tok = tok[2:]
    r = {"vrf": "_public_", "family": fam, "interface": None, "nexthop": None, "preference": 60, "tag": None,
         "description": None, "track_admin": None, "track_test": None, "line": line.strip()}
    i = 0
    if tok[i:i + 1] == ["vpn-instance"]:
        r["vrf"] = tok[i + 1]
        i += 2
    try:
        prefix, mask = tok[i], tok[i + 1]
        if fam == 6:
            plen = int(mask)
        else:
            plen = int(mask) if mask.isdigit() else ipaddress.IPv4Network(f"0.0.0.0/{mask}").prefixlen
        r["prefix"], r["mask_length"] = prefix, plen
    except (IndexError, ValueError):
        return None
    i += 2
    if i < len(tok) and IFACE_RE.match(tok[i]) and not IP_RE.match(tok[i]) and ":" not in tok[i]:
        r["interface"] = tok[i]
        i += 1
    if i < len(tok):
        try:
            if ipaddress.ip_address(tok[i]).version == fam:
                r["nexthop"] = tok[i]
                i += 1
        except ValueError:
            pass
    while i < len(tok):
        t = tok[i]
        if t == "description":
            r["description"] = " ".join(tok[i + 1:])
            break
        if t == "track" and tok[i + 1:i + 2] == ["nqa"] and i + 3 < len(tok):
            r["track_admin"], r["track_test"] = tok[i + 2], tok[i + 3]
            i += 4
            continue
        if t in ("preference", "tag") and i + 1 < len(tok) and tok[i + 1].isdigit():
            r[t] = int(tok[i + 1])
            i += 2
            continue
        i += 1
    return r if r["track_test"] else None


def parse_tracked(cli_output):
    return [r for r in (parse_static_line(l) for l in cli_output.splitlines()
                        if l.startswith(("ip route-static", "ipv6 route-static"))) if r]


def parse_nqa(root):
    """Instance NQA + hasil per test (urut running-index)."""
    results = {}
    for x in root.iter("result"):
        key = (_t(x, "admin-name"), _t(x, "test-name"))
        results.setdefault(key, []).append({
            "index": _n(x, "running-index"),
            "status": _t(x, "status"),
            "completion": _t(x, "completions"),
            "sent": _n(x, "sent-probes"),
            "received": _n(x, "response-probes"),
            "loss": _n(x, "packet-loss-ratio"),
            "rtt_min": _n(x, "rtt-min"), "rtt_avg": _n(x, "rtt-average"), "rtt_max": _n(x, "rtt-max"),
            "timeouts": _n(x, "timeouts"),
            "dest": _t(x, "dest-address"),
            "time": _t(x, "last-probe-time"),
        })
    tests = []
    for i in root.iter("instance"):
        admin, name = _t(i, "admin-name"), _t(i, "test-name")
        if not name:
            continue
        inp = next((c for c in i if c.tag.endswith("-input")), None)
        ep = i.find("execution-policy")
        start = None
        if ep is not None:
            if ep.find("start-now") is not None:
                start = "now"
            elif ep.find("start-date-time") is not None:
                start = "at " + (_t(ep, "start-date-time") or "")
            elif ep.find("start-delay-seconds") is not None:
                start = "delay"
            elif ep.find("daily-start-time") is not None:
                start = "daily"
            elif ep.find("stop") is not None:
                start = "stop"
        res = sorted(results.get((admin, name), []), key=lambda r: r["index"] or 0)
        dest6 = _t(inp, "ipv6-dest-address")
        tests.append({
            "admin": admin, "name": name, "family": 6 if dest6 else 4,
            "type": TEST_TYPES.get(inp.tag if inp is not None else "", inp.tag if inp is not None else None),
            "dest": _t(inp, "ipv4-dest-address") or dest6,
            "source": _t(inp, "ipv4-source-address") or _t(inp, "ipv6-source-address"),
            "nexthop": _t(inp, "ipv4-next-hop"), "vrf": _t(inp, "ni-name") or "_public_",
            "out_if": _t(inp, "out-if-name"), "description": _t(inp, "description") or "",
            "frequency": _n(inp, "frequency"), "interval": _n(inp, "interval"), "timeout": _n(inp, "timeout"),
            "probe_count": _n(inp, "probe-count"), "fail_percent": _n(inp, "fail-percent"),
            "test_fails": _n(inp, "test-fails"), "probe_fails": _n(inp, "probe-fails"),
            "start": start, "results": res,
        })
    return tests


def parse_rib(root):
    """{(vrf, prefix, plen): [route...]} untuk route static (IPv4 & IPv6) yang ada di RIB."""
    out = {}
    for inst in root.iter("instance"):
        vrf = _t(inst, "name")
        for tag in ("ipv4-unicast-route", "ipv6-unicast-route"):
            for r in inst.iter(tag):
                key = (vrf, _t(r, "prefix"), _n(r, "mask-length"))
                out.setdefault(key, []).append({
                    "nexthop": _t(r, "nexthop") or _t(r, "direct-nexthop"), "interface": _t(r, "interface-name"),
                    "active": _t(r, "active") == "true", "state": _t(r, "state"), "flag": _t(r, "flag"),
                })
    return out


def _owner_interface(ip, vrf, ifaces):
    """Interface yang subnet-nya memuat ip (IPv4 atau IPv6, di VRF yang sama)."""
    try:
        addr = ipaddress.ip_address(ip)
    except (TypeError, ValueError):
        return None
    field = "ipv6" if addr.version == 6 else "ipv4"
    for i in ifaces:
        if (i.get("vrf") or "_public_") != vrf:
            continue
        for a in i.get(field) or []:
            try:
                if addr in ipaddress.ip_interface(a).network:
                    return i["name"]
            except ValueError:
                pass
    return None


def assemble(tests, tracked, rib, ifaces):
    """Gabungkan NQA, binding track dari CLI, dan RIB menjadi status per gateway check."""
    by_test = {}
    for r in tracked:
        by_test.setdefault((r["track_admin"], r["track_test"]), []).append(r)
    rows = []
    for t in tests:
        routes = []
        for r in by_test.pop((t["admin"], t["name"]), []):
            hits = rib.get((r["vrf"], r["prefix"], r["mask_length"]), [])
            hit = next((h for h in hits if not r["nexthop"] or h["nexthop"] == r["nexthop"]), None)
            routes.append({**r, "in_rib": hit is not None, "active": bool(hit and hit["active"]),
                           "rib_state": hit["state"] if hit else None})
        last = t["results"][-1] if t["results"] else None
        if t["start"] in (None, "stop"):
            health = "stopped"
        elif not last:
            health = "pending"
        elif last["completion"] == "success" and (last["loss"] or 0) < (t["fail_percent"] or 100):
            health = "up"
        else:
            health = "down"
        notes = []
        if health == "up" and any(not r["active"] for r in routes):
            notes.append("NQA sukses tetapi ada route yang tidak aktif di RIB (cek next-hop/interface)")
        if health == "down" and any(r["active"] for r in routes):
            notes.append("NQA gagal tetapi route masih aktif (cek test-fails/fail-percent)")
        if not routes:
            notes.append("Tidak ada static route yang men-track test ini")
        rows.append({**t, "health": health, "last": last, "routes": routes,
                     "interface": t.get("out_if") or _owner_interface(t["dest"], t["vrf"], ifaces), "notes": notes})
    orphans = [r for rs in by_test.values() for r in rs]
    return rows, orphans


# ---------------------------------------------------------------- payload NQA

def _q(ns, tag):
    return f"{{{ns}}}{tag}"


def _sub(parent, ns, tag, text=None, op=None):
    nsmap = {None: ns} if etree.QName(parent).namespace != ns else None
    el = etree.SubElement(parent, _q(ns, tag), nsmap=nsmap)
    if text is not None:
        el.text = str(text)
    if op:
        el.set(_q(NC, "operation"), op)
    return el


def _name(val, label):
    s = (val or "").strip()
    if not NAME_RE.match(s):
        raise NqaError(f"{label} harus 1–32 karakter (huruf, angka, _, ., - tanpa spasi)")
    return s


def _ip(val, label, required=False, family=None, allow_loopback=True):
    s = (val or "").strip()
    if not s:
        if required:
            raise NqaError(f"{label} wajib diisi")
        return None
    try:
        ip = ipaddress.ip_address(s)
    except ValueError:
        raise NqaError(f"{label} harus alamat IPv4/IPv6 yang valid")
    if family and ip.version != family:
        raise NqaError(f"{label} harus alamat IPv{family}")
    if ip.is_unspecified or ip.is_multicast or (not allow_loopback and ip.is_loopback):
        raise NqaError(f"{label} tidak valid: {ip}")
    return str(ip)


def _opt_int(val, lo, hi, default, label):
    s = str("" if val is None else val).strip()
    if not s:
        return default
    try:
        n = int(s)
    except ValueError:
        raise NqaError(f"{label} harus angka")
    if not lo <= n <= hi:
        raise NqaError(f"{label} harus {lo}–{hi}")
    return n


def plan(req, existing_tests, tracked, ifaces, vrfs):
    """Susun payload NETCONF untuk tambah/hapus gateway check NQA ICMP."""
    action = req.get("action")
    by_key = {(t["admin"], t["name"]): t for t in existing_tests}
    if action == "delete":
        admin = _name(req.get("admin"), "Admin name")
        name = _name(req.get("name"), "Nama test")
        if (admin, name) not in by_key:
            raise NqaError(f"NQA test {admin}/{name} tidak ditemukan; muat ulang data")
        used = [f"{r['prefix']}/{r['mask_length']}" for r in tracked
                if (r["track_admin"], r["track_test"]) == (admin, name)]
        warnings = []
        if used:
            warnings.append(f"NQA ini sedang di-track oleh static route: {', '.join(used)}. "
                            "Jika dihapus, binding track menjadi orphan dan route tersebut tidak aktif.")
        config = etree.Element(_q(NC, "config"), nsmap={"nc": NC})
        insts = _sub(_sub(config, NS_NQA, "nqa"), NS_NQA, "instances")
        inst = _sub(insts, NS_NQA, "instance", op="delete")
        _sub(inst, NS_NQA, "admin-name", admin)
        _sub(inst, NS_NQA, "test-name", name)
        return {"configs": [config], "warnings": warnings, "summary": f"Hapus NQA {admin}/{name}",
                "admin": admin, "name": name, "start_now": False}

    if action != "create":
        raise NqaError("Aksi gateway check harus create atau delete")

    admin = _name(req.get("admin") or "admin", "Admin name")
    name = _name(req.get("name"), "Nama test")
    if (admin, name) in by_key:
        raise NqaError(f"NQA test {admin}/{name} sudah ada")

    vrf = (req.get("vrf") or "_public_").strip()
    if vrf not in vrfs:
        raise NqaError(f"VRF {vrf!r} tidak ada di perangkat")
    if vrf.startswith("__"):
        raise NqaError(f"VRF sistem {vrf} dikunci (jalur manajemen/DCN)")

    dest = _ip(req.get("dest"), "Alamat tujuan", required=True)
    fam = ipaddress.ip_address(dest).version
    source = _ip(req.get("source"), f"Source IPv{fam}", family=fam)
    nexthop = _ip(req.get("nexthop"), "Next-hop IPv4", family=4, allow_loopback=False) if fam == 4 else None
    if fam == 6 and (req.get("nexthop") or "").strip():
        raise NqaError("Next-hop eksplisit pada NQA hanya didukung untuk IPv4")
    if nexthop and vrf != "_public_":
        raise NqaError("Next-hop NQA hanya didukung pada VRF _public_")

    by_if = {i["name"]: i for i in ifaces}
    iface = (req.get("interface") or "").strip() or None
    warnings = []
    if iface:
        if iface == "NULL0" or iface not in by_if:
            raise NqaError(f"Interface keluar {iface!r} tidak valid atau tidak ada di perangkat")
        if by_if[iface].get("trunk"):
            raise NqaError(f"{iface} anggota {by_if[iface]['trunk']}; pilih Eth-Trunk-nya")
        if by_if[iface].get("oper") != "up":
            warnings.append(f"Interface {iface} saat ini berstatus {by_if[iface].get('oper') or 'down'}")

    own_ips = {a.split("/")[0] for i in ifaces for a in list(i.get("ipv4") or []) + list(i.get("ipv6") or [])}
    if nexthop and nexthop in own_ips:
        raise NqaError(f"Next-hop {nexthop} adalah alamat milik router ini sendiri")
    if dest in own_ips:
        warnings.append(f"Tujuan {dest} adalah alamat milik router ini sendiri")

    interval = _opt_int(req.get("interval"), 1, 60, 4, "Jeda antar probe (detik)")
    probe_count = _opt_int(req.get("probe_count"), 1, 15, 3, "Jumlah probe")
    timeout = _opt_int(req.get("timeout"), 1, 60, 3, "Timeout probe (detik)")
    frequency = _opt_int(req.get("frequency"), 1, 604800, 15, "Frekuensi (detik)")
    min_freq = (probe_count - 1) * interval + timeout
    if frequency <= min_freq:
        raise NqaError(
            f"Frekuensi ({frequency} dtk) harus lebih besar dari (probe - 1) × jeda + timeout ({min_freq} dtk)"
        )
    fail_percent = _opt_int(req.get("fail_percent"), 1, 100, 100, "Batas gagal (%)")
    probe_fails = _opt_int(req.get("probe_fails"), 1, 15, 1, "Batas gagal per probe")
    test_fails = _opt_int(req.get("test_fails"), 1, 15, 1, "Batas gagal berturut-turut")

    desc = (req.get("description") or "").strip()
    if desc and not DESC_RE.match(desc):
        raise NqaError("Deskripsi 1–230 karakter ASCII yang bisa dicetak")

    start_now = bool(req.get("start_now", True))
    if not start_now:
        warnings.append("Test dibuat dalam keadaan berhenti; aktifkan lewat tombol Mulai agar bisa dipakai tracking")

    config = etree.Element(_q(NC, "config"), nsmap={"nc": NC})
    insts = _sub(_sub(config, NS_NQA, "nqa"), NS_NQA, "instances")
    inst = _sub(insts, NS_NQA, "instance", op="create")
    _sub(inst, NS_NQA, "admin-name", admin)
    _sub(inst, NS_NQA, "test-name", name)
    inp = _sub(inst, NS_NQA, "icmp-input")
    if fam == 6:
        _sub(inp, NS_NQA, "ipv6-dest-address", dest)
        if source:
            _sub(inp, NS_NQA, "ipv6-source-address", source)
    else:
        _sub(inp, NS_NQA, "ipv4-dest-address", dest)
        if source:
            _sub(inp, NS_NQA, "ipv4-source-address", source)
        if nexthop:
            _sub(inp, NS_NQA, "ipv4-next-hop", nexthop)
    if vrf != "_public_":
        _sub(inp, NS_NQA, "ni-name", vrf)
    if iface:
        _sub(inp, NS_NQA, "out-if-name", iface)
    _sub(inp, NS_NQA, "interval", interval)
    _sub(inp, NS_NQA, "probe-count", probe_count)
    _sub(inp, NS_NQA, "timeout", timeout)
    _sub(inp, NS_NQA, "frequency", frequency)
    _sub(inp, NS_NQA, "fail-percent", fail_percent)
    _sub(inp, NS_NQA, "probe-fails", probe_fails)
    _sub(inp, NS_NQA, "test-fails", test_fails)
    if desc:
        _sub(inp, NS_NQA, "description", desc)

    vrf_tag = f" [{vrf}]" if vrf != "_public_" else ""
    return {
        "configs": [config],
        "warnings": warnings,
        "summary": f"Tambah NQA {admin}/{name} → {dest}{vrf_tag}",
        "admin": admin,
        "name": name,
        "start_now": start_now,
    }


def exec_rpc(admin, name, op):
    """Bangun elemen RPC <test-instance-execution> untuk start-now atau stop."""
    admin = _name(admin, "Admin name")
    name = _name(name, "Nama test")
    if op not in ("start", "stop"):
        raise NqaError("Operasi eksekusi NQA harus start atau stop")
    el = etree.Element(_q(NS_NQA, "test-instance-execution"), nsmap={None: NS_NQA})
    _sub(el, NS_NQA, "admin-name", admin)
    _sub(el, NS_NQA, "test-name", name)
    _sub(el, NS_NQA, "start-now" if op == "start" else "stop")
    return el

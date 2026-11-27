"""Static route IPv4 (huawei-routing) dan tampilan RIB.

Static route dikelola lewat NETCONF (candidate + validate + confirmed-commit, lewat Device.stage).
Binding `track nqa` tidak ada di YANG VRP 8.191, jadi route yang punya binding itu (dibaca dari CLI
oleh gwcheck) dikunci dari perubahan supaya binding-nya tidak hilang diam-diam.
"""
import ipaddress
import re

from lxml import etree

NC = "urn:ietf:params:xml:ns:netconf:base:1.0"
NS_NI = "urn:huawei:yang:huawei-network-instance"
NS_L3 = "urn:huawei:yang:huawei-l3vpn"
NS_RT = "urn:huawei:yang:huawei-routing"

FILTER_STATIC = (
    f'''<network-instance xmlns="{NS_NI}"><instances><instance><name/>
<afs xmlns="{NS_L3}"><af><type>ipv4-unicast</type><routing xmlns="{NS_RT}"><static-routing><unicast-routes/></static-routing></routing></af></afs>
</instance></instances></network-instance>''',
    f'''<network-instance xmlns="{NS_NI}"><instances><instance><name/>
<afs xmlns="{NS_L3}"><af><type>ipv6-unicast</type><routing xmlns="{NS_RT}"><static-routing><unicast-routes/></static-routing></routing></af></afs>
</instance></instances></network-instance>''',
)

RIB_LIMIT = 5000
DESC_RE = re.compile(r"^[\x20-\x7e]{1,150}$")
NULL_IF = "NULL0"


class RouteError(ValueError):
    pass


def rib_filter(vrf=None, protocol=None, family=None):
    name = f"<name>{vrf}</name>" if vrf else "<name/>"
    proto = f"<protocol-type>{protocol}</protocol-type>" if protocol else ""

    def one(af_type, list_tag, item_tag):
        route = f"<{item_tag}>{proto}</{item_tag}>" if proto else ""
        return f'''<network-instance xmlns="{NS_NI}"><instances><instance>{name}
<afs xmlns="{NS_L3}"><af><type>{af_type}</type><routing xmlns="{NS_RT}"><routing-manage><topologys><topology><name/>
<routes><{list_tag}>{route}</{list_tag}></routes></topology></topologys></routing-manage></routing></af></afs>
</instance></instances></network-instance>'''

    if family == 4:
        return (one("ipv4-unicast", "ipv4-unicast-routes", "ipv4-unicast-route"),)
    if family == 6:
        return (one("ipv6-unicast", "ipv6-unicast-routes", "ipv6-unicast-route"),)
    return (
        one("ipv4-unicast", "ipv4-unicast-routes", "ipv4-unicast-route"),
        one("ipv6-unicast", "ipv6-unicast-routes", "ipv6-unicast-route"),
    )


def _t(el, path):
    v = el.findtext(path) if el is not None else None
    return v.strip() if v is not None else None


def _n(el, path):
    try:
        return int(_t(el, path))
    except (TypeError, ValueError):
        return None


def parse_static(root):
    out = []
    for inst in root.iter("instance"):
        vrf = _t(inst, "name")
        for af in inst.findall("afs/af"):
            af_type = _t(af, "type")
            for r in af.iter("unicast-route"):
                pfx = _t(r, "prefix")
                nh = _t(r, "next-hop")
                fam = 6 if af_type == "ipv6-unicast" or (pfx and ":" in pfx) else 4
                out.append({
                    "vrf": vrf,
                    "family": fam,
                    "topology": _t(r, "topology-name") or "base",
                    "prefix": pfx, "mask_length": _n(r, "mask-length"),
                    "interface": _t(r, "interface-name") or None,
                    "nh_vrf": _t(r, "vpn-destination-name") or vrf,
                    "nexthop": None if nh in (None, "", "0.0.0.0", "::") else nh,
                    "preference": _n(r, "preference"), "tag": _n(r, "tag"),
                    "description": _t(r, "description") or "",
                    "permanent": _t(r, "permanent") == "true", "no_advertise": _t(r, "no-advertise") == "true",
                    "inherit_cost": _t(r, "inherit-cost") == "true", "no_install": _t(r, "no-install") == "true",
                    "bfd": _t(r, "bfd-enable") == "true",
                })
    return out


def parse_rib(root, limit=RIB_LIMIT):
    out, total = [], 0
    for inst in root.iter("instance"):
        vrf = _t(inst, "name")
        for fam, tag in ((4, "ipv4-unicast-route"), (6, "ipv6-unicast-route")):
            for r in inst.iter(tag):
                total += 1
                if len(out) >= limit:
                    continue
                out.append({
                    "vrf": vrf, "family": fam, "prefix": _t(r, "prefix"), "mask_length": _n(r, "mask-length"),
                    "protocol": _t(r, "protocol-type"), "preference": _n(r, "preference"), "cost": _n(r, "cost"),
                    "nexthop": _t(r, "nexthop") or _t(r, "direct-nexthop"), "interface": _t(r, "interface-name"),
                    "flag": _t(r, "flag"), "active": _t(r, "active") == "true", "state": _t(r, "state"),
                    "tag": _n(r, "tag"), "age": _t(r, "age"),
                })
    return out, total


def route_id(r):
    """Identitas route = key YANG (tanpa topology, selalu base)."""
    return f"{r['vrf']}|{r['prefix']}/{r['mask_length']}|{r.get('interface') or ''}|{r.get('nh_vrf') or r['vrf']}|{r.get('nexthop') or ''}"


def enrich(statics, tracked, rib, gw_rows):
    """Tambahkan binding track nqa (CLI), status RIB, dan status NQA ke tiap static route."""
    health = {(g["admin"], g["name"]): g["health"] for g in gw_rows}
    out = []
    for s in statics:
        tr = next((t for t in tracked if t["vrf"] == s["vrf"] and t["prefix"] == s["prefix"]
                   and t["mask_length"] == s["mask_length"] and (t["nexthop"] or None) == s["nexthop"]
                   and (t["interface"] or None) == s["interface"]), None)
        hits = [h for h in rib if h["vrf"] == s["vrf"] and h["prefix"] == s["prefix"]
                and h["mask_length"] == s["mask_length"] and h["protocol"] == "static"]
        hit = next((h for h in hits if not s["nexthop"] or h["nexthop"] == s["nexthop"]), None)
        out.append({**s, "id": route_id(s),
                    "track_nqa": f"{tr['track_admin']}/{tr['track_test']}" if tr else None,
                    "track_health": health.get((tr["track_admin"], tr["track_test"])) if tr else None,
                    "in_rib": hit is not None, "active": bool(hit and hit["active"]),
                    "rib_state": hit["state"] if hit else None})
    return out


# ---------------------------------------------------------------- payload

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


def _routes_container(vrf, family=4):
    config = etree.Element(_q(NC, "config"), nsmap={"nc": NC})
    ni = _sub(config, NS_NI, "network-instance")
    inst = _sub(_sub(ni, NS_NI, "instances"), NS_NI, "instance")
    _sub(inst, NS_NI, "name", vrf)
    af = _sub(_sub(inst, NS_L3, "afs"), NS_L3, "af")
    _sub(af, NS_L3, "type", "ipv6-unicast" if family == 6 else "ipv4-unicast")
    ur = _sub(_sub(_sub(af, NS_RT, "routing"), NS_RT, "static-routing"), NS_RT, "unicast-routes")
    return config, ur


def _key(parent, r, op=None):
    el = _sub(parent, NS_RT, "unicast-route", op=op)
    _sub(el, NS_RT, "topology-name", "base")
    _sub(el, NS_RT, "prefix", r["prefix"])
    _sub(el, NS_RT, "mask-length", r["mask_length"])
    _sub(el, NS_RT, "interface-name", r.get("interface") or "")
    _sub(el, NS_RT, "vpn-destination-name", r.get("nh_vrf") or r["vrf"])
    _sub(el, NS_RT, "next-hop", r.get("nexthop") or ("::" if r.get("family") == 6 else "0.0.0.0"))
    return el


FLAG_LEAVES = (("permanent", "permanent"), ("no_advertise", "no-advertise"), ("inherit_cost", "inherit-cost"),
               ("no_install", "no-install"), ("bfd", "bfd-enable"))


def _normalize(req, ifaces, vrfs, mgmt_host):
    vrf = (req.get("vrf") or "_public_").strip()
    if vrf not in vrfs:
        raise RouteError(f"VRF {vrf!r} tidak ada di perangkat")
    if vrf.startswith("__"):
        raise RouteError(f"VRF sistem {vrf} dikunci (jalur manajemen/DCN)")
    raw_pfx = (req.get("prefix") or "").strip()
    if "/" not in raw_pfx:
        raise RouteError("Sertakan panjang mask, mis. 10.20.0.0/24 atau 2001:db8::/64")
    try:
        net = ipaddress.ip_network(raw_pfx, strict=False)
    except ValueError:
        raise RouteError("Prefix tujuan harus IPv4 atau IPv6 CIDR, mis. 10.20.0.0/24 atau 2001:db8::/64")
    fam = net.version
    warnings = []
    given = ipaddress.ip_interface(raw_pfx)
    if given.ip != net.network_address:
        warnings.append(f"Prefix dinormalisasi: {raw_pfx} → {net}")

    iface = (req.get("interface") or "").strip() or None
    by_name = {i["name"]: i for i in ifaces}
    if iface and iface != NULL_IF and iface not in by_name:
        raise RouteError(f"Interface {iface!r} tidak ada di perangkat")
    if iface and iface != NULL_IF and by_name[iface].get("trunk"):
        raise RouteError(f"{iface} anggota {by_name[iface]['trunk']}; pakai Eth-Trunk-nya")

    nh = (req.get("nexthop") or "").strip() or None
    if nh:
        try:
            nh_ip = ipaddress.ip_address(nh)
        except ValueError:
            raise RouteError(f"Next-hop harus alamat IPv{fam}")
        if nh_ip.version != fam:
            raise RouteError(f"Next-hop {nh} harus IPv{fam} sesuai prefix tujuan")
        if nh_ip.is_unspecified or nh_ip.is_multicast or nh_ip.is_loopback:
            raise RouteError("Next-hop tidak valid")
        if fam == 6 and nh_ip.is_link_local and (not iface or iface == NULL_IF):
            raise RouteError("Next-hop link-local IPv6 wajib menyertakan interface keluar")
        nh = str(nh_ip)
    if iface == NULL_IF and nh:
        raise RouteError("Route blackhole (NULL0) tidak memakai next-hop")
    if not iface and not nh:
        raise RouteError("Isi next-hop, interface keluar, atau keduanya (NULL0 untuk blackhole)")

    nh_vrf = (req.get("nh_vrf") or "").strip() or vrf
    if nh_vrf not in vrfs:
        raise RouteError(f"VRF next-hop {nh_vrf!r} tidak ada di perangkat")
    if nh_vrf.startswith("__") and nh_vrf != vrf:
        raise RouteError(f"VRF sistem {nh_vrf} tidak boleh dipakai sebagai VRF next-hop")
    if nh_vrf != vrf and vrf != "_public_" and nh_vrf != "_public_":
        raise RouteError("Next-hop lintas VRF hanya didukung dari/ke _public_")

    pref = req.get("preference")
    pref = int(pref) if str(pref or "").strip() else None
    if pref is not None and not 1 <= pref <= 255:
        raise RouteError("Preference harus 1–255")
    tag = req.get("tag")
    tag = int(tag) if str(tag or "").strip() else None
    if tag is not None and not 1 <= tag <= 4294967295:
        raise RouteError("Tag harus 1–4294967295")
    desc = (req.get("description") or "").strip()
    if desc and not DESC_RE.match(desc):
        raise RouteError("Deskripsi 1–150 karakter ASCII yang bisa dicetak")

    flags = {k: bool(req.get(k)) for k, _ in FLAG_LEAVES}
    if fam == 6 and flags["permanent"]:
        raise RouteError("Opsi permanent hanya didukung untuk static route IPv4")
    if flags["permanent"] and not nh:
        raise RouteError("permanent butuh next-hop")
    if flags["inherit_cost"] and (iface or not nh):
        raise RouteError("inherit-cost hanya untuk route dengan next-hop tanpa interface")
    if flags["bfd"] and (flags["permanent"] or flags["inherit_cost"]):
        raise RouteError("BFD tidak bisa digabung dengan permanent atau inherit-cost")
    if flags["bfd"] and not nh:
        raise RouteError("BFD butuh next-hop")

    r = {"vrf": vrf, "family": fam, "prefix": str(net.network_address), "mask_length": net.prefixlen, "interface": iface,
         "nh_vrf": nh_vrf, "nexthop": nh, "preference": pref, "tag": tag, "description": desc, **flags}

    # Peringatan konteks
    ip_field = "ipv6" if fam == 6 else "ipv4"
    if net.prefixlen == 0:
        warnings.append(f"Ini default route IPv{fam} di VRF {vrf}: semua trafik tanpa route lebih spesifik akan lewat sini")
    if nh:
        nh_ip = ipaddress.ip_address(nh)
        direct = [i["name"] for i in ifaces if (i.get("vrf") or "_public_") == nh_vrf
                  and any(nh_ip in ipaddress.ip_interface(a).network for a in i.get(ip_field) or [])]
        if not direct and not iface:
            warnings.append(f"Next-hop {nh} tidak ada di subnet direct VRF {nh_vrf}; route akan di-resolve secara rekursif")
        if iface and iface != NULL_IF and direct and iface not in direct:
            warnings.append(f"Next-hop {nh} ada di subnet {', '.join(direct)}, bukan {iface}")
        if any(nh in [a.split("/")[0] for a in i.get(ip_field) or []] for i in ifaces):
            raise RouteError(f"Next-hop {nh} adalah alamat milik router ini sendiri")
    if fam == 4 and mgmt_host:
        mgmt_vrf = next(((i.get("vrf") or "_public_") for i in ifaces
                         if mgmt_host in [a.split("/")[0] for a in i.get("ipv4") or []]), None)
        if mgmt_vrf == vrf and ipaddress.IPv4Address(mgmt_host) in net:
            warnings.append(f"Prefix mencakup IP manajemen {mgmt_host} (VRF {vrf})")
    return r, warnings


def rib_compare(r, rib):
    """Bandingkan dengan route non-static yang ada di RIB untuk prefix yang sama."""
    out = []
    pref = r["preference"] or 60
    for h in rib:
        if (h["vrf"], h["prefix"], h["mask_length"]) != (r["vrf"], r["prefix"], r["mask_length"]) or h["protocol"] == "static":
            continue
        if h["preference"] is None:
            continue
        who = f"{h['protocol']} via {h['nexthop'] or h['interface']} (preference {h['preference']}{', aktif' if h['active'] else ''})"
        if pref < h["preference"]:
            out.append(f"Sudah ada route {who}; static preference {pref} lebih kuat dan akan mengambil alih")
        elif pref == h["preference"]:
            out.append(f"Sudah ada route {who} dengan preference sama")
        else:
            out.append(f"Sudah ada route {who}; static preference {pref} lebih lemah, jadi hanya cadangan")
    return out


def _fill(el, r, cur=None):
    """Isi leaf non-key. cur=None untuk route baru; selain itu hanya leaf yang berubah."""
    changes = []

    def put(leaf, val, label):
        old = None if cur is None else cur.get(label)
        if cur is not None and val == old:
            return
        if val in (None, "") and cur is not None:
            _sub(el, NS_RT, leaf, op="remove")
            changes.append(f"hapus {leaf}")
        elif val not in (None, ""):
            _sub(el, NS_RT, leaf, val)
            if cur is not None:
                changes.append(f"{leaf} {old if old not in (None, '') else '–'} → {val}")

    put("preference", r["preference"], "preference")
    put("tag", r["tag"], "tag")
    put("description", r["description"], "description")
    for key, leaf in FLAG_LEAVES:
        if cur is None:
            if r[key]:
                _sub(el, NS_RT, leaf, "true")
        elif r[key] != cur.get(key):
            _sub(el, NS_RT, leaf, "true" if r[key] else "false")
            changes.append(f"{leaf} {'on' if r[key] else 'off'}")
    return changes


def describe(r):
    via = " ".join(x for x in [r.get("interface") or "", r.get("nexthop") or ""] if x)
    vrf = f" [{r['vrf']}]" if r["vrf"] != "_public_" else ""
    return f"{r['prefix']}/{r['mask_length']} → {via}{vrf}"


def _mask(plen):
    return str(ipaddress.IPv4Network(f"0.0.0.0/{plen}").netmask)


def _cli_key(r):
    fam6 = r.get("family") == 6 or ":" in (r.get("prefix") or "")
    parts = ["ipv6" if fam6 else "ip", "route-static"]
    if r["vrf"] != "_public_":
        parts += ["vpn-instance", r["vrf"]]
    parts += [r["prefix"], str(r["mask_length"]) if fam6 else _mask(r["mask_length"])]
    if r.get("interface"):
        parts.append(r["interface"])
    if r.get("nexthop"):
        parts.append(r["nexthop"])
    return parts


def cli_line(r, track):
    """Perintah ip route-static LENGKAP. Mengetik ulang route di VRP mengganti semua atributnya,
    jadi setiap atribut yang ingin dipertahankan harus ikut ditulis."""
    if (r.get("nh_vrf") or r["vrf"]) != r["vrf"]:
        raise RouteError("Route lintas VRF dengan track NQA belum didukung dari web-UI")
    # Tata bahasa VRP 8.191 (dari help '?'):
    #   [preference N] [tag N] [bfd enable | inherit-cost | permanent | track nqa A T]
    #   [no-advertise | no-install] [description TEXT]
    group = [x for x, on in (("inherit-cost", r.get("inherit_cost")), ("permanent", r.get("permanent")),
                             ("bfd", r.get("bfd")), ("track", bool(track))) if on]
    if len(group) > 1:
        raise RouteError(f"{' dan '.join(group)} tidak bisa dipakai bersamaan di satu static route")
    if r.get("no_advertise") and r.get("no_install"):
        raise RouteError("no-advertise dan no-install tidak bisa dipakai bersamaan di CLI")
    parts = _cli_key(r)
    if r.get("preference") and r["preference"] != 60:
        parts += ["preference", str(r["preference"])]
    if r.get("tag"):
        parts += ["tag", str(r["tag"])]
    if r.get("bfd"):
        parts += ["bfd", "enable"]
    elif r.get("inherit_cost"):
        parts.append("inherit-cost")
    elif r.get("permanent"):
        parts.append("permanent")
    elif track:
        parts += ["track", "nqa", track[0], track[1]]
    if r.get("no_advertise"):
        parts.append("no-advertise")
    elif r.get("no_install"):
        parts.append("no-install")
    if r.get("description"):
        parts += ["description", r["description"]]
    return " ".join(parts)


def _track(req, cur, nqa_tests, r):
    """Track yang diminta: (admin, test) | None. Key 'track' tidak ada di req = pertahankan yang sekarang."""
    if "track" not in req:
        t = (cur or {}).get("track_nqa")
        return tuple(t.split("/", 1)) if t else None
    val = (req.get("track") or "").strip()
    if not val:
        return None
    if "/" not in val:
        raise RouteError("Track NQA harus berformat admin/test")
    admin, test = val.split("/", 1)
    t = next((x for x in nqa_tests if x["admin"] == admin and x["name"] == test), None)
    if not t:
        raise RouteError(f"NQA test {val} tidak ada di perangkat")
    if t.get("type") != "icmp":
        raise RouteError(f"Track static route hanya mendukung NQA bertipe ICMP ({val} bertipe {t.get('type')})")
    if r["bfd"] or r["permanent"] or r["inherit_cost"]:
        raise RouteError("Track NQA tidak bisa digabung dengan BFD, permanent, atau inherit-cost")
    return admin, test


def plan(req, statics, ifaces, vrfs, mgmt_host, rib=None, nqa_tests=None):
    """Mengembalikan dict:
       {"path": "netconf", "configs": [...], ...} atau {"path": "cli", "lines": [...], ...}
    dengan kunci tambahan "warnings" dan "summary". statics = hasil enrich()."""
    action = req.get("action")
    by_id = {s["id"]: s for s in statics}
    cur = None
    if action in ("edit", "delete"):
        cur = by_id.get(req.get("id") or "")
        if not cur:
            raise RouteError("Static route tidak ditemukan (mungkin sudah berubah); muat ulang data")
        if cur["vrf"].startswith("__"):
            raise RouteError(f"Route di VRF sistem {cur['vrf']} dikunci (jalur manajemen/DCN)")
    if action == "delete":
        warnings = []
        if cur["track_nqa"]:
            warnings.append(f"Route ini men-track NQA {cur['track_nqa']} (binding hanya di CLI); test NQA-nya tidak ikut terhapus")
        if cur["active"]:
            warnings.append("Route sedang aktif di RIB; trafik ke prefix ini akan mengikuti route lain atau dibuang")
        config, ur = _routes_container(cur["vrf"], cur.get("family", 4))
        _key(ur, cur, op="delete")
        return {"path": "netconf", "configs": [config], "warnings": warnings, "summary": f"Hapus static route {describe(cur)}"}

    if action not in ("create", "edit"):
        raise RouteError("Aksi harus create, edit, atau delete")
    r, warnings = _normalize(req, ifaces, vrfs, mgmt_host)
    warnings += rib_compare(r, rib or [])
    new_id = route_id(r)
    track = _track(req, cur, nqa_tests or [], r)
    old_track = tuple(cur["track_nqa"].split("/", 1)) if cur and cur["track_nqa"] else None

    if action == "edit" and r["vrf"] != cur["vrf"]:
        raise RouteError("VRF route tidak bisa diganti; hapus lalu buat route baru")
    if new_id != (cur or {}).get("id") and new_id in by_id:
        raise RouteError("Static route dengan prefix, interface, dan next-hop yang sama sudah ada")
    if action == "create":
        same = [s for s in statics if s["vrf"] == r["vrf"] and s["prefix"] == r["prefix"] and s["mask_length"] == r["mask_length"]]
        if same:
            warnings.append(f"Sudah ada {len(same)} static route lain ke prefix yang sama; dengan preference sama akan jadi ECMP")

    # Jalur CLI: route ber-track (baru, sekarang, atau track dilepas). Binding track tidak ada di YANG.
    if track or old_track:
        if r["description"] and "?" in r["description"]:
            raise RouteError("Deskripsi untuk route ber-track tidak boleh mengandung '?' (memicu help di CLI)")
        lines = []
        if action == "edit" and new_id != cur["id"]:
            lines.append("undo " + " ".join(_cli_key(cur)))
        lines.append(cli_line(r, track))
        if track and track != old_track:
            t = next(x for x in nqa_tests if (x["admin"], x["name"]) == track)
            warnings.append(f"Route akan ditarik saat NQA {track[0]}/{track[1]} (tujuan {t['dest']}) gagal; status test sekarang: {t['health']}")
        if old_track and not track:
            warnings.append(f"Track NQA {old_track[0]}/{old_track[1]} dilepas: route akan tetap aktif walau gateway mati")
        verb = "Tambah" if action == "create" else "Ubah"
        tr = f" track nqa {track[0]}/{track[1]}" if track else (" (lepas track)" if old_track else "")
        return {"path": "cli", "lines": lines, "warnings": warnings, "summary": f"{verb} static route {describe(r)}{tr}"}

    if action == "create":
        config, ur = _routes_container(r["vrf"], r["family"])
        el = _key(ur, r, op="create")
        _fill(el, r)
        return {"path": "netconf", "configs": [config], "warnings": warnings, "summary": f"Tambah static route {describe(r)}"}
    if new_id != cur["id"]:
        # Key berubah (interface/next-hop/prefix): hapus yang lama, buat yang baru dalam satu commit.
        if r["family"] != cur.get("family", 4):
            raise RouteError("Family IPv4/IPv6 tidak bisa diganti; hapus lalu buat route baru")
        config, ur = _routes_container(r["vrf"], r["family"])
        _key(ur, cur, op="delete")
        el = _key(ur, r, op="create")
        _fill(el, r)
        return {"path": "netconf", "configs": [config], "warnings": warnings,
                "summary": f"Ganti static route {describe(cur)} menjadi {describe(r)}"}
    config, ur = _routes_container(r["vrf"], r["family"])
    el = _key(ur, r)
    changes = _fill(el, r, cur)
    if not changes:
        raise RouteError("Tidak ada perubahan")
    return {"path": "netconf", "configs": [config], "warnings": warnings,
            "summary": f"Ubah static route {describe(r)}: " + ", ".join(changes)}

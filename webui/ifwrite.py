"""Penyusun payload edit-config untuk tambah/ubah/hapus interface Huawei VRP8 (huawei-ifm).

Fungsi di sini murni (tanpa I/O): menerima permintaan dan kondisi interface saat ini,
lalu mengembalikan nama interface, XML <config>, dan daftar peringatan.
Semua XML dibangun dengan lxml, jadi input pengguna tidak pernah disisipkan sebagai teks XML mentah.
"""
import ipaddress
import os
import re

from lxml import etree

NC = "urn:ietf:params:xml:ns:netconf:base:1.0"
NS_IFM = "urn:huawei:yang:huawei-ifm"
NS_IP = "urn:huawei:yang:huawei-ip"
NS_ETH = "urn:huawei:yang:huawei-ethernet"
NS_TRUNK = "urn:huawei:yang:huawei-ifm-trunk"
NS_LACP = "urn:huawei:yang:huawei-lacp"

# Nilai yang didukung ATN 910C (huawei-ifm-trunk-deviations-ATN-910C). Mode backup (1:1) dan
# max-up-num hanya untuk Eth-Trunk L2; perangkat menolaknya di trunk L3, jadi tidak ditawarkan.
TRUNK_MODES = {"manual", "static"}
TRUNK_HASHES = {"ip", "mac", "packet-all", "l4", "symmetric", "symmetric-complement"}
MEMBER_TYPES = {"Ethernet", "GigabitEthernet", "XGigabitEthernet", "10GE", "25GE", "40GE", "50GE", "100GE", "400GE", "50|100GE"}

# Interface tambahan yang tidak boleh diubah/dihapus dari web-UI (pisahkan dengan koma).
EXTRA_PROTECTED = {s.strip() for s in os.environ.get("PROTECTED_IFS", "").split(",") if s.strip()}
# Tipe main interface yang boleh jadi induk sub-interface.
PARENT_TYPES = {"GigabitEthernet", "Eth-Trunk", "XGigabitEthernet", "25GE", "40GE", "50GE", "100GE", "200GE", "400GE"}
DELETABLE_TYPES = {"LoopBack", "Eth-Trunk"}
DESC_RE = re.compile(r"^[\x20-\x7e]{1,242}$")


class PlanError(ValueError):
    """Permintaan tidak valid; pesannya ditampilkan ke pengguna."""


def _q(ns, tag):
    return f"{{{ns}}}{tag}"


def _sub(parent, ns, tag, text=None, op=None):
    # Namespace default per modul supaya pratinjau XML mudah dibaca (tanpa prefiks ns0/ns1).
    nsmap = {None: ns} if etree.QName(parent).namespace != ns else None
    el = etree.SubElement(parent, _q(ns, tag), nsmap=nsmap)
    if text is not None:
        el.text = str(text)
    if op:
        el.set(_q(NC, "operation"), op)
    return el


def _config_interface(op=None):
    config = etree.Element(_q(NC, "config"), nsmap={"nc": NC})
    ifm = _sub(config, NS_IFM, "ifm")
    ifs = _sub(ifm, NS_IFM, "interfaces")
    iface = _sub(ifs, NS_IFM, "interface", op=op)
    return config, iface


def _parse_ipv4(value):
    """'10.0.0.1/30' -> (ip, mask, IPv4Interface). String kosong -> None."""
    value = (value or "").strip()
    if not value:
        return None
    try:
        itf = ipaddress.IPv4Interface(value)
    except ValueError:
        raise PlanError(f"Alamat IPv4 tidak valid: {value!r} (format: 10.0.0.1/30)")
    if "/" not in value:
        raise PlanError("Sertakan prefix, misalnya 10.0.0.1/30")
    if itf.network.prefixlen < 31 and itf.ip in (itf.network.network_address, itf.network.broadcast_address):
        raise PlanError(f"{itf.ip} adalah alamat network/broadcast untuk /{itf.network.prefixlen}")
    return str(itf.ip), str(itf.network.netmask), itf


def _parse_ipv6(value):
    """'2001:db8::1/64' -> (ip, prefixlen, IPv6Interface). String kosong -> None."""
    value = (value or "").strip()
    if not value:
        return None
    if "/" not in value:
        raise PlanError(f"Sertakan prefix length pada IPv6, mis. 2001:db8::1/64 ({value!r})")
    try:
        itf = ipaddress.IPv6Interface(value)
    except ValueError:
        raise PlanError(f"Alamat IPv6 tidak valid: {value!r} (format: 2001:db8::1/64)")
    if itf.ip.is_unspecified or itf.ip.is_multicast or itf.ip.is_link_local:
        raise PlanError(f"Alamat IPv6 tidak valid: {itf.ip}")
    return str(itf.ip), itf.network.prefixlen, itf


def _check_desc(desc):
    if desc and not DESC_RE.match(desc):
        raise PlanError("Deskripsi 1–242 karakter ASCII yang bisa dicetak")


def _check_admin(admin):
    if admin not in (None, "", "up", "down"):
        raise PlanError("Admin status harus up atau down")


def _check_mtu(mtu):
    if mtu in (None, ""):
        return None
    try:
        mtu = int(mtu)
    except (TypeError, ValueError):
        raise PlanError("MTU harus angka")
    if not 46 <= mtu <= 9600:
        raise PlanError("MTU di luar rentang 46–9600")
    return mtu


def _int(v, lo, hi, label):
    try:
        v = int(v)
    except (TypeError, ValueError):
        raise PlanError(f"{label} harus angka")
    if not lo <= v <= hi:
        raise PlanError(f"{label} harus {lo}–{hi}")
    return v


def protected_names(ifaces, mgmt_host):
    """Interface yang tidak boleh disentuh: yang membawa IP manajemen NETCONF, yang ada di VPN sistem
    (nama diawali '__', misalnya __LOCAL_OAM_VPN__ dan __dcn_vpn__), daftar PROTECTED_IFS, serta induknya."""
    prot = set(EXTRA_PROTECTED)
    for i in ifaces:
        ips = [a.split("/")[0] for a in i["ipv4"]]
        if mgmt_host in ips or (i.get("vrf") or "").startswith("__"):
            prot.add(i["name"])
    for i in ifaces:
        if i["name"] in prot and i.get("parent"):
            prot.add(i["parent"])
    return prot


def bgp_impact(names, ifaces, peers):
    """Peer BGP (IPv4 maupun IPv6) yang alamatnya berada di subnet interface tertentu (beserta sub-interface-nya)."""
    by_name = {i["name"]: i for i in ifaces}
    targets = set(names) | {i["name"] for i in ifaces if i.get("parent") in names}
    nets = []
    for n in targets:
        it = by_name.get(n, {})
        for a in list(it.get("ipv4") or []) + list(it.get("ipv6") or []):
            try:
                nets.append((n, ipaddress.ip_interface(a).network))
            except ValueError:
                pass
    hits = []
    for p in peers:
        try:
            addr = ipaddress.ip_address(p["address"])
        except ValueError:
            continue
        for n, net in nets:
            if addr.version == net.version and addr in net:
                hits.append(f"BGP peer {p['address']} ({p.get('description') or p.get('remote_as')}, {p.get('state')}) lewat {n}")
    return hits


def plan(req, ifaces, peers, mgmt_host):
    """req: dict dari web-UI. ifaces: hasil /api/interfaces. peers: hasil /api/bgp.
    Mengembalikan (nama_interface, element <config>, peringatan[], ringkasan)."""
    action = req.get("action")
    by_name = {i["name"]: i for i in ifaces}
    prot = protected_names(ifaces, mgmt_host)
    warnings = []

    if action == "create":
        kind = req.get("kind")
        if kind == "loopback":
            n = _int(req.get("number"), 0, 1023, "Nomor LoopBack")
            name, itype, number, parent = f"LoopBack{n}", "LoopBack", str(n), None
        elif kind == "eth-trunk":
            n = _int(req.get("number"), 0, 511, "Nomor Eth-Trunk")
            name, itype, number, parent = f"Eth-Trunk{n}", "Eth-Trunk", str(n), None
        elif kind == "sub-interface":
            parent = (req.get("parent") or "").strip()
            pi = by_name.get(parent)
            if not pi or pi.get("class") != "main-interface" or pi.get("type") not in PARENT_TYPES:
                raise PlanError("Induk sub-interface harus port Ethernet fisik atau Eth-Trunk yang sudah ada")
            if parent in prot:
                raise PlanError(f"{parent} dilindungi (jalur manajemen/DCN), tidak bisa diberi sub-interface dari sini")
            if pi.get("trunk"):
                raise PlanError(f"{parent} anggota {pi['trunk']}; buat sub-interface di Eth-Trunk-nya")
            n = _int(req.get("number"), 1, 4095, "Nomor sub-interface")
            name, itype, number = f"{parent}.{n}", pi["type"], str(n)
        else:
            raise PlanError("Jenis interface baru harus loopback, eth-trunk, atau sub-interface")
        if name in by_name:
            raise PlanError(f"{name} sudah ada")

        desc = (req.get("description") or "").strip()
        _check_desc(desc)
        admin = req.get("admin") or None
        _check_admin(admin)
        mtu = _check_mtu(req.get("mtu"))
        ip = _parse_ipv4(req.get("ipv4"))

        config, iface = _config_interface(op="create")
        _sub(iface, NS_IFM, "name", name)
        _sub(iface, NS_IFM, "class", "sub-interface" if parent else "main-interface")
        _sub(iface, NS_IFM, "type", itype)
        if parent:
            _sub(iface, NS_IFM, "parent-name", parent)
        _sub(iface, NS_IFM, "number", number)
        if desc:
            _sub(iface, NS_IFM, "description", desc)
        if admin:
            _sub(iface, NS_IFM, "admin-status", admin)
        if mtu:
            _sub(iface, NS_IFM, "mtu", mtu)
        extra = []
        if parent:
            encap = _encap(iface, req, {}, name, ifaces, peers, warnings, extra, creating=True)
            if ip and not encap:
                warnings.append("Sub-interface tanpa enkapsulasi (dot1q/QinQ) tidak akan meneruskan trafik bertag")
        _edit_ipv4(iface, req, {}, name, ifaces, peers, warnings, extra, creating=True)
        _edit_ipv6(iface, req, {}, name, ifaces, peers, warnings, extra, creating=True)
        summary = f"Tambah {name}"
        if kind == "eth-trunk":
            _trunk(iface, req, None, name, ifaces, prot, peers, warnings, extra)
        if extra:
            summary += " (" + ", ".join(extra) + ")"
        return name, [config], warnings, summary

    if action == "bulk_edit":
        return _plan_bulk_edit(req, ifaces, peers, by_name, prot, mgmt_host)
    if action == "bulk_delete":
        return _plan_bulk_delete(req, ifaces, peers, by_name, prot, mgmt_host)

    name = (req.get("name") or "").strip()
    cur = by_name.get(name)
    if not cur:
        raise PlanError(f"Interface {name!r} tidak ditemukan")
    if cur.get("type") == "NULL":
        raise PlanError("NULL0 tidak bisa diubah atau dihapus")
    if name in prot:
        raise PlanError(f"{name} dilindungi (membawa IP manajemen {mgmt_host}, VPN sistem, atau PROTECTED_IFS)")

    if action == "delete":
        if not (cur.get("class") == "sub-interface" or cur.get("type") in DELETABLE_TYPES):
            raise PlanError("Hanya sub-interface, LoopBack, dan Eth-Trunk yang bisa dihapus; port fisik tidak bisa")
        children = [i["name"] for i in ifaces if i.get("parent") == name]
        if children:
            raise PlanError(f"Hapus dulu sub-interface-nya: {', '.join(children)}")
        members = [i["name"] for i in ifaces if i.get("trunk") == name]
        if members:
            warnings.append(f"{name} masih punya anggota: {', '.join(members)}")
        warnings += bgp_impact([name], ifaces, peers)
        config, iface = _config_interface(op="delete")
        _sub(iface, NS_IFM, "name", name)
        return name, [config], warnings, f"Hapus {name}"

    if action != "edit":
        raise PlanError("Aksi harus create, edit, atau delete")

    config, iface = _config_interface()
    _sub(iface, NS_IFM, "name", name)
    changes = []
    pre = []  # edit-config yang harus dikirim lebih dulu (lihat _encap)

    if "description" in req:
        desc = (req.get("description") or "").strip()
        _check_desc(desc)
        if desc != (cur.get("description") or ""):
            if desc:
                _sub(iface, NS_IFM, "description", desc)
                changes.append("deskripsi")
            else:
                _sub(iface, NS_IFM, "description", op="remove")
                changes.append("hapus deskripsi")

    admin = req.get("admin") or None
    _check_admin(admin)
    if admin and admin != cur.get("admin"):
        _sub(iface, NS_IFM, "admin-status", admin)
        changes.append(f"admin {admin}")
        if admin == "down":
            warnings += bgp_impact([name], ifaces, peers)
            if cur.get("trunk"):
                warnings.append(f"{name} anggota {cur['trunk']}; shutdown mengurangi kapasitas trunk")

    mtu = _check_mtu(req.get("mtu"))
    if mtu and mtu != cur.get("mtu"):
        _sub(iface, NS_IFM, "mtu", mtu)
        changes.append(f"MTU {mtu}")

    if cur.get("class") == "sub-interface":
        _encap(iface, req, cur, name, ifaces, peers, warnings, changes, pre=pre)

    _edit_ipv4(iface, req, cur, name, ifaces, peers, warnings, changes)
    _edit_ipv6(iface, req, cur, name, ifaces, peers, warnings, changes)

    if cur.get("type") == "Eth-Trunk" and cur.get("class") == "main-interface":
        _trunk(iface, req, cur.get("trunk_cfg") or {}, name, ifaces, prot, peers, warnings, changes)

    if not changes:
        raise PlanError("Tidak ada perubahan")
    return name, pre + [config], warnings, f"Ubah {name}: " + ", ".join(changes)


def _bulk_targets(req, by_name, prot, mgmt_host):
    raw = req.get("names")
    if not isinstance(raw, list) or not raw:
        raise PlanError("Pilih minimal satu interface")
    names = []
    for x in raw:
        n = str(x or "").strip()
        if n and n not in names:
            names.append(n)
    if not names:
        raise PlanError("Pilih minimal satu interface")
    for n in names:
        cur = by_name.get(n)
        if not cur:
            raise PlanError(f"Interface {n!r} tidak ditemukan")
        if cur.get("type") == "NULL":
            raise PlanError("NULL0 tidak bisa diubah atau dihapus")
        if n in prot:
            raise PlanError(f"{n} dilindungi (membawa IP manajemen {mgmt_host}, VPN sistem, atau PROTECTED_IFS)")
    return names


def _plan_bulk_edit(req, ifaces, peers, by_name, prot, mgmt_host):
    names = _bulk_targets(req, by_name, prot, mgmt_host)
    admin = (req.get("admin") or "").strip() or None
    _check_admin(admin)
    mtu = _check_mtu(req.get("mtu"))
    desc_mode = (req.get("desc_mode") or ("set" if "description" in req else "keep")).strip()
    if desc_mode not in ("keep", "set", "clear"):
        raise PlanError("Mode deskripsi harus keep, set, atau clear")
    desc = (req.get("description") or "").strip()
    if desc_mode == "set":
        if not desc:
            raise PlanError("Isi deskripsi atau pilih kosongkan deskripsi")
        _check_desc(desc)
    if not admin and not mtu and desc_mode == "keep":
        raise PlanError("Pilih minimal satu perubahan (Admin status, MTU, atau Deskripsi)")

    config = etree.Element(_q(NC, "config"), nsmap={"nc": NC})
    ifm = _sub(config, NS_IFM, "ifm")
    ifs = _sub(ifm, NS_IFM, "interfaces")
    warnings = []
    changed_names = []
    down_names = []
    change_tags = []

    for n in names:
        cur = by_name[n]
        it_changes = []
        iface = etree.Element(_q(NS_IFM, "interface"))
        _sub(iface, NS_IFM, "name", n)
        if admin and admin != cur.get("admin"):
            _sub(iface, NS_IFM, "admin-status", admin)
            it_changes.append(f"admin {admin}")
            if admin == "down":
                down_names.append(n)
                if cur.get("trunk"):
                    warnings.append(f"{n} anggota {cur['trunk']}; shutdown mengurangi kapasitas trunk")
        if mtu and mtu != cur.get("mtu"):
            _sub(iface, NS_IFM, "mtu", mtu)
            it_changes.append(f"MTU {mtu}")
        if desc_mode == "set" and desc != (cur.get("description") or ""):
            _sub(iface, NS_IFM, "description", desc)
            it_changes.append("deskripsi")
        elif desc_mode == "clear" and (cur.get("description") or ""):
            _sub(iface, NS_IFM, "description", op="remove")
            it_changes.append("hapus deskripsi")
        if it_changes:
            ifs.append(iface)
            changed_names.append(n)
            for tag in it_changes:
                if tag not in change_tags:
                    change_tags.append(tag)

    if not changed_names:
        raise PlanError("Tidak ada perubahan pada interface yang dipilih")
    if down_names:
        warnings += bgp_impact(down_names, ifaces, peers)
    skipped = len(names) - len(changed_names)
    head = ", ".join(changed_names[:4]) + (f" +{len(changed_names) - 4} lainnya" if len(changed_names) > 4 else "")
    note = f" ({skipped} sudah sesuai)" if skipped else ""
    summary = f"Bulk ubah {len(changed_names)} interface [{head}]: {', '.join(change_tags)}{note}"
    return ", ".join(changed_names), [config], warnings, summary


def _plan_bulk_delete(req, ifaces, peers, by_name, prot, mgmt_host):
    names = _bulk_targets(req, by_name, prot, mgmt_host)
    name_set = set(names)
    subs, mains, warnings = [], [], []
    for n in names:
        cur = by_name[n]
        if not (cur.get("class") == "sub-interface" or cur.get("type") in DELETABLE_TYPES):
            raise PlanError(f"{n} adalah port fisik dan tidak bisa dihapus; hanya sub-interface, LoopBack, dan Eth-Trunk")
        if cur.get("class") == "sub-interface":
            subs.append(n)
        else:
            children = [i["name"] for i in ifaces if i.get("parent") == n and i["name"] not in name_set]
            if children:
                raise PlanError(f"{n} masih punya sub-interface: {', '.join(children)}")
            members = [i["name"] for i in ifaces if i.get("trunk") == n and i["name"] not in name_set]
            if members:
                warnings.append(f"{n} masih punya anggota: {', '.join(members)}")
            mains.append(n)

    ordered = subs + mains
    warnings += bgp_impact(ordered, ifaces, peers)
    configs = []
    for group in (subs, mains):
        if not group:
            continue
        cfg = etree.Element(_q(NC, "config"), nsmap={"nc": NC})
        ifs = _sub(_sub(cfg, NS_IFM, "ifm"), NS_IFM, "interfaces")
        for n in group:
            el = _sub(ifs, NS_IFM, "interface", op="delete")
            _sub(el, NS_IFM, "name", n)
        configs.append(cfg)
    head = ", ".join(ordered[:4]) + (f" +{len(ordered) - 4} lainnya" if len(ordered) > 4 else "")
    summary = f"Bulk hapus {len(ordered)} interface [{head}]"
    return ", ".join(ordered), configs, warnings, summary


def _trunk(iface, req, cur, name, ifaces, prot, peers, warnings, changes):
    """Mode, load-balance, batas link, LACP, dan anggota Eth-Trunk.
    cur=None saat membuat trunk baru; selain itu dict trunk_cfg dari /api/interfaces."""
    creating = cur is None
    cur = cur or {}
    by_name = {i["name"]: i for i in ifaces}
    trunk = None

    def t():
        nonlocal trunk
        if trunk is None:
            trunk = _sub(iface, NS_TRUNK, "trunk")
        return trunk

    def changed(key, val):
        return val is not None and (creating or val != cur.get(key))

    mode = (req.get("mode") or "").strip() or None
    if mode and mode not in TRUNK_MODES:
        raise PlanError(f"Mode trunk harus salah satu dari: {', '.join(sorted(TRUNK_MODES))}")
    eff_mode = mode or cur.get("mode") or "manual"
    old_members = [m["name"] for m in cur.get("members", [])]
    if changed("mode", mode):
        if old_members and not creating:
            warnings.append("Mengganti mode biasanya ditolak selama trunk masih punya anggota; keluarkan anggotanya dulu kalau validate gagal")
        _sub(t(), NS_TRUNK, "work-mode", mode)
        changes.append(f"mode {cur.get('mode') or '–'} → {mode}" if not creating else f"mode {mode}")
        if not creating:
            warnings += bgp_impact([name], ifaces, peers)

    hsh = (req.get("hash") or "").strip() or None
    if hsh and hsh not in TRUNK_HASHES:
        raise PlanError(f"Load-balance harus salah satu dari: {', '.join(sorted(TRUNK_HASHES))}")
    if changed("hash", hsh):
        _sub(t(), NS_TRUNK, "hash-type", hsh)
        changes.append(f"load-balance {hsh}")

    mn = _int(req["min_up"], 1, 64, "Min link up") if str(req.get("min_up") or "").strip() else None
    if changed("min_up", mn):
        _sub(t(), NS_TRUNK, "min-up-num", mn)
        changes.append(f"min-up {mn}")

    if eff_mode == "static":
        lacp = None

        def lc():
            nonlocal lacp
            if lacp is None:
                lacp = _sub(t(), NS_LACP, "lacp")
            return lacp

        to = (req.get("lacp_timeout") or "").strip() or None
        if to and to not in ("slow", "fast"):
            raise PlanError("LACP timeout harus slow atau fast")
        if changed("lacp_timeout", to):
            _sub(lc(), NS_LACP, "receive-timeout-type", to)
            changes.append(f"LACP timeout {to}")
        if "lacp_preempt" in req:
            pre = bool(req.get("lacp_preempt"))
            if changed("lacp_preempt", pre):
                _sub(lc(), NS_LACP, "support-preempt", "true" if pre else "false")
                changes.append("LACP preempt " + ("on" if pre else "off"))
        if str(req.get("lacp_max_active") or "").strip():
            mx = _int(req["lacp_max_active"], 1, 64, "Max link aktif LACP")
            if mn and mx < mn:
                raise PlanError("Max link aktif tidak boleh lebih kecil dari min link up")
            if changed("lacp_max_active", mx):
                _sub(lc(), NS_LACP, "max-active-num", mx)
                changes.append(f"LACP max-active {mx}")
        if str(req.get("lacp_preempt_delay") or "").strip():
            d = _int(req["lacp_preempt_delay"], 0, 180, "LACP preempt delay")
            if changed("lacp_preempt_delay", d):
                _sub(lc(), NS_LACP, "preempt-delay", d)
                changes.append(f"LACP preempt-delay {d}s")

    if "members" in req:
        want = [m.strip() for m in (req.get("members") or []) if m and m.strip()]
        if len(set(want)) != len(want):
            raise PlanError("Ada anggota yang dobel")
        add = [m for m in want if m not in old_members]
        rem = [m for m in old_members if m not in want]
        for m in add:
            mi = by_name.get(m)
            if not mi or not mi.get("physical") or mi.get("type") not in MEMBER_TYPES:
                raise PlanError(f"{m} bukan port Ethernet fisik yang bisa jadi anggota trunk")
            if m in prot:
                raise PlanError(f"{m} dilindungi (jalur manajemen/DCN)")
            if mi.get("trunk"):
                raise PlanError(f"{m} sudah anggota {mi['trunk']}")
            if mi.get("ipv4") or mi.get("ipv6"):
                ips = ", ".join([*(mi.get("ipv4") or []), *(mi.get("ipv6") or [])])
                raise PlanError(f"{m} masih punya IP {ips}; hapus dulu sebelum dimasukkan ke trunk")
            subs = [i["name"] for i in ifaces if i.get("parent") == m]
            if subs:
                raise PlanError(f"{m} masih punya sub-interface: {', '.join(subs)}")
            if mi.get("oper") == "up":
                warnings.append(f"{m} sedang up; trafik di port itu akan ikut negosiasi trunk")
        if add or rem:
            members = _sub(t(), NS_TRUNK, "members")
            for m in rem:
                me = _sub(members, NS_TRUNK, "member", op="delete")
                _sub(me, NS_TRUNK, "name", m)
            for m in add:
                me = _sub(members, NS_TRUNK, "member", op="create")
                _sub(me, NS_TRUNK, "name", m)
            if add:
                changes.append("tambah anggota " + ", ".join(add))
            if rem:
                changes.append("keluarkan " + ", ".join(rem))
                up_left = [m["name"] for m in cur.get("members", []) if m["name"] in want and m.get("status") == "up"]
                need = cur.get("min_up") or 1
                if len(up_left) < need:
                    warnings.append(f"Setelah {', '.join(rem)} keluar, anggota up tinggal {len(up_left)} (min-up {need}): {name} akan down")
                    warnings += bgp_impact([name], ifaces, peers)


def _cidr(p):
    return f"{p[0]}/{p[2].network.prefixlen}"


def _edit_ipv4(iface, req, cur, name, ifaces, peers, warnings, changes, creating=False):
    """Alamat IPv4 main (field "ipv4") dan sub (list "ipv4_sub"). Hanya selisihnya yang dikirim:
    alamat yang hilang di-delete, alamat baru di-create, sisanya tidak disentuh."""
    old_main = cur.get("ipv4_main")
    old_subs = list(cur.get("ipv4_sub") or [])

    new_main_p = _parse_ipv4(req.get("ipv4")) if "ipv4" in req else None
    new_main = _cidr(new_main_p) if new_main_p else (None if "ipv4" in req else old_main)

    if "ipv4_sub" in req:
        raw = req.get("ipv4_sub") or []
        if isinstance(raw, str):
            raw = raw.replace(",", "\n").splitlines()
        parsed = [_parse_ipv4(x) for x in raw if x and x.strip()]
        new_subs_p = {}
        for p in parsed:
            new_subs_p.setdefault(_cidr(p), p)
        new_subs = list(new_subs_p)
    else:
        new_subs_p, new_subs = {}, old_subs

    main_changed = new_main != old_main
    add_subs = [x for x in new_subs if x not in old_subs]
    rem_subs = [x for x in old_subs if x not in new_subs]
    if not (main_changed or add_subs or rem_subs):
        return
    if cur.get("trunk"):
        raise PlanError(f"{name} anggota {cur['trunk']}; IP harus dipasang di Eth-Trunk/sub-interface-nya")
    if new_subs and not new_main:
        raise PlanError("Alamat sub butuh alamat main; isi IPv4 main atau hapus semua alamat sub")
    if new_main and new_main.split("/")[0] in {x.split("/")[0] for x in new_subs}:
        raise PlanError(f"{new_main.split('/')[0]} tidak boleh jadi main sekaligus sub")
    final = ([new_main] if new_main else []) + new_subs
    for i, a in enumerate(final):
        for b in final[i + 1:]:
            if ipaddress.IPv4Interface(a).network.overlaps(ipaddress.IPv4Interface(b).network):
                raise PlanError(f"{a} dan {b} tumpang tindih di interface yang sama")

    ipv4 = _sub(iface, NS_IP, "ipv4")
    addrs = _sub(ipv4, NS_IP, "addresses")
    # Di dalam interface baru (operation=create) alamat cukup ditulis apa adanya.
    op_create = None if creating else "create"
    removed = []
    # Urutan: hapus sub, hapus/ganti main, buat main, lalu buat sub (sub butuh main).
    for x in rem_subs:
        a = _sub(addrs, NS_IP, "address", op="delete")
        _sub(a, NS_IP, "ip", x.split("/")[0])
        removed.append(x)
    if main_changed and old_main:
        a = _sub(addrs, NS_IP, "address", op="delete")
        _sub(a, NS_IP, "ip", old_main.split("/")[0])
        removed.append(old_main)
    if main_changed and new_main:
        a = _sub(addrs, NS_IP, "address", op=op_create)
        _sub(a, NS_IP, "ip", new_main_p[0])
        _sub(a, NS_IP, "mask", new_main_p[1])
        _sub(a, NS_IP, "type", "main")
        warnings += _ip_overlap(name, new_main_p[2], ifaces)
    for x in add_subs:
        p = new_subs_p[x]
        a = _sub(addrs, NS_IP, "address", op=op_create)
        _sub(a, NS_IP, "ip", p[0])
        _sub(a, NS_IP, "mask", p[1])
        _sub(a, NS_IP, "type", "sub")
        warnings += _ip_overlap(name, p[2], ifaces)

    if main_changed:
        changes.append(f"IPv4 {new_main}" if creating else f"IPv4 main {old_main or '–'} → {new_main or '–'}")
    if add_subs:
        changes.append("tambah sub " + ", ".join(add_subs))
    if rem_subs:
        changes.append("hapus sub " + ", ".join(rem_subs))
    warnings += _bgp_in_nets(removed, peers, name)


def _cidr6(p):
    return f"{p[0]}/{p[1]}"


def _edit_ipv6(iface, req, cur, name, ifaces, peers, warnings, changes, creating=False):
    """Alamat IPv6 global (list/string "ipv6") dan flag auto-link-local ("ipv6_auto_ll")."""
    if "ipv6" not in req and "ipv6_auto_ll" not in req:
        return
    old_v6 = list(cur.get("ipv6") or [])
    old_ll = bool(cur.get("ipv6_auto_ll"))

    if "ipv6" in req:
        raw = req.get("ipv6") or []
        if isinstance(raw, str):
            raw = raw.replace(",", "\n").splitlines()
        parsed = [_parse_ipv6(x) for x in raw if x and x.strip()]
        new_p = {}
        for p in parsed:
            new_p.setdefault(_cidr6(p), p)
        new_v6 = list(new_p)
    else:
        new_p, new_v6 = {}, old_v6

    new_ll = bool(req.get("ipv6_auto_ll")) if "ipv6_auto_ll" in req else old_ll
    add_v6 = [x for x in new_v6 if x not in old_v6]
    rem_v6 = [x for x in old_v6 if x not in new_v6]
    ll_changed = new_ll != old_ll if "ipv6_auto_ll" in req else False
    if not (add_v6 or rem_v6 or ll_changed):
        return
    if cur.get("trunk"):
        raise PlanError(f"{name} anggota {cur['trunk']}; IP harus dipasang di Eth-Trunk/sub-interface-nya")
    for i, a in enumerate(new_v6):
        for b in new_v6[i + 1:]:
            if ipaddress.IPv6Interface(a).network.overlaps(ipaddress.IPv6Interface(b).network):
                raise PlanError(f"{a} dan {b} tumpang tindih di interface yang sama")

    v6 = _sub(iface, NS_IP, "ipv6")
    if ll_changed or (creating and new_ll):
        _sub(v6, NS_IP, "auto-link-local", "true" if new_ll else "false")
        if not creating:
            changes.append("IPv6 auto-link-local " + ("on" if new_ll else "off"))
        elif new_ll:
            changes.append("IPv6 auto-link-local")
    if add_v6 or rem_v6:
        addrs = _sub(v6, NS_IP, "addresses")
        op_create = None if creating else "create"
        removed = []
        for x in rem_v6:
            a = _sub(addrs, NS_IP, "address", op="delete")
            _sub(a, NS_IP, "ip", x.split("/")[0])
            removed.append(x)
        for x in add_v6:
            p = new_p[x]
            a = _sub(addrs, NS_IP, "address", op=op_create)
            _sub(a, NS_IP, "ip", p[0])
            _sub(a, NS_IP, "prefix-length", p[1])
            _sub(a, NS_IP, "type", "global")
            warnings += _ip_overlap(name, p[2], ifaces, field="ipv6")
        if add_v6:
            changes.append(("IPv6 " if creating else "tambah IPv6 ") + ", ".join(add_v6))
        if rem_v6:
            changes.append("hapus IPv6 " + ", ".join(rem_v6))
        warnings += _bgp_in_nets(removed, peers, name)


def _vrange(text, label):
    """'100' -> (100, 100); '100-110' -> (100, 110)."""
    if text.strip() in ("", "-"):
        raise PlanError(f"{label} wajib diisi")
    parts = text.split("-")
    if len(parts) > 2:
        raise PlanError(f"{label} tidak valid: {text!r}")
    lo = _int(parts[0], 1, 4094, label)
    hi = _int(parts[-1], 1, 4094, label)
    if hi < lo:
        raise PlanError(f"{label} {text}: akhir rentang lebih kecil dari awal")
    return lo, hi


def _fmt_range(lo, hi):
    return str(lo) if lo == hi else f"{lo}-{hi}"


def parse_qinq_vids(raw):
    """Baris 'PE CE' (masing-masing angka atau rentang a-b), pemisah spasi, '/' atau ':'.
    Mengembalikan list tuple (pe_lo, pe_hi, ce_lo, ce_hi) unik sesuai urutan."""
    if isinstance(raw, str):
        raw = raw.splitlines()
    out = []
    for line in raw or []:
        line = (line or "").strip()
        if not line:
            continue
        parts = re.split(r"[\s/:]+", line.replace(",", " "))
        if len(parts) != 2:
            raise PlanError(f"Pasangan QinQ {line!r} harus berisi S-VLAN dan C-VLAN, mis. 100 dan 200 atau 200-210")
        key = _vrange(parts[0], "S-VLAN") + _vrange(parts[1], "C-VLAN")
        if key not in out:
            out.append(key)
    return out


def qinq_text(vids):
    return [f"{_fmt_range(a, b)} {_fmt_range(c, d)}" for a, b, c, d in vids]


def _encap(iface, req, cur, name, ifaces, peers, warnings, changes, creating=False, pre=None):
    """Enkapsulasi L3 sub-interface: dot1q (vlan-type dot1q) atau QinQ termination.
    req["encap"]: "dot1q" | "qinq" | "none". Tanpa "encap" tapi ada "vlan" = dot1q (format lama).
    Mengembalikan jenis enkapsulasi akhir (None kalau tidak ada)."""
    encap = req.get("encap")
    if encap is None:
        if not str(req.get("vlan") or "").strip():
            return cur.get("encap")
        encap = "dot1q"
    encap = encap or "none"
    if encap not in ("dot1q", "qinq", "none"):
        raise PlanError("Enkapsulasi harus dot1q, qinq, atau none")
    old = cur.get("encap")

    vlan = None
    if encap == "dot1q":
        vlan = _int(req.get("vlan"), 1, 4094, "VLAN dot1q")
    vids = tag = arp = None
    if encap == "qinq":
        vids = parse_qinq_vids(req.get("qinq_vids"))
        if not vids:
            raise PlanError("Isi minimal satu pasangan S-VLAN/C-VLAN untuk QinQ")
        rt = bool(req.get("qinq_rt", True))
        if rt and (len(vids) > 1 or vids[0][0] != vids[0][1] or vids[0][2] != vids[0][3]):
            raise PlanError("Mode rt-protocol (untuk routing protocol seperti BGP/OSPF) hanya boleh satu pasangan S-VLAN/C-VLAN tanpa rentang")
        tag = "rt-protocol" if rt else "none"
        arp = bool(req.get("qinq_arp", True))
        if not arp:
            warnings.append("Tanpa arp broadcast, sub-interface QinQ tidak bisa resolve ARP; trafik IP biasanya tidak jalan")

    oq = cur.get("qinq") or {}
    if encap == old:
        if encap == "dot1q" and vlan == cur.get("vlan"):
            return encap
        if encap == "qinq" and (vids, tag, arp) == (oq.get("vids_raw"), oq.get("tag"), oq.get("arp")):
            return encap
        if encap == "none":
            return None

    old_tag = "vlan-type-dot1q" if old == "dot1q" else "qinq-termination"
    # tag QinQ tidak bisa diubah di tempat ("does not support modify tag command"): hapus lalu buat ulang.
    tag_changed = not creating and old == encap == "qinq" and tag != oq.get("tag")
    if not creating and old and (old != encap or tag_changed) and encap != "none":
        # Ganti jenis (dot1q <-> QinQ): VRP menolak delete + create dalam satu edit-config
        # ("configured as other type sub-interface"), jadi penghapusan dikirim sebagai
        # edit-config terpisah lebih dulu. Keduanya tetap satu commit.
        pcfg, piface = _config_interface()
        _sub(piface, NS_IFM, "name", name)
        _sub(_sub(_sub(piface, NS_ETH, "ethernet"), NS_ETH, "l3-sub-interface"), NS_ETH, old_tag, op="delete")
        pre.append(pcfg)
    eth = _sub(iface, NS_ETH, "ethernet")
    l3 = _sub(eth, NS_ETH, "l3-sub-interface")
    if not creating and old and encap == "none":
        _sub(l3, NS_ETH, old_tag, op="delete")
    if encap == "dot1q":
        vt = _sub(l3, NS_ETH, "vlan-type-dot1q")
        _sub(vt, NS_ETH, "vlan-type-vid", vlan)
        desc = f"dot1q {vlan}"
    elif encap == "qinq":
        # tag tidak bisa di-update, jadi perubahan QinQ dikirim utuh dengan operation=replace.
        op = None if creating or old != "qinq" or tag_changed else "replace"
        qt = _sub(l3, NS_ETH, "qinq-termination", op=op)
        _sub(qt, NS_ETH, "tag", tag)
        _sub(qt, NS_ETH, "arp-broadcast-enable", "true" if arp else "false")
        qv = _sub(qt, NS_ETH, "qinq-vids")
        for a, b, c, d in vids:
            v = _sub(qv, NS_ETH, "qinq-vid")
            _sub(v, NS_ETH, "pe-vlan-begin", a)
            _sub(v, NS_ETH, "pe-vlan-end", b)
            _sub(v, NS_ETH, "ce-vlan-begin", c)
            _sub(v, NS_ETH, "ce-vlan-end", d)
        desc = "QinQ " + "; ".join(f"S-VLAN {_fmt_range(a, b)} C-VLAN {_fmt_range(c, d)}" for a, b, c, d in vids) + f" ({tag})"
    else:
        desc = "tanpa enkapsulasi"

    if creating:
        if encap != "none":
            changes.append(desc)
    else:
        before = {"dot1q": f"dot1q {cur.get('vlan')}", "qinq": "QinQ " + "; ".join(oq.get("vids") or [])}.get(old, "tanpa enkapsulasi")
        changes.append(f"enkapsulasi {before} → {desc}")
        warnings += bgp_impact([name], ifaces, peers)
    return None if encap == "none" else encap


def _bgp_in_nets(cidrs, peers, name):
    """Peer BGP yang alamatnya ada di subnet yang akan dihapus dari interface."""
    out = []
    nets = [ipaddress.ip_interface(c).network for c in cidrs]
    for p in peers:
        try:
            addr = ipaddress.ip_address(p["address"])
        except ValueError:
            continue
        for net in nets:
            if addr.version == net.version and addr in net:
                out.append(f"BGP peer {p['address']} ({p.get('description') or p.get('remote_as')}, {p.get('state')}) memakai subnet {net} di {name}")
    return out


def _ip_overlap(name, itf, ifaces, field="ipv4"):
    out = []
    for i in ifaces:
        if i["name"] == name:
            continue
        for a in i.get(field) or []:
            try:
                other = ipaddress.ip_interface(a)
            except ValueError:
                continue
            if other.network.version == itf.network.version and other.network.overlaps(itf.network):
                out.append(f"Subnet {itf.network} tumpang tindih dengan {a} di {i['name']} (VRF {i.get('vrf')})")
    return out


def pretty(configs):
    """Satu <config> atau list <config> (dikirim berurutan sebagai beberapa edit-config)."""
    if not isinstance(configs, list):
        configs = [configs]
    parts = [etree.tostring(c, pretty_print=True).decode() for c in configs]
    if len(parts) == 1:
        return parts[0]
    return "\n".join(f"<!-- edit-config {n} dari {len(parts)} -->\n{p}" for n, p in enumerate(parts, 1))

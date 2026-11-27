"""Manajemen NAT (Source NAT & Destination NAT / nat server) lewat CLI two-stage VRP8.

ATN 910C-G tidak mengekspos modul YANG NAT melalui NETCONF, sehingga status dan perubahan
konfigurasi NAT dibaca serta diterapkan lewat CLI (`nat instance`, `nat address-group`,
`nat server`, `acl`, dan `nat bind`).
"""
import ipaddress
import re

CLI_INSTANCES = "display nat instance"
CLI_BINDS = "display current-configuration | include ^interface|nat bind"
CLI_ACLS = "display acl all"
CLI_SESSIONS = "display nat session table"
CLI_SERVER_MAP = "display nat server-map"

NAME_RE = re.compile(r"^[A-Za-z0-9_.-]{1,31}$")
PROTO_NAMES = {"tcp", "udp"}


class NatError(ValueError):
    pass


def _int(val, lo, hi, label):
    s = str("" if val is None else val).strip()
    if not s:
        raise NatError(f"{label} wajib diisi")
    try:
        n = int(s)
    except ValueError:
        raise NatError(f"{label} harus angka")
    if not lo <= n <= hi:
        raise NatError(f"{label} harus {lo}–{hi}")
    return n


def _ipv4(val, label, allow_loopback=False):
    s = (val or "").strip()
    if not s:
        raise NatError(f"{label} wajib diisi")
    try:
        ip = ipaddress.IPv4Address(s)
    except ValueError:
        raise NatError(f"{label} harus alamat IPv4 yang valid")
    if ip.is_unspecified or ip.is_multicast or (not allow_loopback and ip.is_loopback):
        raise NatError(f"{label} tidak valid: {ip}")
    return str(ip)


def _name(val, label):
    s = (val or "").strip()
    if not NAME_RE.match(s):
        raise NatError(f"{label} harus 1–31 karakter (huruf, angka, _, ., - tanpa spasi)")
    return s


def _parse_server_line(inst_name, line):
    """Parse satu baris `nat server ...` dari `display nat instance`."""
    tok = line.split()
    if tok[:2] != ["nat", "server"]:
        return None
    s = {
        "instance": inst_name,
        "mode": "static",
        "protocol": None,
        "global_type": "ip",
        "global_ip": None,
        "global_if": None,
        "global_port": None,
        "inside_ip": None,
        "inside_port": None,
        "extendable": False,
        "vrf": "_public_",
        "raw": line.strip(),
    }
    i = 2
    if i + 1 < len(tok) and tok[i] == "protocol":
        s["mode"] = "port"
        s["protocol"] = tok[i + 1]
        i += 2
    if i >= len(tok) or tok[i] != "global":
        return None
    i += 1
    if tok[i:i + 2] == ["unnumbered", "interface"] and i + 2 < len(tok):
        s["global_type"] = "unnumbered"
        s["global_if"] = tok[i + 2]
        i += 3
    elif i < len(tok):
        s["global_ip"] = tok[i]
        i += 1
    if s["mode"] == "port" and i < len(tok) and tok[i] != "inside":
        s["global_port"] = tok[i]
        i += 1
    if i < len(tok) and tok[i] == "inside":
        i += 1
    if i < len(tok):
        s["inside_ip"] = tok[i]
        i += 1
    if s["mode"] == "port" and i < len(tok) and tok[i] not in ("extendable", "vpn-instance", "no-reverse"):
        s["inside_port"] = tok[i]
        i += 1
    while i < len(tok):
        if tok[i] == "extendable":
            s["extendable"] = True
            i += 1
        elif tok[i] == "vpn-instance" and i + 1 < len(tok):
            s["vrf"] = tok[i + 1]
            i += 2
        else:
            i += 1
    s["id"] = f"{inst_name}|{s['raw']}"
    return s


def parse_instances(cli_output):
    """Parse `display nat instance` -> (instances[], servers[])."""
    instances = []
    servers = []
    cur = None
    for raw in cli_output.splitlines():
        line = raw.strip()
        if not line:
            continue
        m = re.match(r"^nat instance (\S+)\s+id\s+(\d+)$", line)
        if m:
            cur = {"name": m.group(1), "id": int(m.group(2)), "pools": [], "servers": []}
            instances.append(cur)
            continue
        if not cur:
            continue
        mu = re.match(r"^nat address-group (\S+)\s+group-id\s+(\d+)\s+unnumbered interface (\S+)$", line)
        if mu:
            cur["pools"].append({
                "name": mu.group(1), "group_id": int(mu.group(2)),
                "type": "unnumbered", "interface": mu.group(3), "start_ip": None, "end_ip": None,
            })
            continue
        mr = re.match(r"^nat address-group (\S+)\s+group-id\s+(\d+)\s+(\d+\.\d+\.\d+\.\d+)\s+(\d+\.\d+\.\d+\.\d+)$", line)
        if mr:
            cur["pools"].append({
                "name": mr.group(1), "group_id": int(mr.group(2)),
                "type": "range", "interface": None, "start_ip": mr.group(3), "end_ip": mr.group(4),
            })
            continue
        if line.startswith("nat server "):
            srv = _parse_server_line(cur["name"], line)
            if srv:
                cur["servers"].append(srv)
                servers.append(srv)
    return instances, servers


def parse_binds(cli_output):
    """Parse `display current-configuration | include ^interface|nat bind` -> list bind."""
    binds = []
    cur_if = None
    for raw in cli_output.splitlines():
        line = raw.strip()
        mi = re.match(r"^interface\s+(\S+)$", line)
        if mi:
            cur_if = mi.group(1)
            continue
        mb = re.match(r"^nat bind acl (\d+)\s+instance (\S+)(?:\s+precedence (\d+))?$", line)
        if mb and cur_if:
            binds.append({
                "id": f"{cur_if}|{mb.group(1)}|{mb.group(2)}",
                "interface": cur_if,
                "acl": int(mb.group(1)),
                "instance": mb.group(2),
                "precedence": int(mb.group(3)) if mb.group(3) else 0,
            })
    return binds


def parse_acls(cli_output):
    """Parse `display acl all` -> {acl_num: [rule_line, ...]}."""
    acls = {}
    cur = None
    for raw in cli_output.splitlines():
        line = raw.strip()
        m = re.match(r"^(?:Basic|Advanced|Layer 2)?\s*ACL\s+(\d+)\b", line, re.I)
        if m:
            cur = int(m.group(1))
            acls.setdefault(cur, [])
            continue
        if cur is not None and line.startswith("rule "):
            acls[cur].append(re.sub(r"\s*\(\d+\s+times?\s+matched\)\s*$", "", line))
    return acls


def parse_sessions(cli_output):
    """Parse `display nat session table` -> jumlah sesi aktif."""
    total = 0
    for m in re.finditer(r"Current total sessions:\s*(\d+)", cli_output):
        total += int(m.group(1))
    return total


def parse_server_map(cli_output):
    """Parse `display nat server-map` -> jumlah entry server-map."""
    total = 0
    for m in re.finditer(r"Total number:\s*(\d+)", cli_output):
        total += int(m.group(1))
    return total


def assemble(inst_out, bind_out, acl_out, sess_out, smap_out, ifaces):
    instances, servers = parse_instances(inst_out)
    binds = parse_binds(bind_out)
    acls = parse_acls(acl_out)
    by_inst = {i["name"]: i for i in instances}
    by_if = {i["name"]: i for i in ifaces}
    for b in binds:
        b["rules"] = acls.get(b["acl"], [])
        inst = by_inst.get(b["instance"])
        b["pools"] = inst["pools"] if inst else []
        b["if_ips"] = by_if.get(b["interface"], {}).get("ipv4") or []
    for s in servers:
        if s["global_type"] == "unnumbered" and s["global_if"]:
            ips = by_if.get(s["global_if"], {}).get("ipv4") or []
            s["global_resolved"] = ips[0].split("/")[0] if ips else None
        else:
            s["global_resolved"] = s["global_ip"]
    return {
        "instances": instances,
        "binds": binds,
        "servers": servers,
        "acls": {str(k): v for k, v in acls.items()},
        "session_total": parse_sessions(sess_out),
        "server_map_total": parse_server_map(smap_out),
    }


def _next_free(used, start, lo, hi):
    used = set(used)
    for n in range(start, hi + 1):
        if n not in used:
            return n
    for n in range(lo, start):
        if n not in used:
            return n
    raise NatError(f"Tidak ada nomor ID kosong pada rentang {lo}–{hi}")


def _check_iface(name, by_if, prot, label):
    if not name or name == "NULL0" or name not in by_if:
        raise NatError(f"{label} {name!r} tidak valid atau tidak ada di perangkat")
    if name in prot:
        raise NatError(f"{name} dilindungi (jalur manajemen/DCN)")
    if by_if[name].get("trunk"):
        raise NatError(f"{name} anggota {by_if[name]['trunk']}; pilih Eth-Trunk-nya")
    return by_if[name]


def plan(req, nat_data, ifaces, vrfs, prot):
    """Susun perintah CLI two-stage untuk tambah/hapus dst-nat (nat server) atau src-nat."""
    action = req.get("action")
    by_if = {i["name"]: i for i in ifaces}
    own_ips = {a.split("/")[0] for i in ifaces for a in (i.get("ipv4") or [])}
    by_inst = {i["name"]: i for i in nat_data.get("instances", [])}

    if action == "create_dst":
        inst = _name(req.get("instance"), "NAT instance")
        if inst not in by_inst:
            raise NatError(f"NAT instance {inst!r} tidak ditemukan; buat NAT instance (src-nat) dulu")
        mode = req.get("mode") or "port"
        if mode not in ("port", "static"):
            raise NatError("Mode dst-nat harus port atau static")

        global_type = req.get("global_type") or ("unnumbered" if mode == "port" else "ip")
        if mode == "static" and global_type == "unnumbered":
            raise NatError("Mode static (1:1 tanpa port) memerlukan alamat IP global eksplisit")

        parts = ["nat", "server"]
        proto = None
        if mode == "port":
            proto_raw = (req.get("protocol") or "tcp").strip().lower()
            if proto_raw in PROTO_NAMES:
                proto = proto_raw
            else:
                proto = str(_int(proto_raw, 1, 255, "Nomor protokol"))
            parts += ["protocol", proto]

        parts.append("global")
        if global_type == "unnumbered":
            gif = (req.get("global_if") or "").strip()
            _check_iface(gif, by_if, prot, "Interface global")
            if not by_if[gif].get("ipv4"):
                raise NatError(f"Interface {gif} belum memiliki alamat IPv4")
            parts += ["unnumbered", "interface", gif]
            glabel = f"unnumbered {gif}"
        else:
            gip = _ipv4(req.get("global_ip"), "IP global")
            if gip in own_ips:
                raise NatError(f"IP global {gip} sama dengan IP interface router; gunakan opsi unnumbered interface")
            parts.append(gip)
            glabel = gip

        gport = iport = None
        if mode == "port":
            gport = _int(req.get("global_port"), 1, 65535, "Port global (luar)")
            parts.append(str(gport))

        inside_ip = _ipv4(req.get("inside_ip"), "IP internal (inside)")
        if inside_ip in own_ips:
            raise NatError(f"IP internal {inside_ip} adalah alamat milik router ini sendiri")
        parts += ["inside", inside_ip]

        if mode == "port":
            iport = _int(req.get("inside_port") or gport, 1, 65535, "Port internal (inside)")
            parts.append(str(iport))
            if req.get("extendable"):
                parts.append("extendable")

        vrf = (req.get("vrf") or "_public_").strip()
        if vrf and vrf != "_public_":
            if vrf not in vrfs:
                raise NatError(f"VRF {vrf!r} tidak ada di perangkat")
            if vrf.startswith("__"):
                raise NatError(f"VRF sistem {vrf} dikunci")
            parts += ["vpn-instance", vrf]

        cmd = " ".join(parts)
        if any(s["instance"] == inst and s["raw"] == cmd for s in nat_data.get("servers", [])):
            raise NatError("Aturan dst-nat yang sama persis sudah ada")

        warnings = []
        if global_type == "unnumbered" and any(p.get("interface") == gif for p in by_inst[inst].get("pools", [])):
            warnings.append(f"{gif} juga dipakai di address-group {inst}; web-UI akan menjawab Y pada konfirmasi konflik pool di CLI.")

        target = f"{glabel}:{gport}" if mode == "port" else glabel
        dest = f"{inside_ip}:{iport}" if mode == "port" else inside_ip
        proto_lbl = f" ({proto})" if proto else " (1:1)"
        return {
            "lines": [f"nat instance {inst}", cmd, "quit"],
            "answer": "y",
            "warnings": warnings,
            "summary": f"Tambah dst-nat {target} → {dest}{proto_lbl} di {inst}",
        }

    if action == "delete_dst":
        srv = next((s for s in nat_data.get("servers", []) if s["id"] == req.get("id")), None)
        if not srv:
            raise NatError("Aturan dst-nat tidak ditemukan; muat ulang data NAT")
        return {
            "lines": [f"nat instance {srv['instance']}", f"undo {srv['raw']}", "quit"],
            "answer": "n",
            "warnings": [],
            "summary": f"Hapus dst-nat {srv['raw']} dari {srv['instance']}",
        }

    if action == "create_src":
        inst = _name(req.get("instance"), "Nama NAT instance")
        out_if = (req.get("out_if") or "").strip()
        _check_iface(out_if, by_if, prot, "Interface keluar")
        if not by_if[out_if].get("ipv4"):
            raise NatError(f"Interface {out_if} belum memiliki alamat IPv4")

        try:
            src_net = ipaddress.IPv4Network((req.get("source_cidr") or "").strip(), strict=False)
        except ValueError:
            raise NatError("Prefix sumber harus IPv4 CIDR, mis. 10.90.80.0/30")
        if "/" not in (req.get("source_cidr") or ""):
            raise NatError("Sertakan panjang prefix pada sumber, mis. 10.90.80.0/30")

        existing_acls = {int(k) for k in nat_data.get("acls", {})} | {b["acl"] for b in nat_data.get("binds", [])}
        acl_num = _int(req.get("acl") or _next_free(existing_acls, 3500, 3000, 3999), 3000, 3999, "Nomor ACL")
        prec = _int(req.get("precedence") if str(req.get("precedence") or "").strip() else 0, 0, 255, "Precedence")

        if any(b["interface"] == out_if and b["acl"] == acl_num and b["instance"] == inst for b in nat_data.get("binds", [])):
            raise NatError(f"Binding acl {acl_num} instance {inst} di {out_if} sudah ada")

        pool_type = req.get("pool_type") or "unnumbered"
        if pool_type not in ("unnumbered", "range"):
            raise NatError("Tipe pool harus unnumbered atau range")

        lines = []
        warnings = []
        if inst not in by_inst:
            inst_id = _next_free([i["id"] for i in by_inst.values()], 1, 1, 4095)
            pool_name = _name(req.get("pool_name") or "UPLINK", "Nama address-group")
            lines.append(f"nat instance {inst} id {inst_id}")
            if pool_type == "unnumbered":
                pool_if = (req.get("pool_if") or out_if).strip()
                _check_iface(pool_if, by_if, prot, "Interface pool")
                lines.append(f"nat address-group {pool_name} group-id 1 unnumbered interface {pool_if}")
                pool_desc = f"unnumbered {pool_if}"
            else:
                sip = _ipv4(req.get("start_ip"), "IP awal pool")
                eip = _ipv4(req.get("end_ip") or sip, "IP akhir pool")
                if int(ipaddress.IPv4Address(eip)) < int(ipaddress.IPv4Address(sip)):
                    raise NatError("IP akhir pool tidak boleh lebih kecil dari IP awal")
                if sip in own_ips or eip in own_ips:
                    raise NatError("IP pool range tidak boleh sama dengan IP interface router; gunakan unnumbered")
                lines.append(f"nat address-group {pool_name} group-id 1 {sip} {eip}")
                pool_desc = sip if sip == eip else f"{sip}–{eip}"
            lines.append("quit")
        else:
            pool_desc = "instance sudah ada"

        if str(acl_num) in nat_data.get("acls", {}):
            warnings.append(f"ACL {acl_num} sudah ada; rule 5 baru bisa menimpa rule 5 yang ada atau menambah rule")
        lines += [
            f"acl number {acl_num}",
            f"rule 5 permit ip source {src_net.network_address} {src_net.hostmask}",
            "quit",
            f"interface {out_if}",
            f"nat bind acl {acl_num} instance {inst}" + (f" precedence {prec}" if prec else ""),
            "quit",
        ]
        return {
            "lines": lines,
            "answer": "n",
            "warnings": warnings,
            "summary": f"Tambah src-nat {src_net} → {pool_desc} (ACL {acl_num}, {inst} di {out_if})",
        }

    if action == "delete_bind":
        bind = next((b for b in nat_data.get("binds", []) if b["id"] == req.get("id")), None)
        if not bind:
            raise NatError("Binding src-nat tidak ditemukan; muat ulang data NAT")
        _check_iface(bind["interface"], by_if, prot, "Interface")
        return {
            "lines": [
                f"interface {bind['interface']}",
                f"undo nat bind acl {bind['acl']} instance {bind['instance']}",
                "quit",
            ],
            "answer": "n",
            "warnings": [f"Instance {bind['instance']} dan ACL {bind['acl']} tidak ikut dihapus; hanya binding di {bind['interface']} yang dilepas."],
            "summary": f"Cabut nat bind acl {bind['acl']} instance {bind['instance']} dari {bind['interface']}",
        }

    raise NatError("Aksi NAT tidak dikenal")

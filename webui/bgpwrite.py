"""Penyusun payload edit-config untuk tambah/hapus peer BGP (IPv4 & IPv6) lewat huawei-bgp."""
import ipaddress
import re

from lxml import etree

NC = "urn:ietf:params:xml:ns:netconf:base:1.0"
NS_NI = "urn:huawei:yang:huawei-network-instance"
NS_BGP = "urn:huawei:yang:huawei-bgp"

AS_RE = re.compile(r"^(?:[1-9]\d{0,9}|\d{1,5}\.\d{1,5})$")
DESC_RE = re.compile(r"^[^?\r\n]{1,255}$")
POLICY_RE = re.compile(r"^[A-Za-z0-9_.:-]{1,64}$")
AF_TYPES = {
    "ipv4uni": "ipv4-unicast",
    "ipv6uni": "ipv6-unicast",
    "ipv4vpn": "ipv4-vpn",
    "ipv6vpn": "ipv6-vpn",
}
DIRECT_FILTER_AFS = {"ipv4uni", "ipv6uni"}


class BgpError(ValueError):
    pass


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


def _bgp_container(vrf):
    config = etree.Element(_q(NC, "config"), nsmap={"nc": NC})
    ni = _sub(config, NS_NI, "network-instance")
    inst = _sub(_sub(ni, NS_NI, "instances"), NS_NI, "instance")
    _sub(inst, NS_NI, "name", vrf)
    bp = _sub(_sub(inst, NS_BGP, "bgp"), NS_BGP, "base-process")
    return config, bp


def _check_as(val):
    s = (str(val or "")).strip()
    if not AS_RE.match(s):
        raise BgpError("Remote AS tidak valid (mis. 65001 atau 65000.1)")
    if "." in s:
        a, b = (int(x) for x in s.split(".", 1))
        if not (1 <= a <= 65535 and 0 <= b <= 65535):
            raise BgpError("Remote AS format X.Y harus 1–65535.0–65535")
    else:
        n = int(s)
        if not 1 <= n <= 4294967295:
            raise BgpError("Remote AS harus 1–4294967295")
    return s


def _opt_leaf(parent, name, new_val, old_val, creating=False):
    if new_val:
        _sub(parent, NS_BGP, name, new_val)
    elif not creating and old_val:
        _sub(parent, NS_BGP, name, op="delete")


def plan(req, bgp_data, ifaces, vrfs):
    """Susun payload NETCONF untuk tambah, ubah, atau hapus peer BGP IPv4/IPv6."""
    if not bgp_data.get("enabled"):
        raise BgpError("BGP belum diaktifkan di perangkat")
    action = req.get("action")
    peers = bgp_data.get("peers") or []

    if action == "delete":
        vrf = (req.get("vrf") or "_public_").strip()
        addr = (req.get("address") or "").strip()
        cur = next((p for p in peers if p["vrf"] == vrf and p["address"] == addr), None)
        if not cur:
            raise BgpError(f"BGP peer {addr} (VRF {vrf}) tidak ditemukan; muat ulang data")
        if vrf.startswith("__"):
            raise BgpError(f"VRF sistem {vrf} dikunci")
        warnings = []
        if cur.get("state") == "established":
            warnings.append(f"Peer {addr} sedang established; penghapusan akan memutus sesi BGP dan menarik seluruh route-nya.")
        config, bp = _bgp_container(vrf)
        pe = _sub(_sub(bp, NS_BGP, "peers"), NS_BGP, "peer", op="delete")
        _sub(pe, NS_BGP, "address", addr)
        return {"configs": [config], "warnings": warnings, "summary": f"Hapus BGP peer {addr} (AS {cur.get('remote_as')})"}

    if action not in ("create", "edit"):
        raise BgpError("Aksi BGP harus create, edit, atau delete")

    creating = action == "create"
    vrf = (req.get("vrf") or "_public_").strip()
    if vrf not in vrfs:
        raise BgpError(f"VRF {vrf!r} tidak ada di perangkat")
    if vrf.startswith("__"):
        raise BgpError(f"VRF sistem {vrf} dikunci")

    raw_addr = (req.get("address") or "").strip()
    try:
        ip = ipaddress.ip_address(raw_addr)
    except ValueError:
        raise BgpError("Alamat peer harus IPv4 atau IPv6 yang valid")
    if ip.is_unspecified or ip.is_multicast or (ip.version == 6 and ip.is_link_local):
        raise BgpError(f"Alamat peer tidak valid: {ip}")
    addr = str(ip)
    cur = next((p for p in peers if p["vrf"] == vrf and p["address"] == addr), None)
    if creating and cur is not None:
        raise BgpError(f"BGP peer {addr} di VRF {vrf} sudah ada")
    if not creating and cur is None:
        raise BgpError(f"BGP peer {addr} di VRF {vrf} tidak ditemukan; muat ulang data")

    remote_as = _check_as(req.get("remote_as") if "remote_as" in req else (cur or {}).get("remote_as"))
    default_af = "ipv6uni" if ip.version == 6 else "ipv4uni"
    af = (req.get("af") or ((cur or {}).get("afs") or [default_af])[0]).strip()
    if af not in AF_TYPES:
        raise BgpError(f"Address family BGP harus salah satu dari: {', '.join(sorted(AF_TYPES))}")
    if vrf != "_public_" and af not in ("ipv4uni", "ipv6uni"):
        raise BgpError("Dalam VRF selain _public_, address family hanya ipv4uni atau ipv6uni")

    desc = (req.get("description") or "").strip()
    if desc and not DESC_RE.match(desc):
        raise BgpError("Deskripsi maksimal 255 karakter dan tidak boleh mengandung '?'")

    by_if = {i["name"]: i for i in ifaces}
    local_if = (req.get("local_if") or "").strip() or None
    if local_if:
        if local_if not in by_if or local_if == "NULL0":
            raise BgpError(f"Source interface {local_if!r} tidak ditemukan")
        if by_if[local_if].get("trunk"):
            raise BgpError(f"{local_if} anggota {by_if[local_if]['trunk']}; pilih Eth-Trunk-nya")

    hop_raw = str(req.get("ebgp_max_hop") or "").strip()
    ebgp_hop = None
    if hop_raw:
        try:
            ebgp_hop = int(hop_raw)
        except ValueError:
            raise BgpError("EBGP max-hop harus angka")
        if not 1 <= ebgp_hop <= 255:
            raise BgpError("EBGP max-hop harus 1–255")

    imp = (req.get("import_policy") or "").strip() or None
    exp = (req.get("export_policy") or "").strip() or None
    imp_pfx = (req.get("import_ip_prefix") or "").strip() or None
    exp_pfx = (req.get("export_ip_prefix") or "").strip() or None
    imp_as = (req.get("import_as_path_filter") or "").strip() or None
    exp_as = (req.get("export_as_path_filter") or "").strip() or None
    for lbl, pol in (
        ("Import policy", imp), ("Export policy", exp),
        ("Import prefix-list", imp_pfx), ("Export prefix-list", exp_pfx),
        ("Import as-path-filter", imp_as), ("Export as-path-filter", exp_as),
    ):
        if pol and not POLICY_RE.match(pol):
            raise BgpError(f"{lbl} tidak valid")
    if (imp_pfx or exp_pfx or imp_as or exp_as) and af not in DIRECT_FILTER_AFS:
        raise BgpError("Filter langsung ip-prefix / as-path-filter hanya didukung pada ipv4uni dan ipv6uni")

    warnings = []
    if remote_as == bgp_data.get("as") and ebgp_hop and ebgp_hop > 1:
        warnings.append("Peer iBGP (AS sama dengan local AS) tidak memerlukan ebgp-max-hop.")

    inst_afs = next((x.get("afs") or [] for x in bgp_data.get("instances") or [] if x["vrf"] == vrf), [])
    config, bp = _bgp_container(vrf)
    if af not in inst_afs:
        af_top = _sub(_sub(bp, NS_BGP, "afs"), NS_BGP, "af", op="merge")
        _sub(af_top, NS_BGP, "type", af)
        warnings.append(f"Address family BGP {af} pada VRF {vrf} akan ikut diaktifkan.")

    cur_af = next((a for a in (cur or {}).get("af_details") or [] if a["type"] == af), {}) if cur else {}
    pe = _sub(_sub(bp, NS_BGP, "peers"), NS_BGP, "peer", op="create" if creating else "merge")
    _sub(pe, NS_BGP, "address", addr)
    if creating or remote_as != (cur or {}).get("remote_as"):
        _sub(pe, NS_BGP, "remote-as", remote_as)
    _opt_leaf(pe, "local-if-name", local_if, (cur or {}).get("local_if"), creating)
    _opt_leaf(pe, "description", desc, (cur or {}).get("description"), creating)
    _opt_leaf(pe, "ebgp-max-hop", ebgp_hop, (cur or {}).get("ebgp_max_hop"), creating)
    if "bfd" in req or (creating and req.get("bfd")):
        if req.get("bfd") or (not creating and (cur or {}).get("bfd")):
            bfd = _sub(pe, NS_BGP, "bfd-parameter")
            _sub(bfd, NS_BGP, "enable", "true" if req.get("bfd") else "false")

    paf = _sub(_sub(pe, NS_BGP, "afs"), NS_BGP, "af", op=None if creating or cur_af else "create")
    _sub(paf, NS_BGP, "type", af)
    af_cont = _sub(paf, NS_BGP, AF_TYPES[af])
    if req.get("nexthop_local"):
        _sub(af_cont, NS_BGP, "nexthop-configure", "local")
    elif not creating and cur_af.get("nexthop_local"):
        _sub(af_cont, NS_BGP, "nexthop-configure", op="delete")

    for field, new_v, key in (
        ("import-policy", imp, "import_policy"),
        ("export-policy", exp, "export_policy"),
    ):
        _opt_leaf(af_cont, field, new_v, cur_af.get(key), creating)

    if af in DIRECT_FILTER_AFS:
        pfx_imp_tag = "import-ipv6-prefix" if af == "ipv6uni" else "import-ip-prefix"
        pfx_exp_tag = "export-ipv6-prefix" if af == "ipv6uni" else "export-ip-prefix"
        _opt_leaf(af_cont, pfx_imp_tag, imp_pfx, cur_af.get("import_ip_prefix"), creating)
        _opt_leaf(af_cont, pfx_exp_tag, exp_pfx, cur_af.get("export_ip_prefix"), creating)
        _opt_leaf(af_cont, "import-as-path-filter", imp_as, cur_af.get("import_as_path_filter"), creating)
        _opt_leaf(af_cont, "export-as-path-filter", exp_as, cur_af.get("export_as_path_filter"), creating)

    if "advertise_community" in req or (creating and req.get("advertise_community")):
        if req.get("advertise_community") or not creating:
            _sub(af_cont, NS_BGP, "advertise-community", "true" if req.get("advertise_community") else "false")
    if "advertise_ext_community" in req or (creating and req.get("advertise_ext_community")):
        if req.get("advertise_ext_community") or not creating:
            _sub(af_cont, NS_BGP, "advertise-ext-community", "true" if req.get("advertise_ext_community") else "false")
    if af in DIRECT_FILTER_AFS and ("advertise_large_community" in req or (creating and req.get("advertise_large_community"))):
        if req.get("advertise_large_community") or not creating:
            _sub(af_cont, NS_BGP, "advertise-large-community", "true" if req.get("advertise_large_community") else "false")

    vrf_tag = f" [{vrf}]" if vrf != "_public_" else ""
    verb = "Tambah" if creating else "Ubah"
    return {
        "configs": [config],
        "warnings": warnings,
        "summary": f"{verb} BGP peer {addr} (AS {remote_as}, {af}){vrf_tag}",
    }

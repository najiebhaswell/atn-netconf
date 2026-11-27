"""Baca, validasi, dan susun payload NETCONF untuk huawei-routing-policy (prefix-list, as-path, community, route-policy)."""
import ipaddress
import re

from lxml import etree

NC = "urn:ietf:params:xml:ns:netconf:base:1.0"
NS_RTP = "urn:huawei:yang:huawei-routing-policy"

FILTER_POLICY = (
    f'<routing-policy xmlns="{NS_RTP}">'
    "<ipv4-prefix-filters/>"
    "<ipv6-prefix-filters/>"
    "<as-path-filters/>"
    "<community-filters/>"
    "<policy-definitions/>"
    "</routing-policy>",
)

SAFE_NAME_RE = re.compile(r"^[^?\s]{1,169}$")
FILTER_STR_RE = re.compile(r"^(?:[^?\s0-9][^?\s]{0,50}|\d[^?\s]*[^?\s0-9][^?\s]*)$")
POLICY_NAME_RE = re.compile(r"^[^?\s]{1,200}$")
AS_PATH_VAL_RE = re.compile(r"^(?:[1-9]\d{0,9}|\d{1,5}\.\d{1,5})(?:\s+(?:[1-9]\d{0,9}|\d{1,5}\.\d{1,5}))*$")
STD_COMM_RE = re.compile(r"^(\d{1,5}):(\d{1,5})$")
WELL_KNOWN_COMM = {"internet", "no-advertise", "no-export", "no-export-subconfed"}
ROUTE_TYPES = {
    "external1", "external2", "internal", "isis-level1", "isis-level2",
    "nssa-external1", "nssa-external2", "ibgp", "ebgp",
    "mvpn1", "mvpn3", "evpn-ad", "evpn-es", "evpn-inclusive",
    "evpn-join", "evpn-leave", "evpn-mac", "evpn-prefix", "evpn-smet",
}


class RtPolicyError(ValueError):
    pass


def _t(el, path):
    v = el.findtext(path) if el is not None else None
    return v.strip() if v is not None else None


def _n(el, path):
    try:
        return int(_t(el, path))
    except (TypeError, ValueError):
        return None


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


def _int(v, lo, hi, label):
    if v in (None, ""):
        raise RtPolicyError(f"{label} wajib diisi")
    try:
        n = int(str(v).strip())
    except ValueError:
        raise RtPolicyError(f"{label} harus berupa angka")
    if not lo <= n <= hi:
        raise RtPolicyError(f"{label} harus {lo}–{hi}")
    return n


def _check_community_atom(val):
    s = (str(val or "")).strip()
    if not s:
        raise RtPolicyError("Nilai community tidak boleh kosong")
    if s in WELL_KNOWN_COMM:
        return s
    m = STD_COMM_RE.match(s)
    if m:
        a, b = int(m.group(1)), int(m.group(2))
        if not (0 <= a <= 65535 and 0 <= b <= 65535):
            raise RtPolicyError(f"Format community aa:nn di luar rentang 0–65535: {s}")
        return f"{a}:{b}"
    try:
        num = int(s)
    except ValueError:
        raise RtPolicyError(f"Community tidak valid: {s} (gunakan aa:nn, angka 32-bit, atau well-known)")
    if (1 <= num <= 4294967040) or (4294967044 <= num <= 4294967295):
        return str(num)
    raise RtPolicyError(f"Nilai community angka di luar rentang YANG: {s}")


def _parse_prefixes(rtp, list_tag, item_tag, addr_tag):
    if rtp is None:
        return []
    out = []
    for pf in rtp.findall(f"{list_tag}/{item_tag}"):
        nodes = []
        for nd in pf.findall("nodes/node"):
            nodes.append({
                "sequence": _n(nd, "sequence"),
                "match_mode": _t(nd, "match-mode"),
                "ip": _t(nd, addr_tag),
                "mask_length": _n(nd, "masklength"),
                "match_network": _t(nd, "match-network") == "true",
                "lower": _n(nd, "masklength-lower"),
                "upper": _n(nd, "masklength-upper"),
            })
        nodes.sort(key=lambda x: x["sequence"] or 0)
        out.append({
            "name": _t(pf, "name"),
            "description": _t(pf, "description") or "",
            "permit_count": _n(pf, "permit-count") or 0,
            "deny_count": _n(pf, "deny-count") or 0,
            "nodes": nodes,
        })
    return sorted(out, key=lambda x: x["name"] or "")


def parse_policy(root):
    """Parse prefix-list (v4/v6), as-path filter, community filter, dan route-policy."""
    rtp = root if root.tag == "routing-policy" else root.find(".//routing-policy")
    if rtp is None:
        return {
            "ipv4_prefixes": [],
            "ipv6_prefixes": [],
            "as_path_filters": [],
            "community_filters": [],
            "route_policies": [],
        }

    as_paths = []
    for af in rtp.findall("as-path-filters/as-path-filter"):
        nodes = sorted(
            ({
                "sequence": _n(nd, "sequence"),
                "match_mode": _t(nd, "match-mode"),
                "regular": _t(nd, "regular") or "",
            } for nd in af.findall("nodes/node")),
            key=lambda x: x["sequence"] or 0,
        )
        as_paths.append({"name": _t(af, "name"), "nodes": nodes})
    as_paths.sort(key=lambda x: x["name"] or "")

    comms = []
    for cf in rtp.findall("community-filters/community-filter"):
        ftype = _t(cf, "filter-type") or "basic"
        nodes = []
        if ftype == "basic":
            for nd in cf.findall("basic-nodes/basic-node"):
                nodes.append({
                    "sequence": _n(nd, "sequence"),
                    "match_mode": _t(nd, "match-mode"),
                    "members": [_t(m, "value") for m in nd.findall("community-members/community-member") if _t(m, "value")],
                })
        else:
            for nd in cf.findall("advanced-nodes/advanced-node"):
                nodes.append({
                    "sequence": _n(nd, "sequence"),
                    "match_mode": _t(nd, "match-mode"),
                    "regular": _t(nd, "regular") or "",
                })
        nodes.sort(key=lambda x: x["sequence"] or 0)
        comms.append({"name": _t(cf, "name"), "filter_type": ftype, "nodes": nodes})
    comms.sort(key=lambda x: x["name"] or "")

    policies = []
    for pd in rtp.findall("policy-definitions/policy-definition"):
        p_nodes = []
        for nd in pd.findall("nodes/node"):
            c_el = nd.find("conditions")
            a_el = nd.find("actions")
            conds = {}
            if c_el is not None:
                v4p = _t(c_el, "match-ipv4-prefix/prefix-filter-ref")
                v6p = _t(c_el, "match-ipv6-prefix/prefix-filter-ref")
                v4nh = _t(c_el, "match-nexthop-ipv4-prefix/prefix-filter-ref")
                v6nh = _t(c_el, "match-nexthop-ipv6-prefix/prefix-filter-ref")
                asp = [_t(x, "filter-name") for x in c_el.findall("match-as-path-filters/match-as-path-filter") if _t(x, "filter-name")]
                cmf = []
                for x in c_el.findall("match-community-filters/match-community-filter"):
                    ref = _t(x, "community-filter-ref")
                    if ref:
                        mt = "whole" if x.find("whole-match") is not None else ("sort" if x.find("sort-match") is not None else None)
                        cmf.append({"name": ref, "match": mt})
                rtypes = [_t(x, "route-type") for x in c_el.findall("match-route-types/match-route-type") if _t(x, "route-type")]
                tag = _n(c_el, "match-tag/value")
                if v4p:
                    conds["ipv4_prefix"] = v4p
                if v6p:
                    conds["ipv6_prefix"] = v6p
                if v4nh:
                    conds["ipv4_nexthop_prefix"] = v4nh
                if v6nh:
                    conds["ipv6_nexthop_prefix"] = v6nh
                if asp:
                    conds["as_path_filters"] = asp
                if cmf:
                    conds["community_filters"] = cmf
                if rtypes:
                    conds["route_types"] = rtypes
                if tag is not None:
                    conds["tag"] = tag

            acts = {}
            if a_el is not None:
                lp = a_el.find("apply-local-preference")
                if lp is not None:
                    acts["local_pref"] = {"op": _t(lp, "operation"), "value": _n(lp, "value")}
                cost = a_el.find("apply-cost")
                if cost is not None:
                    acts["cost"] = {"op": _t(cost, "operation"), "value": _n(cost, "value")}
                ap = a_el.find("apply-as-path")
                if ap is not None:
                    acts["as_path"] = {"op": _t(ap, "operation"), "value": _t(ap, "value") or ""}
                ac = a_el.find("apply-community")
                if ac is not None:
                    vals = [_t(c, ".") for c in ac.findall("communities") if _t(c, ".")]
                    if not vals and _t(ac, "value"):
                        vals = (_t(ac, "value") or "").split()
                    acts["community"] = {"op": _t(ac, "operation"), "values": vals}
                cd = _t(a_el, "apply-community-filter-delete/name")
                if cd:
                    acts["community_delete"] = cd
                orig = a_el.find("apply-origin")
                if orig is not None:
                    acts["origin"] = {"type": _t(orig, "origin-type"), "value": _t(orig, "value")}
                pref = _n(a_el, "apply-preference/value")
                if pref is not None:
                    acts["preference"] = pref
                atag = _n(a_el, "apply-tag/value")
                if atag is not None:
                    acts["tag"] = atag
                nh4 = a_el.find("apply-ipv4-nexthop")
                if nh4 is not None:
                    acts["ipv4_nexthop"] = "peer-address" if nh4.find("peer-address") is not None else _t(nh4, "nexthop")
                nh6 = a_el.find("apply-ipv6-nexthop")
                if nh6 is not None:
                    acts["ipv6_nexthop"] = "peer-address" if nh6.find("peer-address") is not None else _t(nh6, "ipv6-nexthop")

            p_nodes.append({
                "sequence": _n(nd, "sequence"),
                "match_mode": _t(nd, "match-mode"),
                "description": _t(nd, "description") or "",
                "match_count": _n(nd, "match-count") or 0,
                "conditions": conds,
                "actions": acts,
            })
        p_nodes.sort(key=lambda x: x["sequence"] or 0)
        policies.append({"name": _t(pd, "name"), "nodes": p_nodes})
    policies.sort(key=lambda x: x["name"] or "")

    return {
        "ipv4_prefixes": _parse_prefixes(rtp, "ipv4-prefix-filters", "ipv4-prefix-filter", "ip-address"),
        "ipv6_prefixes": _parse_prefixes(rtp, "ipv6-prefix-filters", "ipv6-prefix-filter", "ipv6-address"),
        "as_path_filters": as_paths,
        "community_filters": comms,
        "route_policies": policies,
    }


def _policy_container():
    config = etree.Element(_q(NC, "config"), nsmap={"nc": NC})
    rtp = _sub(config, NS_RTP, "routing-policy")
    return config, rtp


def _check_seq_nodes(raw_nodes, max_seq=4294967295, min_seq=1, label="Node"):
    if not raw_nodes:
        raise RtPolicyError(f"{label} minimal berisi 1 aturan")
    seen = set()
    out = []
    for nd in raw_nodes:
        seq = _int(nd.get("sequence"), min_seq, max_seq, "Sequence")
        if seq in seen:
            raise RtPolicyError(f"Sequence {seq} duplikat")
        seen.add(seq)
        mode = (nd.get("match_mode") or "permit").strip()
        if mode not in ("permit", "deny"):
            raise RtPolicyError("Mode node harus permit atau deny")
        out.append((seq, mode, nd))
    out.sort(key=lambda x: x[0])
    return out


def _delete_refs(kind, name, data, bgp_data):
    refs = []
    policies = data.get("route_policies") or []
    peers = (bgp_data or {}).get("peers") or []
    if kind == "ipv4_prefix":
        for p in policies:
            for nd in p["nodes"]:
                c = nd["conditions"]
                if name in (c.get("ipv4_prefix"), c.get("ipv4_nexthop_prefix")):
                    refs.append(f"route-policy {p['name']} node {nd['sequence']}")
        for peer in peers:
            for af in peer.get("af_details") or []:
                if name in (af.get("import_ip_prefix"), af.get("export_ip_prefix")):
                    refs.append(f"BGP peer {peer['address']} ({af['type']})")
    elif kind == "ipv6_prefix":
        for p in policies:
            for nd in p["nodes"]:
                c = nd["conditions"]
                if name in (c.get("ipv6_prefix"), c.get("ipv6_nexthop_prefix")):
                    refs.append(f"route-policy {p['name']} node {nd['sequence']}")
        for peer in peers:
            for af in peer.get("af_details") or []:
                if name in (af.get("import_ip_prefix"), af.get("export_ip_prefix")):
                    refs.append(f"BGP peer {peer['address']} ({af['type']})")
    elif kind == "as_path":
        for p in policies:
            for nd in p["nodes"]:
                if name in (nd["conditions"].get("as_path_filters") or []):
                    refs.append(f"route-policy {p['name']} node {nd['sequence']}")
        for peer in peers:
            for af in peer.get("af_details") or []:
                if name in (af.get("import_as_path_filter"), af.get("export_as_path_filter")):
                    refs.append(f"BGP peer {peer['address']} ({af['type']})")
    elif kind == "community":
        for p in policies:
            for nd in p["nodes"]:
                cnames = [x["name"] for x in nd["conditions"].get("community_filters") or []]
                if name in cnames or nd["actions"].get("community_delete") == name:
                    refs.append(f"route-policy {p['name']} node {nd['sequence']}")
    elif kind == "route_policy":
        for peer in peers:
            for af in peer.get("af_details") or []:
                if name in (af.get("import_policy"), af.get("export_policy")):
                    refs.append(f"BGP peer {peer['address']} ({af['type']})")
    return sorted(set(refs))


def _check_filter_name(raw_name, int_lo, int_hi, label):
    name = (raw_name or "").strip()
    if not name:
        raise RtPolicyError(f"Nama {label} wajib diisi")
    if name.isdigit():
        _int(name, int_lo, int_hi, f"ID numerik {label}")
        return name
    if not FILTER_STR_RE.match(name):
        raise RtPolicyError(f"Nama {label} maksimal 51 karakter, tanpa spasi/'?', dan tidak boleh semua angka di luar {int_lo}–{int_hi}")
    return name


def _plan_prefix(kind, action, name, req, cur_data, op):
    family = 6 if kind == "ipv6_prefix" else 4
    list_tag = "ipv6-prefix-filters" if family == 6 else "ipv4-prefix-filters"
    item_tag = "ipv6-prefix-filter" if family == 6 else "ipv4-prefix-filter"
    addr_tag = "ipv6-address" if family == 6 else "ip-address"
    label = f"IPv{family} prefix-list"

    if not name or not SAFE_NAME_RE.match(name):
        raise RtPolicyError(f"Nama {label} maksimal 169 karakter dan tanpa spasi/'?'")

    config, rtp = _policy_container()
    if action == "delete":
        item = _sub(_sub(rtp, NS_RTP, list_tag), NS_RTP, item_tag, op="delete")
        _sub(item, NS_RTP, "name", name)
        return {"configs": [config], "warnings": [], "summary": f"Hapus {label} {name}"}

    desc = (req.get("description") or "").strip()
    if len(desc) > 80 or "?" in desc:
        raise RtPolicyError("Deskripsi prefix-list maksimal 80 karakter tanpa '?'")

    max_len = 128 if family == 6 else 32
    zero_ip = "::" if family == 6 else "0.0.0.0"
    item = _sub(_sub(rtp, NS_RTP, list_tag), NS_RTP, item_tag, op=op)
    _sub(item, NS_RTP, "name", name)
    if desc:
        _sub(item, NS_RTP, "description", desc)
    nodes_el = _sub(item, NS_RTP, "nodes")

    for seq, mode, nd in _check_seq_nodes(req.get("nodes") or [], label=label):
        raw_ip = (nd.get("ip") or "").strip()
        raw_plen = nd.get("mask_length")
        if "/" in raw_ip and raw_plen in (None, ""):
            cidr = raw_ip
        else:
            if not raw_ip or raw_plen in (None, ""):
                raise RtPolicyError(f"Node {seq}: IP dan prefix length wajib diisi")
            cidr = f"{raw_ip}/{raw_plen}"
        try:
            net = ipaddress.ip_network(cidr, strict=True)
        except ValueError as e:
            raise RtPolicyError(f"Node {seq}: prefix tidak valid ({e})")
        if net.version != family:
            raise RtPolicyError(f"Node {seq}: harus prefix IPv{family}")
        plen = net.prefixlen

        lo = nd.get("lower")
        hi = nd.get("upper")
        lo = _int(lo, 0, max_len, f"Node {seq} ge") if lo not in (None, "") else None
        hi = _int(hi, 1, max_len, f"Node {seq} le") if hi not in (None, "") else None
        if lo is not None or hi is not None:
            if lo is None:
                lo = plen
            if hi is None:
                hi = max_len
            if not (plen <= lo <= hi <= max_len):
                raise RtPolicyError(f"Node {seq}: harus {plen} <= ge ({lo}) <= le ({hi}) <= {max_len}")

        match_net = bool(nd.get("match_network"))
        if match_net and str(net.network_address) != zero_ip:
            raise RtPolicyError(f"Node {seq}: match-network hanya untuk alamat {zero_ip}")

        n_el = _sub(nodes_el, NS_RTP, "node")
        _sub(n_el, NS_RTP, "sequence", seq)
        _sub(n_el, NS_RTP, "match-mode", mode)
        _sub(n_el, NS_RTP, addr_tag, str(net.network_address))
        _sub(n_el, NS_RTP, "masklength", plen)
        if match_net:
            _sub(n_el, NS_RTP, "match-network", "true")
        if lo is not None:
            _sub(n_el, NS_RTP, "masklength-lower", lo)
            _sub(n_el, NS_RTP, "masklength-upper", hi)

    verb = "Ubah" if op == "replace" else "Buat"
    return {"configs": [config], "warnings": [], "summary": f"{verb} {label} {name}"}


def _plan_as_path(action, name, req, op):
    name = _check_filter_name(name, 1, 256, "as-path-filter")
    config, rtp = _policy_container()
    if action == "delete":
        item = _sub(_sub(rtp, NS_RTP, "as-path-filters"), NS_RTP, "as-path-filter", op="delete")
        _sub(item, NS_RTP, "name", name)
        return {"configs": [config], "warnings": [], "summary": f"Hapus as-path-filter {name}"}

    item = _sub(_sub(rtp, NS_RTP, "as-path-filters"), NS_RTP, "as-path-filter", op=op)
    _sub(item, NS_RTP, "name", name)
    nodes_el = _sub(item, NS_RTP, "nodes")
    for seq, mode, nd in _check_seq_nodes(req.get("nodes") or [], label="AS-Path filter"):
        reg = (nd.get("regular") or "").strip()
        if not reg or len(reg) > 1024:
            raise RtPolicyError(f"Node {seq}: regex AS-Path wajib diisi (maks 1024 karakter)")
        n_el = _sub(nodes_el, NS_RTP, "node")
        _sub(n_el, NS_RTP, "sequence", seq)
        _sub(n_el, NS_RTP, "match-mode", mode)
        _sub(n_el, NS_RTP, "regular", reg)

    verb = "Ubah" if op == "replace" else "Buat"
    return {"configs": [config], "warnings": [], "summary": f"{verb} as-path-filter {name}"}


def _plan_community(action, name, req, cur_item, op):
    ftype = (req.get("filter_type") or (cur_item or {}).get("filter_type") or "basic").strip()
    if ftype not in ("basic", "advanced"):
        raise RtPolicyError("Tipe community-filter harus basic atau advanced")
    if (name or "").strip().isdigit():
        lo, hi = (1, 99) if ftype == "basic" else (100, 199)
        name = _check_filter_name(name, lo, hi, f"community-filter ({ftype})")
    else:
        name = _check_filter_name(name, 1, 199, "community-filter")

    config, rtp = _policy_container()
    if action == "delete":
        item = _sub(_sub(rtp, NS_RTP, "community-filters"), NS_RTP, "community-filter", op="delete")
        _sub(item, NS_RTP, "name", name)
        return {"configs": [config], "warnings": [], "summary": f"Hapus community-filter {name}"}

    item = _sub(_sub(rtp, NS_RTP, "community-filters"), NS_RTP, "community-filter", op=op)
    _sub(item, NS_RTP, "name", name)
    _sub(item, NS_RTP, "filter-type", ftype)
    if ftype == "basic":
        bnodes = _sub(item, NS_RTP, "basic-nodes")
        for seq, mode, nd in _check_seq_nodes(req.get("nodes") or [], label="Community filter"):
            raw = nd.get("members") or []
            if isinstance(raw, str):
                raw = raw.replace(",", " ").split()
            members = [_check_community_atom(x) for x in raw if str(x).strip()]
            if not members or len(members) > 20:
                raise RtPolicyError(f"Node {seq}: isi 1–20 nilai community")
            n_el = _sub(bnodes, NS_RTP, "basic-node")
            _sub(n_el, NS_RTP, "sequence", seq)
            _sub(n_el, NS_RTP, "match-mode", mode)
            mems_el = _sub(n_el, NS_RTP, "community-members")
            for m in dict.fromkeys(members):
                _sub(_sub(mems_el, NS_RTP, "community-member"), NS_RTP, "value", m)
    else:
        anodes = _sub(item, NS_RTP, "advanced-nodes")
        for seq, mode, nd in _check_seq_nodes(req.get("nodes") or [], label="Community filter"):
            reg = (nd.get("regular") or "").strip()
            if not reg or len(reg) > 1024:
                raise RtPolicyError(f"Node {seq}: regex community wajib diisi (maks 1024 karakter)")
            n_el = _sub(anodes, NS_RTP, "advanced-node")
            _sub(n_el, NS_RTP, "sequence", seq)
            _sub(n_el, NS_RTP, "match-mode", mode)
            _sub(n_el, NS_RTP, "regular", reg)

    verb = "Ubah" if op == "replace" else "Buat"
    return {"configs": [config], "warnings": [], "summary": f"{verb} community-filter {name} ({ftype})"}


def _plan_route_policy(action, name, req, cur_data, op):
    name = (name or "").strip()
    if not name or not POLICY_NAME_RE.match(name):
        raise RtPolicyError("Nama route-policy maksimal 200 karakter dan tanpa spasi/'?'")

    config, rtp = _policy_container()
    if action == "delete":
        item = _sub(_sub(rtp, NS_RTP, "policy-definitions"), NS_RTP, "policy-definition", op="delete")
        _sub(item, NS_RTP, "name", name)
        return {"configs": [config], "warnings": [], "summary": f"Hapus route-policy {name}"}

    v4_names = {x["name"] for x in cur_data.get("ipv4_prefixes") or []}
    v6_names = {x["name"] for x in cur_data.get("ipv6_prefixes") or []}
    as_names = {x["name"] for x in cur_data.get("as_path_filters") or []}
    cm_map = {x["name"]: x for x in cur_data.get("community_filters") or []}

    item = _sub(_sub(rtp, NS_RTP, "policy-definitions"), NS_RTP, "policy-definition", op=op)
    _sub(item, NS_RTP, "name", name)
    nodes_el = _sub(item, NS_RTP, "nodes")

    for seq, mode, nd in _check_seq_nodes(req.get("nodes") or [], max_seq=65535, min_seq=0, label="Route-policy"):
        desc = (nd.get("description") or "").strip()
        if len(desc) > 80 or "?" in desc:
            raise RtPolicyError(f"Node {seq}: deskripsi maksimal 80 karakter tanpa '?'")
        n_el = _sub(nodes_el, NS_RTP, "node")
        _sub(n_el, NS_RTP, "sequence", seq)
        _sub(n_el, NS_RTP, "match-mode", mode)
        if desc:
            _sub(n_el, NS_RTP, "description", desc)

        c = nd.get("conditions") or {}
        if any(c.get(k) not in (None, "", []) for k in (
            "ipv4_prefix", "ipv6_prefix", "ipv4_nexthop_prefix", "ipv6_nexthop_prefix",
            "as_path_filters", "community_filters", "route_types", "tag",
        )):
            ce = _sub(n_el, NS_RTP, "conditions")
            if c.get("tag") not in (None, ""):
                _sub(_sub(ce, NS_RTP, "match-tag"), NS_RTP, "value", _int(c["tag"], 0, 4294967295, f"Node {seq} match tag"))
            cm_list = c.get("community_filters") or []
            if cm_list:
                cm_el = _sub(ce, NS_RTP, "match-community-filters")
                for ref in cm_list:
                    cname = (ref["name"] if isinstance(ref, dict) else str(ref)).strip()
                    mt = ref.get("match") if isinstance(ref, dict) else None
                    if not cname:
                        continue
                    if cname not in cm_map:
                        raise RtPolicyError(f"Node {seq}: community-filter {cname!r} belum ada di perangkat")
                    mcf = _sub(cm_el, NS_RTP, "match-community-filter")
                    _sub(mcf, NS_RTP, "community-filter-ref", cname)
                    if mt == "whole":
                        _sub(mcf, NS_RTP, "whole-match")
                    elif mt == "sort":
                        _sub(mcf, NS_RTP, "sort-match")
            as_list = c.get("as_path_filters") or []
            if isinstance(as_list, str):
                as_list = [x.strip() for x in as_list.replace(",", " ").split() if x.strip()]
            if as_list:
                ap_el = _sub(ce, NS_RTP, "match-as-path-filters")
                for aname in dict.fromkeys(as_list):
                    if aname not in as_names:
                        raise RtPolicyError(f"Node {seq}: as-path-filter {aname!r} belum ada di perangkat")
                    _sub(_sub(ap_el, NS_RTP, "match-as-path-filter"), NS_RTP, "filter-name", aname)
            rtypes = c.get("route_types") or []
            if rtypes:
                rt_el = _sub(ce, NS_RTP, "match-route-types")
                for rt in dict.fromkeys(rtypes):
                    if rt not in ROUTE_TYPES:
                        raise RtPolicyError(f"Node {seq}: route-type tidak valid: {rt}")
                    _sub(_sub(rt_el, NS_RTP, "match-route-type"), NS_RTP, "route-type", rt)
            for key, tag, pool, lbl in (
                ("ipv4_prefix", "match-ipv4-prefix", v4_names, "IPv4 prefix-list"),
                ("ipv6_prefix", "match-ipv6-prefix", v6_names, "IPv6 prefix-list"),
                ("ipv4_nexthop_prefix", "match-nexthop-ipv4-prefix", v4_names, "IPv4 next-hop prefix-list"),
                ("ipv6_nexthop_prefix", "match-nexthop-ipv6-prefix", v6_names, "IPv6 next-hop prefix-list"),
            ):
                pname = (c.get(key) or "").strip()
                if pname:
                    if pname not in pool:
                        raise RtPolicyError(f"Node {seq}: {lbl} {pname!r} belum ada di perangkat")
                    _sub(_sub(ce, NS_RTP, tag), NS_RTP, "prefix-filter-ref", pname)

        a = nd.get("actions") or {}
        if any(a.get(k) not in (None, "", {}) for k in (
            "local_pref", "cost", "as_path", "community", "community_delete",
            "origin", "preference", "tag", "ipv4_nexthop", "ipv6_nexthop",
        )):
            ae = _sub(n_el, NS_RTP, "actions")
            lp = a.get("local_pref")
            if lp and (lp.get("value") not in (None, "")):
                lop = lp.get("op") or "replace"
                if lop not in ("replace", "add", "sub"):
                    raise RtPolicyError(f"Node {seq}: operasi local-preference tidak valid")
                le = _sub(ae, NS_RTP, "apply-local-preference")
                _sub(le, NS_RTP, "operation", lop)
                _sub(le, NS_RTP, "value", _int(lp["value"], 0, 4294967295, f"Node {seq} local-preference"))

            cost = a.get("cost")
            if cost and cost.get("op"):
                cop = cost["op"]
                if cop not in ("replace", "add", "sub", "none", "inherit"):
                    raise RtPolicyError(f"Node {seq}: operasi cost/MED tidak valid")
                co_el = _sub(ae, NS_RTP, "apply-cost")
                _sub(co_el, NS_RTP, "operation", cop)
                if cop not in ("none", "inherit"):
                    _sub(co_el, NS_RTP, "value", _int(cost.get("value"), 0, 4294967295, f"Node {seq} cost/MED"))

            comm = a.get("community")
            if comm and comm.get("op"):
                cmop = comm["op"]
                if cmop not in ("add", "replace", "delete"):
                    raise RtPolicyError(f"Node {seq}: operasi community harus add, replace, atau delete")
                ac_el = _sub(ae, NS_RTP, "apply-community")
                _sub(ac_el, NS_RTP, "operation", cmop)
                if cmop != "delete":
                    raw = comm.get("values") or []
                    if isinstance(raw, str):
                        raw = raw.replace(",", " ").split()
                    vals = [_check_community_atom(x) for x in raw if str(x).strip()]
                    if not vals or len(vals) > 32:
                        raise RtPolicyError(f"Node {seq}: isi 1–32 nilai community untuk apply-community")
                    for v in vals:
                        _sub(ac_el, NS_RTP, "communities", v)

            if a.get("tag") not in (None, ""):
                _sub(_sub(ae, NS_RTP, "apply-tag"), NS_RTP, "value", _int(a["tag"], 0, 4294967295, f"Node {seq} apply tag"))

            nh4 = (a.get("ipv4_nexthop") or "").strip()
            if nh4:
                n4 = _sub(ae, NS_RTP, "apply-ipv4-nexthop")
                if nh4 == "peer-address":
                    _sub(n4, NS_RTP, "peer-address")
                else:
                    try:
                        ipaddress.IPv4Address(nh4)
                    except ValueError:
                        raise RtPolicyError(f"Node {seq}: IPv4 next-hop tidak valid: {nh4}")
                    _sub(n4, NS_RTP, "nexthop", nh4)

            nh6 = (a.get("ipv6_nexthop") or "").strip()
            if nh6:
                n6 = _sub(ae, NS_RTP, "apply-ipv6-nexthop")
                if nh6 == "peer-address":
                    _sub(n6, NS_RTP, "peer-address")
                else:
                    try:
                        ipaddress.IPv6Address(nh6)
                    except ValueError:
                        raise RtPolicyError(f"Node {seq}: IPv6 next-hop tidak valid: {nh6}")
                    _sub(n6, NS_RTP, "ipv6-nexthop", nh6)

            orig = a.get("origin")
            if orig and orig.get("type"):
                ot = orig["type"]
                if ot not in ("igp", "egp", "incomplete"):
                    raise RtPolicyError(f"Node {seq}: origin harus igp, egp, atau incomplete")
                oe = _sub(ae, NS_RTP, "apply-origin")
                _sub(oe, NS_RTP, "origin-type", ot)
                if ot == "egp":
                    asv = (orig.get("value") or "").strip()
                    if not AS_PATH_VAL_RE.match(asv) or " " in asv:
                        raise RtPolicyError(f"Node {seq}: origin egp butuh 1 nomor AS")
                    _sub(oe, NS_RTP, "value", asv)

            if a.get("preference") not in (None, ""):
                _sub(_sub(ae, NS_RTP, "apply-preference"), NS_RTP, "value", _int(a["preference"], 1, 255, f"Node {seq} preference"))

            cdel = (a.get("community_delete") or "").strip()
            if cdel:
                if cdel not in cm_map:
                    raise RtPolicyError(f"Node {seq}: community-filter {cdel!r} untuk delete belum ada")
                _sub(_sub(ae, NS_RTP, "apply-community-filter-delete"), NS_RTP, "name", cdel)

            ap = a.get("as_path")
            if ap and ap.get("op"):
                apop = ap["op"]
                if apop not in ("additive", "replace", "delete", "delete-special"):
                    raise RtPolicyError(f"Node {seq}: operasi as-path tidak valid")
                ape = _sub(ae, NS_RTP, "apply-as-path")
                _sub(ape, NS_RTP, "operation", apop)
                if apop != "delete":
                    asv = " ".join((ap.get("value") or "").split())
                    if not asv or not AS_PATH_VAL_RE.match(asv):
                        raise RtPolicyError(f"Node {seq}: AS number untuk apply as-path tidak valid")
                    _sub(ape, NS_RTP, "value", asv)

    verb = "Ubah" if op == "replace" else "Buat"
    return {"configs": [config], "warnings": [], "summary": f"{verb} route-policy {name}"}


def plan(req, current_data, bgp_data=None):
    """Susun payload NETCONF untuk prefix-list (v4/v6), as-path filter, community filter, atau route-policy."""
    kind = (req.get("kind") or "").strip()
    action = (req.get("action") or "save").strip()
    if action not in ("save", "create", "edit", "delete"):
        raise RtPolicyError("Aksi harus save atau delete")
    name = (req.get("name") or "").strip()

    pools = {
        "ipv4_prefix": current_data.get("ipv4_prefixes") or [],
        "ipv6_prefix": current_data.get("ipv6_prefixes") or [],
        "as_path": current_data.get("as_path_filters") or [],
        "community": current_data.get("community_filters") or [],
        "route_policy": current_data.get("route_policies") or [],
    }
    if kind not in pools:
        raise RtPolicyError("Jenis harus ipv4_prefix, ipv6_prefix, as_path, community, atau route_policy")

    cur_item = next((x for x in pools[kind] if x["name"] == name), None)
    if action == "delete":
        if not cur_item:
            raise RtPolicyError(f"{kind} {name!r} tidak ditemukan; muat ulang data")
        refs = _delete_refs(kind, name, current_data, bgp_data)
        if refs:
            raise RtPolicyError(f"{name!r} masih dipakai oleh: {', '.join(refs)}. Lepas dulu sebelum menghapus.")
        op = "delete"
    else:
        if action == "create" and cur_item is not None:
            raise RtPolicyError(f"{name!r} sudah ada; pilih mode Ubah untuk memperbarui")
        if action == "edit" and cur_item is None:
            raise RtPolicyError(f"{name!r} tidak ditemukan; muat ulang data")
        op = "replace" if cur_item is not None else "create"

    if kind in ("ipv4_prefix", "ipv6_prefix"):
        return _plan_prefix(kind, action, name, req, current_data, op)
    if kind == "as_path":
        return _plan_as_path(action, name, req, op)
    if kind == "community":
        return _plan_community(action, name, req, cur_item, op)
    return _plan_route_policy(action, name, req, current_data, op)

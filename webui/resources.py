"""Pembaca resource router ATN via NETCONF: CPU, memori, suhu, fan, PSU, tegangan, storage, & tabel forwarding."""

NS_DBG = "urn:huawei:yang:huawei-debug"
NS_DRV = "urn:huawei:yang:huawei-driver"
NS_DEVM = "urn:huawei:yang:huawei-devm"
NS_RES = "urn:huawei:yang:huawei-system-resources-usage"

FILTER_HW = (
    f'<debug xmlns="{NS_DBG}"><cpu-infos/><memory-infos/><board-resouce-states/></debug>',
    f'<driver xmlns="{NS_DRV}"><temperatures/><voltageinfos/></driver>',
    f'<devm xmlns="{NS_DEVM}"><chassiss/><mpu-boards/><cf-cards/>'
    f'<driver xmlns="{NS_DRV}"><fans/><power-supplys/></driver></devm>',
    f'<system-resources-usage xmlns="{NS_RES}"/>',
)


def _t(el, path, default=None):
    if el is None:
        return default
    v = el.findtext(path)
    return v.strip() if v is not None else default


def _n(el, path):
    v = _t(el, path)
    try:
        return int(v) if v is not None else None
    except ValueError:
        return None


def _f(el, path):
    v = _t(el, path)
    try:
        return float(v) if v is not None else None
    except ValueError:
        return None


def _pct(used, total):
    if used is None or not total:
        return None
    return round(100.0 * used / total, 1)


def parse_resources(root):
    """Parse output subtree huawei-debug, huawei-driver, huawei-devm, dan system-resources-usage."""
    by_pos = {}

    def board(pos):
        p = pos or "0"
        if p not in by_pos:
            by_pos[p] = {"position": p}
        return by_pos[p]

    for m in root.findall(".//mpu-boards/mpu-board"):
        b = board(_t(m, "position"))
        b.update({
            "board_type": _t(m, "board-type"),
            "role": _t(m, "ls-role"),
            "registered": _t(m, "is-register") == "true",
            "up_time": _n(m, "up-time"),
            "last_reset_time": _t(m, "last-reset-time"),
            "last_reset_reason": _t(m, "last-reset-reason"),
            "sdram_mb": _n(m, "sdram-size"),
            "nvram_mb": _n(m, "nvram-size"),
            "flash_mb": _n(m, "flash-size"),
            "cfcard_mb": _n(m, "cfcard-size"),
        })

    for c in root.findall(".//cpu-infos/cpu-info"):
        b = board(_t(c, "position"))
        b.update({
            "cpu_usage": _n(c, "system-cpu-usage"),
            "cpu_overload_threshold": _n(c, "overload-threshold"),
            "cpu_unoverload_threshold": _n(c, "unoverload-threshold"),
            "cpu_state": _t(c, "current-overload-state"),
        })

    for m in root.findall(".//memory-infos/memory-info"):
        b = board(_t(m, "position"))
        os_u, do_u = _n(m, "os-memory-usage"), _n(m, "do-memory-usage")
        os_tot, os_use, os_free = _n(m, "os-memory-total"), _n(m, "os-memory-use"), _n(m, "os-memory-free")
        do_tot, do_use, do_free = _n(m, "do-memory-total"), _n(m, "do-memory-use"), _n(m, "do-memory-free")
        b.update({
            "mem_usage": os_u if os_u is not None else do_u,
            "mem_total_kb": os_tot if os_tot is not None else do_tot,
            "mem_used_kb": os_use if os_use is not None else do_use,
            "mem_free_kb": os_free if os_free is not None else do_free,
            "os_mem_usage": os_u,
            "do_mem_usage": do_u,
            "do_mem_total_kb": do_tot,
            "do_mem_used_kb": do_use,
            "simple_mem_usage": _n(m, "simple-memory-usage"),
            "mem_overload_threshold": _n(m, "overload-threshold"),
            "mem_state": _t(m, "current-overload-state"),
        })

    for br in root.findall(".//board-resouce-states/board-resouce-state"):
        b = board(_t(br, "position"))
        b.setdefault("board_name", _t(br, "board-name"))
        if b.get("cpu_usage") is None:
            b["cpu_usage"] = _n(br, "cpu-usage")
        if b.get("mem_usage") is None:
            b["mem_usage"] = _n(br, "memory-usage")
        if b.get("mem_total_kb") is None:
            b["mem_total_kb"] = _n(br, "memory-total-size")
        if b.get("mem_used_kb") is None:
            b["mem_used_kb"] = _n(br, "memory-used-size")

    boards = sorted(by_pos.values(), key=lambda x: x["position"])

    chassis = [{
        "position": _t(ch, "position"),
        "type": _t(ch, "type"),
        "service_type": _t(ch, "service-type"),
        "slot_num": _n(ch, "slot-num"),
        "board_num": _n(ch, "board-num"),
        "fan_num": _n(ch, "fan-num"),
        "power_num": _n(ch, "power-num"),
        "up_time": _n(ch, "up-time"),
    } for ch in root.findall(".//chassiss/chassis")]

    storages = []
    for cf in root.findall(".//cf-cards/cf-card"):
        sz, used, free = _n(cf, "memory-size"), _n(cf, "memory-used"), _n(cf, "memory-free")
        storages.append({
            "position": _t(cf, "position"),
            "serial": _t(cf, "serial-number"),
            "card_type": _t(cf, "card-type"),
            "size_kb": sz,
            "used_kb": used,
            "free_kb": free,
            "usage_pct": _pct(used, sz),
        })

    temperatures = sorted(
        ({
            "position": _t(t, "position"),
            "pcb_name": _t(t, "pcb-name"),
            "i2c": _n(t, "i2c"),
            "address": _t(t, "address"),
            "channel": _n(t, "channel"),
            "state": _t(t, "state"),
            "current": _n(t, "current-temperature"),
            "minor": _n(t, "minor-alarm-threshold"),
            "major": _n(t, "major-alarm-threshold"),
            "fatal": _n(t, "fatal-alarm-threshold"),
        } for t in root.findall(".//temperatures/temperature")),
        key=lambda x: (x["position"] or "", x["pcb_name"] or "", x["channel"] or 0),
    )

    voltages = sorted(
        ({
            "position": _t(v, "position"),
            "pcb_name": _t(v, "pcb-name"),
            "channel": _n(v, "channel"),
            "state": _t(v, "state"),
            "current": _f(v, "current-voltage"),
            "required": _f(v, "required-voltage"),
            "major_low": _f(v, "major-low-threshold"),
            "major_high": _f(v, "major-high-threshold"),
            "low": _f(v, "low-threshold"),
            "high": _f(v, "high-threshold"),
        } for v in root.findall(".//voltageinfos/voltageinfo")),
        key=lambda x: (x["position"] or "", x["pcb_name"] or "", x["channel"] or 0),
    )

    fans = sorted(
        ({
            "position": _t(fn, "position"),
            "board_type": _t(fn, "board-type"),
            "work_mode": _t(fn, "work-mode"),
            "speed": _n(fn, "speed"),
            "cable_state": _t(fn, "monitor-cable-state"),
        } for fn in root.findall(".//fans/fan")),
        key=lambda x: x["position"] or "",
    )

    power_supplies = []
    for ps in root.findall(".//power-supplys/power-supply"):
        envs = [{
            "index": _n(e, "pem-index"),
            "voltage": _t(e, "voltage-value"),
            "power": _t(e, "power-value"),
        } for e in ps.findall("power-environments/power-environment")]
        power_supplies.append({
            "position": _t(ps, "position"),
            "board_type": _t(ps, "board-type"),
            "work_mode": _t(ps, "work-mode"),
            "cable_state": _t(ps, "monitor-cable-state"),
            "environments": envs,
        })
    power_supplies.sort(key=lambda x: x["position"] or "")

    table_resources = []
    for r in root.findall(".//system-resources-usage/resources/resource"):
        tot, alloc, free = _n(r, "total"), _n(r, "allocated"), _n(r, "free")
        table_resources.append({
            "slot": _t(r, "slot"),
            "name": _t(r, "resource-name"),
            "total": tot,
            "allocated": alloc,
            "free": free,
            "usage_pct": _pct(alloc, tot),
        })
    table_resources.sort(key=lambda x: (-(x["usage_pct"] or 0), x["slot"] or "", x["name"] or ""))

    cpus = [b["cpu_usage"] for b in boards if b.get("cpu_usage") is not None]
    mems = [b["mem_usage"] for b in boards if b.get("mem_usage") is not None]
    temps = [t["current"] for t in temperatures if t.get("current") is not None]
    st_pcts = [s["usage_pct"] for s in storages if s.get("usage_pct") is not None]
    abnormal = sum(1 for x in temperatures + voltages if x.get("state") and x["state"].lower() not in ("normal", "ok"))
    abnormal += sum(
        1 for x in fans + power_supplies
        if x.get("cable_state") and x["cable_state"].lower() not in ("normal", "plug", "ok")
    )

    return {
        "summary": {
            "cpu_max": max(cpus) if cpus else None,
            "mem_max": max(mems) if mems else None,
            "temp_max": max(temps) if temps else None,
            "storage_max": max(st_pcts) if st_pcts else None,
            "abnormal_sensors": abnormal,
        },
        "chassis": chassis,
        "boards": boards,
        "storages": storages,
        "temperatures": temperatures,
        "voltages": voltages,
        "fans": fans,
        "power_supplies": power_supplies,
        "table_resources": table_resources,
    }

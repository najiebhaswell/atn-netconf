import React, { useMemo, useState } from "react";
import { KpiCard } from "../components/KpiCard";
import { Select } from "../components/Select";
import { useConsole } from "../context/ConsoleContext";
import type { ArpEntry } from "../types";
import { ipSortKey } from "../utils/format";

const TYPE_LABELS: Record<string, string> = {
  "dynamic-arp": "dynamic ARP",
  "interface-arp": "interface",
  "static-arp": "static ARP",
  "dynamic-nd": "dynamic ND",
  "static-nd": "static ND",
  "remote-nd": "remote ND",
};

export const ArpTab: React.FC = () => {
  const { arp, loadingArp, loadArp, pingFrom, t, lang } = useConsole();
  const [filter, setFilter] = useState("");
  const [fam, setFam] = useState("");
  const [vrf, setVrf] = useState("");
  const [typ, setTyp] = useState("");
  const [incompleteOnly, setIncompleteOnly] = useState(false);
  const [sortKey, setSortKey] = useState<string>("ip");
  const [sortDir, setSortDir] = useState(1);

  const vrfOpts = useMemo(() => [...new Set(arp.map((e) => e.vrf))].sort(), [arp]);
  const v6Count = useMemo(() => arp.filter((e) => e.family === 6 || (e.ip || "").includes(":")).length, [arp]);
  const v4Count = arp.length - v6Count;
  const dynCount = useMemo(
    () => arp.filter((e) => e.type === "dynamic-arp" || e.type === "dynamic-nd").length,
    [arp],
  );
  const statCount = useMemo(
    () => arp.filter((e) => e.type === "static-arp" || e.type === "static-nd").length,
    [arp],
  );
  const incCount = useMemo(() => arp.filter((e) => !e.mac).length, [arp]);

  const rows = useMemo(() => {
    const q = filter.trim().toLowerCase();
    const list = arp.filter((e) => {
      const f = String(e.family || ((e.ip || "").includes(":") ? 6 : 4));
      if (fam && f !== fam) return false;
      if (vrf && e.vrf !== vrf) return false;
      if (typ && e.type !== typ) return false;
      if (incompleteOnly && e.mac) return false;
      if (!q) return true;
      return [e.ip, e.mac, e.interface, e.vrf, e.state].join(" ").toLowerCase().includes(q);
    });
    const val = (e: ArpEntry) =>
      sortKey === "ip"
        ? ipSortKey(e.ip)
        : ((e as unknown as Record<string, string | number | null | undefined>)[sortKey] ?? "");
    return [...list].sort((a, b) => {
      const x = val(a);
      const y = val(b);
      if (typeof x === "bigint" && typeof y === "bigint") {
        return (x < y ? -1 : x > y ? 1 : 0) * sortDir;
      }
      if (typeof x === "number" && typeof y === "number") {
        return (x - y) * sortDir;
      }
      return String(x).localeCompare(String(y), undefined, { numeric: true }) * sortDir;
    });
  }, [arp, fam, filter, incompleteOnly, sortDir, sortKey, typ, vrf]);

  const toggleSort = (k: string) => {
    if (sortKey === k) setSortDir((d) => -d);
    else {
      setSortKey(k);
      setSortDir(1);
    }
  };

  const thProps = (k: string, num = false) => ({
    className: `${num ? "num " : ""}sortable${sortKey === k ? (sortDir < 0 ? " sorted desc" : " sorted") : ""}`,
    onClick: () => toggleSort(k),
  });

  return (
    <section className="view">
      <div className="cards">
        <KpiCard label={t.arp.kpiTotal} value={arp.length} sub={`${v4Count} IPv4 · ${v6Count} IPv6`} tone="acc" />
        <KpiCard label={t.arp.kpiDynamic} value={dynCount} sub={t.arp.kpiDynamicSub} tone="ok" />
        <KpiCard
          label={t.arp.kpiLocalIf}
          value={arp.filter((e) => e.type === "interface-arp").length}
          sub={t.arp.kpiLocalIfSub}
          tone="acc"
        />
        <KpiCard label={t.arp.kpiStatic} value={statCount} sub={t.arp.kpiStaticSub} tone="acc" />
        <KpiCard
          label={t.arp.kpiUnresolved}
          value={incCount}
          sub={incCount ? t.arp.kpiUnresolvedWarn : t.arp.kpiUnresolvedOk}
          tone={incCount ? "warn" : "ok"}
        />
      </div>

      <div className="toolbar">
        <input
          type="search"
          placeholder={t.arp.searchPlaceholder}
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        />
        <Select className="sel" value={fam} onChange={(e) => setFam(e.target.value)}>
          <option value="">{t.bgp.allIp}</option>
          <option value="4">IPv4 (ARP)</option>
          <option value="6">IPv6 (ND)</option>
        </Select>
        <Select className="sel" value={vrf} onChange={(e) => setVrf(e.target.value)}>
          <option value="">{t.bgp.allVrf}</option>
          {vrfOpts.map((v) => (
            <option key={v} value={v}>
              {v}
            </option>
          ))}
        </Select>
        <Select className="sel" value={typ} onChange={(e) => setTyp(e.target.value)}>
          <option value="">{t.arp.allTypes}</option>
          <option value="dynamic-arp">dynamic ARP</option>
          <option value="interface-arp">{lang === "en" ? "interface (local)" : "interface (lokal)"}</option>
          <option value="static-arp">static ARP</option>
          <option value="dynamic-nd">dynamic ND (v6)</option>
          <option value="static-nd">static ND (v6)</option>
        </Select>
        <label>
          <input type="checkbox" checked={incompleteOnly} onChange={(e) => setIncompleteOnly(e.target.checked)} />{" "}
          {t.arp.unresolvedOnly}
        </label>
        <span className="sp" />
        <button type="button" className="btn" disabled={loadingArp} onClick={loadArp}>
          {loadingArp ? t.common.loading : t.common.refresh}
        </button>
      </div>

      <div className="tablewrap">
        <table>
          <thead>
            <tr>
              <th {...thProps("ip")}>IP</th>
              <th {...thProps("mac")}>MAC</th>
              <th {...thProps("type")}>{t.rtpolicy.colType}</th>
              <th {...thProps("interface")}>{t.arp.colIfVrf}</th>
              <th {...thProps("svlan", true)}>{t.arp.colVlan}</th>
              <th {...thProps("expire", true)}>{t.arp.colExpire}</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {loadingArp && !arp.length ? (
              <tr className="skel">
                <td colSpan={7} />
              </tr>
            ) : rows.length ? (
              rows.map((e, idx) => (
                <tr key={`${e.vrf}-${e.ip}-${idx}`}>
                  <td className="mono wrap">{e.ip}</td>
                  <td className="mono">
                    {e.mac ? e.mac : <span className="pill down">{t.arp.incompleteBadge}</span>}
                  </td>
                  <td>
                    {(e.type && TYPE_LABELS[e.type]) || e.type || "–"}
                    {e.state && e.family === 6 && e.mac ? <span className="muted"> ({e.state})</span> : null}
                  </td>
                  <td className="mono wrap">
                    {e.interface || "–"}
                    {e.vrf && e.vrf !== "_public_" ? <span className="tinfo">{e.vrf}</span> : null}
                  </td>
                  <td className="num">
                    {e.svlan ?? "–"} / {e.cvlan ?? "–"}
                  </td>
                  <td className="num">{e.expire ?? "–"}</td>
                  <td className="act">
                    {e.type === "interface-arp" ? null : (
                      <button type="button" className="btn sm" onClick={() => pingFrom(e.ip, e.vrf)}>
                        {t.common.ping}
                      </button>
                    )}
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={7} className="empty">
                  {t.arp.noEntries}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
};

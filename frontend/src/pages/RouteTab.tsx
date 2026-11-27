import React, { useEffect, useMemo, useState } from "react";
import { LockIcon } from "../components/Icons";
import { KpiCard } from "../components/KpiCard";
import { Select } from "../components/Select";
import { useConsole } from "../context/ConsoleContext";
import type { GwData, InterfaceItem, StaticRoute } from "../types";
import { inNet, ipSortKey, isIPv4, isIPv6 } from "../utils/format";

const RouteForm: React.FC<{
  editing: StaticRoute | null;
  vrfs: string[];
  interfaces: InterfaceItem[];
  protectedIfs: Set<string>;
  gw: GwData | null;
  setPayload: (payload: unknown, resetPlan?: boolean) => void;
}> = ({ editing, vrfs, interfaces, protectedIfs, gw, setPayload }) => {
  const { t, lang } = useConsole();

  const vrfOpts = useMemo(
    () => vrfs.filter((v) => !v.startsWith("__") || (editing && v === editing.nh_vrf)),
    [editing, vrfs],
  );
  const nhVrfOpts = useMemo(() => vrfs.filter((v) => !v.startsWith("__")), [vrfs]);
  const ifOpts = useMemo(
    () => [
      "NULL0",
      ...interfaces.filter((i) => i.type !== "NULL" && !i.trunk && !protectedIfs.has(i.name)).map((i) => i.name),
    ],
    [interfaces, protectedIfs],
  );

  const [vrf, setVrf] = useState(editing?.vrf || "_public_");
  const [prefix, setPrefix] = useState(editing?.prefix ? `${editing.prefix}/${editing.mask_length}` : "");
  const [iface, setIface] = useState(editing?.interface || "");
  const [nexthop, setNexthop] = useState(editing?.nexthop || "");
  const [nhVrf, setNhVrf] = useState(editing?.nh_vrf || editing?.vrf || "_public_");
  const [pref, setPref] = useState(String(editing?.preference ?? 60));
  const [tag, setTag] = useState(editing?.tag != null ? String(editing.tag) : "");
  const [desc, setDesc] = useState(editing?.description || "");
  const [perm, setPerm] = useState(Boolean(editing?.permanent));
  const [noAdv, setNoAdv] = useState(Boolean(editing?.no_advertise));
  const [inhCost, setInhCost] = useState(Boolean(editing?.inherit_cost));
  const [noInst, setNoInst] = useState(Boolean(editing?.no_install));
  const [bfd, setBfd] = useState(Boolean(editing?.bfd));
  const [track, setTrack] = useState(editing?.track_nqa || "");

  const isV6 = prefix.includes(":") || nexthop.includes(":");

  useEffect(() => {
    setPayload({
      action: editing ? "edit" : "create",
      id: editing?.id,
      vrf,
      prefix: prefix.trim(),
      interface: iface,
      nexthop: nexthop.trim(),
      nh_vrf: nhVrf,
      preference: pref.trim(),
      tag: tag.trim(),
      description: desc.trim(),
      permanent: isV6 ? false : perm,
      no_advertise: noAdv,
      inherit_cost: inhCost,
      no_install: noInst,
      bfd,
      track,
    });
  }, [bfd, desc, editing, iface, inhCost, isV6, nexthop, nhVrf, noAdv, noInst, perm, pref, prefix, setPayload, tag, track, vrf]);

  return (
    <>
      <label htmlFor="r_vrf">{t.route.colVrf}</label>
      <Select
        id="r_vrf"
        disabled={Boolean(editing)}
        value={vrf}
        onChange={(e) => {
          setVrf(e.target.value);
          setNhVrf(e.target.value);
        }}
      >
        {vrfOpts.map((v) => (
          <option key={v} value={v}>
            {v}
          </option>
        ))}
      </Select>

      <label htmlFor="r_prefix">{t.route.destPrefixLabel}</label>
      <input
        id="r_prefix"
        value={prefix}
        onChange={(e) => setPrefix(e.target.value)}
        placeholder="10.20.0.0/24 / 2001:db8::/64 (::/0)"
      />

      <label htmlFor="r_if">{t.route.colOutIf}</label>
      <Select id="r_if" value={iface} onChange={(e) => setIface(e.target.value)}>
        <option value="">{t.route.nextHopOnlyOpt}</option>
        {ifOpts.map((n) => (
          <option key={n} value={n}>
            {n}
          </option>
        ))}
      </Select>
      <div className="hint">{t.route.outIfHint}</div>

      <label htmlFor="r_nh">{t.route.colNextHop}</label>
      <input
        id="r_nh"
        value={nexthop}
        onChange={(e) => setNexthop(e.target.value)}
        placeholder="10.0.0.254 / 2001:db8::1"
      />

      <label htmlFor="r_nhvrf">{t.route.nhVrfLabel}</label>
      <Select id="r_nhvrf" value={nhVrf} onChange={(e) => setNhVrf(e.target.value)}>
        {nhVrfOpts.map((v) => (
          <option key={v} value={v}>
            {v}
          </option>
        ))}
      </Select>
      <div className="hint">{t.route.nhVrfHint}</div>

      <label htmlFor="r_pref">Preference</label>
      <input
        id="r_pref"
        inputMode="numeric"
        value={pref}
        onChange={(e) => setPref(e.target.value)}
        placeholder="1–255 (60)"
      />
      <div className="hint">{t.route.prefHint}</div>

      <label htmlFor="r_tag">{t.route.colTag}</label>
      <input
        id="r_tag"
        inputMode="numeric"
        value={tag}
        onChange={(e) => setTag(e.target.value)}
        placeholder={t.common.optional}
      />

      <label htmlFor="r_desc">{t.route.colDesc}</label>
      <input
        id="r_desc"
        value={desc}
        onChange={(e) => setDesc(e.target.value)}
        placeholder={t.common.optional}
      />

      <label>{t.route.colOpts}</label>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "6px 16px" }}>
        <label className="chk" title={lang === "en" ? "Keep active regardless of reachability (IPv4 only)" : "Tetap aktif walau next-hop tidak terjangkau (khusus IPv4)"}>
          <input
            type="checkbox"
            disabled={isV6}
            checked={isV6 ? false : perm}
            onChange={(e) => setPerm(e.target.checked)}
          />{" "}
          permanent
        </label>
        <label className="chk">
          <input type="checkbox" checked={noAdv} onChange={(e) => setNoAdv(e.target.checked)} /> no-advertise
        </label>
        <label className="chk">
          <input type="checkbox" checked={inhCost} onChange={(e) => setInhCost(e.target.checked)} /> inherit-cost
        </label>
        <label className="chk">
          <input type="checkbox" checked={noInst} onChange={(e) => setNoInst(e.target.checked)} /> no-install
        </label>
        <label className="chk">
          <input type="checkbox" checked={bfd} onChange={(e) => setBfd(e.target.checked)} /> BFD
        </label>
      </div>

      <label htmlFor="r_track">{t.route.trackNqaLabel}</label>
      <Select id="r_track" value={track} onChange={(e) => setTrack(e.target.value)}>
        <option value="">{t.route.noTrackOpt}</option>
        {(gw?.tests || [])
          .filter((x) => x.type === "icmp")
          .map((x) => {
            const key = `${x.admin}/${x.name}`;
            const label = (t.gw.healthLabels[x.health] || [x.health])[0];
            return (
              <option key={key} value={key}>
                {key} → {x.dest} ({label})
              </option>
            );
          })}
      </Select>
      <div className="hint">{t.route.trackNqaHint}</div>
    </>
  );
};

const RouteDeleteBody: React.FC<{
  route: StaticRoute;
  setPayload: (payload: unknown, resetPlan?: boolean) => void;
}> = ({ route, setPayload }) => {
  const { t } = useConsole();
  useEffect(() => {
    setPayload({ action: "delete", id: route.id }, false);
  }, [route.id, setPayload]);

  const via = [route.interface, route.nexthop].filter(Boolean).join(" ");
  return (
    <div style={{ gridColumn: "1 / -1" }}>
      {t.route.deleteBody(`${route.prefix}/${route.mask_length}`, via || "–", route.vrf, route.track_nqa)}
    </div>
  );
};

export const RouteTab: React.FC = () => {
  const {
    staticRoutes,
    rib,
    ribTotal,
    ribLimit,
    vrfs,
    interfaces,
    protectedIfs,
    gw,
    ensureGw,
    ensureVrfs,
    loadingRoutes,
    loadRoutes,
    pending,
    openDialog,
    t,
  } = useConsole();

  const [stFilter, setStFilter] = useState("");
  const [stFam, setStFam] = useState("");
  const [stVrf, setStVrf] = useState("");

  const [ribFilter, setRibFilter] = useState("");
  const [ribFam, setRibFam] = useState("");
  const [ribVrf, setRibVrf] = useState("");
  const [ribProto, setRibProto] = useState("");
  const [ribLpm, setRibLpm] = useState(false);

  const vrfList = vrfs || ["_public_"];
  const protoList = useMemo(() => [...new Set(rib.map((r) => r.protocol))].sort(), [rib]);

  const protoCount = (p: string) => rib.filter((r) => r.protocol === p).length;
  const inactiveCount = useMemo(() => staticRoutes.filter((r) => !r.active).length, [staticRoutes]);
  const stV6Count = useMemo(
    () => staticRoutes.filter((r) => r.family === 6 || (r.prefix || "").includes(":")).length,
    [staticRoutes],
  );
  const trackCount = useMemo(() => staticRoutes.filter((r) => r.track_nqa).length, [staticRoutes]);

  const stRows = useMemo(() => {
    const q = stFilter.trim().toLowerCase();
    return staticRoutes.filter((r) => {
      const fam = String(r.family || ((r.prefix || "").includes(":") ? 6 : 4));
      if (stFam && fam !== stFam) return false;
      if (stVrf && r.vrf !== stVrf) return false;
      if (!q) return true;
      return [`${r.prefix}/${r.mask_length}`, r.nexthop, r.interface, r.description, r.vrf, r.track_nqa]
        .join(" ")
        .toLowerCase()
        .includes(q);
    });
  }, [stFam, stFilter, stVrf, staticRoutes]);

  const lpmActive = ribLpm && (isIPv4(ribFilter.trim()) || isIPv6(ribFilter.trim()));
  const ribRows = useMemo(() => {
    const q = ribFilter.trim();
    let list = rib.filter((r) => {
      const fam = String(r.family || ((r.prefix || "").includes(":") ? 6 : 4));
      if (ribFam && fam !== ribFam) return false;
      if (ribVrf && r.vrf !== ribVrf) return false;
      if (ribProto && r.protocol !== ribProto) return false;
      return true;
    });
    if (lpmActive) {
      const best: Record<string, typeof rib> = {};
      list
        .filter((r) => r.active && inNet(q, r.prefix, r.mask_length))
        .forEach((r) => {
          if (!best[r.vrf] || r.mask_length > best[r.vrf][0].mask_length) best[r.vrf] = [r];
          else if (r.mask_length === best[r.vrf][0].mask_length) best[r.vrf].push(r);
        });
      list = Object.values(best).flat();
    } else if (q) {
      const ql = q.toLowerCase();
      list = list.filter((r) =>
        [`${r.prefix}/${r.mask_length}`, r.nexthop, r.interface, r.protocol].join(" ").toLowerCase().includes(ql),
      );
    }
    return [...list].sort((a, b) => {
      const vc = a.vrf.localeCompare(b.vrf);
      if (vc) return vc;
      const ka = ipSortKey(a.prefix);
      const kb = ipSortKey(b.prefix);
      return (ka < kb ? -1 : ka > kb ? 1 : 0) || a.mask_length - b.mask_length;
    });
  }, [lpmActive, rib, ribFam, ribFilter, ribProto, ribVrf]);

  const openRouteModal = async (editing: StaticRoute | null) => {
    const [gwData, vrfData] = await Promise.all([
      ensureGw().catch(() => null),
      ensureVrfs().catch(() => ["_public_"]),
    ]);
    openDialog({
      title: editing ? t.route.editTitle(`${editing.prefix}/${editing.mask_length}`) : t.route.createTitle,
      mode: editing ? "edit" : "create",
      api: "/api/routes",
      render: ({ setPayload }) => (
        <RouteForm
          editing={editing}
          vrfs={vrfData}
          interfaces={interfaces}
          protectedIfs={protectedIfs}
          gw={gwData || gw}
          setPayload={setPayload}
        />
      ),
    });
  };

  const openDelete = (r: StaticRoute) => {
    openDialog({
      title: t.route.deleteTitle,
      mode: "delete",
      api: "/api/routes",
      render: ({ setPayload }) => <RouteDeleteBody route={r} setPayload={setPayload} />,
    });
  };

  return (
    <section className="view">
      <div className="cards">
        <KpiCard
          label={t.route.kpiStatic}
          value={staticRoutes.length}
          sub={t.route.kpiStaticSub(staticRoutes.length - inactiveCount, staticRoutes.length - stV6Count, stV6Count)}
          tone={inactiveCount ? "warn" : "ok"}
          pct={staticRoutes.length ? (100 * (staticRoutes.length - inactiveCount)) / staticRoutes.length : 0}
        />
        <KpiCard
          label={t.route.kpiInactive}
          value={inactiveCount}
          sub={inactiveCount ? t.route.kpiInactiveWarn : t.route.kpiInactiveOk}
          tone={inactiveCount ? "warn" : "ok"}
        />
        <KpiCard label={t.route.kpiTrackNqa} value={trackCount} sub={t.route.kpiTrackNqaSub} tone="acc" />
        <KpiCard
          label={t.route.kpiRibTotal}
          value={ribTotal}
          sub={`BGP ${protoCount("bgp")} · Direct ${protoCount("direct")}`}
          tone="acc"
        />
      </div>

      <div className="panel" style={{ marginBottom: 16 }}>
        <div className="ph">
          <h3>{t.route.staticTitle}</h3>
          <span className="grow" />
          <span className="muted" style={{ fontSize: 12 }}>
            {loadingRoutes ? t.common.loading : ""}
          </span>
        </div>
        <div className="pb">
          <div className="toolbar">
            <input
              type="search"
              placeholder={t.route.staticSearchPlaceholder}
              value={stFilter}
              onChange={(e) => setStFilter(e.target.value)}
            />
            <Select className="sel" value={stFam} onChange={(e) => setStFam(e.target.value)}>
              <option value="">{t.bgp.allIp}</option>
              <option value="4">IPv4</option>
              <option value="6">IPv6</option>
            </Select>
            <Select className="sel" value={stVrf} onChange={(e) => setStVrf(e.target.value)}>
              <option value="">{t.bgp.allVrf}</option>
              {vrfList.map((v) => (
                <option key={v} value={v}>
                  {v}
                </option>
              ))}
            </Select>
            <span className="sp" />
            <button type="button" className="btn" disabled={loadingRoutes} onClick={() => loadRoutes(true)}>
              {loadingRoutes ? t.common.loading : t.common.refresh}
            </button>
            <button
              type="button"
              className="btn primary"
              disabled={Boolean(pending)}
              onClick={() => openRouteModal(null)}
            >
              {t.route.addStaticBtn}
            </button>
          </div>

          <div className="tablewrap" style={{ boxShadow: "none" }}>
            <table>
              <thead>
                <tr>
                  <th>{t.route.colPrefix}</th>
                  <th>{t.route.colNhIf}</th>
                  <th className="num">{t.route.colPrefTag}</th>
                  <th>{t.route.colOpts}</th>
                  <th>{t.route.colTrack}</th>
                  <th>{t.route.colDesc}</th>
                  <th>{t.route.colRibStatus}</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {loadingRoutes && !staticRoutes.length ? (
                  <tr className="skel">
                    <td colSpan={8} />
                  </tr>
                ) : stRows.length ? (
                  stRows.map((r) => {
                    const opts = [
                      r.permanent && "permanent",
                      r.no_advertise && "no-advertise",
                      r.inherit_cost && "inherit-cost",
                      r.no_install && "no-install",
                      r.bfd && "bfd",
                    ].filter(Boolean);
                    const [tl, tc] = r.track_health
                      ? t.gw.healthLabels[r.track_health] || [r.track_health, "warn"]
                      : [];
                    const locked = r.vrf.startsWith("__");

                    return (
                      <tr key={r.id}>
                        <td className="mono wrap">
                          {r.prefix}/{r.mask_length}
                          {r.vrf !== "_public_" ? <span className="tinfo">VRF {r.vrf}</span> : null}
                        </td>
                        <td className="mono wrap">
                          {r.nexthop || r.interface || "–"}
                          {r.nexthop && r.interface ? <span className="tinfo">{r.interface}</span> : null}
                          {r.nh_vrf !== r.vrf ? <span className="tinfo">→ VRF {r.nh_vrf}</span> : null}
                        </td>
                        <td className="num">
                          {r.preference ?? "–"}
                          {r.tag ? <span className="tinfo">tag {r.tag}</span> : null}
                        </td>
                        <td className="muted wrap">{opts.join(", ") || "–"}</td>
                        <td>
                          {r.track_nqa ? (
                            <span className={`pill ${tc}`} title={`track nqa ${r.track_nqa}`}>
                              NQA {r.track_nqa.split("/")[1]}: {tl}
                            </span>
                          ) : (
                            <span className="muted">–</span>
                          )}
                        </td>
                        <td className="desc">{r.description}</td>
                        <td>
                          {r.active ? (
                            <span className="pill up">{t.route.statusActive}</span>
                          ) : r.in_rib ? (
                            <span className="pill warn">{t.route.statusInRibInactive}</span>
                          ) : (
                            <span className="pill down">{t.route.statusNotInRib}</span>
                          )}
                        </td>
                        <td className="act">
                          {locked ? (
                            <span className="lock" title={t.common.protectedLabel}>
                              <LockIcon /> {t.common.protectedLabel}
                            </span>
                          ) : (
                            <>
                              <button
                                type="button"
                                className="btn sm"
                                disabled={Boolean(pending)}
                                onClick={() => openRouteModal(r)}
                              >
                                {t.common.edit}
                              </button>
                              <button
                                type="button"
                                className="btn sm danger"
                                disabled={Boolean(pending)}
                                onClick={() => openDelete(r)}
                              >
                                {t.common.delete}
                              </button>
                            </>
                          )}
                        </td>
                      </tr>
                    );
                  })
                ) : (
                  <tr>
                    <td colSpan={8} className="empty">
                      {t.route.noStatic}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <div className="panel">
        <div className="ph">
          <h3>{t.route.ribTitle}</h3>
          <span className="grow" />
          <span className="muted" style={{ fontSize: 12 }}>
            {t.route.ribCount(rib.length, ribTotal, ribLimit)}
          </span>
        </div>
        <div className="pb">
          <div className="toolbar">
            <input
              type="search"
              placeholder={t.route.ribSearchPlaceholder}
              value={ribFilter}
              onChange={(e) => setRibFilter(e.target.value)}
            />
            <Select className="sel" value={ribFam} onChange={(e) => setRibFam(e.target.value)}>
              <option value="">{t.bgp.allIp}</option>
              <option value="4">IPv4</option>
              <option value="6">IPv6</option>
            </Select>
            <Select className="sel" value={ribVrf} onChange={(e) => setRibVrf(e.target.value)}>
              <option value="">{t.bgp.allVrf}</option>
              {vrfList.map((v) => (
                <option key={v} value={v}>
                  {v}
                </option>
              ))}
            </Select>
            <Select className="sel" value={ribProto} onChange={(e) => setRibProto(e.target.value)}>
              <option value="">{t.route.allProtos}</option>
              {protoList.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </Select>
            <label>
              <input type="checkbox" checked={ribLpm} onChange={(e) => setRibLpm(e.target.checked)} />{" "}
              {t.route.lpmLabel}
            </label>
          </div>

          <div className="tablewrap" style={{ boxShadow: "none" }}>
            <table>
              <thead>
                <tr>
                  <th>{t.route.colPrefix}</th>
                  <th>{t.route.colProtocol}</th>
                  <th className="num">{t.route.colPrefCost}</th>
                  <th>{t.route.colNhIf}</th>
                  <th>{t.route.colFlagTag}</th>
                  <th>{t.route.colStatus}</th>
                  <th>{t.route.colAge}</th>
                </tr>
              </thead>
              <tbody>
                {loadingRoutes && !rib.length ? (
                  <tr className="skel">
                    <td colSpan={7} />
                  </tr>
                ) : ribRows.length ? (
                  ribRows.map((r, idx) => (
                    <tr key={`${r.vrf}-${r.prefix}-${r.mask_length}-${idx}`}>
                      <td className="mono wrap">
                        {r.prefix}/{r.mask_length}
                        {r.vrf !== "_public_" ? <span className="tinfo">{r.vrf}</span> : null}
                      </td>
                      <td>{r.protocol}</td>
                      <td className="num mono">
                        {r.preference ?? "–"} / {r.cost ?? "–"}
                      </td>
                      <td className="mono wrap">
                        {r.nexthop || r.interface || "–"}
                        {r.nexthop && r.interface ? <span className="tinfo">{r.interface}</span> : null}
                      </td>
                      <td className="mono">
                        {r.flag || "–"}
                        {r.tag ? <span className="tinfo">tag {r.tag}</span> : null}
                      </td>
                      <td>
                        {r.active ? (
                          <span className="pill up">{t.common.active}</span>
                        ) : (
                          <span className="pill off">{t.common.inactive}</span>
                        )}{" "}
                        <span className="muted">{r.state || ""}</span>
                      </td>
                      <td className="muted">{r.age || ""}</td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={7} className="empty">
                      {lpmActive ? t.route.noRibLpm(ribFilter.trim()) : t.route.noRib}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </section>
  );
};

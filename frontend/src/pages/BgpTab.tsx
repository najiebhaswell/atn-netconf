import React, { useEffect, useMemo, useState } from "react";
import { LockIcon } from "../components/Icons";
import { KpiCard } from "../components/KpiCard";
import { StatusPill } from "../components/StatusPill";
import { Select } from "../components/Select";
import { useConsole } from "../context/ConsoleContext";
import type { BgpPeer, InterfaceItem, RtPolicyData } from "../types";

const BgpPeerForm: React.FC<{
  peer: BgpPeer | null;
  vrfs: string[];
  interfaces: InterfaceItem[];
  protectedIfs: Set<string>;
  rtpolicy: RtPolicyData | null;
  setPayload: (payload: unknown, resetPlan?: boolean) => void;
}> = ({ peer, vrfs, interfaces, protectedIfs, rtpolicy, setPayload }) => {
  const { t } = useConsole();
  const editing = Boolean(peer);
  const af0 = peer?.af_details?.[0];
  const initAf = af0?.type || (peer?.family === 6 ? "ipv6uni" : "ipv4uni");

  const vrfOpts = useMemo(() => vrfs.filter((v) => !v.startsWith("__")), [vrfs]);
  const ifOpts = useMemo(
    () => interfaces.filter((i) => i.type !== "NULL" && !i.trunk && !protectedIfs.has(i.name)).map((i) => i.name),
    [interfaces, protectedIfs],
  );
  const polNames = useMemo(() => (rtpolicy?.route_policies || []).map((x) => x.name), [rtpolicy]);
  const asNames = useMemo(() => (rtpolicy?.as_path_filters || []).map((x) => x.name), [rtpolicy]);
  const pfx4Names = useMemo(() => (rtpolicy?.ipv4_prefixes || []).map((x) => x.name), [rtpolicy]);
  const pfx6Names = useMemo(() => (rtpolicy?.ipv6_prefixes || []).map((x) => x.name), [rtpolicy]);

  const [vrf, setVrf] = useState(peer?.vrf || "_public_");
  const [address, setAddress] = useState(peer?.address || "");
  const [remoteAs, setRemoteAs] = useState(peer?.remote_as || "");
  const [af, setAf] = useState(initAf);
  const [afManual, setAfManual] = useState(editing);
  const [desc, setDesc] = useState(peer?.description || "");
  const [localIf, setLocalIf] = useState(peer?.local_if || "");
  const [ebgpMaxHop, setEbgpMaxHop] = useState(peer?.ebgp_max_hop != null ? String(peer.ebgp_max_hop) : "");
  const [bfd, setBfd] = useState(Boolean(peer?.bfd));
  const [nhLocal, setNhLocal] = useState(Boolean(af0?.nexthop_local));
  const [advComm, setAdvComm] = useState(Boolean(af0?.advertise_community));
  const [advExtComm, setAdvExtComm] = useState(Boolean(af0?.advertise_ext_community));
  const [advLargeComm, setAdvLargeComm] = useState(Boolean(af0?.advertise_large_community));
  const [impPol, setImpPol] = useState(af0?.import_policy || "");
  const [expPol, setExpPol] = useState(af0?.export_policy || "");
  const [impPfx, setImpPfx] = useState(af0?.import_ip_prefix || "");
  const [expPfx, setExpPfx] = useState(af0?.export_ip_prefix || "");
  const [impAs, setImpAs] = useState(af0?.import_as_path_filter || "");
  const [expAs, setExpAs] = useState(af0?.export_as_path_filter || "");

  const isDirect = af === "ipv4uni" || af === "ipv6uni";
  const pfxPool = af === "ipv6uni" ? pfx6Names : pfx4Names;
  const withCurrent = (list: string[], cur: string) => (cur && !list.includes(cur) ? [cur, ...list] : list);

  useEffect(() => {
    setPayload({
      action: editing ? "edit" : "create",
      vrf,
      address: address.trim(),
      remote_as: remoteAs.trim(),
      af,
      description: desc.trim(),
      local_if: localIf,
      ebgp_max_hop: ebgpMaxHop.trim(),
      bfd,
      nexthop_local: nhLocal,
      advertise_community: advComm,
      advertise_ext_community: advExtComm,
      advertise_large_community: isDirect ? advLargeComm : false,
      import_policy: impPol,
      export_policy: expPol,
      import_ip_prefix: isDirect ? impPfx : "",
      export_ip_prefix: isDirect ? expPfx : "",
      import_as_path_filter: isDirect ? impAs : "",
      export_as_path_filter: isDirect ? expAs : "",
    });
  }, [
    address,
    advComm,
    advExtComm,
    advLargeComm,
    af,
    bfd,
    desc,
    ebgpMaxHop,
    editing,
    expAs,
    expPfx,
    expPol,
    impAs,
    impPfx,
    impPol,
    isDirect,
    localIf,
    nhLocal,
    remoteAs,
    setPayload,
    vrf,
  ]);

  return (
    <>
      <label htmlFor="b_vrf">VRF</label>
      <Select id="b_vrf" disabled={editing} value={vrf} onChange={(e) => setVrf(e.target.value)}>
        {vrfOpts.map((v) => (
          <option key={v} value={v}>
            {v}
          </option>
        ))}
      </Select>

      <label htmlFor="b_addr">{t.bgp.peerAddrLabel}</label>
      <input
        id="b_addr"
        disabled={editing}
        value={address}
        onChange={(e) => {
          const val = e.target.value;
          setAddress(val);
          if (!editing && !afManual) {
            setAf(val.includes(":") ? "ipv6uni" : "ipv4uni");
          }
        }}
        placeholder={t.bgp.peerAddrPlaceholder}
      />
      <div className="hint">{t.bgp.peerAddrHint}</div>

      <label htmlFor="b_as">{t.bgp.remoteAsLabel}</label>
      <input
        id="b_as"
        value={remoteAs}
        onChange={(e) => setRemoteAs(e.target.value)}
        placeholder={t.bgp.remoteAsPlaceholder}
      />

      <label htmlFor="b_af">{t.bgp.afLabel}</label>
      <Select
        id="b_af"
        disabled={editing}
        value={af}
        onChange={(e) => {
          setAfManual(true);
          setAf(e.target.value);
        }}
      >
        <option value="ipv4uni">ipv4uni</option>
        <option value="ipv6uni">ipv6uni</option>
        <option value="ipv4vpn">ipv4vpn</option>
        <option value="ipv6vpn">ipv6vpn</option>
      </Select>
      <div className="hint">{t.bgp.afHint}</div>

      <label htmlFor="b_desc">{t.iface.descLabel}</label>
      <input id="b_desc" value={desc} onChange={(e) => setDesc(e.target.value)} placeholder={t.common.optional} />

      <label htmlFor="b_if">{t.bgp.sourceIfLabel}</label>
      <Select id="b_if" value={localIf} onChange={(e) => setLocalIf(e.target.value)}>
        <option value="">{t.bgp.sourceIfAuto}</option>
        {ifOpts.map((n) => (
          <option key={n} value={n}>
            {n}
          </option>
        ))}
      </Select>
      <div className="hint">{t.bgp.sourceIfHint}</div>

      <label htmlFor="b_hop">{t.bgp.maxHopLabel}</label>
      <input
        id="b_hop"
        inputMode="numeric"
        value={ebgpMaxHop}
        onChange={(e) => setEbgpMaxHop(e.target.value)}
        placeholder={t.bgp.maxHopPlaceholder}
      />

      <label>{t.bgp.optsCommLabel}</label>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "6px 14px" }}>
        <label className="chk">
          <input type="checkbox" checked={bfd} onChange={(e) => setBfd(e.target.checked)} /> BFD
        </label>
        <label className="chk">
          <input type="checkbox" checked={nhLocal} onChange={(e) => setNhLocal(e.target.checked)} /> next-hop-local
        </label>
        <label className="chk">
          <input type="checkbox" checked={advComm} onChange={(e) => setAdvComm(e.target.checked)} /> advertise-community
        </label>
        <label className="chk">
          <input type="checkbox" checked={advExtComm} onChange={(e) => setAdvExtComm(e.target.checked)} /> advertise
          ext-community
        </label>
        <label className="chk">
          <input
            type="checkbox"
            disabled={!isDirect}
            checked={advLargeComm}
            onChange={(e) => setAdvLargeComm(e.target.checked)}
          />{" "}
          advertise large-community
        </label>
      </div>

      <div className="sect">{t.bgp.policySection}</div>

      <label htmlFor="b_imp">{t.bgp.impPolicyLabel}</label>
      <Select id="b_imp" value={impPol} onChange={(e) => setImpPol(e.target.value)}>
        <option value="">{t.bgp.noneOption}</option>
        {withCurrent(polNames, impPol).map((n) => (
          <option key={n} value={n}>
            {n}
          </option>
        ))}
      </Select>
      <div className="hint">{t.bgp.impPolicyHint}</div>

      <label htmlFor="b_exp">{t.bgp.expPolicyLabel}</label>
      <Select id="b_exp" value={expPol} onChange={(e) => setExpPol(e.target.value)}>
        <option value="">{t.bgp.noneOption}</option>
        {withCurrent(polNames, expPol).map((n) => (
          <option key={n} value={n}>
            {n}
          </option>
        ))}
      </Select>

      <label htmlFor="b_ipfx">{t.bgp.impPfxLabel}</label>
      <Select id="b_ipfx" disabled={!isDirect} value={isDirect ? impPfx : ""} onChange={(e) => setImpPfx(e.target.value)}>
        <option value="">{t.bgp.noneOption}</option>
        {withCurrent(pfxPool, impPfx).map((n) => (
          <option key={n} value={n}>
            {n}
          </option>
        ))}
      </Select>

      <label htmlFor="b_epfx">{t.bgp.expPfxLabel}</label>
      <Select id="b_epfx" disabled={!isDirect} value={isDirect ? expPfx : ""} onChange={(e) => setExpPfx(e.target.value)}>
        <option value="">{t.bgp.noneOption}</option>
        {withCurrent(pfxPool, expPfx).map((n) => (
          <option key={n} value={n}>
            {n}
          </option>
        ))}
      </Select>

      <label htmlFor="b_ias">{t.bgp.impAsLabel}</label>
      <Select id="b_ias" disabled={!isDirect} value={isDirect ? impAs : ""} onChange={(e) => setImpAs(e.target.value)}>
        <option value="">{t.bgp.noneOption}</option>
        {withCurrent(asNames, impAs).map((n) => (
          <option key={n} value={n}>
            {n}
          </option>
        ))}
      </Select>

      <label htmlFor="b_eas">{t.bgp.expAsLabel}</label>
      <Select id="b_eas" disabled={!isDirect} value={isDirect ? expAs : ""} onChange={(e) => setExpAs(e.target.value)}>
        <option value="">{t.bgp.noneOption}</option>
        {withCurrent(asNames, expAs).map((n) => (
          <option key={n} value={n}>
            {n}
          </option>
        ))}
      </Select>
    </>
  );
};

const BgpDeleteBody: React.FC<{
  peer: BgpPeer;
  setPayload: (payload: unknown, resetPlan?: boolean) => void;
}> = ({ peer, setPayload }) => {
  const { t } = useConsole();
  useEffect(() => {
    setPayload({ action: "delete", vrf: peer.vrf, address: peer.address }, false);
  }, [peer.address, peer.vrf, setPayload]);

  return (
    <div style={{ gridColumn: "1 / -1" }}>
      {t.bgp.deleteBody(peer.address, peer.remote_as || "–", peer.vrf, peer.state)}
    </div>
  );
};

export const BgpTab: React.FC = () => {
  const { bgp, interfaces, protectedIfs, pending, ensureVrfs, ensureRtPolicy, openDialog, t } = useConsole();
  const [filter, setFilter] = useState("");
  const [famFilter, setFamFilter] = useState("");
  const [vrfFilter, setVrfFilter] = useState("");
  const [afFilter, setAfFilter] = useState("");
  const [stateFilter, setStateFilter] = useState("");

  const peers = bgp?.peers || [];
  const est = useMemo(() => peers.filter((x) => x.state === "established"), [peers]);
  const v6Peers = useMemo(() => peers.filter((x) => x.family === 6 || (x.address || "").includes(":")), [peers]);
  const pubInst = useMemo(() => bgp?.instances.find((i) => i.vrf === "_public_"), [bgp]);
  const vrfList = useMemo(() => [...new Set(peers.map((x) => x.vrf))].sort(), [peers]);
  const afList = useMemo(() => [...new Set(peers.flatMap((x) => x.afs || []))].sort(), [peers]);

  const rows = useMemo(() => {
    const q = filter.trim().toLowerCase();
    return peers.filter((x) => {
      const fam = String(x.family || ((x.address || "").includes(":") ? 6 : 4));
      if (famFilter && fam !== famFilter) return false;
      if (vrfFilter && x.vrf !== vrfFilter) return false;
      if (afFilter && !(x.afs || []).includes(afFilter)) return false;
      if (stateFilter && (stateFilter === "established" ? x.state !== "established" : x.state === "established"))
        return false;
      if (!q) return true;
      return [x.address, x.remote_as, x.description, x.remote_router_id, x.vrf, ...(x.afs || [])]
        .join(" ")
        .toLowerCase()
        .includes(q);
    });
  }, [afFilter, famFilter, filter, peers, stateFilter, vrfFilter]);

  const openBgpModal = async (peer: BgpPeer | null) => {
    const [vrfData, rtpData] = await Promise.all([
      ensureVrfs().catch(() => ["_public_"]),
      ensureRtPolicy().catch(() => null),
    ]);
    openDialog({
      title: peer ? t.bgp.editTitle(peer.address) : t.bgp.createTitle,
      mode: peer ? "edit" : "create",
      api: "/api/bgp",
      render: ({ setPayload }) => (
        <BgpPeerForm
          peer={peer}
          vrfs={vrfData}
          interfaces={interfaces}
          protectedIfs={protectedIfs}
          rtpolicy={rtpData}
          setPayload={setPayload}
        />
      ),
    });
  };

  const openBgpDelete = (peer: BgpPeer) => {
    openDialog({
      title: t.bgp.deleteTitle(peer.address),
      mode: "delete",
      api: "/api/bgp",
      render: ({ setPayload }) => <BgpDeleteBody peer={peer} setPayload={setPayload} />,
    });
  };

  return (
    <section className="view">
      <div className="cards">
        <KpiCard
          label={t.bgp.kpiStatus}
          value={bgp ? (bgp.enabled ? t.bgp.kpiActive : t.bgp.kpiInactive) : "–"}
          sub={t.bgp.kpiLocalAs(bgp?.as || "–")}
          tone={bgp?.enabled ? "ok" : "warn"}
        />
        <KpiCard
          label={t.bgp.kpiRouterId}
          value={
            <span className="mono" style={{ fontSize: 18 }}>
              {pubInst?.router_id || "–"}
            </span>
          }
          sub={`AF: ${(pubInst?.afs || []).join(", ") || "–"}`}
          tone="acc"
        />
        <KpiCard
          label={t.bgp.kpiEstablished}
          value={
            bgp ? (
              <>
                {est.length}{" "}
                <span className="muted" style={{ fontSize: 14 }}>
                  / {peers.length}
                </span>
              </>
            ) : (
              "–"
            )
          }
          sub={`${peers.length - v6Peers.length} IPv4 · ${v6Peers.length} IPv6`}
          tone={est.length < peers.length ? "bad" : "ok"}
          pct={peers.length ? (100 * est.length) / peers.length : 0}
        />
        <KpiCard
          label={t.bgp.kpiVrfCount}
          value={bgp ? bgp.instances.length : "–"}
          sub={t.bgp.kpiVrfSub}
          tone="acc"
        />
      </div>

      <div className="toolbar">
        <input
          type="search"
          placeholder={t.bgp.searchPlaceholder}
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        />
        <Select className="sel" value={famFilter} onChange={(e) => setFamFilter(e.target.value)}>
          <option value="">{t.bgp.allIp}</option>
          <option value="4">IPv4</option>
          <option value="6">IPv6</option>
        </Select>
        <Select className="sel" value={vrfFilter} onChange={(e) => setVrfFilter(e.target.value)}>
          <option value="">{t.bgp.allVrf}</option>
          {vrfList.map((v) => (
            <option key={v} value={v}>
              {v}
            </option>
          ))}
        </Select>
        <Select className="sel" value={afFilter} onChange={(e) => setAfFilter(e.target.value)}>
          <option value="">{t.bgp.allAf}</option>
          {afList.map((a) => (
            <option key={a} value={a}>
              {a}
            </option>
          ))}
        </Select>
        <Select className="sel" value={stateFilter} onChange={(e) => setStateFilter(e.target.value)}>
          <option value="">{t.bgp.allState}</option>
          <option value="established">established</option>
          <option value="down">{t.bgp.notEstablished}</option>
        </Select>
        <span className="sp" />
        <button type="button" className="btn primary" disabled={Boolean(pending)} onClick={() => openBgpModal(null)}>
          {t.bgp.addBtn}
        </button>
      </div>

      <div className="tablewrap">
        <table>
          <thead>
            <tr>
              <th>{t.bgp.colPeer}</th>
              <th className="num">{t.bgp.colRemoteAs}</th>
              <th>{t.bgp.colStateTimer}</th>
              <th>{t.bgp.colDesc}</th>
              <th>{t.bgp.colAfPrefix}</th>
              <th className="num">{t.bgp.colCounters}</th>
              <th>{t.bgp.colPolicyFilter}</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {!bgp ? (
              <tr className="skel">
                <td colSpan={8} />
              </tr>
            ) : rows.length ? (
              rows.map((x) => {
                const fam = x.family || ((x.address || "").includes(":") ? 6 : 4);
                const af0 = x.af_details?.[0];
                const polLines = [
                  x.import_policy ? `in: ${x.import_policy}` : "",
                  x.export_policy ? `out: ${x.export_policy}` : "",
                  af0?.import_ip_prefix ? `pfx in: ${af0.import_ip_prefix}` : "",
                  af0?.export_ip_prefix ? `pfx out: ${af0.export_ip_prefix}` : "",
                  af0?.import_as_path_filter ? `as in: ${af0.import_as_path_filter}` : "",
                  af0?.export_as_path_filter ? `as out: ${af0.export_as_path_filter}` : "",
                ].filter(Boolean);
                const peerMeta = [x.type || "–", x.vrf, x.remote_router_id ? `RID ${x.remote_router_id}` : ""]
                  .filter(Boolean)
                  .join(" · ");
                const locked = x.vrf.startsWith("__");

                return (
                  <tr key={`${x.vrf}-${x.address}`}>
                    <td>
                      <span className="mono">{x.address}</span> <span className="muted">v{fam}</span>
                      <span className="tinfo mono">{peerMeta}</span>
                    </td>
                    <td className="num mono">{x.remote_as}</td>
                    <td>
                      <StatusPill value={x.state} />
                      {x.bfd ? (
                        <span className="pill up" style={{ marginLeft: 4 }}>
                          BFD
                        </span>
                      ) : null}
                      <span className="tinfo mono">
                        {x.uptime || "–"}
                        {x.hold != null || x.keepalive != null ? ` · ${x.hold ?? "–"}/${x.keepalive ?? "–"}s` : ""}
                      </span>
                    </td>
                    <td className="desc">{x.description || <span className="muted">–</span>}</td>
                    <td style={{ whiteSpace: "normal" }}>
                      {x.af_details?.length ? (
                        x.af_details.map((a) => {
                          const hasPfx = a.rx_prefix != null || a.tx_prefix != null;
                          const flags = [
                            a.advertise_community && "comm",
                            a.advertise_ext_community && "ext-comm",
                            a.advertise_large_community && "large-comm",
                          ].filter(Boolean);
                          return (
                            <div key={a.type}>
                              {a.type}
                              {hasPfx ? (
                                <span className="muted mono">
                                  {" "}
                                  {a.rx_active_prefix ?? a.rx_prefix ?? 0}/{a.rx_prefix ?? 0} rx · {a.tx_prefix ?? 0}{" "}
                                  tx
                                </span>
                              ) : null}
                              {flags.length ? <span className="muted"> {flags.join(", ")}</span> : null}
                            </div>
                          );
                        })
                      ) : (
                        x.afs.join(", ")
                      )}
                    </td>
                    <td className="num mono">
                      {x.msg_rx ?? "–"} / {x.msg_tx ?? "–"}
                      <span className="tinfo">
                        upd {x.upd_rx ?? "–"} / {x.upd_tx ?? "–"}
                      </span>
                    </td>
                    <td className="mono muted" style={{ whiteSpace: "normal", overflowWrap: "anywhere", maxWidth: 260 }}>
                      {polLines.length ? polLines.map((line, i) => <div key={i}>{line}</div>) : "–"}
                    </td>
                    <td className="act">
                      {locked ? (
                        <span className="lock" title={t.common.protectedLabel}>
                          <LockIcon />
                        </span>
                      ) : (
                        <>
                          <button
                            type="button"
                            className="btn sm"
                            disabled={Boolean(pending)}
                            onClick={() => openBgpModal(x)}
                          >
                            {t.common.edit}
                          </button>
                          <button
                            type="button"
                            className="btn sm danger"
                            disabled={Boolean(pending)}
                            onClick={() => openBgpDelete(x)}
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
                  {t.bgp.noMatch}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
};

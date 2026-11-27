import React, { useEffect, useMemo, useState } from "react";
import { KpiCard } from "../components/KpiCard";
import { Select } from "../components/Select";
import { useConsole } from "../context/ConsoleContext";
import type { InterfaceItem, NatData } from "../types";
import { fmtClock } from "../utils/format";

const DstNatForm: React.FC<{
  instances: string[];
  vrfs: string[];
  interfaces: InterfaceItem[];
  protectedIfs: Set<string>;
  setPayload: (payload: unknown, resetPlan?: boolean) => void;
}> = ({ instances, vrfs, interfaces, protectedIfs, setPayload }) => {
  const { lang } = useConsole();
  const en = lang === "en";
  const ifOpts = useMemo(
    () =>
      interfaces
        .filter((i) => i.type !== "NULL" && !i.trunk && !protectedIfs.has(i.name) && i.ipv4.length)
        .map((i) => [i.name, `${i.name} (${i.ipv4[0]})`]),
    [interfaces, protectedIfs],
  );
  const vrfOpts = useMemo(() => vrfs.filter((v) => !v.startsWith("__")), [vrfs]);

  const [instance, setInstance] = useState(instances[0] || "");
  const [mode, setMode] = useState("port");
  const [protocol, setProtocol] = useState("tcp");
  const [gType, setGType] = useState("unnumbered");
  const [gIf, setGIf] = useState(ifOpts[0]?.[0] || "");
  const [gIp, setGIp] = useState("");
  const [gPort, setGPort] = useState("");
  const [iIp, setIIp] = useState("");
  const [iPort, setIPort] = useState("");
  const [vrf, setVrf] = useState("_public_");
  const [extendable, setExtendable] = useState(false);

  const isPort = mode === "port";
  const effectiveGType = !isPort && gType === "unnumbered" ? "ip" : gType;
  const useUnnumbered = isPort && effectiveGType === "unnumbered";

  useEffect(() => {
    setPayload({
      action: "create_dst",
      instance,
      mode,
      protocol,
      global_type: effectiveGType,
      global_if: gIf,
      global_ip: gIp.trim(),
      global_port: gPort.trim(),
      inside_ip: iIp.trim(),
      inside_port: iPort.trim(),
      vrf,
      extendable,
    });
  }, [effectiveGType, extendable, gIf, gIp, gPort, iIp, iPort, instance, mode, protocol, setPayload, vrf]);

  return (
    <>
      <label htmlFor="n_inst">NAT Instance</label>
      <Select id="n_inst" value={instance} onChange={(e) => setInstance(e.target.value)}>
        {instances.map((x) => (
          <option key={x} value={x}>
            {x}
          </option>
        ))}
      </Select>

      <label htmlFor="n_mode">Mode</label>
      <Select
        id="n_mode"
        value={mode}
        onChange={(e) => {
          setMode(e.target.value);
          if (e.target.value !== "port" && gType === "unnumbered") setGType("ip");
        }}
      >
        <option value="port">{en ? "Port Forwarding (TCP/UDP)" : "Port Forwarding (TCP/UDP)"}</option>
        <option value="static">{en ? "1:1 Static IP (no port)" : "1:1 Static IP (tanpa port)"}</option>
      </Select>

      {isPort ? (
        <>
          <label htmlFor="n_proto">{en ? "Protocol" : "Protokol"}</label>
          <Select id="n_proto" value={protocol} onChange={(e) => setProtocol(e.target.value)}>
            <option value="tcp">TCP</option>
            <option value="udp">UDP</option>
          </Select>
        </>
      ) : null}

      <label htmlFor="n_gtype">{en ? "Global Address" : "Alamat Global"}</label>
      <Select id="n_gtype" value={effectiveGType} onChange={(e) => setGType(e.target.value)}>
        <option value="unnumbered">
          {en ? "Unnumbered interface (uplink interface IP)" : "Unnumbered interface (IP interface uplink)"}
        </option>
        <option value="ip">{en ? "Explicit public IPv4" : "IPv4 publik eksplisit"}</option>
      </Select>

      {useUnnumbered ? (
        <>
          <label htmlFor="n_gif">{en ? "Global Interface" : "Interface Global"}</label>
          <Select id="n_gif" value={gIf} onChange={(e) => setGIf(e.target.value)}>
            {ifOpts.map(([v, label]) => (
              <option key={v} value={v}>
                {label}
              </option>
            ))}
          </Select>
        </>
      ) : (
        <>
          <label htmlFor="n_gip">{en ? "Global IPv4" : "IPv4 Global"}</label>
          <input
            id="n_gip"
            value={gIp}
            onChange={(e) => setGIp(e.target.value)}
            placeholder={en ? "Public IP other than interface IP" : "IP publik selain IP interface"}
          />
        </>
      )}

      {isPort ? (
        <>
          <label htmlFor="n_gport">{en ? "Global Port (External)" : "Port Global (Luar)"}</label>
          <input
            id="n_gport"
            inputMode="numeric"
            value={gPort}
            onChange={(e) => setGPort(e.target.value)}
            placeholder="1–65535 (8443)"
          />
        </>
      ) : null}

      <label htmlFor="n_iip">{en ? "Inside IPv4" : "IPv4 Internal"}</label>
      <input id="n_iip" value={iIp} onChange={(e) => setIIp(e.target.value)} placeholder="10.90.80.2" />

      {isPort ? (
        <>
          <label htmlFor="n_iport">{en ? "Inside Port" : "Port Internal"}</label>
          <input
            id="n_iport"
            inputMode="numeric"
            value={iPort}
            onChange={(e) => setIPort(e.target.value)}
            placeholder="1–65535 (443)"
          />
        </>
      ) : null}

      <label htmlFor="n_vrf">{en ? "Inside VRF" : "VRF Internal"}</label>
      <Select id="n_vrf" value={vrf} onChange={(e) => setVrf(e.target.value)}>
        {vrfOpts.map((v) => (
          <option key={v} value={v}>
            {v}
          </option>
        ))}
      </Select>

      {isPort ? (
        <>
          <label>{en ? "Options" : "Opsi"}</label>
          <label className="chk">
            <input type="checkbox" checked={extendable} onChange={(e) => setExtendable(e.target.checked)} /> extendable (
            {en ? "allow multiple servers" : "izinkan multi-server"})
          </label>
        </>
      ) : null}
    </>
  );
};

const SrcNatForm: React.FC<{
  instances: string[];
  interfaces: InterfaceItem[];
  protectedIfs: Set<string>;
  setPayload: (payload: unknown, resetPlan?: boolean) => void;
}> = ({ instances, interfaces, protectedIfs, setPayload }) => {
  const { lang } = useConsole();
  const en = lang === "en";
  const ifOpts = useMemo(
    () =>
      interfaces
        .filter((i) => i.type !== "NULL" && !i.trunk && !protectedIfs.has(i.name) && i.ipv4.length)
        .map((i) => [i.name, `${i.name} (${i.ipv4[0]})`]),
    [interfaces, protectedIfs],
  );

  const [instance, setInstance] = useState(instances[0] || "NAT_OUT");
  const [outIf, setOutIf] = useState(ifOpts[0]?.[0] || "");
  const [sourceCidr, setSourceCidr] = useState("");
  const [acl, setAcl] = useState("");
  const [poolType, setPoolType] = useState("unnumbered");
  const [poolIf, setPoolIf] = useState(ifOpts[0]?.[0] || "");
  const [poolDirty, setPoolDirty] = useState(false);
  const [startIp, setStartIp] = useState("");
  const [endIp, setEndIp] = useState("");
  const [prec, setPrec] = useState("0");

  const existingInst = instances.includes(instance.trim());
  const useUnn = poolType === "unnumbered";

  useEffect(() => {
    setPayload({
      action: "create_src",
      instance: instance.trim(),
      out_if: outIf,
      source_cidr: sourceCidr.trim(),
      acl: acl.trim(),
      pool_type: poolType,
      pool_if: poolIf,
      start_ip: startIp.trim(),
      end_ip: endIp.trim(),
      precedence: prec.trim(),
    });
  }, [acl, endIp, instance, outIf, poolIf, poolType, prec, setPayload, sourceCidr, startIp]);

  return (
    <>
      <label htmlFor="s_inst">NAT Instance</label>
      <input id="s_inst" value={instance} onChange={(e) => setInstance(e.target.value)} placeholder="NAT_ET500" />
      <div className="hint">
        {en ? "Select an existing name or enter a new name to create one." : "Gunakan nama yang sudah ada atau nama baru untuk membuat instance."}
      </div>

      <label htmlFor="s_if">{en ? "Egress Interface" : "Interface Keluar"}</label>
      <Select
        id="s_if"
        value={outIf}
        onChange={(e) => {
          setOutIf(e.target.value);
          if (!poolDirty) setPoolIf(e.target.value);
        }}
      >
        {ifOpts.map(([v, label]) => (
          <option key={v} value={v}>
            {label}
          </option>
        ))}
      </Select>

      <label htmlFor="s_src">{en ? "Source Prefix (CIDR)" : "Prefix Sumber (CIDR)"}</label>
      <input
        id="s_src"
        value={sourceCidr}
        onChange={(e) => setSourceCidr(e.target.value)}
        placeholder="10.90.80.0/30"
      />

      <label htmlFor="s_acl">{en ? "ACL Number" : "Nomor ACL"}</label>
      <input
        id="s_acl"
        inputMode="numeric"
        value={acl}
        onChange={(e) => setAcl(e.target.value)}
        placeholder={en ? "3000–3999 (blank = auto)" : "3000–3999 (kosong = otomatis)"}
      />

      {!existingInst ? (
        <>
          <label htmlFor="s_ptype">NAT Pool</label>
          <Select id="s_ptype" value={poolType} onChange={(e) => setPoolType(e.target.value)}>
            <option value="unnumbered">
              {en ? "Unnumbered interface (follow uplink IP)" : "Unnumbered interface (ikut IP uplink)"}
            </option>
            <option value="range">{en ? "Public IP range" : "Rentang IP publik"}</option>
          </Select>

          {useUnn ? (
            <>
              <label htmlFor="s_pif">{en ? "Pool Interface" : "Interface Pool"}</label>
              <Select
                id="s_pif"
                value={poolIf}
                onChange={(e) => {
                  setPoolDirty(true);
                  setPoolIf(e.target.value);
                }}
              >
                {ifOpts.map(([v, label]) => (
                  <option key={v} value={v}>
                    {label}
                  </option>
                ))}
              </Select>
            </>
          ) : (
            <>
              <label htmlFor="s_sip">{en ? "Pool Start IP" : "IP Awal Pool"}</label>
              <input id="s_sip" value={startIp} onChange={(e) => setStartIp(e.target.value)} placeholder="x.x.x.x" />

              <label htmlFor="s_eip">{en ? "Pool End IP" : "IP Akhir Pool"}</label>
              <input
                id="s_eip"
                value={endIp}
                onChange={(e) => setEndIp(e.target.value)}
                placeholder={en ? "Blank = single IP" : "Kosong = sama dengan IP awal"}
              />
            </>
          )}
        </>
      ) : null}

      <label htmlFor="s_prec">Precedence</label>
      <input id="s_prec" inputMode="numeric" value={prec} onChange={(e) => setPrec(e.target.value)} placeholder="0–255" />
    </>
  );
};

const DstDeleteBody: React.FC<{
  srv: NatData["servers"][number];
  setPayload: (payload: unknown, resetPlan?: boolean) => void;
}> = ({ srv, setPayload }) => {
  const { lang } = useConsole();
  useEffect(() => {
    setPayload({ action: "delete_dst", id: srv.id }, false);
  }, [setPayload, srv.id]);

  return (
    <div style={{ gridColumn: "1 / -1" }}>
      {lang === "en" ? "Rule" : "Aturan"} <pre className="xml">{srv.raw}</pre>{" "}
      {lang === "en" ? "in instance" : "pada instance"} <b className="mono">{srv.instance}</b>{" "}
      {lang === "en" ? "will be deleted." : "akan dihapus."}
    </div>
  );
};

const SrcDeleteBody: React.FC<{
  bind: NatData["binds"][number];
  setPayload: (payload: unknown, resetPlan?: boolean) => void;
}> = ({ bind, setPayload }) => {
  const { lang } = useConsole();
  useEffect(() => {
    setPayload({ action: "delete_bind", id: bind.id }, false);
  }, [bind.id, setPayload]);

  return (
    <div style={{ gridColumn: "1 / -1" }}>
      {lang === "en" ? "Binding" : "Binding"}{" "}
      <b className="mono">
        nat bind acl {bind.acl} instance {bind.instance}
      </b>{" "}
      {lang === "en" ? "on" : "pada"} <b className="mono">{bind.interface}</b>{" "}
      {lang === "en"
        ? "will be unbound. The instance and ACL will remain configured."
        : "akan dicabut. Instance dan ACL terkait tetap dipertahankan."}
    </div>
  );
};

export const NatTab: React.FC = () => {
  const { nat, loadingNat, loadNat, pending, interfaces, protectedIfs, ensureVrfs, toast, openDialog, lang, t } =
    useConsole();
  const [filter, setFilter] = useState("");
  const q = filter.trim().toLowerCase();

  const S = nat?.servers || [];
  const B = nat?.binds || [];
  const I = nat?.instances || [];

  const dstRows = useMemo(
    () =>
      S.filter(
        (s) =>
          !q ||
          [s.instance, s.protocol, s.global_ip, s.global_if, s.global_resolved, s.global_port, s.inside_ip, s.inside_port, s.vrf, s.raw]
            .join(" ")
            .toLowerCase()
            .includes(q),
      ),
    [S, q],
  );
  const srcRows = useMemo(
    () => B.filter((b) => !q || [b.interface, b.acl, b.instance, ...(b.rules || [])].join(" ").toLowerCase().includes(q)),
    [B, q],
  );

  const openDstCreate = async () => {
    const insts = I.map((x) => x.name);
    if (!insts.length) {
      toast(t.nat.needInstToast, "warn", 6000);
      return;
    }
    const vrfData = await ensureVrfs().catch(() => ["_public_"]);
    openDialog({
      title: t.nat.dstCreateTitle,
      mode: "create",
      api: "/api/nat",
      render: ({ setPayload }) => (
        <DstNatForm
          instances={insts}
          vrfs={vrfData}
          interfaces={interfaces}
          protectedIfs={protectedIfs}
          setPayload={setPayload}
        />
      ),
    });
  };

  const openSrcCreate = () => {
    const insts = I.map((x) => x.name);
    openDialog({
      title: t.nat.srcCreateTitle,
      mode: "create",
      api: "/api/nat",
      render: ({ setPayload }) => (
        <SrcNatForm instances={insts} interfaces={interfaces} protectedIfs={protectedIfs} setPayload={setPayload} />
      ),
    });
  };

  return (
    <section className="view">
      <div className="cards">
        <KpiCard label={t.nat.kpiInstances} value={I.length} sub={t.nat.kpiInstancesSub} tone="acc" />
        <KpiCard label={t.nat.kpiDst} value={S.length} sub={t.nat.kpiDstSub} tone="acc" />
        <KpiCard label={t.nat.kpiSrc} value={B.length} sub={t.nat.kpiSrcSub} tone="acc" />
        <KpiCard
          label={t.nat.kpiSessions}
          value={nat?.session_total ?? 0}
          sub={`Server-map: ${nat?.server_map_total ?? 0}`}
          tone="ok"
        />
      </div>

      <div className="panel" style={{ marginBottom: 16 }}>
        <div className="ph">
          <h3>
            {t.nat.dstTitle} (<code>nat server</code>)
          </h3>
          <span className="grow" />
          <span className="muted" style={{ fontSize: 12 }}>
            {nat?.fetched ? `${t.common.dataPrefix} ${fmtClock(nat.fetched, lang)}` : ""}
          </span>
        </div>
        <div className="pb">
          <div className="toolbar">
            <input
              type="search"
              placeholder={t.nat.searchPlaceholder}
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
            />
            <span className="sp" />
            <button type="button" className="btn" disabled={loadingNat} onClick={() => loadNat(true)}>
              {loadingNat ? t.common.loading : t.common.refresh}
            </button>
            <button type="button" className="btn primary" disabled={Boolean(pending)} onClick={openDstCreate}>
              {t.nat.addDstBtn}
            </button>
          </div>
          <div className="tablewrap" style={{ boxShadow: "none" }}>
            <table>
              <thead>
                <tr>
                  <th>{t.nat.colInstance}</th>
                  <th>{t.nat.colModeProto}</th>
                  <th>{t.nat.colGlobal}</th>
                  <th>{t.nat.colInside}</th>
                  <th>{t.nat.colVrfOpts}</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {!nat ? (
                  <tr className="skel">
                    <td colSpan={6} />
                  </tr>
                ) : dstRows.length ? (
                  dstRows.map((s) => {
                    const gHost =
                      s.global_type === "unnumbered"
                        ? `unnumbered ${s.global_if}${s.global_resolved ? ` (${s.global_resolved})` : ""}`
                        : s.global_ip || "–";
                    const gStr = s.mode === "port" ? `${gHost} : ${s.global_port}` : gHost;
                    const iStr = s.mode === "port" ? `${s.inside_ip} : ${s.inside_port}` : s.inside_ip || "–";
                    const opts = [s.vrf !== "_public_" ? `VRF ${s.vrf}` : "", s.extendable ? "extendable" : ""]
                      .filter(Boolean)
                      .join(" · ");

                    return (
                      <tr key={s.id}>
                        <td className="mono">{s.instance}</td>
                        <td>
                          {s.mode === "port" ? (
                            <span className="pill up">{s.protocol}</span>
                          ) : (
                            <span className="pill warn">1:1 static</span>
                          )}
                        </td>
                        <td className="mono wrap">{gStr}</td>
                        <td className="mono wrap">{iStr}</td>
                        <td className="muted wrap">{opts || "–"}</td>
                        <td className="act">
                          <button
                            type="button"
                            className="btn sm danger"
                            disabled={Boolean(pending)}
                            onClick={() =>
                              openDialog({
                                title: t.nat.dstDeleteTitle,
                                mode: "delete",
                                api: "/api/nat",
                                render: ({ setPayload }) => <DstDeleteBody srv={s} setPayload={setPayload} />,
                              })
                            }
                          >
                            {t.common.delete}
                          </button>
                        </td>
                      </tr>
                    );
                  })
                ) : (
                  <tr>
                    <td colSpan={6} className="empty">
                      {S.length ? t.nat.noDstMatch : t.nat.noDst}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <div className="panel" style={{ marginBottom: 16 }}>
        <div className="ph">
          <h3>
            {t.nat.srcTitle} (<code>nat bind</code>)
          </h3>
          <span className="grow" />
          <button type="button" className="btn primary sm" disabled={Boolean(pending)} onClick={openSrcCreate}>
            {t.nat.addSrcBtn}
          </button>
        </div>
        <div className="pb">
          <div className="tablewrap" style={{ boxShadow: "none" }}>
            <table>
              <thead>
                <tr>
                  <th>{t.nat.colOutIf}</th>
                  <th>{t.nat.colAclRule}</th>
                  <th>{t.nat.colInstance}</th>
                  <th>{t.nat.colPool}</th>
                  <th className="num">{t.nat.colPrecedence}</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {!nat ? (
                  <tr className="skel">
                    <td colSpan={6} />
                  </tr>
                ) : srcRows.length ? (
                  srcRows.map((b) => {
                    const pools =
                      (b.pools || [])
                        .map((p) => (p.type === "unnumbered" ? `unnumbered ${p.interface}` : `${p.start_ip}–${p.end_ip}`))
                        .join(", ") || "–";
                    return (
                      <tr key={b.id}>
                        <td className="mono">
                          {b.interface}
                          <span className="tinfo">{(b.if_ips || []).join(", ") || t.nat.noIpLabel}</span>
                        </td>
                        <td className="mono wrap">
                          ACL {b.acl}
                          <span className="tinfo">
                            {b.rules?.length
                              ? b.rules.map((rl, i) => (
                                  <React.Fragment key={i}>
                                    {i > 0 ? <br /> : null}
                                    {rl}
                                  </React.Fragment>
                                ))
                              : "–"}
                          </span>
                        </td>
                        <td className="mono">{b.instance}</td>
                        <td className="mono wrap">{pools}</td>
                        <td className="num">{b.precedence ?? 0}</td>
                        <td className="act">
                          <button
                            type="button"
                            className="btn sm danger"
                            disabled={Boolean(pending)}
                            onClick={() =>
                              openDialog({
                                title: t.nat.srcDeleteTitle,
                                mode: "delete",
                                api: "/api/nat",
                                render: ({ setPayload }) => <SrcDeleteBody bind={b} setPayload={setPayload} />,
                              })
                            }
                          >
                            {t.common.remove}
                          </button>
                        </td>
                      </tr>
                    );
                  })
                ) : (
                  <tr>
                    <td colSpan={6} className="empty">
                      {B.length ? t.nat.noSrcMatch : t.nat.noSrc}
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
          <h3>{t.nat.instTitle}</h3>
        </div>
        <div className="pb">
          <div className="tablewrap" style={{ boxShadow: "none" }}>
            <table>
              <thead>
                <tr>
                  <th>{t.nat.colInstance}</th>
                  <th className="num">ID</th>
                  <th>{t.nat.colPoolGroup}</th>
                  <th className="num">{t.nat.colDstCount}</th>
                </tr>
              </thead>
              <tbody>
                {!nat ? (
                  <tr className="skel">
                    <td colSpan={4} />
                  </tr>
                ) : I.length ? (
                  I.map((x) => (
                    <tr key={x.name}>
                      <td className="mono">{x.name}</td>
                      <td className="num">{x.id}</td>
                      <td className="mono">
                        {x.pools?.length
                          ? x.pools.map((p, i) => (
                              <React.Fragment key={i}>
                                {i > 0 ? <br /> : null}
                                {p.name} (id {p.group_id}):{" "}
                                {p.type === "unnumbered" ? `unnumbered ${p.interface}` : `${p.start_ip}–${p.end_ip}`}
                              </React.Fragment>
                            ))
                          : "–"}
                      </td>
                      <td className="num">{(x.servers || []).length}</td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={4} className="empty">
                      {t.nat.noInst}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <p className="muted" style={{ fontSize: 12, marginTop: 12 }}>
            {t.nat.footerNote}
          </p>
        </div>
      </div>
    </section>
  );
};

import React, { useMemo } from "react";
import { CheckCircleIcon } from "../components/Icons";
import { KpiCard } from "../components/KpiCard";
import { RoutersDrawer } from "../components/RoutersDrawer";
import { SaveStartupDrawer } from "../components/SaveStartupDrawer";
import { useConsole } from "../context/ConsoleContext";
import { computeAlerts } from "../utils/alerts";
import { bps, speed, uptime } from "../utils/format";

export const HomeTab: React.FC = () => {
  const {
    routers,
    activeRouter,
    switchRouter,
    loadRouters,
    openDialog,
    system,
    interfaces,
    bgp,
    gw,
    staticRoutes,
    arp,
    res,
    startup,
    pending,
    auditRecent,
    goto,
    tab,
    lang,
    t,
  } = useConsole();

  const physCount = useMemo(() => interfaces.filter((i) => i.physical).length, [interfaces]);
  const upCount = useMemo(() => interfaces.filter((i) => i.oper === "up").length, [interfaces]);
  const peers = bgp?.peers || [];
  const estPeers = useMemo(() => peers.filter((p) => p.state === "established").length, [peers]);
  const gwTests = gw?.tests || [];
  const gwUp = useMemo(() => gwTests.filter((x) => x.health === "up").length, [gwTests]);
  const staticActive = useMemo(() => staticRoutes.filter((r) => r.active).length, [staticRoutes]);
  const incompleteArp = useMemo(() => arp.filter((e) => !e.mac).length, [arp]);
  const rs = res?.summary || {};

  const alerts = useMemo(
    () => computeAlerts({ interfaces, bgp, gw, staticRoutes, arp, res, startup, pending, currentTab: tab, t }),
    [arp, bgp, gw, interfaces, pending, res, startup, staticRoutes, t, tab],
  );

  const topIfs = useMemo(() => {
    const activeIf = interfaces.filter((i) => i.bandwidth && (i.in_bps || 0) + (i.out_bps || 0) > 0);
    const pool = activeIf.length ? activeIf : interfaces.filter((i) => i.bandwidth);
    return [...pool]
      .map((i) => ({
        i,
        u: Math.max(parseFloat(String(i.in_use ?? 0)) || 0, parseFloat(String(i.out_use ?? 0)) || 0),
      }))
      .sort(
        (a, b) =>
          b.u - a.u || (b.i.in_bps || 0) + (b.i.out_bps || 0) - ((a.i.in_bps || 0) + (a.i.out_bps || 0)),
      )
      .slice(0, 6);
  }, [interfaces]);

  const openRouters = () => {
    loadRouters();
    openDialog({
      title: t.routers.modalTitle,
      mode: "routers",
      api: "/api/routers",
      render: ({ close }) => <RoutersDrawer close={close} />,
    });
  };

  const openSave = () => {
    openDialog({
      title: t.saveStartup.modalTitle,
      mode: "save",
      api: "/api/config/save",
      render: ({ close }) => <SaveStartupDrawer close={close} />,
    });
  };

  const devKvs: Array<[string, string]> = system
    ? [
        [t.home.kvDevice, system.product_name || "–"],
        [t.home.kvNetconfAddr, system.host || "–"],
        [t.home.kvVrpVersion, system.product_version || "–"],
        [t.home.kvPatch, system.patch_version || "–"],
        [t.home.kvEsn, system.esn || "–"],
        [t.home.kvUptime, uptime(system.sys_uptime, lang) || "–"],
        [t.home.kvLocation, system.sys_location || "–"],
      ]
    : [];

  return (
    <section className="view">
      {routers.length > 1 ? (
        <div className="rbar" style={{ marginBottom: 12 }}>
          <span className="muted" style={{ fontSize: 12, fontWeight: 600 }}>
            {t.home.routerFleet(routers.length)}
          </span>
          {routers.map((r) => (
            <button
              key={r.id}
              type="button"
              className={`chipbtn ${r.id === activeRouter ? "active" : ""}`}
              onClick={() => switchRouter(r.id)}
            >
              {r.pending ? "⚠ " : ""}
              {r.name} <span className="muted mono">{r.host}</span>
            </button>
          ))}
          <button type="button" className="btn sm" onClick={openRouters}>
            {t.home.manageShort}
          </button>
        </div>
      ) : null}

      {devKvs.length ? (
        <div className="devsummary">
          {devKvs.map(([k, v]) => (
            <div key={k} className="kv">
              <span>{k}</span>
              <b title={v}>{v}</b>
            </div>
          ))}
        </div>
      ) : null}

      <div className="cards">
        <KpiCard
          label={t.home.kpiCpuMem}
          value={
            rs.cpu_max != null ? (
              <>
                {rs.cpu_max}%{" "}
                <span className="muted" style={{ fontSize: 14 }}>
                  / {rs.mem_max ?? "–"}%
                </span>
              </>
            ) : (
              "–"
            )
          }
          sub={t.home.kpiResSub(rs.temp_max, rs.storage_max)}
          tone={(rs.cpu_max ?? 0) >= 85 || (rs.mem_max ?? 0) >= 85 || rs.abnormal_sensors ? "bad" : "ok"}
          pct={rs.cpu_max || 0}
          onClick={() => goto("resource")}
        />

        <KpiCard
          label={t.home.kpiIfUp}
          value={
            interfaces.length ? (
              <>
                {upCount}
                <span className="muted" style={{ fontSize: 14 }}>
                  {" "}
                  / {interfaces.length}
                </span>
              </>
            ) : (
              "–"
            )
          }
          sub={t.home.kpiPhysPorts(physCount)}
          tone="acc"
          pct={interfaces.length ? (100 * upCount) / interfaces.length : 0}
          onClick={() => goto("if")}
        />

        <KpiCard
          label={t.home.kpiBgpEst}
          value={
            bgp ? (
              <>
                {estPeers}
                <span className="muted" style={{ fontSize: 14 }}>
                  {" "}
                  / {peers.length}
                </span>
              </>
            ) : (
              "–"
            )
          }
          sub={bgp ? `AS ${bgp.as || "–"}` : undefined}
          tone={estPeers < peers.length ? "bad" : "ok"}
          pct={peers.length ? (100 * estPeers) / peers.length : 0}
          onClick={() => goto("bgp")}
        />

        <KpiCard
          label={t.home.kpiGwCheck}
          value={
            gw ? (
              <>
                {gwUp}
                <span className="muted" style={{ fontSize: 14 }}>
                  {" "}
                  / {gwTests.length}
                </span>
              </>
            ) : (
              "–"
            )
          }
          sub={t.home.kpiGwSub}
          tone={gwUp < gwTests.length ? "bad" : "ok"}
          pct={gwTests.length ? (100 * gwUp) / gwTests.length : 0}
          onClick={() => goto("gw")}
        />

        <KpiCard
          label={t.home.kpiStaticActive}
          value={
            staticRoutes.length ? (
              <>
                {staticActive}
                <span className="muted" style={{ fontSize: 14 }}>
                  {" "}
                  / {staticRoutes.length}
                </span>
              </>
            ) : (
              "–"
            )
          }
          sub={t.home.kpiStaticSub}
          tone={staticActive < staticRoutes.length ? "warn" : "ok"}
          pct={staticRoutes.length ? (100 * staticActive) / staticRoutes.length : 0}
          onClick={() => goto("route")}
        />

        <KpiCard
          label={t.home.kpiArpNd}
          value={arp.length || "–"}
          sub={t.home.kpiArpUnresolved(incompleteArp)}
          tone="acc"
          onClick={() => goto("arp")}
        />
      </div>

      <div className="grid2">
        <div className="panel">
          <div className="ph">
            <h3>{t.home.attentionTitle}</h3>
            <span className="grow" />
            <span className="muted" style={{ fontSize: 12 }}>
              {alerts.length ? t.home.attentionCount(alerts.length) : t.common.normal}
            </span>
          </div>
          <ul className="alerts">
            {alerts.length ? (
              alerts.slice(0, 12).map((a, idx) => (
                <li
                  key={idx}
                  onClick={() => {
                    if (a.act === "open-save") openSave();
                    else if (a.go) goto(a.go);
                  }}
                >
                  <span className={`sev ${a.sev}`} />
                  <span className="cat">{a.cat}</span>
                  <div>
                    <div>{a.text}</div>
                    {a.sub ? (
                      <div className="muted" style={{ fontSize: 12 }}>
                        {a.sub}
                      </div>
                    ) : null}
                  </div>
                </li>
              ))
            ) : (
              <li className="ok-all">
                <CheckCircleIcon />
                <span>{t.home.allHealthy}</span>
              </li>
            )}
          </ul>
        </div>

        <div className="panel">
          <div className="ph">
            <h3>{t.home.topIfTitle}</h3>
            <span className="grow" />
            <span className="muted" style={{ fontSize: 11.5 }}>
              {t.home.topIfSub}
            </span>
          </div>
          <table className="toplist">
            <tbody>
              {topIfs.length ? (
                topIfs.map(({ i, u }) => (
                  <tr key={i.name}>
                    <td className="mono">
                      {i.name}
                      <span className="tinfo">{i.description || speed(i.bandwidth)}</span>
                    </td>
                    <td style={{ width: "42%" }}>
                      <div className="bar">
                        <i
                          className={u >= 90 ? "crit" : u >= 70 ? "hi" : ""}
                          style={{ width: `${u > 0 ? Math.max(u, 1) : 0}%` }}
                        />
                      </div>
                      <span className="tinfo">{u.toFixed(1)}%</span>
                    </td>
                    <td className="num mono" style={{ fontSize: 11.5 }}>
                      {bps(i.in_bps)} ↓
                      <br />
                      {bps(i.out_bps)} ↑
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td className="empty">{t.home.noIfData}</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="panel">
        <div className="ph">
          <h3>{t.home.recentAuditTitle}</h3>
          <span className="grow" />
          <button type="button" className="btn sm" onClick={() => goto("audit")}>
            {t.home.viewAuditBtn}
          </button>
        </div>
        <ul className="timeline">
          {auditRecent.length ? (
            auditRecent.map((e, idx) => (
              <li key={idx}>
                <span className="tm">{(e.time || "").slice(5, 16)}</span>
                <div>
                  <span className={`ev ${e.event}`}>{e.event}</span>
                  {e.summary}
                </div>
              </li>
            ))
          ) : (
            <li className="muted" style={{ padding: "14px 16px" }}>
              {t.home.noRecentAudit}
            </li>
          )}
        </ul>
      </div>
    </section>
  );
};

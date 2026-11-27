import React, { useMemo, useState } from "react";
import { KpiCard } from "../components/KpiCard";
import { SensorStatePill } from "../components/StatusPill";
import { useConsole } from "../context/ConsoleContext";
import { fmtClock, fmtKB, uptime } from "../utils/format";

const PctBar: React.FC<{ pct?: number | null }> = ({ pct }) => {
  if (pct == null) return <span className="muted">–</span>;
  const cls = pct >= 90 ? "crit" : pct >= 75 ? "hi" : "";
  return (
    <div style={{ minWidth: 110 }}>
      <div className="bar">
        <i className={cls} style={{ width: `${Math.max(pct, 1)}%` }} />
      </div>
      <span className="tinfo mono">{pct}%</span>
    </div>
  );
};

export const ResourceTab: React.FC = () => {
  const { res, loadingRes, loadResources, lang, t } = useConsole();
  const [filter, setFilter] = useState("");
  const q = filter.trim().toLowerCase();

  const rs = res?.summary || {};
  const abn = rs.abnormal_sensors || 0;

  const boards = useMemo(
    () => (res?.boards || []).filter((b) => !q || JSON.stringify(b).toLowerCase().includes(q)),
    [res, q],
  );
  const temps = useMemo(
    () => (res?.temperatures || []).filter((x) => !q || JSON.stringify(x).toLowerCase().includes(q)),
    [res, q],
  );
  const fans = useMemo(
    () => (res?.fans || []).filter((f) => !q || JSON.stringify(f).toLowerCase().includes(q)),
    [res, q],
  );
  const psus = useMemo(
    () => (res?.power_supplies || []).filter((p) => !q || JSON.stringify(p).toLowerCase().includes(q)),
    [res, q],
  );
  const volts = useMemo(
    () => (res?.voltages || []).filter((v) => !q || JSON.stringify(v).toLowerCase().includes(q)),
    [res, q],
  );
  const storages = useMemo(
    () => (res?.storages || []).filter((c) => !q || JSON.stringify(c).toLowerCase().includes(q)),
    [res, q],
  );
  const chassis = useMemo(
    () => (res?.chassis || []).filter((c) => !q || JSON.stringify(c).toLowerCase().includes(q)),
    [res, q],
  );
  const tbls = useMemo(
    () => (res?.table_resources || []).filter((r) => !q || JSON.stringify(r).toLowerCase().includes(q)),
    [res, q],
  );

  return (
    <section className="view">
      <div className="cards">
        <KpiCard
          label={t.resource.kpiMaxCpu}
          value={rs.cpu_max != null ? `${rs.cpu_max}%` : "–"}
          sub={t.resource.kpiBoards((res?.boards || []).length)}
          tone={(rs.cpu_max ?? 0) >= 85 ? "bad" : (rs.cpu_max ?? 0) >= 70 ? "warn" : "ok"}
          pct={rs.cpu_max || 0}
        />
        <KpiCard
          label={t.resource.kpiMaxMem}
          value={rs.mem_max != null ? `${rs.mem_max}%` : "–"}
          sub={t.resource.kpiMemSub}
          tone={(rs.mem_max ?? 0) >= 85 ? "bad" : (rs.mem_max ?? 0) >= 75 ? "warn" : "ok"}
          pct={rs.mem_max || 0}
        />
        <KpiCard
          label={t.resource.kpiMaxTemp}
          value={rs.temp_max != null ? `${rs.temp_max}°C` : "–"}
          sub={t.resource.kpiSensors((res?.temperatures || []).length)}
          tone={(rs.temp_max ?? 0) >= 75 ? "warn" : "ok"}
        />
        <KpiCard
          label={t.resource.kpiStorage}
          value={rs.storage_max != null ? `${rs.storage_max}%` : "–"}
          sub={t.resource.kpiStorageSub((res?.storages || []).length)}
          tone={(rs.storage_max ?? 0) >= 90 ? "warn" : "acc"}
          pct={rs.storage_max || 0}
        />
        <KpiCard
          label={t.resource.kpiHwStatus}
          value={abn ? t.resource.kpiHwAnomalies(abn) : t.common.normal}
          sub={t.resource.kpiHwSub((res?.fans || []).length, (res?.power_supplies || []).length)}
          tone={abn ? "bad" : "ok"}
        />
      </div>

      <div className="toolbar">
        <input
          type="search"
          placeholder={t.resource.searchPlaceholder}
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        />
        <span className="sp" />
        <span className="muted" style={{ fontSize: 12 }}>
          {res?.fetched ? `${t.common.dataPrefix} ${fmtClock(res.fetched, lang)}` : ""}
        </span>
        <button type="button" className="btn" disabled={loadingRes} onClick={() => loadResources(true)}>
          {loadingRes ? t.common.loading : t.common.refresh}
        </button>
      </div>

      <div className="panel" style={{ marginBottom: 16 }}>
        <div className="ph">
          <h3>{t.resource.boardsTitle}</h3>
        </div>
        <div className="pb">
          <div className="tablewrap" style={{ boxShadow: "none" }}>
            <table>
              <thead>
                <tr>
                  <th>{t.resource.colSlot}</th>
                  <th>{t.resource.colBoard}</th>
                  <th>{t.resource.colRoleStatus}</th>
                  <th>{t.resource.colCpuUsage}</th>
                  <th>{t.resource.colMemUsage}</th>
                  <th>{t.resource.colFlashSdram}</th>
                  <th>{t.resource.colLastReset}</th>
                </tr>
              </thead>
              <tbody>
                {!res ? (
                  <tr className="skel">
                    <td colSpan={7} />
                  </tr>
                ) : boards.length ? (
                  boards.map((b, idx) => {
                    const hwMem = [
                      b.flash_mb != null ? `Flash ${b.flash_mb} MB` : "",
                      b.sdram_mb != null ? `SDRAM ${b.sdram_mb} MB` : "",
                      b.cfcard_mb != null ? `CF ${b.cfcard_mb} MB` : "",
                    ].filter(Boolean);
                    const memDetail =
                      b.mem_total_kb != null ? `${fmtKB(b.mem_used_kb)} / ${fmtKB(b.mem_total_kb)}` : "";
                    const resetLines = [b.last_reset_reason || "", b.last_reset_time || ""].filter(Boolean);
                    return (
                      <tr key={`${b.position}-${idx}`}>
                        <td className="mono">
                          <b>Slot {b.position}</b>
                        </td>
                        <td>
                          <span className="mono">{b.board_type || b.board_name || "–"}</span>
                          {b.up_time ? <span className="tinfo">uptime {uptime(b.up_time, lang)}</span> : null}
                        </td>
                        <td>
                          {b.role || "–"}{" "}
                          {b.registered === false ? (
                            <span className="pill down">unregistered</span>
                          ) : (
                            <span className="pill up">registered</span>
                          )}
                        </td>
                        <td>
                          <PctBar pct={b.cpu_usage} />
                          {b.cpu_state ? (
                            <span className="tinfo">
                              {b.cpu_state} (th {b.cpu_overload_threshold ?? "?"}%)
                            </span>
                          ) : null}
                        </td>
                        <td>
                          <PctBar pct={b.mem_usage} />
                          <span className="tinfo mono">
                            {memDetail}
                            {b.do_mem_usage != null ? ` · VRP ${b.do_mem_usage}%` : ""}
                          </span>
                        </td>
                        <td className="mono muted wrap">
                          {hwMem.length
                            ? hwMem.map((line, i) => (
                                <React.Fragment key={i}>
                                  {i > 0 ? <br /> : null}
                                  {line}
                                </React.Fragment>
                              ))
                            : "–"}
                        </td>
                        <td style={{ whiteSpace: "normal" }} className="muted">
                          {resetLines.length
                            ? resetLines.map((line, i) => (
                                <React.Fragment key={i}>
                                  {i > 0 ? <br /> : null}
                                  {line}
                                </React.Fragment>
                              ))
                            : "–"}
                        </td>
                      </tr>
                    );
                  })
                ) : (
                  <tr>
                    <td colSpan={7} className="empty">
                      {t.resource.noBoards}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <div className="grid2" style={{ marginBottom: 16 }}>
        <div className="panel">
          <div className="ph">
            <h3>{t.resource.tempTitle}</h3>
          </div>
          <div className="pb">
            <div className="tablewrap" style={{ boxShadow: "none" }}>
              <table>
                <thead>
                  <tr>
                    <th>{t.resource.colLocation}</th>
                    <th>{t.resource.colSensorBoard}</th>
                    <th className="num">{t.resource.colTemp}</th>
                    <th className="num">{t.resource.colThresholds}</th>
                    <th>{t.resource.colState}</th>
                  </tr>
                </thead>
                <tbody>
                  {!res ? (
                    <tr className="skel">
                      <td colSpan={5} />
                    </tr>
                  ) : temps.length ? (
                    temps.map((x, idx) => (
                      <tr key={`${x.position}-${x.channel ?? 0}-${idx}`}>
                        <td className="mono">
                          Slot {x.position} (ch {x.channel ?? 0})
                        </td>
                        <td className="mono">{x.pcb_name || "–"}</td>
                        <td className="num mono">
                          <b>{x.current != null ? `${x.current} °C` : "–"}</b>
                        </td>
                        <td className="num muted mono">
                          {x.minor ?? "–"} / {x.major ?? "–"} / {x.fatal ?? "–"} °C
                        </td>
                        <td>
                          <SensorStatePill state={x.state} />
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={5} className="empty">
                        {t.resource.noTemps}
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
            <h3>{t.resource.envTitle}</h3>
          </div>
          <div className="pb">
            <div className="tablewrap" style={{ boxShadow: "none" }}>
              <table>
                <thead>
                  <tr>
                    <th>{t.resource.colComponent}</th>
                    <th>{t.resource.colLocation}</th>
                    <th>{t.resource.colEnvDetails}</th>
                    <th>{t.resource.colState}</th>
                  </tr>
                </thead>
                <tbody>
                  {!res ? (
                    <tr className="skel">
                      <td colSpan={4} />
                    </tr>
                  ) : fans.length || psus.length || volts.length ? (
                    <>
                      {fans.map((f, idx) => (
                        <tr key={`fan-${idx}`}>
                          <td>Fan</td>
                          <td className="mono">Slot {f.position}</td>
                          <td className="mono">
                            {f.board_type || ""} · mode {f.work_mode || "–"} · speed{" "}
                            <b>{f.speed != null ? `${f.speed}%` : "–"}</b>
                          </td>
                          <td>
                            <SensorStatePill state={f.cable_state || "normal"} />
                          </td>
                        </tr>
                      ))}
                      {psus.map((ps, idx) => {
                        const envLines = (ps.environments || [])
                          .map((e) => {
                            const hasVolt = e.voltage && e.voltage !== "--" && e.voltage !== "–";
                            const hasPwr = e.power && e.power !== "--" && e.power !== "–";
                            const parts = [hasVolt ? `${e.voltage} V` : "", hasPwr ? `${e.power} W` : ""].filter(
                              Boolean,
                            );
                            const metrics = parts.join(" · ");
                            const validIdx = e.index != null && e.index >= 0 && e.index < 0xffffffff;
                            if (!metrics && !validIdx) return "";
                            return validIdx ? `PEM ${e.index}: ${metrics || "–"}` : metrics;
                          })
                          .filter(Boolean);
                        const psMeta = [ps.board_type || "", ps.work_mode ? `mode ${ps.work_mode}` : ""]
                          .filter(Boolean)
                          .join(" · ");
                        return (
                          <tr key={`psu-${idx}`}>
                            <td>PSU</td>
                            <td className="mono">Slot {ps.position}</td>
                            <td className="mono">
                              {envLines.length ? (
                                <>
                                  {psMeta ? (
                                    <>
                                      {psMeta}
                                      {" · "}
                                    </>
                                  ) : null}
                                  {envLines.map((line, i) => (
                                    <React.Fragment key={i}>
                                      {i > 0 ? <br /> : null}
                                      {line}
                                    </React.Fragment>
                                  ))}
                                </>
                              ) : (
                                psMeta || "–"
                              )}
                            </td>
                            <td>
                              <SensorStatePill state={ps.cable_state || "normal"} />
                            </td>
                          </tr>
                        );
                      })}
                      {volts.map((v, idx) => (
                        <tr key={`volt-${idx}`}>
                          <td>Voltage</td>
                          <td className="mono">
                            Slot {v.position} ch {v.channel ?? 0}
                          </td>
                          <td className="mono">
                            {v.pcb_name || ""}: <b>{v.current ?? "–"} V</b>{" "}
                            <span className="muted">(req {v.required ?? "–"} V)</span>
                          </td>
                          <td>
                            <SensorStatePill state={v.state} />
                          </td>
                        </tr>
                      ))}
                    </>
                  ) : (
                    <tr>
                      <td colSpan={4} className="empty">
                        {t.resource.noEnv}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>

      <div className="grid2">
        <div className="panel">
          <div className="ph">
            <h3>{t.resource.storageTitle}</h3>
          </div>
          <div className="pb">
            <div className="tablewrap" style={{ boxShadow: "none" }}>
              <table>
                <thead>
                  <tr>
                    <th>{t.resource.colLocation}</th>
                    <th>{t.resource.colStorageType}</th>
                    <th>{t.resource.colUsed}</th>
                    <th className="num">{t.resource.colTotal}</th>
                    <th className="num">{t.resource.colFree}</th>
                  </tr>
                </thead>
                <tbody>
                  {!res ? (
                    <tr className="skel">
                      <td colSpan={5} />
                    </tr>
                  ) : storages.length || chassis.length ? (
                    <>
                      {storages.map((c, idx) => (
                        <tr key={`cf-${idx}`}>
                          <td className="mono">CF Slot {c.position}</td>
                          <td className="mono">
                            {c.card_type || "cfcard"}
                            <span className="tinfo">SN {c.serial || "–"}</span>
                          </td>
                          <td>
                            <PctBar pct={c.usage_pct} />
                          </td>
                          <td className="num mono">{fmtKB(c.size_kb)}</td>
                          <td className="num mono">{fmtKB(c.free_kb)}</td>
                        </tr>
                      ))}
                      {chassis.map((ch, idx) => (
                        <tr key={`ch-${idx}`}>
                          <td className="mono">Chassis {ch.position}</td>
                          <td className="mono">
                            {ch.type || "–"}
                            <span className="tinfo">
                              {ch.board_num ?? 0} board · {ch.fan_num ?? 0} fan · {ch.power_num ?? 0} PSU
                            </span>
                          </td>
                          <td colSpan={3} className="muted">
                            {t.resource.chassisSlots(ch.slot_num ?? "–", ch.service_type || "–")}
                          </td>
                        </tr>
                      ))}
                    </>
                  ) : (
                    <tr>
                      <td colSpan={5} className="empty">
                        {t.resource.noStorage}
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
            <h3>{t.resource.fwdTitle}</h3>
          </div>
          <div className="pb">
            <div className="tablewrap" style={{ boxShadow: "none" }}>
              <table>
                <thead>
                  <tr>
                    <th>{t.resource.colSlot}</th>
                    <th>{t.resource.colResource}</th>
                    <th>{t.resource.colUsed}</th>
                    <th className="num">{t.resource.colAllocatedTotal}</th>
                    <th className="num">{t.resource.colAvailable}</th>
                  </tr>
                </thead>
                <tbody>
                  {!res ? (
                    <tr className="skel">
                      <td colSpan={5} />
                    </tr>
                  ) : tbls.length ? (
                    tbls.map((r, idx) => (
                      <tr key={`${r.slot}-${r.name}-${idx}`}>
                        <td className="mono">{r.slot}</td>
                        <td className="mono">{r.name}</td>
                        <td>
                          <PctBar pct={r.usage_pct} />
                        </td>
                        <td className="num mono">
                          {r.allocated ?? 0} / {r.total ?? 0}
                        </td>
                        <td className="num mono">{r.free ?? 0}</td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={5} className="empty">
                        {t.resource.noFwd}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};

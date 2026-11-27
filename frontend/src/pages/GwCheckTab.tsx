import React, { useEffect, useMemo, useState } from "react";
import { apiFetch } from "../api";
import { KpiCard } from "../components/KpiCard";
import { Select } from "../components/Select";
import { useConsole } from "../context/ConsoleContext";
import type { GwTest, InterfaceItem } from "../types";
import { fmtClock, fmtTime } from "../utils/format";

const GwCreateForm: React.FC<{
  vrfs: string[];
  interfaces: InterfaceItem[];
  protectedIfs: Set<string>;
  setPayload: (payload: unknown, resetPlan?: boolean) => void;
}> = ({ vrfs, interfaces, protectedIfs, setPayload }) => {
  const { lang } = useConsole();
  const en = lang === "en";
  const vrfOpts = useMemo(() => vrfs.filter((v) => !v.startsWith("__")), [vrfs]);
  const ifOpts = useMemo(
    () => interfaces.filter((i) => i.type !== "NULL" && !i.trunk && !protectedIfs.has(i.name)).map((i) => i.name),
    [interfaces, protectedIfs],
  );

  const [admin, setAdmin] = useState("admin");
  const [name, setName] = useState("");
  const [dest, setDest] = useState("");
  const [vrf, setVrf] = useState("_public_");
  const [source, setSource] = useState("");
  const [iface, setIface] = useState("");
  const [nexthop, setNexthop] = useState("");
  const [freq, setFreq] = useState("15");
  const [count, setCount] = useState("3");
  const [interval, setInterval] = useState("4");
  const [timeout, setTimeout] = useState("3");
  const [failPct, setFailPct] = useState("100");
  const [testFails, setTestFails] = useState("1");
  const [probeFails, setProbeFails] = useState("1");
  const [desc, setDesc] = useState("");
  const [startNow, setStartNow] = useState(true);

  const nhEnabled = vrf === "_public_" && !dest.includes(":");

  useEffect(() => {
    setPayload({
      action: "create",
      admin: admin.trim(),
      name: name.trim(),
      dest: dest.trim(),
      vrf,
      source: source.trim(),
      interface: iface,
      nexthop: nhEnabled ? nexthop.trim() : "",
      frequency: freq.trim(),
      probe_count: count.trim(),
      interval: interval.trim(),
      timeout: timeout.trim(),
      fail_percent: failPct.trim(),
      test_fails: testFails.trim(),
      probe_fails: probeFails.trim(),
      description: desc.trim(),
      start_now: startNow,
    });
  }, [
    admin,
    count,
    desc,
    dest,
    failPct,
    freq,
    iface,
    interval,
    name,
    nexthop,
    nhEnabled,
    probeFails,
    setPayload,
    source,
    startNow,
    testFails,
    timeout,
    vrf,
  ]);

  return (
    <>
      <label htmlFor="g_admin">Admin Name</label>
      <input id="g_admin" value={admin} onChange={(e) => setAdmin(e.target.value)} placeholder="admin" />
      <div className="hint">{en ? "1–32 characters without spaces." : "1–32 karakter tanpa spasi."}</div>

      <label htmlFor="g_name">{en ? "Probe Name" : "Nama Instance"}</label>
      <input id="g_name" value={name} onChange={(e) => setName(e.target.value)} placeholder="GW_ISP1" />
      <div className="hint">
        {en ? "Referenced in static route binding: track nqa admin/name." : "Digunakan pada binding track nqa admin/nama."}
      </div>

      <label htmlFor="g_dest">{en ? "Target IPv4 / IPv6" : "IPv4 / IPv6 Tujuan"}</label>
      <input
        id="g_dest"
        value={dest}
        onChange={(e) => setDest(e.target.value)}
        placeholder="172.16.10.2 / 2001:db8::1"
      />
      <div className="hint">
        {en ? "Gateway or endpoint address monitored via ICMP echo." : "Alamat gateway atau host tujuan yang diuji via ICMP."}
      </div>

      <label htmlFor="g_vrf">VRF</label>
      <Select id="g_vrf" value={vrf} onChange={(e) => setVrf(e.target.value)}>
        {vrfOpts.map((v) => (
          <option key={v} value={v}>
            {v}
          </option>
        ))}
      </Select>

      <label htmlFor="g_src">{en ? "Source IP" : "IP Sumber"}</label>
      <input
        id="g_src"
        value={source}
        onChange={(e) => setSource(e.target.value)}
        placeholder={en ? "Optional (automatic)" : "Opsional (otomatis)"}
      />

      <label htmlFor="g_if">{en ? "Egress Interface" : "Interface Keluar"}</label>
      <Select id="g_if" value={iface} onChange={(e) => setIface(e.target.value)}>
        <option value="">{en ? "– (Automatic)" : "– (Otomatis)"}</option>
        {ifOpts.map((n) => (
          <option key={n} value={n}>
            {n}
          </option>
        ))}
      </Select>

      <label htmlFor="g_nh">{en ? "IPv4 Next-Hop" : "Next-Hop IPv4"}</label>
      <input
        id="g_nh"
        disabled={!nhEnabled}
        value={nhEnabled ? nexthop : ""}
        onChange={(e) => setNexthop(e.target.value)}
        placeholder={en ? "Optional (IPv4 _public_ VRF only)" : "Opsional (khusus IPv4 VRF _public_)"}
      />

      <div className="sect">{en ? "Schedule & Failure Thresholds" : "Jadwal & Ambang Batas"}</div>

      <label htmlFor="g_freq">{en ? "Frequency (s)" : "Frekuensi (dtk)"}</label>
      <input id="g_freq" inputMode="numeric" value={freq} onChange={(e) => setFreq(e.target.value)} />
      <div className="hint">
        {en ? "Must exceed (probe_count − 1) × interval + timeout." : "Harus lebih besar dari (probe − 1) × jeda + timeout."}
      </div>

      <label htmlFor="g_count">{en ? "Probe Count" : "Jumlah Probe"}</label>
      <input id="g_count" inputMode="numeric" value={count} onChange={(e) => setCount(e.target.value)} placeholder="1–15" />

      <label htmlFor="g_intv">{en ? "Probe Interval (s)" : "Jeda Probe (dtk)"}</label>
      <input
        id="g_intv"
        inputMode="numeric"
        value={interval}
        onChange={(e) => setInterval(e.target.value)}
        placeholder="1–60"
      />

      <label htmlFor="g_to">{en ? "Timeout (s)" : "Timeout (dtk)"}</label>
      <input
        id="g_to"
        inputMode="numeric"
        value={timeout}
        onChange={(e) => setTimeout(e.target.value)}
        placeholder="1–60"
      />

      <label htmlFor="g_failpct">{en ? "Failure Loss (%)" : "Batas Gagal (%)"}</label>
      <input
        id="g_failpct"
        inputMode="numeric"
        value={failPct}
        onChange={(e) => setFailPct(e.target.value)}
        placeholder="1–100"
      />
      <div className="hint">
        {en ? "Probe fails if packet loss reaches this percentage." : "Uji dinyatakan gagal apabila packet loss mencapai persentase ini."}
      </div>

      <label htmlFor="g_tfail">{en ? "Consecutive Failures" : "Gagal Berturut"}</label>
      <input
        id="g_tfail"
        inputMode="numeric"
        value={testFails}
        onChange={(e) => setTestFails(e.target.value)}
        placeholder="1–15"
      />
      <div className="hint">
        {en ? "Failed tests required before track withdraws routes." : "Jumlah uji gagal berturut-turut sebelum track menarik rute."}
      </div>

      <label htmlFor="g_pfail">{en ? "Failures per Probe" : "Gagal per Probe"}</label>
      <input
        id="g_pfail"
        inputMode="numeric"
        value={probeFails}
        onChange={(e) => setProbeFails(e.target.value)}
        placeholder="1–15"
      />

      <label htmlFor="g_desc">{en ? "Description" : "Deskripsi"}</label>
      <input
        id="g_desc"
        value={desc}
        onChange={(e) => setDesc(e.target.value)}
        placeholder={en ? "Optional" : "Opsional"}
      />

      <label>{en ? "Execution" : "Eksekusi"}</label>
      <label className="chk">
        <input type="checkbox" checked={startNow} onChange={(e) => setStartNow(e.target.checked)} />{" "}
        {en ? "Start probing immediately (start-now) upon apply" : "Mulai eksekusi probe segera (start-now) setelah diterapkan"}
      </label>
    </>
  );
};

const GwDeleteBody: React.FC<{
  test: GwTest;
  setPayload: (payload: unknown, resetPlan?: boolean) => void;
}> = ({ test, setPayload }) => {
  const { t } = useConsole();
  useEffect(() => {
    setPayload({ action: "delete", admin: test.admin, name: test.name }, false);
  }, [setPayload, test.admin, test.name]);

  const tr = test.routes.map((r) => `${r.prefix}/${r.mask_length}`).join(", ");
  return (
    <div style={{ gridColumn: "1 / -1" }}>
      <p style={{ marginTop: 0 }}>{t.gw.deleteBody(test.admin, test.name, test.dest)}</p>
      {tr ? <div className="msg warn">{t.gw.deleteTrackedWarn(tr)}</div> : null}
    </div>
  );
};

export const GwCheckTab: React.FC = () => {
  const {
    gw,
    loadingGw,
    loadGw,
    pending,
    activeRouter,
    toast,
    setErr,
    pingFrom,
    interfaces,
    protectedIfs,
    ensureVrfs,
    openDialog,
    lang,
    t,
  } = useConsole();
  const [filter, setFilter] = useState("");
  const [healthFilter, setHealthFilter] = useState("");
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const tests = gw?.tests || [];
  const upCnt = useMemo(() => tests.filter((x) => x.health === "up").length, [tests]);
  const dnCnt = useMemo(() => tests.filter((x) => x.health === "down").length, [tests]);
  const withdrawn = useMemo(() => tests.flatMap((x) => x.routes).filter((r) => !r.active).length, [tests]);

  const rows = useMemo(() => {
    const q = filter.trim().toLowerCase();
    return tests.filter(
      (x) =>
        (!healthFilter || x.health === healthFilter) &&
        (!q ||
          [
            x.name,
            x.admin,
            x.dest,
            x.source,
            x.interface,
            x.vrf,
            ...x.routes.map((r) => `${r.prefix}/${r.mask_length} ${r.nexthop || ""} ${r.description || ""}`),
          ]
            .join(" ")
            .toLowerCase()
            .includes(q)),
    );
  }, [filter, healthFilter, tests]);

  const handleExec = async (item: GwTest, op: "start" | "stop") => {
    const key = `${item.admin}/${item.name}`;
    setBusyKey(key);
    try {
      await apiFetch("/api/gwcheck/exec", activeRouter, {
        method: "POST",
        body: { admin: item.admin, name: item.name, op },
      });
      toast(t.gw.execToast(item.admin, item.name, op === "start"), "info", 4000);
      setErr("gw", "");
      loadGw(true);
    } catch (e) {
      setErr("gw", (e as Error).message);
    } finally {
      setBusyKey(null);
    }
  };

  const openCreate = async () => {
    const vrfData = await ensureVrfs().catch(() => ["_public_"]);
    openDialog({
      title: t.gw.createTitle,
      mode: "create",
      api: "/api/gwcheck",
      render: ({ setPayload }) => (
        <GwCreateForm vrfs={vrfData} interfaces={interfaces} protectedIfs={protectedIfs} setPayload={setPayload} />
      ),
    });
  };

  const openDelete = (item: GwTest) => {
    openDialog({
      title: t.gw.deleteTitle(item.admin, item.name),
      mode: "delete",
      api: "/api/gwcheck",
      render: ({ setPayload }) => <GwDeleteBody test={item} setPayload={setPayload} />,
    });
  };

  return (
    <section className="view">
      <div className="cards">
        <KpiCard label={t.gw.kpiTotal} value={tests.length} sub={t.gw.kpiTotalSub} tone="acc" />
        <KpiCard
          label={t.gw.kpiUp}
          value={upCnt}
          sub={tests.length ? t.gw.kpiHealthyPct(Math.round((100 * upCnt) / tests.length)) : "–"}
          tone="ok"
          pct={tests.length ? (100 * upCnt) / tests.length : 0}
        />
        <KpiCard
          label={t.gw.kpiDown}
          value={dnCnt}
          sub={dnCnt ? t.gw.kpiDownWarn : t.gw.kpiDownOk}
          tone={dnCnt ? "bad" : "ok"}
        />
        <KpiCard
          label={t.gw.kpiStopped}
          value={tests.filter((x) => x.health === "stopped").length}
          sub={t.gw.kpiStoppedSub}
          tone="acc"
        />
        <KpiCard
          label={t.gw.kpiWithdrawn}
          value={withdrawn}
          sub={withdrawn ? t.gw.kpiWithdrawnWarn : t.gw.kpiWithdrawnOk}
          tone={withdrawn ? "warn" : "ok"}
        />
      </div>

      <div className="toolbar">
        <input
          type="search"
          placeholder={t.gw.searchPlaceholder}
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        />
        <Select className="sel" value={healthFilter} onChange={(e) => setHealthFilter(e.target.value)}>
          <option value="">{t.gw.allStatus}</option>
          <option value="up">up</option>
          <option value="down">down</option>
          <option value="stopped">{t.gw.statusStopped}</option>
        </Select>
        <span className="sp" />
        <span className="muted" style={{ fontSize: 12 }}>
          {gw ? `NQA: ${fmtClock(gw.fetched, lang)} · CLI track: ${fmtClock(gw.tracked_fetched, lang)}` : ""}
        </span>
        <button type="button" className="btn" disabled={loadingGw} onClick={() => loadGw(true)}>
          {loadingGw ? t.common.loading : t.common.refresh}
        </button>
        <button type="button" className="btn primary" disabled={Boolean(pending)} onClick={openCreate}>
          {t.gw.addBtn}
        </button>
      </div>

      {gw?.tracked_error ? <div className="msg warn">{gw.tracked_error}</div> : null}

      <div className="tablewrap">
        <table>
          <thead>
            <tr>
              <th>{t.gw.colStatus}</th>
              <th>{t.gw.colTest}</th>
              <th>{t.gw.colDestSrc}</th>
              <th>{t.gw.colParams}</th>
              <th>{t.gw.colLastResult}</th>
              <th>{t.gw.colHistory}</th>
              <th>{t.gw.colTrackedRoutes}</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {!gw ? (
              <tr className="skel">
                <td colSpan={8} />
              </tr>
            ) : rows.length ? (
              rows.map((x) => {
                const [label, cls] = t.gw.healthLabels[x.health] || [x.health, "warn"];
                const L = x.last;
                const running = Boolean(x.start && x.start !== "stop");
                const key = `${x.admin}/${x.name}`;

                return (
                  <tr key={key}>
                    <td>
                      <span className={`pill ${cls}`}>{label}</span>
                    </td>
                    <td className="mono wrap">
                      {x.name}
                      <span className="tinfo">
                        admin: {x.admin}
                        {x.vrf !== "_public_" ? ` · VRF ${x.vrf}` : ""}
                        {x.description ? ` · ${x.description}` : ""}
                      </span>
                    </td>
                    <td className="mono wrap">
                      {x.dest || "–"}
                      <span className="tinfo">
                        ← {x.source || t.common.automatic}
                        {x.interface ? ` · ${x.interface}` : ""}
                      </span>
                    </td>
                    <td className="wrap">
                      {x.type || "?"} · {lang === "en" ? `every ${x.frequency ?? "?"}s` : `tiap ${x.frequency ?? "?"} dtk`}
                      <br />
                      <span className="muted">
                        {lang === "en"
                          ? `${x.probe_count ?? "?"} probes, int ${x.interval ?? "?"}s, to ${x.timeout ?? "?"}s, fail ${x.fail_percent ?? "?"}%`
                          : `${x.probe_count ?? "?"} probe, jeda ${x.interval ?? "?"} dtk, timeout ${x.timeout ?? "?"} dtk, gagal ${x.fail_percent ?? "?"}%`}
                      </span>
                    </td>
                    <td className="wrap">
                      {L ? (
                        <>
                          {L.received ?? "?"}/{L.sent ?? "?"} {lang === "en" ? "replies" : "balas"} · loss{" "}
                          {L.loss ?? "?"}%
                          {L.rtt_avg != null ? ` · RTT ${L.rtt_min}/${L.rtt_avg}/${L.rtt_max} ms` : ""}
                          <br />
                          <span className="muted">{fmtTime(L.time, lang)}</span>
                        </>
                      ) : (
                        <span className="muted">{t.gw.noResultYet}</span>
                      )}
                    </td>
                    <td>
                      <span className="hist">
                        {x.results.length ? (
                          x.results.map((r, idx) => (
                            <i
                              key={idx}
                              className={
                                r.completion === "success" && (r.loss ?? 0) < (x.fail_percent ?? 100) ? "ok" : "bad"
                              }
                              title={`${fmtTime(r.time, lang)}: ${r.completion}, loss ${r.loss}%`}
                            />
                          ))
                        ) : (
                          <i className="na" />
                        )}
                      </span>
                    </td>
                    <td className="wrap">
                      {x.routes.length ? (
                        x.routes.map((r, idx) => (
                          <span key={idx} className="gwroute">
                            <span className="mono">
                              {r.prefix}/{r.mask_length}
                            </span>{" "}
                            → <span className="mono">{r.nexthop || r.interface || ""}</span>{" "}
                            {r.active ? (
                              <span className="pill up">{t.common.active}</span>
                            ) : (
                              <span className="pill down">{lang === "en" ? "withdrawn" : "ditarik"}</span>
                            )}{" "}
                            {r.vrf !== "_public_" ? <span className="muted">{r.vrf}</span> : null}
                            {r.description ? <span className="muted"> {r.description}</span> : null}
                          </span>
                        ))
                      ) : (
                        <span className="muted">–</span>
                      )}
                      {x.notes.length ? (
                        <div className="note">
                          {x.notes.map((n) => t.gw.noteMap[n] || n).join("\n")}
                        </div>
                      ) : null}
                    </td>
                    <td className="act">
                      <button
                        type="button"
                        className="btn sm"
                        disabled={busyKey === key}
                        onClick={() => handleExec(x, running ? "stop" : "start")}
                      >
                        {running ? t.gw.stopBtn : t.gw.startBtn}
                      </button>
                      {x.dest ? (
                        <button
                          type="button"
                          className="btn sm"
                          onClick={() => pingFrom(x.dest || "", x.vrf, x.source || "")}
                        >
                          {t.common.ping}
                        </button>
                      ) : null}
                      <button
                        type="button"
                        className="btn sm danger"
                        disabled={Boolean(pending)}
                        onClick={() => openDelete(x)}
                      >
                        {t.common.delete}
                      </button>
                    </td>
                  </tr>
                );
              })
            ) : (
              <tr>
                <td colSpan={8} className="empty">
                  {tests.length ? t.gw.noMatch : t.gw.noTests}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {gw?.orphan_routes?.length ? (
        <div className="msg warn">
          <b>{t.gw.orphanWarningTitle}</b>
          <ul>
            {gw.orphan_routes.map((r, idx) => (
              <li key={idx} className="mono wrap">
                {r.line}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <p className="muted" style={{ fontSize: 12, marginTop: 12 }}>
        {t.gw.footerNote}
      </p>
    </section>
  );
};

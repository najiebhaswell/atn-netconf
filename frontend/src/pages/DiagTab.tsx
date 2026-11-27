import React, { useEffect, useMemo, useRef, useState } from "react";
import { apiFetch } from "../api";
import { PlayIcon, StopIcon } from "../components/Icons";
import { Select } from "../components/Select";
import { useConsole } from "../context/ConsoleContext";
import type { DiagOptionSpec, DiagSpec, DiagToolId } from "../types";

const TOOLS: DiagToolId[] = ["ping", "tracert", "route", "bgp_route"];

const COMMON: Record<DiagToolId, string[]> = {
  ping: ["count", "size", "timeout", "interval", "source", "df"],
  tracert: ["max_ttl", "first_ttl", "probes", "timeout", "source", "name"],
  route: ["protocol", "longer_match", "verbose", "statistics"],
  bgp_route: ["peer", "peer_dir", "longer_prefixes"],
};

const isLookupTool = (tool: DiagToolId): boolean => tool === "route" || tool === "bgp_route";

const parsePrefixTarget = (raw: string): { ip?: string; len?: string } => {
  if (!raw) return {};
  if (raw.includes("/")) {
    const [ipPart, lenPart] = raw.split("/", 2);
    return { ip: ipPart.trim(), len: lenPart?.trim() };
  }
  return { ip: raw };
};

export const DiagTab: React.FC = () => {
  const { activeRouter, interfaces, bgp, ensureVrfs, vrfs, setErr, toast, diagLaunch, abortDiagRef, t } = useConsole();

  const [spec, setSpec] = useState<DiagSpec | null>(null);
  const [tool, setTool] = useState<DiagToolId>("ping");
  const [dest, setDest] = useState("");
  const [famChoice, setFamChoice] = useState<4 | 6>(4);
  const [vrf, setVrf] = useState("_public_");
  const [optVals, setOptVals] = useState<Record<string, string | boolean>>({});
  const [rangeOn, setRangeOn] = useState(false);
  const [rangeMin, setRangeMin] = useState("");
  const [rangeMax, setRangeMax] = useState("");
  const [rangeStep, setRangeStep] = useState("");

  const [running, setRunning] = useState(false);
  const [statusKey, setStatusKey] = useState<"ready" | "running" | "done" | "rejected" | "stopped" | "failed">("ready");
  const [dotClass, setDotClass] = useState("dot");
  const [dotBg, setDotBg] = useState("#64748b");
  const [output, setOutput] = useState<string | null>(null);

  const outRef = useRef<HTMLPreElement | null>(null);
  const destRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    let active = true;
    Promise.all([apiFetch<DiagSpec>("/api/diag/spec", activeRouter), ensureVrfs()])
      .then(([s]) => {
        if (!active) return;
        setSpec(s);
        setErr("diag", "");
      })
      .catch((e) => {
        if (active) setErr("diag", (e as Error).message);
      });
    return () => {
      active = false;
    };
  }, [activeRouter, ensureVrfs, setErr]);

  useEffect(() => {
    if (!diagLaunch) return;
    setTool(diagLaunch.tool || "ping");
    setDest(diagLaunch.ip);
    setVrf(diagLaunch.vrf || "_public_");
    if (diagLaunch.source !== undefined) {
      setOptVals((prev) => ({ ...prev, source: diagLaunch.source || "" }));
    }
    window.setTimeout(() => destRef.current?.focus(), 0);
  }, [diagLaunch]);

  const trimmedDest = dest.trim();
  const autoIpDetected = /^[\d./]+$|:/.test(trimmedDest) && trimmedDest !== "";
  const family: 4 | 6 = trimmedDest.includes(":")
    ? 6
    : /^\d{1,3}(\.\d{1,3}){3}(\/\d{1,2})?$/.test(trimmedDest)
      ? 4
      : famChoice;

  const currentSpecs: DiagOptionSpec[] = useMemo(() => (spec ? spec[`${tool}${family}`] || [] : []), [family, spec, tool]);
  const commonSpecs = useMemo(() => currentSpecs.filter((o) => COMMON[tool].includes(o.key)), [currentSpecs, tool]);
  const moreSpecs = useMemo(() => currentSpecs.filter((o) => !COMMON[tool].includes(o.key)), [currentSpecs, tool]);
  const ifNames = useMemo(() => interfaces.filter((i) => i.type !== "NULL").map((i) => i.name), [interfaces]);
  const bgpPeers = useMemo(
    () => (bgp?.peers || []).filter((p) => (p.vrf || "_public_") === vrf && p.family === family),
    [bgp?.peers, family, vrf],
  );
  const vrfList = vrfs || ["_public_"];

  const buildPayload = () => {
    const options: Record<string, string | boolean> = {};
    currentSpecs.forEach((o) => {
      const val = optVals[o.key];
      if (o.kind === "flag") {
        if (val === true) options[o.key] = true;
      } else if (typeof val === "string" && val.trim()) {
        options[o.key] = val.trim();
      }
    });
    const req: Record<string, unknown> = { tool, dest: trimmedDest, family, vrf, options };
    if (tool === "ping" && family === 4 && rangeOn) {
      req.range = { enabled: true, min: rangeMin.trim(), max: rangeMax.trim(), step: rangeStep.trim() };
    }
    return req;
  };

  const cmdPreview = useMemo(() => {
    if (!spec) return "";
    if (isLookupTool(tool)) {
      const parsed = parsePrefixTarget(trimmedDest);
      const vrfName = vrf && vrf !== "_public_" ? vrf : "";
      const stats = optVals.statistics === true;
      const longer = optVals.longer_match === true;
      if (tool === "route") {
        const parts = ["display", family === 6 ? "ipv6" : "ip", "routing-table"];
        if (vrfName) parts.push("vpn-instance", vrfName);
        const proto = typeof optVals.protocol === "string" ? optVals.protocol.trim() : "";
        const verbose = optVals.verbose === true;
        if (stats) {
          parts.push("statistics");
        } else if (proto) {
          parts.push("protocol", proto);
          if (verbose) parts.push("verbose");
        } else {
          if (parsed.ip) parts.push(parsed.ip);
          if (parsed.len) parts.push(parsed.len);
          if (longer) parts.push("longer-match");
          if (verbose) parts.push("verbose");
        }
        return parts.join(" ");
      }
      const parts = vrfName
        ? ["display", "bgp", family === 6 ? "vpnv6" : "vpnv4", "vpn-instance", vrfName, "routing-table"]
        : family === 6
          ? ["display", "bgp", "ipv6", "routing-table"]
          : ["display", "bgp", "routing-table"];
      const peer = typeof optVals.peer === "string" ? optVals.peer.trim() : "";
      const peerDir = typeof optVals.peer_dir === "string" ? optVals.peer_dir.trim() : "";
      const longerPfx = optVals.longer_prefixes === true;
      if (peer) {
        parts.push("peer", peer, peerDir || "received-routes");
      } else {
        if (parsed.ip) parts.push(parsed.ip);
        if (parsed.len) parts.push(parsed.len);
        if (longerPfx) parts.push("longer-prefixes");
      }
      return parts.join(" ");
    }

    const parts: string[] = family === 6 ? [tool, "ipv6"] : [tool];
    currentSpecs.forEach((o) => {
      const val = optVals[o.key];
      if (o.kind === "flag") {
        if (val === true) parts.push(o.flag);
      } else if (typeof val === "string" && val.trim()) {
        parts.push(o.flag, val.trim());
      }
    });
    if (tool === "ping" && family === 4 && rangeOn) {
      parts.push("-range");
      if (rangeMin.trim()) parts.push("min", rangeMin.trim());
      if (rangeMax.trim()) parts.push("max", rangeMax.trim());
      if (rangeStep.trim()) parts.push("step", rangeStep.trim());
    }
    if (vrf && vrf !== "_public_") parts.push(family === 6 ? "vpn-instance" : "-vpn-instance", vrf);
    parts.push(trimmedDest || "<target>");
    return parts.join(" ");
  }, [currentSpecs, family, optVals, rangeMax, rangeMin, rangeOn, rangeStep, spec, tool, trimmedDest, vrf]);

  const copyText = async (text: string, what: string) => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      toast(t.common.clipboardCopied(what), "info", 2500);
    } catch {
      toast(t.common.clipboardFailed, "warn", 3000);
    }
  };

  const runDiag = async () => {
    if (!trimmedDest && !isLookupTool(tool)) {
      destRef.current?.focus();
      return;
    }
    setOutput("");
    setRunning(true);
    setDotClass("dot live");
    setDotBg("");
    setStatusKey("running");
    const ac = new AbortController();
    abortDiagRef.current = ac;

    try {
      const hdrs: Record<string, string> = { "Content-Type": "application/json" };
      if (activeRouter) hdrs["X-Router-Id"] = activeRouter;
      const r = await fetch("/api/diag/run", {
        method: "POST",
        headers: hdrs,
        body: JSON.stringify(buildPayload()),
        signal: ac.signal,
      });
      if (!r.ok) {
        const j = await r.json().catch(() => ({}));
        setOutput(`${t.diag.rejectedPrefix}${j.detail || r.statusText}`);
        setStatusKey("rejected");
        setDotClass("dot bad");
        return;
      }
      const reader = r.body?.getReader();
      if (!reader) return;
      const dec = new TextDecoder();
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        const chunk = dec.decode(value, { stream: true });
        setOutput((prev) => (prev ?? "") + chunk);
        window.requestAnimationFrame(() => {
          const el = outRef.current;
          if (el && el.scrollTop + el.clientHeight >= el.scrollHeight - 40) {
            el.scrollTop = el.scrollHeight;
          }
        });
      }
      setStatusKey("done");
      setDotClass("dot");
      setDotBg("var(--ok)");
    } catch (e) {
      const err = e as Error;
      const aborted = err.name === "AbortError";
      setOutput((prev) => (prev ?? "") + (aborted ? t.diag.abortedLine : `\n[error: ${err.message}]\n`));
      setStatusKey(aborted ? "stopped" : "failed");
      setDotClass("dot");
      setDotBg(aborted ? "var(--warn)" : "var(--bad)");
    } finally {
      setRunning(false);
      abortDiagRef.current = null;
    }
  };

  const statusText = {
    ready: t.diag.statusReady,
    running: t.diag.statusRunning,
    done: t.diag.statusDone,
    rejected: t.diag.statusRejected,
    stopped: t.diag.statusStopped,
    failed: t.diag.statusFailed,
  }[statusKey];

  const renderOptInput = (o: DiagOptionSpec) => {
    const label = t.diag.optLabels[o.key] || o.label;
    const hint = t.diag.optHints[o.key] ?? o.hint;
    if (o.kind === "flag") {
      return (
        <label key={o.key} className="flag" title={hint}>
          <input
            type="checkbox"
            checked={optVals[o.key] === true}
            onChange={(e) => setOptVals((prev) => ({ ...prev, [o.key]: e.target.checked }))}
          />{" "}
          {label}
        </label>
      );
    }
    const ph = o.kind === "int" ? `${o.min}–${o.max}` : o.kind === "ipv4" ? "x.x.x.x" : o.kind === "ipv6" ? "x:x::x" : "hex";
    const curVal = typeof optVals[o.key] === "string" ? (optVals[o.key] as string) : "";
    const choices = o.kind === "iface" ? ifNames : o.kind === "enum" ? o.choices || [] : null;
    const isBgpPeer = tool === "bgp_route" && o.key === "peer";
    return (
      <label key={o.key}>
        {label}
        {choices ? (
          <Select value={curVal} onChange={(e) => setOptVals((prev) => ({ ...prev, [o.key]: e.target.value }))}>
            <option value="">–</option>
            {choices.map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </Select>
        ) : (
          <input
            inputMode={o.kind === "int" ? "numeric" : undefined}
            list={isBgpPeer && bgpPeers.length ? "diag-bgp-peers" : undefined}
            value={curVal}
            onChange={(e) => setOptVals((prev) => ({ ...prev, [o.key]: e.target.value }))}
            placeholder={hint || ph}
            title={hint || ph}
          />
        )}
      </label>
    );
  };

  return (
    <section className="view">
      <div className="panel">
        <div className="pb">
          <div className="diagtools" role="tablist">
            {TOOLS.map((id) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={tool === id}
                className={`chipbtn ${tool === id ? "active" : ""}`}
                disabled={running}
                onClick={() => setTool(id)}
              >
                {t.diag.tools[id]}
              </button>
            ))}
          </div>

          {tool === "bgp_route" && bgpPeers.length ? (
            <datalist id="diag-bgp-peers">
              {bgpPeers.map((p) => (
                <option key={p.address} value={p.address}>
                  {p.remote_as ? `AS ${p.remote_as}` : ""}
                  {p.description ? ` · ${p.description}` : ""}
                </option>
              ))}
            </datalist>
          ) : null}

          <div className="diagbar">
            <input
              ref={destRef}
              data-diag-dest="1"
              value={dest}
              onChange={(e) => setDest(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !running) runDiag();
              }}
              placeholder={isLookupTool(tool) ? t.diag.destLookupPlaceholder : t.diag.destPlaceholder}
              autoComplete="off"
            />
            <Select
              className="sel"
              disabled={autoIpDetected}
              value={family}
              onChange={(e) => setFamChoice(Number(e.target.value) as 4 | 6)}
              title={t.diag.famTitle}
            >
              <option value={4}>IPv4</option>
              <option value={6}>IPv6</option>
            </Select>
            <Select className="sel" value={vrf} onChange={(e) => setVrf(e.target.value)}>
              {vrfList.map((x) => (
                <option key={x} value={x}>
                  {x === "_public_" ? t.diag.globalVrf : x}
                </option>
              ))}
            </Select>
            <button type="button" className="btn primary" disabled={running} onClick={runDiag}>
              <PlayIcon />
              {t.diag.runBtn}
            </button>
            <button
              type="button"
              className="btn danger"
              disabled={!running}
              onClick={() => abortDiagRef.current?.abort()}
            >
              <StopIcon />
              {t.diag.stopBtn}
            </button>
          </div>

          {commonSpecs.length > 0 ? <div className="diagopts">{commonSpecs.map(renderOptInput)}</div> : null}

          {moreSpecs.length > 0 || (tool === "ping" && family === 4) ? (
            <details className="moredet">
              <summary className="muted">{t.diag.moreOptions}</summary>
              <div className="diagopts">
                {moreSpecs.map(renderOptInput)}
                {tool === "ping" && family === 4 ? (
                  <>
                    <label className="flag">
                      <input type="checkbox" checked={rangeOn} onChange={(e) => setRangeOn(e.target.checked)} />{" "}
                      {t.diag.rangeLabel}
                    </label>
                    <label>
                      -range min
                      <input
                        inputMode="numeric"
                        value={rangeMin}
                        onChange={(e) => setRangeMin(e.target.value)}
                        placeholder="20–9600 (56)"
                      />
                    </label>
                    <label>
                      -range max
                      <input
                        inputMode="numeric"
                        value={rangeMax}
                        onChange={(e) => setRangeMax(e.target.value)}
                        placeholder="20–9600 (9600)"
                      />
                    </label>
                    <label>
                      -range step
                      <input
                        inputMode="numeric"
                        value={rangeStep}
                        onChange={(e) => setRangeStep(e.target.value)}
                        placeholder="1–1000 (1)"
                      />
                    </label>
                  </>
                ) : null}
              </div>
            </details>
          ) : null}

          <div className="cmdline">
            <span className="muted">{t.diag.commandLabel}</span>
            <code>{cmdPreview}</code>
            <button
              type="button"
              className="btn sm"
              title={t.common.copy}
              onClick={() => copyText(cmdPreview, "CLI command")}
            >
              {t.common.copy}
            </button>
          </div>

          <div className="termbox">
            <div className="termhead">
              <span className={dotClass} style={dotBg ? { background: dotBg } : undefined} />
              <span>{statusText}</span>
              <span className="grow" />
              <button
                type="button"
                className="btn sm"
                style={{ background: "#1e293b", borderColor: "#334155", color: "#cbd5e1" }}
                onClick={() => copyText(output ?? "", "Output")}
              >
                {t.diag.copyOutBtn}
              </button>
              <button
                type="button"
                className="btn sm"
                style={{ background: "#1e293b", borderColor: "#334155", color: "#cbd5e1" }}
                onClick={() => {
                  setOutput("");
                  setStatusKey("ready");
                  setDotClass("dot");
                  setDotBg("#64748b");
                }}
              >
                {t.common.clear}
              </button>
            </div>
            <pre ref={outRef} className="diagout">
              {output === null ? t.diag.defaultOutput : output}
            </pre>
          </div>
        </div>
      </div>
    </section>
  );
};

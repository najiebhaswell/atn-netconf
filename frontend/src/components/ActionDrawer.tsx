import React, { useCallback, useEffect, useRef, useState } from "react";
import { apiFetch } from "../api";
import { useConsole, type DrawerConfig } from "../context/ConsoleContext";
import type { ApplyResponse, PlanResponse } from "../types";
import { CloseIcon } from "./Icons";

const ActionDrawerInner: React.FC<{ drawer: DrawerConfig }> = ({ drawer }) => {
  const {
    closeDialog,
    activeRouter,
    pendingTimeout,
    setPendingState,
    toast,
    loadCore,
    loadRtPolicy,
    loadRoutes,
    loadGw,
    loadNat,
    tab,
    t,
  } = useConsole();

  const payloadRef = useRef<unknown>(null);
  const [plannedPayload, setPlannedPayload] = useState<unknown>(null);
  const [planResult, setPlanResult] = useState<PlanResponse | null>(null);
  const [planErr, setPlanErr] = useState("");
  const [testing, setTesting] = useState(false);
  const [applying, setApplying] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeDialog();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [closeDialog]);

  const setPayload = useCallback((payload: unknown, resetPlan = true) => {
    payloadRef.current = payload;
    if (resetPlan) {
      setPlannedPayload(null);
      setPlanResult(null);
      setPlanErr("");
    }
  }, []);

  const isSpecial = drawer.mode === "routers" || drawer.mode === "save";

  const handlePlan = async () => {
    if (!drawer.api) return;
    setTesting(true);
    setPlannedPayload(null);
    setPlanResult(null);
    setPlanErr("");
    try {
      const req = payloadRef.current;
      const r = await apiFetch<PlanResponse>(`${drawer.api}/plan`, activeRouter, { method: "POST", body: req });
      setPlanResult(r);
      setPlannedPayload(req);
    } catch (e) {
      setPlanErr((e as Error).message);
    } finally {
      setTesting(false);
    }
  };

  const handleApply = async () => {
    if (!drawer.api || !plannedPayload) return;
    setApplying(true);
    try {
      const r = await apiFetch<ApplyResponse>(`${drawer.api}/apply`, activeRouter, {
        method: "POST",
        body: plannedPayload,
      });
      closeDialog();
      setPendingState(r.pending || null);
      drawer.onSuccess?.();
      if (r.started && typeof plannedPayload === "object" && plannedPayload !== null) {
        const p = plannedPayload as { admin?: string; name?: string };
        toast(t.gw.nqaStartedToast(p.admin || "admin", p.name || ""), "info", 4500);
      }
      (r.warnings || [])
        .filter((w) => /gagal memulai otomatis|failed to start/i.test(w))
        .forEach((w) => toast(w, "warn", 7000));
      loadCore(true);
      if (tab === "rtpolicy" || drawer.api === "/api/rtpolicy") loadRtPolicy(true);
      if (tab === "route" || drawer.api === "/api/routes") loadRoutes(true);
      if (tab === "gw" || drawer.api === "/api/gwcheck") loadGw(true);
      if (tab === "nat" || drawer.api === "/api/nat") loadNat(true);
    } catch (e) {
      setPlanErr((e as Error).message);
    } finally {
      setApplying(false);
    }
  };

  const applyLabel =
    planResult?.path === "cli"
      ? t.drawer.applyTrialBtn
      : drawer.mode === "delete"
        ? t.drawer.deleteConfirmedBtn
        : t.drawer.applyConfirmedBtn;

  return (
    <div
      className="drawer-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) closeDialog();
      }}
    >
      <div className="drawer-panel" role="dialog" aria-modal="true" aria-label={drawer.title}>
        <div className="hd">
          <span>{drawer.title}</span>
          <span style={{ flex: 1 }} />
          <button type="button" className="iconbtn" title={`${t.common.close} (Esc)`} onClick={closeDialog}>
            <CloseIcon />
          </button>
        </div>

        <div className="bd">
          <div className="form">{drawer.render({ setPayload, close: closeDialog })}</div>

          {!isSpecial ? (
            <div>
              {testing ? <div className="msg">{t.drawer.testingMsg}</div> : null}
              {planErr ? <div className="msg bad">{planErr}</div> : null}
              {planResult ? (
                <>
                  {planResult.warnings?.length ? (
                    <div className="msg warn">
                      <b>{t.drawer.warningsTitle}</b>
                      <ul>
                        {planResult.warnings.map((w, idx) => (
                          <li key={idx}>{w}</li>
                        ))}
                      </ul>
                    </div>
                  ) : null}
                  <div className="msg ok">{t.drawer.validatedMsg(planResult.summary)}</div>
                  {planResult.lines ? (
                    <>
                      <div className="msg">{t.drawer.cliPathMsg(pendingTimeout)}</div>
                      <details open>
                        <summary className="muted">{t.drawer.cliCommandsSummary}</summary>
                        <pre className="xml">{planResult.lines.join("\n")}</pre>
                      </details>
                      <details open>
                        <summary className="muted">{t.drawer.cliDiffSummary}</summary>
                        <pre className="xml">{planResult.diff || ""}</pre>
                      </details>
                    </>
                  ) : null}
                  {planResult.xml ? (
                    <details open={!planResult.warnings?.length}>
                      <summary className="muted">{t.drawer.netconfPayloadSummary}</summary>
                      <pre className="xml">{planResult.xml}</pre>
                    </details>
                  ) : null}
                </>
              ) : null}
            </div>
          ) : null}
        </div>

        {!isSpecial ? (
          <div className="ft">
            <button type="button" className="btn" onClick={closeDialog}>
              {t.common.close}
            </button>
            <button type="button" className="btn" disabled={testing || applying} onClick={handlePlan}>
              {t.drawer.previewValidateBtn}
            </button>
            <button
              type="button"
              className={`btn primary ${drawer.mode === "delete" ? "danger solid" : ""}`}
              disabled={!plannedPayload || testing || applying}
              onClick={handleApply}
            >
              {applyLabel}
            </button>
          </div>
        ) : drawer.mode === "routers" ? (
          <div className="ft">
            <button type="button" className="btn" onClick={closeDialog}>
              {t.common.close}
            </button>
          </div>
        ) : null}
      </div>
    </div>
  );
};

export const ActionDrawer: React.FC = () => {
  const { drawer } = useConsole();
  if (!drawer) return null;
  return <ActionDrawerInner key={drawer._id ?? drawer.title} drawer={drawer} />;
};

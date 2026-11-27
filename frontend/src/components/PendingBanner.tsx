import React, { useState } from "react";
import { useConsole } from "../context/ConsoleContext";
import { ShieldClockIcon } from "./Icons";

export const PendingBanner: React.FC = () => {
  const { pending, pendingTimeout, pendingRemaining, confirmPending, cancelPending, setErr, loadPending, t } =
    useConsole();
  const [busy, setBusy] = useState(false);

  if (!pending) return null;

  const pct = Math.max(0, Math.min(100, (100 * pendingRemaining) / (pendingTimeout || 120)));

  const handleAction = async (fn: () => Promise<void>) => {
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      setErr("commit", (e as Error).message);
      loadPending();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="banner">
      <div className="row">
        <div className="bicon">
          <ShieldClockIcon />
        </div>
        <div className="grow">
          <b>{t.pending.title}</b> {pending.summary}
          <br />
          <span className="muted">{t.pending.rollbackNote}</span>{" "}
          <b className="count">{t.pending.seconds(pendingRemaining)}</b>
        </div>
        <button type="button" className="btn primary" disabled={busy} onClick={() => handleAction(confirmPending)}>
          {t.pending.confirmBtn}
        </button>
        <button type="button" className="btn danger" disabled={busy} onClick={() => handleAction(cancelPending)}>
          {t.pending.cancelBtn}
        </button>
      </div>
      <div className="prog">
        <i style={{ width: `${pct}%` }} />
      </div>
      <details style={{ marginTop: 8 }}>
        <summary className="muted">{t.pending.payloadSummary}</summary>
        <pre>{pending.xml}</pre>
      </details>
    </div>
  );
};

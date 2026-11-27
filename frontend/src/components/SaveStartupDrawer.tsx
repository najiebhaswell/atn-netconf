import React, { useEffect, useState } from "react";
import { apiFetch } from "../api";
import { useConsole } from "../context/ConsoleContext";
import type { StartupInfo } from "../types";
import { fmtTime } from "../utils/format";

export const SaveStartupDrawer: React.FC<{ close: () => void }> = ({ close }) => {
  const { activeRouter, pending, toast, loadStartup, loadAudit, loadHome, tab, lang, t } = useConsole();
  const [info, setInfo] = useState<StartupInfo | null>(null);
  const [loadErr, setLoadErr] = useState("");
  const [saving, setSaving] = useState(false);
  const [saveErr, setSaveErr] = useState("");

  useEffect(() => {
    let active = true;
    apiFetch<StartupInfo>("/api/config/startup?fresh=true", activeRouter)
      .then((s) => {
        if (active) setInfo(s);
      })
      .catch((e) => {
        if (active) setLoadErr((e as Error).message);
      });
    return () => {
      active = false;
    };
  }, [activeRouter]);

  const handleSave = async () => {
    setSaving(true);
    setSaveErr("");
    try {
      const r = await apiFetch<{ file?: string }>("/api/config/save", activeRouter, { method: "POST", body: {} });
      close();
      toast(t.saveStartup.savedToast(r.file || "startup"), "ok", 5000);
      loadStartup(true);
      if (tab === "audit") loadAudit();
      if (tab === "home") loadHome();
    } catch (e) {
      setSaveErr((e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      {!info && !loadErr ? <div style={{ gridColumn: "1 / -1" }}>{t.saveStartup.checkingDiff}</div> : null}

      {loadErr ? (
        <div style={{ gridColumn: "1 / -1" }} className="msg bad">
          {t.saveStartup.loadFailed(loadErr)}
        </div>
      ) : null}

      {info ? (
        <>
          <label>{t.saveStartup.startupFileLabel}</label>
          <div className="mono">{info.next_file || "cfcard:/vrpcfg.zip"}</div>

          <label>{t.saveStartup.lastSavedLabel}</label>
          <div>
            {fmtTime(info.create_time, lang)}{" "}
            {info.size ? (
              <span className="muted">
                ({info.size} {t.saveStartup.bytesUnit})
              </span>
            ) : null}
          </div>

          {info.changes?.length ? (
            <details open style={{ gridColumn: "1 / -1" }}>
              <summary className="muted">{t.saveStartup.unsavedSummary(info.changes.length)}</summary>
              <pre className="xml">{info.changes.join("\n")}</pre>
            </details>
          ) : (
            <div style={{ gridColumn: "1 / -1" }} className="msg ok">
              {t.saveStartup.syncedMsg}
            </div>
          )}
        </>
      ) : null}

      {pending ? (
        <div style={{ gridColumn: "1 / -1" }} className="msg warn">
          {t.saveStartup.pendingBlockedMsg}
        </div>
      ) : null}

      {saving ? (
        <div style={{ gridColumn: "1 / -1" }} className="msg">
          {t.saveStartup.savingMsg}
        </div>
      ) : null}

      {saveErr ? (
        <div style={{ gridColumn: "1 / -1" }} className="msg bad">
          {saveErr}
        </div>
      ) : null}

      <div style={{ gridColumn: "1 / -1", display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 12 }}>
        <button type="button" className="btn" onClick={close}>
          {t.common.close}
        </button>
        <button type="button" className="btn primary" disabled={Boolean(pending) || saving} onClick={handleSave}>
          {t.saveStartup.saveBtn}
        </button>
      </div>
    </>
  );
};

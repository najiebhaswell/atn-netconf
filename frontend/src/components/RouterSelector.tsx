import React, { useEffect, useRef, useState } from "react";
import { useConsole } from "../context/ConsoleContext";

export const RouterSelector: React.FC<{ onOpenManage: () => void }> = ({ onOpenManage }) => {
  const { routers, activeRouter, switchRouter, t } = useConsole();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);

  const cur = routers.find((r) => r.id === activeRouter) || routers[0];

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={rootRef} className="rtr-pick">
      <button
        type="button"
        className={`rtr-trigger ${open ? "open" : ""}`}
        title={t.topbar.selectRouterTitle}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        <span className="rtr-name">{cur ? cur.name : t.common.loading}</span>
        {cur ? <span className="rtr-host mono">{cur.host}</span> : null}
        {cur?.pending ? <span className="pill warn" style={{ padding: "0 6px", fontSize: 10 }}>pending</span> : null}
        <svg className="rtr-chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
          <path d="m6 9 6 6 6-6" />
        </svg>
      </button>

      {open ? (
        <div className="rtr-menu" role="listbox" aria-label={t.topbar.selectRouterTitle}>
          <div className="rtr-list">
            {routers.map((r) => {
              const selected = r.id === activeRouter;
              const dotCls = r.pending ? "wait" : r.last_error ? "bad" : r.connected ? "live" : "off";
              return (
                <button
                  key={r.id}
                  type="button"
                  role="option"
                  aria-selected={selected}
                  className={`rtr-opt ${selected ? "selected" : ""}`}
                  onClick={() => {
                    setOpen(false);
                    switchRouter(r.id);
                  }}
                >
                  <span className={`dot ${dotCls}`} />
                  <div className="rtr-opt-meta">
                    <div className="rtr-opt-title">
                      <span>{r.name}</span>
                      {r.pending ? <span className="pill warn">{t.routers.statusPending}</span> : null}
                    </div>
                    <div className="rtr-opt-sub mono">
                      {r.host}:{r.port}
                      {r.system?.product_name ? ` · ${r.system.product_name}` : ""}
                    </div>
                  </div>
                  {selected ? (
                    <svg className="rtr-chk" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4">
                      <path d="m5 12 5 5L20 7" />
                    </svg>
                  ) : null}
                </button>
              );
            })}
          </div>
          <div className="rtr-foot">
            <button
              type="button"
              className="rtr-manage"
              onClick={() => {
                setOpen(false);
                onOpenManage();
              }}
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <circle cx="12" cy="12" r="3" />
                <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
              </svg>
              <span>{t.topbar.manageRouters}</span>
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
};

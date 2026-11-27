import React, { useEffect, useState } from "react";
import { TAB_GROUP_KEY, useConsole } from "../context/ConsoleContext";
import { uptime } from "../utils/format";
import { RefreshIcon, SaveIcon, ThemeIcon } from "./Icons";
import { RouterSelector } from "./RouterSelector";
import { RoutersDrawer } from "./RoutersDrawer";
import { SaveStartupDrawer } from "./SaveStartupDrawer";

export const Topbar: React.FC = () => {
  const {
    tab,
    system,
    startup,
    pending,
    errorText,
    lastLoadAt,
    autoRefresh,
    setAutoRefresh,
    nextAutoAt,
    loadingCore,
    loadCore,
    toggleTheme,
    lang,
    toggleLang,
    t,
    openDialog,
    loadRouters,
  } = useConsole();

  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const updatedText = (() => {
    if (!lastLoadAt) return "";
    const ago = Math.max(0, Math.round((now - lastLoadAt) / 1000));
    const left = Math.max(0, Math.round((nextAutoAt - now) / 1000));
    const base = ago < 5 ? t.topbar.updatedJustNow : t.topbar.updatedAgo(ago);
    return base + (autoRefresh ? ` · ${t.topbar.autoCycle(left)}` : "");
  })();

  const metaPairs = system
    ? ([
        [t.topbar.metaHost, system.host],
        [t.topbar.metaModel, system.product_name],
        [t.topbar.metaVersion, system.product_version],
        [t.topbar.metaPatch, system.patch_version],
        [t.topbar.metaUptime, system.sys_uptime ? uptime(system.sys_uptime, lang) : ""],
        [t.topbar.metaLocation, system.sys_location],
        [t.topbar.metaEsn, system.esn],
      ].filter(([, v]) => Boolean(v)) as Array<[string, string]>)
    : [];

  const openSaveDialog = () => {
    openDialog({
      title: t.saveStartup.modalTitle,
      mode: "save",
      api: "/api/config/save",
      render: ({ close }) => <SaveStartupDrawer close={close} />,
    });
  };

  const openRoutersModal = () => {
    loadRouters();
    openDialog({
      title: t.routers.modalTitle,
      mode: "routers",
      api: "/api/routers",
      render: ({ close }) => <RoutersDrawer close={close} />,
    });
  };

  const crumbGroup = t.pages.groups[TAB_GROUP_KEY[tab]];
  const pageTitle = t.pages.items[tab];

  return (
    <header className="topbar">
      <div className="crumb">
        <span className="c1">{crumbGroup}</span>
        <h1>{pageTitle}</h1>
      </div>

      <div
        className="devchip"
        title={metaPairs.length ? metaPairs.map(([k, v]) => `${k}: ${v}`).join("\n") : undefined}
      >
        <span
          className={`dot ${errorText ? "bad" : "live"}`}
          title={errorText ? t.topbar.errorTitle(errorText) : t.topbar.connectedTitle}
        />
        <RouterSelector onOpenManage={openRoutersModal} />

        <div className="sysmeta">
          {system ? (
            metaPairs
              .filter(
                ([k]) => k === t.topbar.metaHost || k === t.topbar.metaModel || k === t.topbar.metaUptime,
              )
              .map(([k, v]) => (
                <span key={k}>
                  {k} <b>{v}</b>
                </span>
              ))
          ) : (
            <span className="muted">{t.topbar.loadingDeviceInfo}</span>
          )}
        </div>
      </div>

      <div className="right">
        <span className="updated-label">{updatedText}</span>
        <label className="switch" title={t.topbar.autoTitle}>
          <input type="checkbox" checked={autoRefresh} onChange={(e) => setAutoRefresh(e.target.checked)} />{" "}
          {t.topbar.autoLabel}
        </label>
        <button
          type="button"
          className="btn"
          disabled={Boolean(pending)}
          title={
            startup?.unsaved
              ? t.topbar.saveStartupUnsavedTitle(startup.next_file || "startup")
              : t.topbar.saveStartupSyncedTitle(startup?.next_file || "vrpcfg.zip")
          }
          onClick={openSaveDialog}
        >
          <span
            className="dot"
            style={{ display: startup?.unsaved ? "inline-block" : "none", background: "var(--warn)" }}
          />
          <SaveIcon />
          {t.topbar.saveStartup}
        </button>
        <button type="button" className="btn" disabled={loadingCore} onClick={() => loadCore(true)}>
          <RefreshIcon />
          {t.common.refresh}
        </button>
        <button
          type="button"
          className="btn sm"
          style={{ fontWeight: 700, minWidth: 42, justifyContent: "center" }}
          title={t.topbar.langTitle}
          onClick={toggleLang}
        >
          {lang.toUpperCase()}
        </button>
        <button type="button" className="iconbtn" title={t.topbar.themeTitle} onClick={toggleTheme}>
          <ThemeIcon />
        </button>
      </div>
    </header>
  );
};

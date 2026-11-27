import React, { useMemo } from "react";
import { useConsole } from "../context/ConsoleContext";
import type { TabId } from "../types";
import { computeAlerts } from "../utils/alerts";
import { BrandLogoIcon, CollapseIcon } from "./Icons";

const NAV_DEF: Array<{
  groupKey?: "monitoring" | "tools" | "compliance";
  id: TabId;
  icon: React.ReactNode;
}> = [
  {
    groupKey: "monitoring",
    id: "home",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <rect x="3" y="3" width="7" height="9" rx="1.5" />
        <rect x="14" y="3" width="7" height="5" rx="1.5" />
        <rect x="14" y="12" width="7" height="9" rx="1.5" />
        <rect x="3" y="16" width="7" height="5" rx="1.5" />
      </svg>
    ),
  },
  {
    id: "resource",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <rect x="4" y="4" width="16" height="16" rx="2" />
        <rect x="9" y="9" width="6" height="6" />
        <path d="M9 1v3M15 1v3M9 20v3M15 20v3M20 9h3M20 15h3M1 9h3M1 15h3" />
      </svg>
    ),
  },
  {
    id: "if",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <rect x="3" y="7" width="18" height="11" rx="2" />
        <path d="M7 18v-4h2v4M11 18v-4h2v4M15 18v-4h2v4M8 7V4h8v3" />
      </svg>
    ),
  },
  {
    id: "bgp",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <circle cx="5" cy="12" r="2.5" />
        <circle cx="19" cy="5" r="2.5" />
        <circle cx="19" cy="19" r="2.5" />
        <path d="M7.3 11 16.7 6M7.3 13l9.4 5" />
      </svg>
    ),
  },
  {
    id: "rtpolicy",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M4 6h16M4 12h10M4 18h7M15 15l2 2 4-4" />
      </svg>
    ),
  },
  {
    id: "route",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M12 3v18M12 6h6l2 2.5-2 2.5h-6M12 13H6l-2 2.5L6 18h6" />
      </svg>
    ),
  },
  {
    id: "arp",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <rect x="3" y="4" width="18" height="16" rx="2" />
        <path d="M3 9h18M9 9v11" />
      </svg>
    ),
  },
  {
    id: "gw",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M3 12h4l3-8 4 16 3-8h4" />
      </svg>
    ),
  },
  {
    id: "nat",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M4 7h11l-3-3M20 17H9l3 3M4 17h3M17 7h3" />
      </svg>
    ),
  },
  {
    groupKey: "tools",
    id: "diag",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <rect x="3" y="4" width="18" height="16" rx="2" />
        <path d="m7 9 3 3-3 3M13 15h4" />
      </svg>
    ),
  },
  {
    groupKey: "compliance",
    id: "audit",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z" />
        <path d="M14 3v6h6M8 13h8M8 17h5" />
      </svg>
    ),
  },
];

export const Sidebar: React.FC = () => {
  const { tab, goto, toggleCollapsed, interfaces, bgp, res, rtpolicy, gw, nat, staticRoutes, arp, startup, pending, t } =
    useConsole();

  const badges = useMemo(() => {
    const out: Partial<Record<TabId, { text: string; tone: string }>> = {};

    if (interfaces.length) {
      const bad = interfaces.filter(
        (i) => i.admin === "up" && i.oper !== "up" && (i.description || i.ipv4.length || (i.ipv6 || []).length || i.class === "sub-interface"),
      ).length;
      if (bad) out.if = { text: String(bad), tone: "warn" };
    }
    if (bgp) {
      const p = bgp.peers;
      const est = p.filter((x) => x.state === "established").length;
      out.bgp = { text: `${est}/${p.length}`, tone: est < p.length ? "bad" : "ok" };
    }
    if (res?.summary) {
      const rs = res.summary;
      const warn = Boolean(rs.abnormal_sensors || (rs.cpu_max ?? 0) >= 80 || (rs.mem_max ?? 0) >= 85);
      const txt = warn ? "!" : rs.cpu_max != null ? `${rs.cpu_max}%` : "";
      if (txt) out.resource = { text: txt, tone: warn ? "bad" : "ok" };
    }
    if (rtpolicy) {
      const cnt = (rtpolicy.route_policies?.length || 0) + (rtpolicy.ipv4_prefixes?.length || 0) + (rtpolicy.ipv6_prefixes?.length || 0);
      if (cnt) out.rtpolicy = { text: String(cnt), tone: "ok" };
    }
    if (gw) {
      const d = gw.tests.filter((x) => x.health === "down").length;
      out.gw = { text: d ? `${d} ${t.pages.downBadgeSuffix}` : String(gw.tests.length), tone: d ? "bad" : "ok" };
    }
    if (nat) {
      const cnt = (nat.servers?.length || 0) + (nat.binds?.length || 0);
      if (cnt) out.nat = { text: String(cnt), tone: "ok" };
    }
    if (staticRoutes.length) {
      const ina = staticRoutes.filter((r) => !r.active).length;
      if (ina) out.route = { text: `${ina} ${t.pages.offBadgeSuffix}`, tone: "warn" };
    }
    if (arp.length) {
      const inc = arp.filter((e) => !e.mac).length;
      if (inc) out.arp = { text: String(inc), tone: "warn" };
    }
    if (pending) {
      out.audit = { text: t.pages.pendingBadge, tone: "warn" };
    }
    const alerts = computeAlerts({ interfaces, bgp, gw, staticRoutes, arp, res, startup, pending, currentTab: tab, t }).filter(
      (a) => a.sev === "bad",
    ).length;
    if (alerts) out.home = { text: String(alerts), tone: "bad" };

    return out;
  }, [arp, bgp, gw, interfaces, nat, pending, res, rtpolicy, startup, staticRoutes, t, tab]);

  return (
    <aside className="sidebar">
      <div className="brand">
        <div className="logo">
          <BrandLogoIcon />
        </div>
        <div className="txt">
          <div className="t1">NetEngine Console</div>
          <div className="t2">{t.pages.brandSub}</div>
        </div>
      </div>

      <nav>
        {NAV_DEF.map((item) => {
          const b = badges[item.id];
          const label = t.pages.items[item.id];
          return (
            <React.Fragment key={item.id}>
              {item.groupKey ? <div className="grp">{t.pages.groups[item.groupKey]}</div> : null}
              <button
                type="button"
                className={tab === item.id ? "active" : ""}
                title={label}
                onClick={() => goto(item.id)}
              >
                {item.icon}
                <span className="lbl">{label}</span>
                <span className={`badge ${b?.tone || ""}`}>{b?.text || ""}</span>
              </button>
            </React.Fragment>
          );
        })}
      </nav>

      <div className="side-foot">
        <button type="button" title={t.pages.collapseTitle} onClick={toggleCollapsed}>
          <CollapseIcon />
        </button>
        <span className="txt">
          {t.pages.shortcutPre} <kbd>/</kbd> {t.pages.shortcutPost}
        </span>
      </div>
    </aside>
  );
};

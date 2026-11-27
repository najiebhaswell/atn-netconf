import type { Translations } from "../i18n";
import type {
  ArpEntry,
  BgpData,
  GwData,
  InterfaceItem,
  PendingCommit,
  ResourceData,
  StartupInfo,
  StaticRoute,
  TabId,
} from "../types";

export interface AlertItem {
  sev: "bad" | "warn" | "info";
  cat: string;
  text: string;
  sub?: string;
  go?: TabId;
  act?: "open-save";
}

export function computeAlerts(opts: {
  interfaces: InterfaceItem[];
  bgp: BgpData | null;
  gw: GwData | null;
  staticRoutes: StaticRoute[];
  arp: ArpEntry[];
  res: ResourceData | null;
  startup: StartupInfo | null;
  pending: PendingCommit | null;
  currentTab: TabId;
  t: Translations;
}): AlertItem[] {
  const out: AlertItem[] = [];
  const { interfaces, bgp, gw, staticRoutes, arp, res, startup, pending, currentTab, t } = opts;

  interfaces
    .filter(
      (i) =>
        i.admin === "up" &&
        i.oper !== "up" &&
        (i.description || i.ipv4.length || (i.ipv6 || []).length || i.class === "sub-interface"),
    )
    .forEach((i) =>
      out.push({
        sev: "bad",
        cat: "IF",
        text: t.alerts.ifOperDown(i.name, i.oper || "down"),
        sub: i.description || [...i.ipv4, ...(i.ipv6 || [])].join(", "),
        go: "if",
      }),
    );

  (bgp?.peers || [])
    .filter((p) => p.state !== "established")
    .forEach((p) =>
      out.push({
        sev: "bad",
        cat: "BGP",
        text: t.alerts.bgpDown(p.address, p.description || `AS ${p.remote_as}`, p.state),
        sub: p.vrf,
        go: "bgp",
      }),
    );

  (gw?.tests || [])
    .filter((x) => x.health === "down")
    .forEach((x) =>
      out.push({
        sev: "bad",
        cat: "NQA",
        text: t.alerts.nqaDown(x.name, x.dest || "–"),
        sub: x.routes.map((r) => `${r.prefix}/${r.mask_length}`).join(", "),
        go: "gw",
      }),
    );

  (gw?.tests || [])
    .filter((x) => x.health === "stopped")
    .forEach((x) => out.push({ sev: "warn", cat: "NQA", text: t.alerts.nqaStopped(x.name), go: "gw" }));

  staticRoutes
    .filter((r) => !r.active)
    .forEach((r) =>
      out.push({
        sev: "warn",
        cat: "ROUTE",
        text: t.alerts.staticInactive(`${r.prefix}/${r.mask_length}`),
        sub: r.vrf,
        go: "route",
      }),
    );

  interfaces
    .filter((i) => (i.rx_err || 0) + (i.tx_err || 0) > 0)
    .forEach((i) =>
      out.push({
        sev: "warn",
        cat: "IF",
        text: t.alerts.ifErrors(i.name),
        sub: `rx ${i.rx_err} / tx ${i.tx_err}`,
        go: "if",
      }),
    );

  arp
    .filter((e) => !e.mac)
    .forEach((e) =>
      out.push({
        sev: "info",
        cat: e.family === 6 ? "ND" : "ARP",
        text: t.alerts.arpIncomplete(e.family === 6 ? "ND" : "ARP", e.ip),
        sub: e.interface || undefined,
        go: "arp",
      }),
    );

  (res?.boards || []).forEach((b) => {
    if ((b.cpu_usage ?? 0) >= 80) {
      out.push({
        sev: (b.cpu_usage ?? 0) >= 90 ? "bad" : "warn",
        cat: "CPU",
        text: t.alerts.cpuHigh(b.position, b.cpu_usage ?? 0),
        go: "resource",
      });
    }
    if ((b.mem_usage ?? 0) >= 85) {
      out.push({
        sev: (b.mem_usage ?? 0) >= 92 ? "bad" : "warn",
        cat: "MEM",
        text: t.alerts.memHigh(b.position, b.mem_usage ?? 0),
        go: "resource",
      });
    }
  });

  if ((res?.summary?.abnormal_sensors || 0) > 0) {
    out.push({
      sev: "bad",
      cat: "HW",
      text: t.alerts.hwAbnormal(res?.summary?.abnormal_sensors || 0),
      go: "resource",
    });
  }

  if (startup?.unsaved) {
    out.push({
      sev: "info",
      cat: "CFG",
      text: t.alerts.cfgUnsaved(startup.next_file || "startup"),
      sub: t.alerts.cfgUnsavedSub,
      act: "open-save",
    });
  }

  if (pending) {
    out.unshift({
      sev: "warn",
      cat: "COMMIT",
      text: t.alerts.pendingCommit(pending.summary),
      go: currentTab,
    });
  }

  return out;
}

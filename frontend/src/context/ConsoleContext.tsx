import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { apiFetch } from "../api";
import { TRANSLATIONS, type Lang, type Translations } from "../i18n";
import type {
  ArpEntry,
  AuditEntry,
  BgpData,
  GwData,
  InterfaceItem,
  NatData,
  PendingCommit,
  ResourceData,
  RibEntry,
  RouterSummary,
  RoutersResponse,
  RtPolicyData,
  StartupInfo,
  StaticRoute,
  SystemInfo,
  TabId,
} from "../types";

export interface ToastItem {
  id: number;
  msg: string;
  kind: "ok" | "bad" | "warn" | "info";
}

export interface DiagLaunch {
  tool?: "ping" | "tracert" | "route" | "bgp_route";
  ip: string;
  vrf: string;
  source?: string;
  seq: number;
}

export type DrawerMode = "create" | "edit" | "delete" | "save" | "routers";

export interface DrawerConfig {
  _id?: number;
  title: string;
  mode: DrawerMode;
  api?: string;
  onSuccess?: () => void;
  render: (helpers: {
    setPayload: (payload: unknown, resetPlan?: boolean) => void;
    close: () => void;
  }) => React.ReactNode;
}

export const TAB_GROUP_KEY: Record<TabId, "monitoring" | "tools" | "compliance"> = {
  home: "monitoring",
  resource: "monitoring",
  if: "monitoring",
  bgp: "monitoring",
  rtpolicy: "monitoring",
  route: "monitoring",
  arp: "monitoring",
  gw: "monitoring",
  nat: "monitoring",
  diag: "tools",
  audit: "compliance",
};

const VALID_TABS = new Set<string>(Object.keys(TAB_GROUP_KEY));

interface ConsoleContextValue {
  routers: RouterSummary[];
  defaultRouterId: string;
  activeRouter: string;
  loadRouters: () => Promise<void>;
  switchRouter: (rid: string, force?: boolean) => void;

  tab: TabId;
  goto: (t: TabId, push?: boolean) => void;

  system: SystemInfo | null;
  interfaces: InterfaceItem[];
  protectedIfs: Set<string>;
  bgp: BgpData | null;
  res: ResourceData | null;
  rtpolicy: RtPolicyData | null;
  staticRoutes: StaticRoute[];
  rib: RibEntry[];
  ribTotal: number;
  ribLimit: number;
  vrfs: string[] | null;
  arp: ArpEntry[];
  gw: GwData | null;
  nat: NatData | null;
  startup: StartupInfo | null;
  auditRecent: AuditEntry[];
  auditAll: AuditEntry[];
  auditTotal: number;

  pending: PendingCommit | null;
  pendingTimeout: number;
  pendingRemaining: number;
  setPendingState: (p: PendingCommit | null) => void;
  confirmPending: () => Promise<void>;
  cancelPending: () => Promise<void>;

  loadingCore: boolean;
  loadingRes: boolean;
  loadingRtp: boolean;
  loadingRoutes: boolean;
  loadingArp: boolean;
  loadingGw: boolean;
  loadingNat: boolean;
  loadingAudit: boolean;
  lastLoadAt: number;
  autoRefresh: boolean;
  setAutoRefresh: (v: boolean) => void;
  nextAutoAt: number;

  errs: Record<string, string>;
  errorText: string;
  setErr: (src: string, msg: string) => void;

  toasts: ToastItem[];
  toast: (msg: string, kind?: ToastItem["kind"], ms?: number) => void;
  dismissToast: (id: number) => void;
  note: (msg: string) => void;

  loadSystem: () => Promise<void>;
  loadCore: (fresh?: boolean) => Promise<void>;
  loadPending: () => Promise<void>;
  loadStartup: (fresh?: boolean) => Promise<void>;
  loadResources: (fresh?: boolean) => Promise<void>;
  ensureRtPolicy: (fresh?: boolean) => Promise<RtPolicyData | null>;
  loadRtPolicy: (fresh?: boolean) => Promise<void>;
  loadRoutes: (fresh?: boolean) => Promise<void>;
  ensureVrfs: () => Promise<string[]>;
  loadArp: () => Promise<void>;
  ensureGw: (fresh?: boolean) => Promise<GwData | null>;
  loadGw: (fresh?: boolean) => Promise<void>;
  loadNat: (fresh?: boolean) => Promise<void>;
  loadAudit: () => Promise<void>;
  loadHome: () => Promise<void>;

  drawer: DrawerConfig | null;
  openDialog: (cfg: DrawerConfig) => void;
  closeDialog: () => void;

  diagLaunch: DiagLaunch | null;
  pingFrom: (ip: string, vrf?: string, source?: string) => void;
  abortDiagRef: React.MutableRefObject<AbortController | null>;

  theme: "light" | "dark";
  toggleTheme: () => void;
  lang: Lang;
  setLang: (l: Lang) => void;
  toggleLang: () => void;
  t: Translations;
  collapsed: boolean;
  toggleCollapsed: () => void;
}

const ConsoleContext = createContext<ConsoleContextValue | null>(null);

export const ConsoleProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [routers, setRouters] = useState<RouterSummary[]>([]);
  const [defaultRouterId, setDefaultRouterId] = useState("");
  const [activeRouter, setActiveRouter] = useState(() => localStorage.getItem("active_router") || "");
  const epochRef = useRef(0);
  const routerRef = useRef(activeRouter);
  routerRef.current = activeRouter;

  const [tab, setTab] = useState<TabId>(() => {
    const h = location.hash.replace(/^#\/?/, "");
    return VALID_TABS.has(h) ? (h as TabId) : "home";
  });

  const [system, setSystem] = useState<SystemInfo | null>(null);
  const [interfaces, setInterfaces] = useState<InterfaceItem[]>([]);
  const [protectedIfs, setProtectedIfs] = useState<Set<string>>(new Set());
  const [bgp, setBgp] = useState<BgpData | null>(null);
  const [res, setRes] = useState<ResourceData | null>(null);
  const [rtpolicy, setRtpolicy] = useState<RtPolicyData | null>(null);
  const [staticRoutes, setStaticRoutes] = useState<StaticRoute[]>([]);
  const [rib, setRib] = useState<RibEntry[]>([]);
  const [ribTotal, setRibTotal] = useState(0);
  const [ribLimit, setRibLimit] = useState(500);
  const [vrfs, setVrfs] = useState<string[] | null>(null);
  const [arp, setArp] = useState<ArpEntry[]>([]);
  const [gw, setGw] = useState<GwData | null>(null);
  const [nat, setNat] = useState<NatData | null>(null);
  const [startup, setStartup] = useState<StartupInfo | null>(null);
  const [auditRecent, setAuditRecent] = useState<AuditEntry[]>([]);
  const [auditAll, setAuditAll] = useState<AuditEntry[]>([]);
  const [auditTotal, setAuditTotal] = useState(0);

  const [pending, setPending] = useState<PendingCommit | null>(null);
  const [pendingTimeout, setPendingTimeout] = useState(120);
  const [pendingRemaining, setPendingRemaining] = useState(0);

  const [loadingCore, setLoadingCore] = useState(false);
  const [loadingRes, setLoadingRes] = useState(false);
  const [loadingRtp, setLoadingRtp] = useState(false);
  const [loadingRoutes, setLoadingRoutes] = useState(false);
  const [loadingArp, setLoadingArp] = useState(false);
  const [loadingGw, setLoadingGw] = useState(false);
  const [loadingNat, setLoadingNat] = useState(false);
  const [loadingAudit, setLoadingAudit] = useState(false);
  const [lastLoadAt, setLastLoadAt] = useState(0);
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [nextAutoAt, setNextAutoAt] = useState(() => Date.now() + 30000);

  const [errs, setErrs] = useState<Record<string, string>>({});
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const toastIdRef = useRef(1);

  const [drawer, setDrawer] = useState<DrawerConfig | null>(null);
  const drawerSeqRef = useRef(1);
  const openDialog = useCallback((cfg: DrawerConfig) => {
    setDrawer({ ...cfg, _id: drawerSeqRef.current++ });
  }, []);
  const closeDialog = useCallback(() => setDrawer(null), []);
  const [diagLaunch, setDiagLaunch] = useState<DiagLaunch | null>(null);
  const abortDiagRef = useRef<AbortController | null>(null);

  const [theme, setTheme] = useState<"light" | "dark">(() => {
    const saved = localStorage.getItem("theme");
    if (saved === "dark" || saved === "light") return saved;
    return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  });
  const [lang, setLang] = useState<Lang>(() => {
    const saved = localStorage.getItem("lang");
    return saved === "en" || saved === "id" ? saved : "id";
  });
  const t = TRANSLATIONS[lang];
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem("collapsed") === "1");

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem("theme", theme);
  }, [theme]);

  useEffect(() => {
    document.documentElement.lang = lang;
    localStorage.setItem("lang", lang);
  }, [lang]);

  useEffect(() => {
    localStorage.setItem("collapsed", collapsed ? "1" : "0");
  }, [collapsed]);

  const dismissToast = useCallback((id: number) => {
    setToasts((prev) => prev.filter((x) => x.id !== id));
  }, []);

  const toast = useCallback((msg: string, kind: ToastItem["kind"] = "ok", ms = 7000) => {
    if (!msg) return;
    const id = toastIdRef.current++;
    setToasts((prev) => [...prev, { id, msg, kind }]);
    if (ms > 0) {
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((x) => x.id !== id));
      }, ms);
    }
  }, []);

  const note = useCallback(
    (msg: string) => {
      if (!msg) return;
      toast(msg, /rollback|Dibatalkan|Batas waktu|aborted|timeout|Tidak dikonfirmasi/i.test(msg) ? "warn" : "ok");
    },
    [toast],
  );

  const setErr = useCallback((src: string, msg: string) => {
    setErrs((prev) => {
      if (!msg && !(src in prev)) return prev;
      if (msg && prev[src] === msg) return prev;
      const next = { ...prev };
      if (msg) next[src] = msg;
      else delete next[src];
      return next;
    });
  }, []);

  const errorText = useMemo(() => Object.values(errs).filter(Boolean).join(" · "), [errs]);

  const setPendingState = useCallback((p: PendingCommit | null) => {
    setPending(p);
    setPendingRemaining(p ? p.remaining : 0);
  }, []);

  const loadRouters = useCallback(async () => {
    try {
      const j = await apiFetch<RoutersResponse>("/api/routers", undefined, { includeRouterHeader: false });
      const list = j.routers || [];
      setRouters(list);
      setDefaultRouterId(j.default || "");
      const cur = routerRef.current;
      if (!cur || !list.some((x) => x.id === cur)) {
        const nextId = j.default || list[0]?.id || "";
        if (nextId) {
          setActiveRouter(nextId);
          routerRef.current = nextId;
          localStorage.setItem("active_router", nextId);
        }
      }
    } catch {
      /* abaikan error background */
    }
  }, []);

  const loadSystem = useCallback(async () => {
    const ep = epochRef.current;
    const rid = routerRef.current;
    try {
      const s = await apiFetch<SystemInfo>("/api/system", rid);
      if (ep !== epochRef.current) return;
      setSystem(s);
    } catch {
      if (ep === epochRef.current) setSystem(null);
    }
  }, []);

  const loadPending = useCallback(async () => {
    const ep = epochRef.current;
    const rid = routerRef.current;
    try {
      const st = await apiFetch<{ pending: PendingCommit | null; timeout: number }>("/api/commit/status", rid);
      if (ep !== epochRef.current) return;
      setPendingTimeout(st.timeout);
      setPendingState(st.pending);
    } catch {
      /* abaikan */
    }
  }, [setPendingState]);

  const loadStartup = useCallback(async (fresh = false) => {
    const ep = epochRef.current;
    const rid = routerRef.current;
    try {
      const s = await apiFetch<StartupInfo>(`/api/config/startup${fresh ? "?fresh=true" : ""}`, rid);
      if (ep !== epochRef.current) return;
      setStartup(s);
    } catch {
      /* abaikan */
    }
  }, []);

  const gwInflightRef = useRef<Promise<GwData | null> | null>(null);
  const ensureGw = useCallback(async (fresh = false): Promise<GwData | null> => {
    if (!fresh && gw) return gw;
    if (!fresh && gwInflightRef.current) return gwInflightRef.current;
    const ep = epochRef.current;
    const rid = routerRef.current;
    const p = apiFetch<GwData>(`/api/gwcheck${fresh ? "?fresh=true" : ""}`, rid)
      .then((d) => {
        if (ep === epochRef.current) setGw(d);
        return d;
      })
      .finally(() => {
        if (gwInflightRef.current === p) gwInflightRef.current = null;
      });
    if (!fresh) gwInflightRef.current = p;
    return p;
  }, [gw]);

  const loadCore = useCallback(async (fresh = false) => {
    const ep = epochRef.current;
    const rid = routerRef.current;
    setLoadingCore(true);
    const pi = apiFetch<{ fetched: number; interfaces: InterfaceItem[]; protected: string[] }>(
      `/api/interfaces${fresh ? "?fresh=true" : ""}`,
      rid,
    ).then((i) => {
      if (ep !== epochRef.current) return i.fetched;
      setInterfaces(i.interfaces || []);
      setProtectedIfs(new Set(i.protected || []));
      return i.fetched;
    });
    const pb = apiFetch<BgpData>(`/api/bgp${fresh ? "?fresh=true" : ""}`, rid).then((b) => {
      if (ep !== epochRef.current) return b.fetched;
      setBgp(b);
      return b.fetched;
    });
    if (tab !== "gw" && tab !== "home") {
      ensureGw().catch(() => {});
    }
    const results = await Promise.allSettled([pi, pb]);
    if (ep !== epochRef.current) return;
    const errList = results
      .filter((r): r is PromiseRejectedResult => r.status === "rejected")
      .map((r) => (r.reason as Error)?.message || "Gagal memuat data");
    setErr("core", errList.join(" · "));
    if (results.some((r) => r.status === "fulfilled")) {
      setLastLoadAt(Date.now());
    }
    setLoadingCore(false);
  }, [ensureGw, setErr, tab]);

  const loadResources = useCallback(async (fresh = false) => {
    const ep = epochRef.current;
    const rid = routerRef.current;
    setLoadingRes(true);
    try {
      const r = await apiFetch<ResourceData>(`/api/resources${fresh ? "?fresh=true" : ""}`, rid);
      if (ep !== epochRef.current) return;
      setRes(r);
      setErr("res", "");
    } catch (e) {
      if (ep === epochRef.current) setErr("res", (e as Error).message);
    } finally {
      if (ep === epochRef.current) setLoadingRes(false);
    }
  }, [setErr]);

  const rtpInflightRef = useRef<Promise<RtPolicyData | null> | null>(null);
  const ensureRtPolicy = useCallback(async (fresh = false): Promise<RtPolicyData | null> => {
    if (!fresh && rtpolicy) return rtpolicy;
    if (!fresh && rtpInflightRef.current) return rtpInflightRef.current;
    const ep = epochRef.current;
    const rid = routerRef.current;
    const p = apiFetch<RtPolicyData>(`/api/rtpolicy${fresh ? "?fresh=true" : ""}`, rid)
      .then((d) => {
        if (ep === epochRef.current) setRtpolicy(d);
        return d;
      })
      .finally(() => {
        if (rtpInflightRef.current === p) rtpInflightRef.current = null;
      });
    if (!fresh) rtpInflightRef.current = p;
    return p;
  }, [rtpolicy]);

  const loadRtPolicy = useCallback(async (fresh = false) => {
    const ep = epochRef.current;
    setLoadingRtp(true);
    try {
      await ensureRtPolicy(fresh);
      if (ep === epochRef.current) setErr("rtp", "");
    } catch (e) {
      if (ep === epochRef.current) setErr("rtp", (e as Error).message);
    } finally {
      if (ep === epochRef.current) setLoadingRtp(false);
    }
  }, [ensureRtPolicy, setErr]);

  const ensureVrfs = useCallback(async (): Promise<string[]> => {
    if (vrfs) return vrfs;
    const ep = epochRef.current;
    const rid = routerRef.current;
    const v = await apiFetch<{ vrfs: string[] }>("/api/vrfs", rid);
    if (ep === epochRef.current) setVrfs(v.vrfs);
    return v.vrfs;
  }, [vrfs]);

  const loadRoutes = useCallback(async (fresh = false) => {
    const ep = epochRef.current;
    const rid = routerRef.current;
    setLoadingRoutes(true);
    try {
      const [st, rb, v] = await Promise.all([
        apiFetch<{ fetched: number; routes: StaticRoute[]; tracked_error?: string | null }>(
          `/api/routes/static${fresh ? "?fresh=true" : ""}`,
          rid,
        ),
        apiFetch<{ fetched: number; routes: RibEntry[]; total: number; limit: number }>("/api/routes/rib", rid),
        ensureVrfs(),
      ]);
      if (ep !== epochRef.current) return;
      setStaticRoutes(st.routes);
      setRib(rb.routes);
      setRibTotal(rb.total);
      setRibLimit(rb.limit);
      setVrfs(v);
      setErr("route", st.tracked_error ? `Binding track nqa dari CLI gagal dibaca: ${st.tracked_error}` : "");
    } catch (e) {
      if (ep === epochRef.current) setErr("route", (e as Error).message);
    } finally {
      if (ep === epochRef.current) setLoadingRoutes(false);
    }
  }, [ensureVrfs, setErr]);

  const loadArp = useCallback(async () => {
    const ep = epochRef.current;
    const rid = routerRef.current;
    setLoadingArp(true);
    try {
      const r = await apiFetch<{ fetched: number; entries: ArpEntry[] }>("/api/arp", rid);
      if (ep !== epochRef.current) return;
      setArp(r.entries || []);
      setErr("arp", "");
    } catch (e) {
      if (ep === epochRef.current) setErr("arp", (e as Error).message);
    } finally {
      if (ep === epochRef.current) setLoadingArp(false);
    }
  }, [setErr]);

  const loadGw = useCallback(async (fresh = false) => {
    const ep = epochRef.current;
    setLoadingGw(true);
    try {
      await ensureGw(fresh);
      if (ep === epochRef.current) setErr("gw", "");
    } catch (e) {
      if (ep === epochRef.current) setErr("gw", (e as Error).message);
    } finally {
      if (ep === epochRef.current) setLoadingGw(false);
    }
  }, [ensureGw, setErr]);

  const loadNat = useCallback(async (fresh = false) => {
    const ep = epochRef.current;
    const rid = routerRef.current;
    setLoadingNat(true);
    try {
      const d = await apiFetch<NatData>(`/api/nat${fresh ? "?fresh=true" : ""}`, rid);
      if (ep !== epochRef.current) return;
      setNat(d);
      setErr("nat", "");
    } catch (e) {
      if (ep === epochRef.current) {
        const msg = (e as Error).message;
        setErr("nat", msg === "Not Found" ? "Endpoint /api/nat belum aktif — restart server webui/app.py dulu." : msg);
      }
    } finally {
      if (ep === epochRef.current) setLoadingNat(false);
    }
  }, [setErr]);

  const loadAudit = useCallback(async () => {
    const ep = epochRef.current;
    const rid = routerRef.current;
    setLoadingAudit(true);
    try {
      const r = await apiFetch<{ entries: AuditEntry[]; total: number }>("/api/audit?limit=1000", rid);
      if (ep !== epochRef.current) return;
      setAuditAll(r.entries || []);
      setAuditTotal(r.total || 0);
      setErr("audit", "");
    } catch (e) {
      if (ep === epochRef.current) setErr("audit", (e as Error).message);
    } finally {
      if (ep === epochRef.current) setLoadingAudit(false);
    }
  }, [setErr]);

  const loadHome = useCallback(async () => {
    const ep = epochRef.current;
    const rid = routerRef.current;
    await Promise.allSettled([
      res ? Promise.resolve() : loadResources(),
      gw ? Promise.resolve() : ensureGw().catch(() => {}),
      staticRoutes.length
        ? Promise.resolve()
        : apiFetch<{ routes: StaticRoute[] }>("/api/routes/static", rid).then((r) => {
            if (ep === epochRef.current) setStaticRoutes(r.routes || []);
          }),
      arp.length
        ? Promise.resolve()
        : apiFetch<{ entries: ArpEntry[] }>("/api/arp", rid).then((r) => {
            if (ep === epochRef.current) setArp(r.entries || []);
          }),
      apiFetch<{ entries: AuditEntry[] }>("/api/audit?limit=8", rid).then((r) => {
        if (ep === epochRef.current) setAuditRecent(r.entries || []);
      }),
    ]);
  }, [arp.length, ensureGw, gw, loadResources, res, staticRoutes.length]);

  const confirmPending = useCallback(async () => {
    const sum = pending?.summary || "";
    const rid = routerRef.current;
    const r = await apiFetch<{ note?: string }>("/api/commit/confirm", rid, { method: "POST", body: {} });
    setPendingState(null);
    setErr("commit", "");
    note(t.pending.confirmedMsg(sum) + (r.note ? ` (${r.note})` : ""));
    loadCore(true);
    loadStartup(true);
    if (tab === "rtpolicy") loadRtPolicy(true);
    if (tab === "route") loadRoutes(true);
    if (tab === "gw") loadGw(true);
    if (tab === "nat") loadNat(true);
    if (tab === "home") loadHome();
  }, [loadCore, loadGw, loadHome, loadNat, loadRoutes, loadRtPolicy, loadStartup, note, pending, setErr, setPendingState, t, tab]);

  const cancelPending = useCallback(async () => {
    const sum = pending?.summary || "";
    const rid = routerRef.current;
    const r = await apiFetch<{ note?: string }>("/api/commit/cancel", rid, { method: "POST", body: {} });
    setPendingState(null);
    setErr("commit", "");
    note(t.pending.cancelledMsg(sum) + (r.note ? ` (${r.note})` : ""));
    loadCore(true);
    loadStartup(true);
    if (tab === "rtpolicy") loadRtPolicy(true);
    if (tab === "route") loadRoutes(true);
    if (tab === "gw") loadGw(true);
    if (tab === "nat") loadNat(true);
    if (tab === "home") loadHome();
  }, [loadCore, loadGw, loadHome, loadNat, loadRoutes, loadRtPolicy, loadStartup, note, pending, setErr, setPendingState, t, tab]);

  // Countdown pending commit timer
  useEffect(() => {
    if (!pending) return;
    let left = pending.remaining;
    setPendingRemaining(left);
    const id = window.setInterval(() => {
      left -= 1;
      setPendingRemaining(Math.max(0, left));
      if (left <= 0) {
        window.clearInterval(id);
        loadPending();
        loadCore(true);
        note(t.pending.expiredMsg(pending.summary));
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [loadCore, loadPending, note, pending, t]);

  const goto = useCallback((nextTab: TabId, push = true) => {
    const target = VALID_TABS.has(nextTab) ? nextTab : "home";
    setTab(target);
    if (push && location.hash !== `#/${target}`) {
      history.replaceState(null, "", `#/${target}`);
    }
  }, []);

  const switchRouter = useCallback(
    (rid: string, force = false) => {
      if (!rid || (!force && rid === routerRef.current)) return;
      abortDiagRef.current?.abort();
      epochRef.current += 1;
      gwInflightRef.current = null;
      rtpInflightRef.current = null;

      setActiveRouter(rid);
      routerRef.current = rid;
      localStorage.setItem("active_router", rid);

      setSystem(null);
      setInterfaces([]);
      setProtectedIfs(new Set());
      setBgp(null);
      setRes(null);
      setRtpolicy(null);
      setStaticRoutes([]);
      setRib([]);
      setRibTotal(0);
      setVrfs(null);
      setArp([]);
      setGw(null);
      setNat(null);
      setStartup(null);
      setAuditRecent([]);
      setAuditAll([]);
      setPendingState(null);
      setErrs({});
      setLastLoadAt(0);
    },
    [setPendingState],
  );

  // Sync URL hash changes
  useEffect(() => {
    const onHash = () => {
      const h = location.hash.replace(/^#\/?/, "");
      setTab(VALID_TABS.has(h) ? (h as TabId) : "home");
    };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  // Update document title
  useEffect(() => {
    const devLabel = system?.sys_name || system?.host || t.common.loading;
    document.title = `${t.pages.items[tab]} · ${devLabel} · NetEngine Console`;
  }, [system, t, tab]);

  // Initial router load + load data whenever activeRouter changes
  const bootedRef = useRef(false);
  useEffect(() => {
    if (!bootedRef.current) {
      bootedRef.current = true;
      loadRouters().then(() => {
        loadPending();
        loadSystem();
        loadStartup();
        loadCore();
      });
      return;
    }
    loadPending();
    loadSystem();
    loadStartup();
    loadCore();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeRouter]);

  // Lazy load active tab data when tab or activeRouter changes
  useEffect(() => {
    if (!activeRouter && routers.length === 0) return;
    if (tab === "home") loadHome();
    else if (tab === "resource") loadResources();
    else if (tab === "rtpolicy") loadRtPolicy();
    else if (tab === "route") loadRoutes();
    else if (tab === "arp") loadArp();
    else if (tab === "gw") loadGw();
    else if (tab === "nat") loadNat();
    else if (tab === "audit") loadAudit();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, activeRouter]);

  // Auto-refresh interval every 30s
  useEffect(() => {
    const id = window.setInterval(() => {
      setNextAutoAt(Date.now() + 30000);
      if (!autoRefresh || document.hidden) return;
      loadCore();
      loadStartup();
      if (tab === "resource") loadResources();
      else if (tab === "arp") loadArp();
      else if (tab === "gw") loadGw();
      else if (tab === "nat") loadNat();
      else if (tab === "rtpolicy") loadRtPolicy();
      else if (tab === "route") loadRoutes();
      else if (tab === "home") loadHome();
      else if (tab === "audit") loadAudit();
    }, 30000);
    return () => window.clearInterval(id);
  }, [autoRefresh, loadArp, loadAudit, loadCore, loadGw, loadHome, loadNat, loadResources, loadRoutes, loadRtPolicy, loadStartup, tab]);

  // Keyboard shortcut `/` to focus active tab search
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const el = document.activeElement;
      if (e.key === "/" && el && !/INPUT|TEXTAREA|SELECT/.test(el.tagName) && !drawer) {
        const box = document.querySelector<HTMLInputElement>("section.view input[type=search], section.view input[data-diag-dest]");
        if (box) {
          e.preventDefault();
          box.focus();
          box.select();
        }
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [drawer]);

  const pingFrom = useCallback(
    (ip: string, vrf = "_public_", source = "") => {
      setDiagLaunch({ ip, vrf, source, seq: Date.now() });
      goto("diag");
    },
    [goto],
  );

  const value: ConsoleContextValue = {
    routers,
    defaultRouterId,
    activeRouter,
    loadRouters,
    switchRouter,
    tab,
    goto,
    system,
    interfaces,
    protectedIfs,
    bgp,
    res,
    rtpolicy,
    staticRoutes,
    rib,
    ribTotal,
    ribLimit,
    vrfs,
    arp,
    gw,
    nat,
    startup,
    auditRecent,
    auditAll,
    auditTotal,
    pending,
    pendingTimeout,
    pendingRemaining,
    setPendingState,
    confirmPending,
    cancelPending,
    loadingCore,
    loadingRes,
    loadingRtp,
    loadingRoutes,
    loadingArp,
    loadingGw,
    loadingNat,
    loadingAudit,
    lastLoadAt,
    autoRefresh,
    setAutoRefresh,
    nextAutoAt,
    errs,
    errorText,
    setErr,
    toasts,
    toast,
    dismissToast,
    note,
    loadSystem,
    loadCore,
    loadPending,
    loadStartup,
    loadResources,
    ensureRtPolicy,
    loadRtPolicy,
    loadRoutes,
    ensureVrfs,
    loadArp,
    ensureGw,
    loadGw,
    loadNat,
    loadAudit,
    loadHome,
    drawer,
    openDialog,
    closeDialog,
    diagLaunch,
    pingFrom,
    abortDiagRef,
    theme,
    toggleTheme: () => setTheme((cur) => (cur === "dark" ? "light" : "dark")),
    lang,
    setLang,
    toggleLang: () => setLang((cur) => (cur === "id" ? "en" : "id")),
    t,
    collapsed,
    toggleCollapsed: () => setCollapsed((c) => !c),
  };

  return <ConsoleContext.Provider value={value}>{children}</ConsoleContext.Provider>;
};

export function useConsole(): ConsoleContextValue {
  const ctx = useContext(ConsoleContext);
  if (!ctx) throw new Error("useConsole must be inside ConsoleProvider");
  return ctx;
}

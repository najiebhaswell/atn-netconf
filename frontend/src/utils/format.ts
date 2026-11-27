import type { Lang } from "../i18n";

export function bps(v?: number | null): string {
  if (v == null) return "–";
  const units = ["bps", "Kbps", "Mbps", "Gbps", "Tbps"];
  let n = v;
  let i = 0;
  while (n >= 1000 && i < units.length - 1) {
    n /= 1000;
    i++;
  }
  return `${i ? n.toFixed(n < 10 ? 2 : 1) : n} ${units[i]}`;
}

export function speed(v?: number | null): string {
  if (!v) return "–";
  if (v >= 1e9) return `${v / 1e9}G`;
  if (v >= 1e6) return `${v / 1e6}M`;
  return `${v / 1e3}K`;
}

export function uptime(v?: number | string | null, lang: Lang = "id"): string {
  const n = Number(v);
  if (!v || Number.isNaN(n)) return String(v ?? "");
  const d = Math.floor(n / 86400);
  const h = Math.floor((n % 86400) / 3600);
  const m = Math.floor((n % 3600) / 60);
  if (lang === "en") {
    return `${d ? `${d}d ` : ""}${h}h ${m}m`;
  }
  return `${d ? `${d}h ` : ""}${h}j ${m}m`;
}

export function fmtKB(kb?: number | null): string {
  if (kb == null) return "–";
  if (kb >= 1048576) return `${(kb / 1048576).toFixed(2)} GB`;
  if (kb >= 1024) return `${(kb / 1024).toFixed(1)} MB`;
  return `${kb} KB`;
}

export function fmtTime(iso?: string | null, lang: Lang = "id"): string {
  if (!iso) return "–";
  return new Date(iso).toLocaleString(lang === "en" ? "en-US" : "id-ID", { hour12: false });
}

export function fmtClock(epochSec: number, lang: Lang = "id"): string {
  return new Date(epochSec * 1000).toLocaleTimeString(lang === "en" ? "en-US" : "id-ID", { hour12: false });
}

export function ipToNum(ip?: string | null): number {
  return ((ip || "").split(".").reduce((a, o) => a * 256 + (+o || 0), 0)) >>> 0;
}

export function parseIPv6(ip?: string | null): bigint | null {
  if (!ip || !ip.includes(":")) return null;
  const zone = ip.split("%")[0];
  const parts = zone.split("::");
  if (parts.length > 2) return null;
  const left = parts[0] ? parts[0].split(":") : [];
  const right = parts.length === 2 && parts[1] ? parts[1].split(":") : [];
  const missing = 8 - (left.length + right.length);
  if ((parts.length === 1 && missing !== 0) || (parts.length === 2 && missing < 1)) return null;
  const groups = [...left, ...Array(Math.max(0, missing)).fill("0"), ...right];
  if (groups.length !== 8 || groups.some((g) => !/^[0-9a-fA-F]{1,4}$/.test(g))) return null;
  return groups.reduce((acc, g) => (acc << 16n) | BigInt(parseInt(g, 16)), 0n);
}

export function ipSortKey(ip?: string | null): bigint {
  if (!ip) return -1n;
  if (ip.includes(":")) return (1n << 128n) + (parseIPv6(ip) ?? 0n);
  return BigInt(ipToNum(ip));
}

export function isIPv4(x: string): boolean {
  return /^\d{1,3}(\.\d{1,3}){3}$/.test(x) && x.split(".").every((o) => +o <= 255);
}

export function isIPv6(x: string): boolean {
  return parseIPv6(x) !== null;
}

export function inNet(ip: string, prefix: string, len: number): boolean {
  if (ip.includes(":") !== prefix.includes(":")) return false;
  if (len === 0) return true;
  if (ip.includes(":")) {
    const a = parseIPv6(ip);
    const b = parseIPv6(prefix);
    if (a === null || b === null) return false;
    const shift = BigInt(128 - len);
    return (a >> shift) === (b >> shift);
  }
  return (ipToNum(ip) >>> (32 - len)) === (ipToNum(prefix) >>> (32 - len));
}

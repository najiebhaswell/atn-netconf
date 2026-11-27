function formatErrorDetail(detail: unknown, fallback: string): string {
  if (!detail) return fallback;
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail)) {
    const msgs = detail
      .map((item) => {
        if (typeof item === "string") return item;
        if (item && typeof item === "object") {
          const rec = item as { loc?: unknown[]; msg?: string };
          const loc = Array.isArray(rec.loc) ? rec.loc.join(".") : "";
          return rec.msg ? (loc ? `${loc}: ${rec.msg}` : rec.msg) : JSON.stringify(item);
        }
        return String(item);
      })
      .filter(Boolean);
    return msgs.join("; ") || fallback;
  }
  if (typeof detail === "object") {
    return (detail as { message?: string }).message || JSON.stringify(detail);
  }
  return String(detail);
}

export async function apiFetch<T>(
  url: string,
  routerId?: string,
  options?: {
    method?: string;
    body?: unknown;
    includeRouterHeader?: boolean;
  },
): Promise<T> {
  const headers: Record<string, string> = {};
  const includeRouter = options?.includeRouterHeader !== false;
  if (includeRouter && routerId) {
    headers["X-Router-Id"] = routerId;
  }
  const hasBody = options?.body !== undefined;
  if (hasBody) {
    headers["Content-Type"] = "application/json";
  }
  const method = options?.method ?? (hasBody ? "POST" : "GET");
  const res = await fetch(url, {
    method,
    headers,
    body: hasBody ? JSON.stringify(options?.body) : undefined,
  });
  const payload = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(formatErrorDetail((payload as { detail?: unknown }).detail, res.statusText));
  }
  return payload as T;
}

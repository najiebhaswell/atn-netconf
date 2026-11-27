import React from "react";

interface StatusPillProps {
  value?: string | null;
  label?: string;
  title?: string;
  className?: string;
}

export const StatusPill: React.FC<StatusPillProps> = ({ value, label, title, className = "" }) => {
  const v = (value || "").toLowerCase();
  const cls = v === "up" || v === "established" ? "up" : v === "down" || v === "idle" ? "down" : v ? "warn" : "off";
  return (
    <span className={`pill ${cls} ${className}`.trim()} title={title}>
      {label ?? (value || "–")}
    </span>
  );
};

export const SensorStatePill: React.FC<{ state?: string | null }> = ({ state }) => {
  if (!state) return <span className="muted">–</span>;
  const l = String(state).trim().toLowerCase();
  const cls = /^(normal|ok|plug|present|registered)$/.test(l) ? "up" : /minor|warn/.test(l) ? "warn" : "down";
  return <span className={`pill ${cls}`}>{state}</span>;
};

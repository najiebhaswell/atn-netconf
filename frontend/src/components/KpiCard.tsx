import React from "react";

interface KpiCardProps {
  label: string;
  value: React.ReactNode;
  sub?: React.ReactNode;
  tone?: "ok" | "bad" | "warn" | "acc" | "";
  pct?: number | null;
  onClick?: () => void;
}

export const KpiCard: React.FC<KpiCardProps> = ({
  label,
  value,
  sub,
  tone = "",
  pct = null,
  onClick,
}) => {
  return (
    <div
      className={`card ${tone} ${onClick ? "click" : ""}`.trim()}
      onClick={onClick}
      role={onClick ? "button" : undefined}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={onClick ? (e) => { if (e.key === "Enter" || e.key === " ") onClick(); } : undefined}
    >
      <div className="k">{label}</div>
      <div className="v">{value}</div>
      {sub ? <div className="s">{sub}</div> : null}
      {pct != null ? (
        <div className="cprog">
          <i style={{ width: `${Math.max(0, Math.min(100, pct))}%` }} />
        </div>
      ) : null}
    </div>
  );
};

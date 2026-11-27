import React, { useMemo, useState } from "react";
import { Select } from "../components/Select";
import { useConsole } from "../context/ConsoleContext";

export const AuditTab: React.FC = () => {
  const { auditAll, auditTotal, loadingAudit, loadAudit, t } = useConsole();
  const [filter, setFilter] = useState("");
  const [eventFilter, setEventFilter] = useState("");
  const [viaFilter, setViaFilter] = useState("");
  const [expanded, setExpanded] = useState<Record<number, boolean>>({});

  const events = useMemo(() => [...new Set(auditAll.map((e) => e.event))].sort(), [auditAll]);

  const rows = useMemo(() => {
    const q = filter.trim().toLowerCase();
    return auditAll.filter((e) => {
      const via = e.via || (e.event === "diag" ? "cli" : "netconf");
      if (eventFilter && e.event !== eventFilter) return false;
      if (viaFilter && via !== viaFilter) return false;
      if (!q) return true;
      return JSON.stringify(e).toLowerCase().includes(q);
    });
  }, [auditAll, eventFilter, filter, viaFilter]);

  return (
    <section className="view">
      <div className="toolbar">
        <input
          type="search"
          placeholder={t.audit.searchPlaceholder}
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        />
        <Select className="sel" value={eventFilter} onChange={(e) => setEventFilter(e.target.value)}>
          <option value="">{t.audit.allEvents}</option>
          {events.map((ev) => (
            <option key={ev} value={ev}>
              {ev}
            </option>
          ))}
        </Select>
        <Select className="sel" value={viaFilter} onChange={(e) => setViaFilter(e.target.value)}>
          <option value="">{t.audit.allPaths}</option>
          <option value="netconf">NETCONF</option>
          <option value="cli">CLI</option>
        </Select>
        <span className="sp" />
        <span className="muted" style={{ fontSize: 12 }}>
          {t.audit.countLabel(auditAll.length, auditTotal)}
        </span>
        <button type="button" className="btn" disabled={loadingAudit} onClick={loadAudit}>
          {loadingAudit ? t.common.loading : t.common.refresh}
        </button>
      </div>

      <div className="tablewrap">
        <table>
          <thead>
            <tr>
              <th>{t.audit.colTime}</th>
              <th>{t.audit.colEvent}</th>
              <th>{t.audit.colPath}</th>
              <th>{t.audit.colSummary}</th>
              <th>{t.audit.colHost}</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {loadingAudit && !auditAll.length ? (
              <tr className="skel">
                <td colSpan={6} />
              </tr>
            ) : rows.length ? (
              rows.map((e, idx) => {
                const detail = [e.xml, e.lines && e.lines.join("\n"), e.diff, e.error, e.note, e.output]
                  .filter(Boolean)
                  .join("\n\n");
                const isOpen = Boolean(expanded[idx]);
                return (
                  <React.Fragment key={idx}>
                    <tr>
                      <td className="mono" style={{ fontSize: 12 }}>
                        {e.time}
                      </td>
                      <td>
                        <span className={`ev ${e.event}`}>{e.event}</span>
                      </td>
                      <td className="muted">{e.via || (e.event === "diag" ? "cli" : "netconf")}</td>
                      <td style={{ whiteSpace: "normal" }}>{e.summary}</td>
                      <td className="mono muted">{e.host || ""}</td>
                      <td className="act">
                        {detail ? (
                          <button
                            type="button"
                            className="btn sm"
                            onClick={() => setExpanded((prev) => ({ ...prev, [idx]: !prev[idx] }))}
                          >
                            {t.common.detail}
                          </button>
                        ) : null}
                      </td>
                    </tr>
                    {detail && isOpen ? (
                      <tr>
                        <td colSpan={6}>
                          <pre className="xml" style={{ margin: 0 }}>
                            {detail}
                          </pre>
                        </td>
                      </tr>
                    ) : null}
                  </React.Fragment>
                );
              })
            ) : (
              <tr>
                <td colSpan={6} className="empty">
                  {t.audit.noMatch}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
};

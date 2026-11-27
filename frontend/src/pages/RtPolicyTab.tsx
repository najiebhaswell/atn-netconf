import React, { useEffect, useState } from "react";
import { KpiCard } from "../components/KpiCard";
import { StatusPill } from "../components/StatusPill";
import { Select } from "../components/Select";
import { useConsole } from "../context/ConsoleContext";
import type {
  AsPathFilter,
  CommunityFilter,
  PrefixList,
  RoutePolicy,
  RoutePolicyActions,
  RoutePolicyConditions,
  RoutePolicyNode,
  RtPolicyData,
} from "../types";
import { fmtClock } from "../utils/format";

function fmtConds(c: RoutePolicyConditions = {}): string[] {
  const out: string[] = [];
  if (c.ipv4_prefix) out.push(`ip-prefix ${c.ipv4_prefix}`);
  if (c.ipv6_prefix) out.push(`ipv6-prefix ${c.ipv6_prefix}`);
  if (c.ipv4_nexthop_prefix) out.push(`nh4-prefix ${c.ipv4_nexthop_prefix}`);
  if (c.ipv6_nexthop_prefix) out.push(`nh6-prefix ${c.ipv6_nexthop_prefix}`);
  if (c.as_path_filters?.length) out.push(`as-path ${c.as_path_filters.join(", ")}`);
  if (c.community_filters?.length)
    out.push(`comm ${c.community_filters.map((x) => x.name + (x.match ? ` (${x.match})` : "")).join(", ")}`);
  if (c.tag != null) out.push(`tag ${c.tag}`);
  if (c.route_types?.length) out.push(`type ${c.route_types.join(", ")}`);
  return out;
}

function fmtActs(a: RoutePolicyActions = {}): string[] {
  const out: string[] = [];
  if (a.local_pref) out.push(`local-pref ${a.local_pref.op} ${a.local_pref.value}`);
  if (a.cost) out.push(`med/cost ${a.cost.op}${a.cost.value != null ? ` ${a.cost.value}` : ""}`);
  if (a.as_path) out.push(`as-path ${a.as_path.op}${a.as_path.value ? ` ${a.as_path.value}` : ""}`);
  if (a.community) out.push(`comm ${a.community.op} ${(a.community.values || []).join(" ")}`.trim());
  if (a.community_delete) out.push(`del-comm ${a.community_delete}`);
  if (a.origin) out.push(`origin ${a.origin.type}${a.origin.value ? ` ${a.origin.value}` : ""}`);
  if (a.preference != null) out.push(`pref ${a.preference}`);
  if (a.tag != null) out.push(`tag ${a.tag}`);
  if (a.ipv4_nexthop) out.push(`nh4 ${a.ipv4_nexthop}`);
  if (a.ipv6_nexthop) out.push(`nh6 ${a.ipv6_nexthop}`);
  return out;
}

interface PrefixRowState {
  sequence: string;
  match_mode: string;
  ip: string;
  lower: string;
  upper: string;
}

const PrefixForm: React.FC<{
  fam: 4 | 6;
  cur: PrefixList | null;
  setPayload: (payload: unknown, resetPlan?: boolean) => void;
}> = ({ fam, cur, setPayload }) => {
  const { t } = useConsole();
  const kind = fam === 6 ? "ipv6_prefix" : "ipv4_prefix";
  const zero = fam === 6 ? "::/0" : "0.0.0.0/0";
  const maxLen = fam === 6 ? 128 : 32;
  const ex = fam === 6 ? "2001:db8::/32" : "10.0.0.0/8";

  const [name, setName] = useState(cur?.name || "");
  const [desc, setDesc] = useState(cur?.description || "");
  const [rows, setRows] = useState<PrefixRowState[]>(() =>
    cur?.nodes?.length
      ? cur.nodes.map((n) => ({
          sequence: String(n.sequence ?? 10),
          match_mode: n.match_mode || "permit",
          ip: n.ip ? `${n.ip}/${n.mask_length}` : "",
          lower: n.lower != null ? String(n.lower) : "",
          upper: n.upper != null ? String(n.upper) : "",
        }))
      : [{ sequence: "10", match_mode: "permit", ip: "", lower: "", upper: "" }],
  );

  useEffect(() => {
    setPayload({
      kind,
      action: cur ? "edit" : "create",
      name: name.trim(),
      description: desc.trim(),
      nodes: rows.map((r) => ({
        sequence: r.sequence.trim(),
        match_mode: r.match_mode,
        ip: r.ip.trim(),
        lower: r.lower.trim() || null,
        upper: r.upper.trim() || null,
        match_network: false,
      })),
    });
  }, [cur, desc, kind, name, rows, setPayload]);

  const nextSeq = () => {
    const seqs = rows.map((r) => +r.sequence || 0);
    return String((seqs.length ? Math.max(...seqs) : 0) + 10);
  };

  const addPreset = (preset: "exact" | "all-permit" | "all-deny") => {
    const patch: Omit<PrefixRowState, "sequence"> =
      preset === "exact"
        ? { match_mode: "permit", ip: zero, lower: "", upper: "" }
        : preset === "all-permit"
          ? { match_mode: "permit", ip: zero, lower: "", upper: String(maxLen) }
          : { match_mode: "deny", ip: zero, lower: "", upper: String(maxLen) };
    setRows((prev) => {
      const idx = prev.findIndex((r) => !r.ip.trim());
      if (idx >= 0) {
        return prev.map((r, i) => (i === idx ? { ...r, ...patch } : r));
      }
      return [...prev, { sequence: nextSeq(), ...patch }];
    });
  };

  return (
    <>
      <label htmlFor="rp_name">{t.rtpolicy.pfxNameLabel}</label>
      <input
        id="rp_name"
        disabled={Boolean(cur)}
        value={name}
        onChange={(e) => setName(e.target.value)}
        placeholder={`PFX_CUST_V${fam}`}
      />

      <label htmlFor="rp_desc">{t.iface.descLabel}</label>
      <input id="rp_desc" value={desc} onChange={(e) => setDesc(e.target.value)} placeholder={t.common.optional} />

      <div className="sect">{t.rtpolicy.pfxRulesSect}</div>
      <div className="rlist">
        <div className="rrow pfx rhead">
          <span>{t.rtpolicy.colSeq}</span>
          <span>{t.rtpolicy.colAction}</span>
          <span>{t.rtpolicy.colPrefixCidr}</span>
          <span>Min (ge)</span>
          <span>Max (le)</span>
          <span />
        </div>
        {rows.map((r, idx) => (
          <div key={idx} className="rrow pfx">
            <input
              inputMode="numeric"
              value={r.sequence}
              onChange={(e) =>
                setRows((prev) => prev.map((x, i) => (i === idx ? { ...x, sequence: e.target.value } : x)))
              }
              placeholder="10"
            />
            <Select
              value={r.match_mode}
              onChange={(e) =>
                setRows((prev) => prev.map((x, i) => (i === idx ? { ...x, match_mode: e.target.value } : x)))
              }
            >
              <option value="permit">permit</option>
              <option value="deny">deny</option>
            </Select>
            <input
              value={r.ip}
              onChange={(e) => setRows((prev) => prev.map((x, i) => (i === idx ? { ...x, ip: e.target.value } : x)))}
              placeholder={ex}
            />
            <input
              inputMode="numeric"
              value={r.lower}
              onChange={(e) => setRows((prev) => prev.map((x, i) => (i === idx ? { ...x, lower: e.target.value } : x)))}
              placeholder="ge"
            />
            <input
              inputMode="numeric"
              value={r.upper}
              onChange={(e) => setRows((prev) => prev.map((x, i) => (i === idx ? { ...x, upper: e.target.value } : x)))}
              placeholder="le"
            />
            <button
              type="button"
              className="btn sm danger"
              title={t.common.delete}
              onClick={() => setRows((prev) => (prev.length > 1 ? prev.filter((_, i) => i !== idx) : prev))}
            >
              ×
            </button>
          </div>
        ))}
      </div>

      <div className="rbar">
        <button
          type="button"
          className="btn sm"
          onClick={() =>
            setRows((prev) => [...prev, { sequence: nextSeq(), match_mode: "permit", ip: "", lower: "", upper: "" }])
          }
        >
          {t.rtpolicy.addRuleBtn}
        </button>
        <span className="muted" style={{ fontSize: 11.5, marginLeft: 4 }}>
          {t.rtpolicy.quickLabel}
        </span>
        <button type="button" className="chipbtn" onClick={() => addPreset("exact")}>
          {t.rtpolicy.quickDefault(zero)}
        </button>
        <button type="button" className="chipbtn" onClick={() => addPreset("all-permit")}>
          {t.rtpolicy.quickPermitAll}
        </button>
        <button type="button" className="chipbtn" onClick={() => addPreset("all-deny")}>
          {t.rtpolicy.quickDenyRest}
        </button>
      </div>
    </>
  );
};

interface AsRowState {
  sequence: string;
  match_mode: string;
  regular: string;
}

const AsPathForm: React.FC<{
  cur: AsPathFilter | null;
  setPayload: (payload: unknown, resetPlan?: boolean) => void;
}> = ({ cur, setPayload }) => {
  const { t } = useConsole();
  const [name, setName] = useState(cur?.name || "");
  const [asn, setAsn] = useState("");
  const [rows, setRows] = useState<AsRowState[]>(() =>
    cur?.nodes?.length
      ? cur.nodes.map((n) => ({
          sequence: String(n.sequence ?? 10),
          match_mode: n.match_mode || "permit",
          regular: n.regular || "",
        }))
      : [{ sequence: "10", match_mode: "permit", regular: "" }],
  );

  useEffect(() => {
    setPayload({
      kind: "as_path",
      action: cur ? "edit" : "create",
      name: name.trim(),
      nodes: rows.map((r) => ({
        sequence: r.sequence.trim(),
        match_mode: r.match_mode,
        regular: r.regular.trim(),
      })),
    });
  }, [cur, name, rows, setPayload]);

  const nextSeq = () => {
    const seqs = rows.map((r) => +r.sequence || 0);
    return String((seqs.length ? Math.max(...seqs) : 0) + 10);
  };

  const addTpl = (mode: string, regular: string) => {
    setRows((prev) => {
      const idx = prev.findIndex((r) => !r.regular.trim());
      if (idx >= 0) {
        return prev.map((r, i) => (i === idx ? { ...r, match_mode: mode, regular } : r));
      }
      return [...prev, { sequence: nextSeq(), match_mode: mode, regular }];
    });
  };

  const cleanAsn = (asn.trim() || "65001").replace(/[^0-9.]/g, "");

  return (
    <>
      <label htmlFor="ra_name">{t.rtpolicy.asNameLabel}</label>
      <input
        id="ra_name"
        disabled={Boolean(cur)}
        value={name}
        onChange={(e) => setName(e.target.value)}
        placeholder={t.rtpolicy.asNamePlaceholder}
      />

      <div className="sect">{t.rtpolicy.asHelperSect}</div>
      <div className="rbar">
        <input
          inputMode="numeric"
          value={asn}
          onChange={(e) => setAsn(e.target.value)}
          placeholder="ASN (65001)"
          style={{
            width: 140,
            padding: "5px 8px",
            border: "1px solid var(--line)",
            borderRadius: "var(--radius-sm)",
            background: "var(--panel-2)",
          }}
        />
        <button type="button" className="chipbtn" onClick={() => addTpl("permit", `^${cleanAsn}_`)}>
          {t.rtpolicy.asTplPeer}
        </button>
        <button type="button" className="chipbtn" onClick={() => addTpl("permit", `_${cleanAsn}$`)}>
          {t.rtpolicy.asTplOrig}
        </button>
        <button type="button" className="chipbtn" onClick={() => addTpl("permit", `_${cleanAsn}_`)}>
          {t.rtpolicy.asTplVia}
        </button>
        <button type="button" className="chipbtn" onClick={() => addTpl("permit", "^$")}>
          {t.rtpolicy.asTplLocal}
        </button>
        <button type="button" className="chipbtn" onClick={() => addTpl("deny", ".*")}>
          {t.rtpolicy.asTplDenyAll}
        </button>
      </div>

      <div className="rlist">
        <div className="rrow flt rhead">
          <span>{t.rtpolicy.colSeq}</span>
          <span>{t.rtpolicy.colAction}</span>
          <span>{t.rtpolicy.asRegexCol}</span>
          <span />
        </div>
        {rows.map((r, idx) => (
          <div key={idx} className="rrow flt">
            <input
              inputMode="numeric"
              value={r.sequence}
              onChange={(e) =>
                setRows((prev) => prev.map((x, i) => (i === idx ? { ...x, sequence: e.target.value } : x)))
              }
              placeholder="10"
            />
            <Select
              value={r.match_mode}
              onChange={(e) =>
                setRows((prev) => prev.map((x, i) => (i === idx ? { ...x, match_mode: e.target.value } : x)))
              }
            >
              <option value="permit">permit</option>
              <option value="deny">deny</option>
            </Select>
            <input
              className="mono"
              value={r.regular}
              onChange={(e) =>
                setRows((prev) => prev.map((x, i) => (i === idx ? { ...x, regular: e.target.value } : x)))
              }
              placeholder="^65001_ / _65001$ / ^$"
            />
            <button
              type="button"
              className="btn sm danger"
              title={t.common.delete}
              onClick={() => setRows((prev) => (prev.length > 1 ? prev.filter((_, i) => i !== idx) : prev))}
            >
              ×
            </button>
          </div>
        ))}
      </div>

      <div className="rbar">
        <button
          type="button"
          className="btn sm"
          onClick={() => setRows((prev) => [...prev, { sequence: nextSeq(), match_mode: "permit", regular: "" }])}
        >
          {t.rtpolicy.addRuleBtn}
        </button>
      </div>
    </>
  );
};

interface CommRowState {
  sequence: string;
  match_mode: string;
  val: string;
}

const CommunityForm: React.FC<{
  cur: CommunityFilter | null;
  setPayload: (payload: unknown, resetPlan?: boolean) => void;
}> = ({ cur, setPayload }) => {
  const { t } = useConsole();
  const [name, setName] = useState(cur?.name || "");
  const [filterType, setFilterType] = useState<string>(cur?.filter_type || "basic");
  const [rows, setRows] = useState<CommRowState[]>(() =>
    cur?.nodes?.length
      ? cur.nodes.map((n) => ({
          sequence: String(n.sequence ?? 10),
          match_mode: n.match_mode || "permit",
          val: cur.filter_type === "advanced" ? n.regular || "" : (n.members || []).join(" "),
        }))
      : [{ sequence: "10", match_mode: "permit", val: "" }],
  );

  useEffect(() => {
    setPayload({
      kind: "community",
      action: cur ? "edit" : "create",
      name: name.trim(),
      filter_type: filterType,
      nodes: rows.map((r) => {
        const v = r.val.trim();
        return {
          sequence: r.sequence.trim(),
          match_mode: r.match_mode,
          ...(filterType === "basic" ? { members: v.split(/[\s,]+/).filter(Boolean) } : { regular: v }),
        };
      }),
    });
  }, [cur, filterType, name, rows, setPayload]);

  const nextSeq = () => {
    const seqs = rows.map((r) => +r.sequence || 0);
    return String((seqs.length ? Math.max(...seqs) : 0) + 10);
  };

  const adv = filterType === "advanced";
  const chips: Array<[string, string]> = adv
    ? [
        ["^65000:", "+ ^65000:"],
        [".*", "+ .*"],
      ]
    : [
        ["no-export", "+ no-export"],
        ["no-advertise", "+ no-advertise"],
        ["internet", "+ internet"],
        ["65000:100", "+ 65000:100"],
      ];

  const insertChip = (v: string) => {
    setRows((prev) => {
      let idx = prev.findIndex((r) => !r.val.trim());
      if (idx < 0) idx = prev.length - 1;
      if (idx < 0) return prev;
      return prev.map((r, i) =>
        i === idx ? { ...r, val: !adv && r.val.trim() ? `${r.val.trim()} ${v}` : v } : r,
      );
    });
  };

  return (
    <>
      <label htmlFor="rc_name">{t.rtpolicy.asNameLabel}</label>
      <input
        id="rc_name"
        disabled={Boolean(cur)}
        value={name}
        onChange={(e) => setName(e.target.value)}
        placeholder={t.rtpolicy.cmNamePlaceholder}
      />
      <div className="hint">{t.rtpolicy.cmNameHint}</div>

      <label htmlFor="rc_type">{t.rtpolicy.colType}</label>
      <Select
        id="rc_type"
        disabled={Boolean(cur)}
        value={filterType}
        onChange={(e) => setFilterType(e.target.value)}
      >
        <option value="basic">{t.rtpolicy.cmTypeBasic}</option>
        <option value="advanced">{t.rtpolicy.cmTypeAdv}</option>
      </Select>

      <div className="sect">{t.rtpolicy.cmRulesSect}</div>
      <div className="rbar">
        <span className="muted" style={{ fontSize: 11.5 }}>
          {t.rtpolicy.insertLabel}
        </span>
        {chips.map(([v, l]) => (
          <button key={v} type="button" className="chipbtn" onClick={() => insertChip(v)}>
            {l}
          </button>
        ))}
      </div>

      <div className="rlist">
        <div className="rrow flt rhead">
          <span>{t.rtpolicy.colSeq}</span>
          <span>{t.rtpolicy.colAction}</span>
          <span>{adv ? t.rtpolicy.cmColRegex : t.rtpolicy.cmColValues}</span>
          <span />
        </div>
        {rows.map((r, idx) => (
          <div key={idx} className="rrow flt">
            <input
              inputMode="numeric"
              value={r.sequence}
              onChange={(e) =>
                setRows((prev) => prev.map((x, i) => (i === idx ? { ...x, sequence: e.target.value } : x)))
              }
              placeholder="10"
            />
            <Select
              value={r.match_mode}
              onChange={(e) =>
                setRows((prev) => prev.map((x, i) => (i === idx ? { ...x, match_mode: e.target.value } : x)))
              }
            >
              <option value="permit">permit</option>
              <option value="deny">deny</option>
            </Select>
            <input
              className="mono"
              value={r.val}
              onChange={(e) => setRows((prev) => prev.map((x, i) => (i === idx ? { ...x, val: e.target.value } : x)))}
              placeholder={adv ? "^65000:" : "65000:100 no-export"}
            />
            <button
              type="button"
              className="btn sm danger"
              title={t.common.delete}
              onClick={() => setRows((prev) => (prev.length > 1 ? prev.filter((_, i) => i !== idx) : prev))}
            >
              ×
            </button>
          </div>
        ))}
      </div>

      <div className="rbar">
        <button
          type="button"
          className="btn sm"
          onClick={() => setRows((prev) => [...prev, { sequence: nextSeq(), match_mode: "permit", val: "" }])}
        >
          {t.rtpolicy.addRuleBtn}
        </button>
      </div>
    </>
  );
};

interface RpNodeState {
  sequence: string;
  match_mode: string;
  description: string;
  cP4: string;
  cP6: string;
  cAs: string;
  cCm: string;
  cTag: string;
  routeTypes?: string[];
  aLpOp: string;
  aLp: string;
  aCostOp: string;
  aCost: string;
  aApOp: string;
  aAp: string;
  aCmOp: string;
  aCm: string;
  aNh4: string;
  aNh6: string;
  aOrig: string;
  aOrigAs: string;
  aTag: string;
}

function toNodeState(nd: RoutePolicyNode): RpNodeState {
  const c = nd.conditions || {};
  const a = nd.actions || {};
  return {
    sequence: String(nd.sequence ?? 10),
    match_mode: nd.match_mode || "permit",
    description: nd.description || "",
    cP4: c.ipv4_prefix || "",
    cP6: c.ipv6_prefix || "",
    cAs: c.as_path_filters?.[0] || "",
    cCm: c.community_filters?.[0]?.name || "",
    cTag: c.tag != null ? String(c.tag) : "",
    routeTypes: c.route_types,
    aLpOp: a.local_pref?.op || "replace",
    aLp: a.local_pref?.value != null ? String(a.local_pref.value) : "",
    aCostOp: a.cost?.op || "",
    aCost: a.cost?.value != null ? String(a.cost.value) : "",
    aApOp: a.as_path?.op || "",
    aAp: a.as_path?.value || "",
    aCmOp: a.community?.op || "",
    aCm: (a.community?.values || []).join(" "),
    aNh4: a.ipv4_nexthop || "",
    aNh6: a.ipv6_nexthop || "",
    aOrig: a.origin?.type || "",
    aOrigAs: a.origin?.value || "",
    aTag: a.tag != null ? String(a.tag) : "",
  };
}

const RoutePolicyForm: React.FC<{
  cur: RoutePolicy | null;
  rtpolicy: RtPolicyData | null;
  setPayload: (payload: unknown, resetPlan?: boolean) => void;
}> = ({ cur, rtpolicy, setPayload }) => {
  const { t } = useConsole();
  const p4 = (rtpolicy?.ipv4_prefixes || []).map((x) => x.name);
  const p6 = (rtpolicy?.ipv6_prefixes || []).map((x) => x.name);
  const asp = (rtpolicy?.as_path_filters || []).map((x) => x.name);
  const cm = (rtpolicy?.community_filters || []).map((x) => x.name);

  const [name, setName] = useState(cur?.name || "");
  const [nodes, setNodes] = useState<RpNodeState[]>(() =>
    cur?.nodes?.length ? cur.nodes.map(toNodeState) : [toNodeState({ sequence: 10, match_mode: "permit" })],
  );

  useEffect(() => {
    const mapped = nodes.map((n) => {
      const conds: Record<string, unknown> = {};
      if (n.cP4.trim()) conds.ipv4_prefix = n.cP4.trim();
      if (n.cP6.trim()) conds.ipv6_prefix = n.cP6.trim();
      if (n.cAs.trim()) conds.as_path_filters = [n.cAs.trim()];
      if (n.cCm.trim()) conds.community_filters = [{ name: n.cCm.trim() }];
      if (n.cTag.trim()) conds.tag = n.cTag.trim();
      if (n.routeTypes?.length) conds.route_types = n.routeTypes;

      const acts: Record<string, unknown> = {};
      if (n.aLp.trim()) acts.local_pref = { op: n.aLpOp || "replace", value: n.aLp.trim() };
      if (n.aCostOp) acts.cost = { op: n.aCostOp, value: n.aCost.trim() };
      if (n.aApOp) acts.as_path = { op: n.aApOp, value: n.aAp.trim() };
      if (n.aCmOp) acts.community = { op: n.aCmOp, values: n.aCm.trim().split(/[\s,]+/).filter(Boolean) };
      if (n.aNh4.trim()) acts.ipv4_nexthop = n.aNh4.trim();
      if (n.aNh6.trim()) acts.ipv6_nexthop = n.aNh6.trim();
      if (n.aOrig) acts.origin = { type: n.aOrig, ...(n.aOrig === "egp" ? { value: n.aOrigAs.trim() } : {}) };
      if (n.aTag.trim()) acts.tag = n.aTag.trim();

      return {
        sequence: n.sequence.trim(),
        match_mode: n.match_mode,
        description: n.description.trim(),
        conditions: conds,
        actions: acts,
      };
    });
    setPayload({
      kind: "route_policy",
      action: cur ? "edit" : "create",
      name: name.trim(),
      nodes: mapped,
    });
  }, [cur, name, nodes, setPayload]);

  const upd = (idx: number, patch: Partial<RpNodeState>) =>
    setNodes((prev) => prev.map((x, i) => (i === idx ? { ...x, ...patch } : x)));

  const mkOpts = (list: string[], val: string) => {
    const items = val && !list.includes(val) ? [val, ...list] : list;
    return items.map((x) => (
      <option key={x} value={x}>
        {x}
      </option>
    ));
  };

  return (
    <>
      <label htmlFor="ro_name">{t.rtpolicy.rpNameLabel}</label>
      <input
        id="ro_name"
        disabled={Boolean(cur)}
        value={name}
        onChange={(e) => setName(e.target.value)}
        placeholder="RP_TRANSIT_IN"
      />

      {nodes.map((n, idx) => (
        <div
          key={idx}
          className="rp-node"
          style={{
            gridColumn: "1 / -1",
            border: "1px solid var(--line)",
            borderRadius: 8,
            padding: 12,
            display: "grid",
            gridTemplateColumns: "155px 1fr",
            gap: "7px 10px",
            background: "var(--bg)",
          }}
        >
          <div style={{ gridColumn: "1 / -1", display: "flex", gap: 8, alignItems: "center" }}>
            <b>{t.rtpolicy.nodeLabel}</b>
            <input
              inputMode="numeric"
              value={n.sequence}
              onChange={(e) => upd(idx, { sequence: e.target.value })}
              style={{ width: 76 }}
              placeholder="seq"
            />
            <Select
              value={n.match_mode}
              onChange={(e) => upd(idx, { match_mode: e.target.value })}
              style={{ width: 110 }}
            >
              <option value="permit">permit</option>
              <option value="deny">deny</option>
            </Select>
            <input
              value={n.description}
              onChange={(e) => upd(idx, { description: e.target.value })}
              placeholder={t.rtpolicy.nodeDescPlaceholder}
              style={{ flex: 1 }}
            />
            <button
              type="button"
              className="btn sm danger"
              title={t.common.delete}
              onClick={() => setNodes((prev) => (prev.length > 1 ? prev.filter((_, i) => i !== idx) : prev))}
            >
              ×
            </button>
          </div>

          <div className="sect" style={{ marginTop: 4, paddingTop: 8 }}>
            {t.rtpolicy.ifMatchSect}
          </div>
          <span className="muted">Prefix List IPv4 / v6</span>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
            <Select value={n.cP4} onChange={(e) => upd(idx, { cP4: e.target.value })}>
              <option value="">{t.rtpolicy.noPfx4Opt}</option>
              {mkOpts(p4, n.cP4)}
            </Select>
            <Select value={n.cP6} onChange={(e) => upd(idx, { cP6: e.target.value })}>
              <option value="">{t.rtpolicy.noPfx6Opt}</option>
              {mkOpts(p6, n.cP6)}
            </Select>
          </div>

          <span className="muted">AS-Path / Community</span>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
            <Select value={n.cAs} onChange={(e) => upd(idx, { cAs: e.target.value })}>
              <option value="">{t.rtpolicy.noAsOpt}</option>
              {mkOpts(asp, n.cAs)}
            </Select>
            <Select value={n.cCm} onChange={(e) => upd(idx, { cCm: e.target.value })}>
              <option value="">{t.rtpolicy.noCmOpt}</option>
              {mkOpts(cm, n.cCm)}
            </Select>
          </div>

          <span className="muted">Route Tag</span>
          <input
            inputMode="numeric"
            value={n.cTag}
            onChange={(e) => upd(idx, { cTag: e.target.value })}
            placeholder="e.g. 1010"
          />

          <div className="sect" style={{ marginTop: 4, paddingTop: 8 }}>
            {t.rtpolicy.applySect}
          </div>
          <span className="muted">Local-Pref</span>
          <div style={{ display: "flex", gap: 6 }}>
            <Select value={n.aLpOp} onChange={(e) => upd(idx, { aLpOp: e.target.value })} style={{ width: 105 }}>
              <option value="replace">replace</option>
              <option value="add">add</option>
              <option value="sub">sub</option>
            </Select>
            <input
              inputMode="numeric"
              value={n.aLp}
              onChange={(e) => upd(idx, { aLp: e.target.value })}
              placeholder="200"
            />
          </div>

          <span className="muted">Cost / MED</span>
          <div style={{ display: "flex", gap: 6 }}>
            <Select value={n.aCostOp} onChange={(e) => upd(idx, { aCostOp: e.target.value })} style={{ width: 105 }}>
              <option value="">–</option>
              {["replace", "add", "sub", "none", "inherit"].map((o) => (
                <option key={o} value={o}>
                  {o}
                </option>
              ))}
            </Select>
            <input
              inputMode="numeric"
              value={n.aCost}
              onChange={(e) => upd(idx, { aCost: e.target.value })}
              placeholder="MED"
            />
          </div>

          <span className="muted">AS-Path</span>
          <div style={{ display: "flex", gap: 6 }}>
            <Select value={n.aApOp} onChange={(e) => upd(idx, { aApOp: e.target.value })} style={{ width: 120 }}>
              <option value="">–</option>
              {["additive", "replace", "delete", "delete-special"].map((o) => (
                <option key={o} value={o}>
                  {o}
                </option>
              ))}
            </Select>
            <input
              value={n.aAp}
              onChange={(e) => upd(idx, { aAp: e.target.value })}
              placeholder="65000 65000"
            />
          </div>

          <span className="muted">Community</span>
          <div style={{ display: "flex", gap: 6 }}>
            <Select value={n.aCmOp} onChange={(e) => upd(idx, { aCmOp: e.target.value })} style={{ width: 105 }}>
              <option value="">–</option>
              {["add", "replace", "delete"].map((o) => (
                <option key={o} value={o}>
                  {o}
                </option>
              ))}
            </Select>
            <input
              value={n.aCm}
              onChange={(e) => upd(idx, { aCm: e.target.value })}
              placeholder="65000:100 no-export"
            />
          </div>

          <span className="muted">Next-hop v4 / v6</span>
          <div style={{ display: "flex", gap: 6 }}>
            <input
              value={n.aNh4}
              onChange={(e) => upd(idx, { aNh4: e.target.value })}
              placeholder="IPv4 / peer-address"
            />
            <input
              value={n.aNh6}
              onChange={(e) => upd(idx, { aNh6: e.target.value })}
              placeholder="IPv6 / peer-address"
            />
          </div>

          <span className="muted">Origin &amp; Tag</span>
          <div style={{ display: "flex", gap: 6 }}>
            <Select value={n.aOrig} onChange={(e) => upd(idx, { aOrig: e.target.value })} style={{ width: 140 }}>
              <option value="">Origin: –</option>
              {["igp", "incomplete", "egp"].map((o) => (
                <option key={o} value={o}>
                  origin {o}
                </option>
              ))}
            </Select>
            {n.aOrig === "egp" ? (
              <input
                value={n.aOrigAs}
                onChange={(e) => upd(idx, { aOrigAs: e.target.value })}
                placeholder="AS egp"
                style={{ width: 90 }}
              />
            ) : null}
            <input
              inputMode="numeric"
              value={n.aTag}
              onChange={(e) => upd(idx, { aTag: e.target.value })}
              placeholder="apply tag"
            />
          </div>
        </div>
      ))}

      <div style={{ gridColumn: "1 / -1" }}>
        <button
          type="button"
          className="btn sm"
          onClick={() => {
            const seqs = nodes.map((x) => +x.sequence || 0);
            const nextSeq = (seqs.length ? Math.max(...seqs) : 0) + 10;
            setNodes((prev) => [...prev, toNodeState({ sequence: nextSeq, match_mode: "permit" })]);
          }}
        >
          {t.rtpolicy.addNodeBtn}
        </button>
      </div>
    </>
  );
};

const RtpDeleteBody: React.FC<{
  kind: string;
  name: string;
  setPayload: (payload: unknown, resetPlan?: boolean) => void;
}> = ({ kind, name, setPayload }) => {
  const { t } = useConsole();
  useEffect(() => {
    setPayload({ kind, action: "delete", name }, false);
  }, [kind, name, setPayload]);

  return <div style={{ gridColumn: "1 / -1" }}>{t.rtpolicy.deleteBody(kind, name)}</div>;
};

export const RtPolicyTab: React.FC = () => {
  const { rtpolicy, loadingRtp, loadRtPolicy, pending, openDialog, lang, t } = useConsole();
  const [filter, setFilter] = useState("");
  const q = filter.trim().toLowerCase();

  const pols = rtpolicy?.route_policies || [];
  const p4 = rtpolicy?.ipv4_prefixes || [];
  const p6 = rtpolicy?.ipv6_prefixes || [];
  const asp = rtpolicy?.as_path_filters || [];
  const cm = rtpolicy?.community_filters || [];

  const fPol = pols.filter((p) => !q || JSON.stringify(p).toLowerCase().includes(q));
  const allPfx = [...p4.map((x) => ({ ...x, fam: 4 as const })), ...p6.map((x) => ({ ...x, fam: 6 as const }))].filter(
    (x) => !q || JSON.stringify(x).toLowerCase().includes(q),
  );
  const fAs = asp.filter((x) => !q || JSON.stringify(x).toLowerCase().includes(q));
  const fCm = cm.filter((x) => !q || JSON.stringify(x).toLowerCase().includes(q));

  const openPrefix = (fam: 4 | 6, cur: PrefixList | null) =>
    openDialog({
      title: t.rtpolicy.pfxModalTitle(Boolean(cur), fam),
      mode: cur ? "edit" : "create",
      api: "/api/rtpolicy",
      render: ({ setPayload }) => <PrefixForm fam={fam} cur={cur} setPayload={setPayload} />,
    });

  const openAs = (cur: AsPathFilter | null) =>
    openDialog({
      title: t.rtpolicy.asModalTitle(Boolean(cur)),
      mode: cur ? "edit" : "create",
      api: "/api/rtpolicy",
      render: ({ setPayload }) => <AsPathForm cur={cur} setPayload={setPayload} />,
    });

  const openCm = (cur: CommunityFilter | null) =>
    openDialog({
      title: t.rtpolicy.cmModalTitle(Boolean(cur)),
      mode: cur ? "edit" : "create",
      api: "/api/rtpolicy",
      render: ({ setPayload }) => <CommunityForm cur={cur} setPayload={setPayload} />,
    });

  const openPol = (cur: RoutePolicy | null) =>
    openDialog({
      title: t.rtpolicy.rpModalTitle(Boolean(cur)),
      mode: cur ? "edit" : "create",
      api: "/api/rtpolicy",
      render: ({ setPayload }) => <RoutePolicyForm cur={cur} rtpolicy={rtpolicy} setPayload={setPayload} />,
    });

  const openDel = (kind: string, name: string) =>
    openDialog({
      title: t.rtpolicy.deleteTitle(name),
      mode: "delete",
      api: "/api/rtpolicy",
      render: ({ setPayload }) => <RtpDeleteBody kind={kind} name={name} setPayload={setPayload} />,
    });

  return (
    <section className="view">
      <div className="cards">
        <KpiCard label={t.rtpolicy.kpiRp} value={pols.length} sub={t.rtpolicy.kpiRpSub} tone="acc" />
        <KpiCard
          label={t.rtpolicy.kpiPfx}
          value={p4.length + p6.length}
          sub={`${p4.length} IPv4 · ${p6.length} IPv6`}
          tone="acc"
        />
        <KpiCard label={t.rtpolicy.kpiAs} value={asp.length} sub={t.rtpolicy.kpiAsSub} tone="acc" />
        <KpiCard label={t.rtpolicy.kpiCm} value={cm.length} sub={t.rtpolicy.kpiCmSub} tone="acc" />
      </div>

      <div className="toolbar">
        <input
          type="search"
          placeholder={t.rtpolicy.searchPlaceholder}
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        />
        <span className="sp" />
        <span className="muted" style={{ fontSize: 12 }}>
          {rtpolicy?.fetched ? `${t.common.dataPrefix} ${fmtClock(rtpolicy.fetched, lang)}` : ""}
        </span>
        <button type="button" className="btn" disabled={loadingRtp} onClick={() => loadRtPolicy(true)}>
          {loadingRtp ? t.common.loading : t.common.refresh}
        </button>
      </div>

      <div className="panel" style={{ marginBottom: 16 }}>
        <div className="ph">
          <h3>
            {t.rtpolicy.rpTitle} (<code>route-policy</code>)
          </h3>
          <span className="grow" />
          <button
            type="button"
            className="btn primary sm"
            disabled={Boolean(pending)}
            onClick={() => openPol(null)}
          >
            {t.rtpolicy.rpAdd}
          </button>
        </div>
        <div className="pb">
          <div className="tablewrap" style={{ boxShadow: "none" }}>
            <table>
              <thead>
                <tr>
                  <th>{t.rtpolicy.colName}</th>
                  <th>{t.rtpolicy.colNodeMode}</th>
                  <th>{t.rtpolicy.colConditions}</th>
                  <th>{t.rtpolicy.colActions}</th>
                  <th className="num">{t.rtpolicy.colMatch}</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {!rtpolicy ? (
                  <tr className="skel">
                    <td colSpan={6} />
                  </tr>
                ) : fPol.length ? (
                  fPol.map((p) => (
                    <tr key={p.name}>
                      <td className="mono wrap">
                        <b>{p.name}</b>
                      </td>
                      <td className="wrap">
                        {p.nodes.map((n, i) => (
                          <div key={i}>
                            <span className="mono">{n.sequence}</span> <StatusPill value={n.match_mode} />
                            {n.description ? <span className="muted"> {n.description}</span> : null}
                          </div>
                        ))}
                      </td>
                      <td className="mono" style={{ whiteSpace: "normal" }}>
                        {p.nodes.map((n, i) => {
                          const c = fmtConds(n.conditions);
                          return <div key={i}>{c.length ? c.join(" · ") : <span className="muted">–</span>}</div>;
                        })}
                      </td>
                      <td className="mono" style={{ whiteSpace: "normal" }}>
                        {p.nodes.map((n, i) => {
                          const a = fmtActs(n.actions);
                          return <div key={i}>{a.length ? a.join(" · ") : <span className="muted">–</span>}</div>;
                        })}
                      </td>
                      <td className="num">
                        {p.nodes.map((n, i) => (
                          <div key={i}>{n.match_count ?? 0}</div>
                        ))}
                      </td>
                      <td className="act">
                        <button
                          type="button"
                          className="btn sm"
                          disabled={Boolean(pending)}
                          onClick={() => openPol(p)}
                        >
                          {t.common.edit}
                        </button>
                        <button
                          type="button"
                          className="btn sm danger"
                          disabled={Boolean(pending)}
                          onClick={() => openDel("route_policy", p.name)}
                        >
                          {t.common.delete}
                        </button>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={6} className="empty">
                      {t.rtpolicy.noRp}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <div className="panel" style={{ marginBottom: 16 }}>
        <div className="ph">
          <h3>
            {t.rtpolicy.pfxTitle} (<code>ip prefix-list</code>)
          </h3>
          <span className="grow" />
          <button
            type="button"
            className="btn primary sm"
            disabled={Boolean(pending)}
            onClick={() => openPrefix(4, null)}
          >
            {t.rtpolicy.pfxAdd4}
          </button>
          <button
            type="button"
            className="btn primary sm"
            disabled={Boolean(pending)}
            onClick={() => openPrefix(6, null)}
          >
            {t.rtpolicy.pfxAdd6}
          </button>
        </div>
        <div className="pb">
          <div className="tablewrap" style={{ boxShadow: "none" }}>
            <table>
              <thead>
                <tr>
                  <th>{t.rtpolicy.colName}</th>
                  <th>{t.rtpolicy.colFamily}</th>
                  <th>{t.rtpolicy.colRules}</th>
                  <th className="num">{t.rtpolicy.colHits}</th>
                  <th>{t.rtpolicy.colDesc}</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {!rtpolicy ? (
                  <tr className="skel">
                    <td colSpan={6} />
                  </tr>
                ) : allPfx.length ? (
                  allPfx.map((x) => {
                    const kind = x.fam === 6 ? "ipv6_prefix" : "ipv4_prefix";
                    return (
                      <tr key={`${kind}-${x.name}`}>
                        <td className="mono">
                          <b>{x.name}</b>
                        </td>
                        <td>IPv{x.fam}</td>
                        <td style={{ whiteSpace: "normal" }}>
                          {x.nodes.map((n, i) => (
                            <div key={i}>
                              <span className="mono">{n.sequence}</span> <StatusPill value={n.match_mode} />{" "}
                              <span className="mono">
                                {n.ip}/{n.mask_length}
                                {n.lower != null ? ` ge ${n.lower} le ${n.upper}` : ""}
                              </span>
                              {n.match_network ? <span className="muted"> match-net</span> : null}
                            </div>
                          ))}
                        </td>
                        <td className="num mono">
                          {x.permit_count ?? 0} / {x.deny_count ?? 0}
                        </td>
                        <td className="desc">{x.description}</td>
                        <td className="act">
                          <button
                            type="button"
                            className="btn sm"
                            disabled={Boolean(pending)}
                            onClick={() => openPrefix(x.fam, x)}
                          >
                            {t.common.edit}
                          </button>
                          <button
                            type="button"
                            className="btn sm danger"
                            disabled={Boolean(pending)}
                            onClick={() => openDel(kind, x.name)}
                          >
                            {t.common.delete}
                          </button>
                        </td>
                      </tr>
                    );
                  })
                ) : (
                  <tr>
                    <td colSpan={6} className="empty">
                      {t.rtpolicy.noPfx}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <div className="grid2">
        <div className="panel">
          <div className="ph">
            <h3>
              {t.rtpolicy.asTitle} (<code>as-path-filter</code>)
            </h3>
            <span className="grow" />
            <button
              type="button"
              className="btn primary sm"
              disabled={Boolean(pending)}
              onClick={() => openAs(null)}
            >
              {t.rtpolicy.asAdd}
            </button>
          </div>
          <div className="pb">
            <div className="tablewrap" style={{ boxShadow: "none" }}>
              <table>
                <thead>
                  <tr>
                    <th>{t.rtpolicy.colNameId}</th>
                    <th>{t.rtpolicy.colRegexRules}</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {!rtpolicy ? (
                    <tr className="skel">
                      <td colSpan={3} />
                    </tr>
                  ) : fAs.length ? (
                    fAs.map((x) => (
                      <tr key={x.name}>
                        <td className="mono">
                          <b>{x.name}</b>
                        </td>
                        <td style={{ whiteSpace: "normal" }}>
                          {x.nodes.map((n, i) => (
                            <div key={i}>
                              <span className="mono">{n.sequence}</span> <StatusPill value={n.match_mode} />{" "}
                              <code className="mono">{n.regular}</code>
                            </div>
                          ))}
                        </td>
                        <td className="act">
                          <button
                            type="button"
                            className="btn sm"
                            disabled={Boolean(pending)}
                            onClick={() => openAs(x)}
                          >
                            {t.common.edit}
                          </button>
                          <button
                            type="button"
                            className="btn sm danger"
                            disabled={Boolean(pending)}
                            onClick={() => openDel("as_path", x.name)}
                          >
                            {t.common.delete}
                          </button>
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={3} className="empty">
                        {t.rtpolicy.noAs}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <div className="panel">
          <div className="ph">
            <h3>
              {t.rtpolicy.cmTitle} (<code>community-filter</code>)
            </h3>
            <span className="grow" />
            <button
              type="button"
              className="btn primary sm"
              disabled={Boolean(pending)}
              onClick={() => openCm(null)}
            >
              {t.rtpolicy.cmAdd}
            </button>
          </div>
          <div className="pb">
            <div className="tablewrap" style={{ boxShadow: "none" }}>
              <table>
                <thead>
                  <tr>
                    <th>{t.rtpolicy.colNameId}</th>
                    <th>{t.rtpolicy.colType}</th>
                    <th>{t.rtpolicy.colRule}</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {!rtpolicy ? (
                    <tr className="skel">
                      <td colSpan={4} />
                    </tr>
                  ) : fCm.length ? (
                    fCm.map((x) => (
                      <tr key={x.name}>
                        <td className="mono">
                          <b>{x.name}</b>
                        </td>
                        <td>{x.filter_type}</td>
                        <td style={{ whiteSpace: "normal" }}>
                          {x.nodes.map((n, i) => (
                            <div key={i}>
                              <span className="mono">{n.sequence}</span> <StatusPill value={n.match_mode} />{" "}
                              <span className="mono">
                                {x.filter_type === "basic" ? (n.members || []).join(" ") : n.regular}
                              </span>
                            </div>
                          ))}
                        </td>
                        <td className="act">
                          <button
                            type="button"
                            className="btn sm"
                            disabled={Boolean(pending)}
                            onClick={() => openCm(x)}
                          >
                            {t.common.edit}
                          </button>
                          <button
                            type="button"
                            className="btn sm danger"
                            disabled={Boolean(pending)}
                            onClick={() => openDel("community", x.name)}
                          >
                            {t.common.delete}
                          </button>
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={4} className="empty">
                        {t.rtpolicy.noCm}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};

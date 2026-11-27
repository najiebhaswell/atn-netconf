import React, { useEffect, useMemo, useRef, useState } from "react";
import { LockIcon } from "../components/Icons";
import { KpiCard } from "../components/KpiCard";
import { StatusPill } from "../components/StatusPill";
import { Select } from "../components/Select";
import { useConsole } from "../context/ConsoleContext";
import type { InterfaceItem } from "../types";
import { bps, speed } from "../utils/format";

const DELETABLE = new Set(["LoopBack", "Eth-Trunk"]);
const PARENT_TYPES = new Set([
  "GigabitEthernet",
  "Eth-Trunk",
  "XGigabitEthernet",
  "25GE",
  "40GE",
  "50GE",
  "100GE",
  "200GE",
  "400GE",
]);

interface QinqPair {
  sv: string;
  cv: string;
}

const InterfaceForm: React.FC<{
  editing: InterfaceItem | null;
  interfaces: InterfaceItem[];
  protectedIfs: Set<string>;
  setPayload: (payload: unknown, resetPlan?: boolean) => void;
}> = ({ editing, interfaces, protectedIfs, setPayload }) => {
  const { t, lang } = useConsole();

  const parents = useMemo(
    () =>
      interfaces.filter(
        (i) => i.class === "main-interface" && PARENT_TYPES.has(i.type) && !i.trunk && !protectedIfs.has(i.name),
      ),
    [interfaces, protectedIfs],
  );

  const isSub = editing ? editing.class === "sub-interface" : false;
  const hasTrunk = Boolean(editing?.trunk_cfg);

  const [kind, setKind] = useState("sub-interface");
  const [parent, setParent] = useState(() => parents[0]?.name || "");
  const [number, setNumber] = useState("");
  const [desc, setDesc] = useState(editing?.description || "");
  const [admin, setAdmin] = useState(editing ? editing.admin || "up" : "");
  const [mtu, setMtu] = useState(editing?.mtu != null ? String(editing.mtu) : "");
  const [ipv4, setIpv4] = useState(editing?.ipv4_main || "");
  const [ipv4Sub, setIpv4Sub] = useState((editing?.ipv4_sub || []).join("\n"));
  const [ipv6, setIpv6] = useState((editing?.ipv6 || []).join("\n"));
  const [ipv6Ll, setIpv6Ll] = useState(
    Boolean(editing ? editing.ipv6_auto_ll || (editing.ipv6 && editing.ipv6.length > 0) : false),
  );

  const [encap, setEncap] = useState(() => (editing ? editing.encap || "none" : "dot1q"));
  const [vlan, setVlan] = useState("");
  const [qinqRt, setQinqRt] = useState(() => (editing?.qinq ? editing.qinq.tag !== "none" : true));
  const [qinqArp, setQinqArp] = useState(() => (editing?.qinq ? editing.qinq.arp !== false : true));
  const [qinqPairs, setQinqPairs] = useState<QinqPair[]>(() => {
    const vids = editing?.qinq?.vids || [];
    if (!vids.length) return [{ sv: "", cv: "" }];
    return vids.map((v) => {
      const [sv = "", cv = ""] = v.split(" ");
      return { sv, cv };
    });
  });

  const tCfg = editing?.trunk_cfg;
  const [tMode, setTMode] = useState(tCfg?.mode || "static");
  const [tHash, setTHash] = useState(tCfg?.hash || "ip");
  const [tMinUp, setTMinUp] = useState(String(tCfg?.min_up ?? 1));
  const [tMaxActive, setTMaxActive] = useState(String(tCfg?.lacp_max_active ?? 8));
  const [tTimeout, setTTimeout] = useState(tCfg?.lacp_timeout || "slow");
  const [tPreempt, setTPreempt] = useState(Boolean(tCfg?.lacp_preempt));
  const [tPreemptDelay, setTPreemptDelay] = useState(String(tCfg?.lacp_preempt_delay ?? 30));
  const [tMembers, setTMembers] = useState<string[]>(() => (tCfg?.members || []).map((m) => m.name));

  const memberCandidates = useMemo(() => {
    const hasSubSet = new Set(interfaces.filter((x) => x.parent).map((x) => x.parent as string));
    const selfName = editing?.name || null;
    return interfaces.filter(
      (x) =>
        x.physical &&
        x.type !== "MEth" &&
        !protectedIfs.has(x.name) &&
        ((selfName && x.trunk === selfName) ||
          (!x.trunk && !x.ipv4.length && !(x.ipv6 || []).length && !hasSubSet.has(x.name))),
    );
  }, [editing?.name, interfaces, protectedIfs]);

  const memberStatusMap = useMemo(
    () => Object.fromEntries((tCfg?.members || []).map((m) => [m.name, m])),
    [tCfg],
  );

  const showEncap = editing ? isSub : kind === "sub-interface";
  const showTrunk = editing ? hasTrunk : kind === "eth-trunk";

  useEffect(() => {
    const splitLines = (s: string) =>
      s
        .split(/[\n,]+/)
        .map((x) => x.trim())
        .filter(Boolean);

    const encapPayload = () => {
      const res: Record<string, unknown> = { encap };
      if (encap === "dot1q") {
        res.vlan = vlan.trim() || (!editing ? number.trim() : "") || "";
      } else if (encap === "qinq") {
        res.qinq_vids = qinqPairs
          .map((p) => {
            const sv = p.sv.trim();
            const cv = p.cv.trim();
            return sv || cv ? `${sv || "-"} ${cv || "-"}` : "";
          })
          .filter(Boolean);
        res.qinq_rt = qinqRt;
        res.qinq_arp = qinqArp;
      }
      return res;
    };

    const trunkPayload = () => {
      const res: Record<string, unknown> = {
        mode: tMode,
        members: tMembers,
        hash: tHash,
        min_up: tMinUp.trim(),
      };
      if (tMode === "static") {
        Object.assign(res, {
          lacp_max_active: tMaxActive.trim(),
          lacp_timeout: tTimeout,
          lacp_preempt: tPreempt,
          lacp_preempt_delay: tPreemptDelay.trim(),
        });
      }
      return res;
    };

    if (editing) {
      const req: Record<string, unknown> = {
        action: "edit",
        name: editing.name,
        description: desc.trim(),
        admin,
        mtu: mtu.trim(),
      };
      if (!editing.trunk) {
        Object.assign(req, {
          ipv4: ipv4.trim(),
          ipv4_sub: splitLines(ipv4Sub),
          ipv6: splitLines(ipv6),
          ipv6_auto_ll: ipv6Ll,
        });
      }
      if (isSub) Object.assign(req, encapPayload());
      if (hasTrunk) Object.assign(req, trunkPayload());
      setPayload(req);
    } else {
      const req: Record<string, unknown> = {
        action: "create",
        kind,
        number: number.trim(),
        description: desc.trim(),
        ipv4: ipv4.trim(),
        ipv4_sub: splitLines(ipv4Sub),
        ipv6: splitLines(ipv6),
        ipv6_auto_ll: ipv6Ll,
        admin,
        mtu: mtu.trim(),
      };
      if (kind === "sub-interface") Object.assign(req, { parent }, encapPayload());
      if (kind === "eth-trunk") Object.assign(req, trunkPayload());
      setPayload(req);
    }
  }, [
    admin,
    desc,
    editing,
    encap,
    hasTrunk,
    ipv4,
    ipv4Sub,
    ipv6,
    ipv6Ll,
    isSub,
    kind,
    mtu,
    number,
    parent,
    qinqArp,
    qinqPairs,
    qinqRt,
    setPayload,
    tHash,
    tMaxActive,
    tMembers,
    tMinUp,
    tMode,
    tPreempt,
    tPreemptDelay,
    tTimeout,
    vlan,
  ]);

  const modes: Array<[string, string]> =
    lang === "en"
      ? [
          ["manual", "manual (no LACP)"],
          ["static", "static (LACP)"],
        ]
      : [
          ["manual", "manual (tanpa LACP)"],
          ["static", "static (LACP)"],
        ];
  const hashes: Array<[string, string]> =
    lang === "en"
      ? [
          ["ip", "ip (per-flow IP)"],
          ["l4", "l4 (IP + port + protocol)"],
          ["mac", "mac"],
          ["packet-all", "packet-all (per-packet)"],
          ["symmetric", "symmetric"],
          ["symmetric-complement", "symmetric-complement"],
        ]
      : [
          ["ip", "ip (per-flow IP)"],
          ["l4", "l4 (IP + port + protokol)"],
          ["mac", "mac"],
          ["packet-all", "packet-all (per-paket)"],
          ["symmetric", "symmetric"],
          ["symmetric-complement", "symmetric-complement"],
        ];

  return (
    <>
      {!editing ? (
        <>
          <label htmlFor="f_kind">{t.iface.kindLabel}</label>
          <Select id="f_kind" value={kind} onChange={(e) => setKind(e.target.value)}>
            <option value="sub-interface">{t.iface.kindSubIf}</option>
            <option value="loopback">LoopBack</option>
            <option value="eth-trunk">Eth-Trunk</option>
          </Select>

          {kind === "sub-interface" ? (
            <>
              <label htmlFor="f_parent">{t.iface.parentLabel}</label>
              <Select id="f_parent" value={parent} onChange={(e) => setParent(e.target.value)}>
                {parents.map((p) => (
                  <option key={p.name} value={p.name}>
                    {p.name}
                    {p.description ? ` – ${p.description}` : ""}
                  </option>
                ))}
              </Select>
            </>
          ) : null}

          <label htmlFor="f_number">{t.iface.numberLabel}</label>
          <input
            id="f_number"
            inputMode="numeric"
            value={number}
            onChange={(e) => setNumber(e.target.value)}
            placeholder={t.iface.numberPlaceholder}
          />
          <div className="hint">{t.iface.numberHint}</div>
        </>
      ) : null}

      <label htmlFor="f_desc">{t.iface.descLabel}</label>
      <input id="f_desc" value={desc} onChange={(e) => setDesc(e.target.value)} />
      {editing ? <div className="hint">{t.iface.descClearHint}</div> : null}

      <label htmlFor="f_admin">{t.iface.adminLabel}</label>
      <Select id="f_admin" value={admin} onChange={(e) => setAdmin(e.target.value)}>
        {!editing ? <option value="">{t.iface.adminDefaultOpt}</option> : null}
        <option value="up">up</option>
        <option value="down">down</option>
      </Select>

      <label htmlFor="f_mtu">{t.iface.mtuLabel}</label>
      <input
        id="f_mtu"
        inputMode="numeric"
        value={mtu}
        onChange={(e) => setMtu(e.target.value)}
        placeholder={editing ? "" : t.iface.mtuPlaceholder}
      />

      {!editing?.trunk ? (
        <>
          <label htmlFor="f_ip">{t.iface.ipv4MainLabel}</label>
          <input
            id="f_ip"
            value={ipv4}
            onChange={(e) => setIpv4(e.target.value)}
            placeholder={editing ? t.iface.ipv4MainPlaceholderEdit : t.iface.ipv4MainPlaceholder}
          />
          {editing ? <div className="hint">{t.iface.ipv4MainClearHint}</div> : null}

          <label htmlFor="f_ipsub">{t.iface.ipv4SubLabel}</label>
          <textarea
            id="f_ipsub"
            rows={Math.max(2, (editing?.ipv4_sub?.length || 0) + 1)}
            value={ipv4Sub}
            onChange={(e) => setIpv4Sub(e.target.value)}
            placeholder={t.iface.ipv4SubPlaceholder}
          />
          <div className="hint">{editing ? t.iface.ipv4SubEditHint : t.iface.ipv4SubCreateHint}</div>

          <label htmlFor="f_ipv6">{t.iface.ipv6Label}</label>
          <textarea
            id="f_ipv6"
            rows={Math.max(2, (editing?.ipv6?.length || 0) + 1)}
            value={ipv6}
            onChange={(e) => setIpv6(e.target.value)}
            placeholder={t.iface.ipv6Placeholder}
          />
          <div className="hint">{editing ? t.iface.ipv6EditHint : t.iface.ipv6CreateHint}</div>

          <label>{t.iface.ipv6LlLabel}</label>
          <label className="chk">
            <input type="checkbox" checked={ipv6Ll} onChange={(e) => setIpv6Ll(e.target.checked)} />{" "}
            {t.iface.ipv6LlCheck}
          </label>
        </>
      ) : (
        <div className="hint">{t.iface.trunkMemberHint(editing.trunk)}</div>
      )}

      {showEncap ? (
        <>
          <div className="sect">{t.iface.encapSection}</div>
          <label htmlFor="f_encap">{t.iface.encapType}</label>
          <Select id="f_encap" value={encap} onChange={(e) => setEncap(e.target.value)}>
            <option value="dot1q">{t.iface.encapDot1q}</option>
            <option value="qinq">{t.iface.encapQinq}</option>
            <option value="none">{t.iface.encapNone}</option>
          </Select>

          {encap === "dot1q" ? (
            <>
              <label htmlFor="f_vlan">{t.iface.dot1qVlanLabel}</label>
              <input
                id="f_vlan"
                inputMode="numeric"
                value={vlan}
                onChange={(e) => setVlan(e.target.value)}
                placeholder={editing ? t.iface.dot1qPlaceholderEdit : t.iface.dot1qPlaceholderCreate}
              />
            </>
          ) : null}

          {encap === "qinq" ? (
            <>
              <label>{t.iface.qinqVlanLabel}</label>
              <div>
                <div className="qrow qhead">
                  <span>{t.iface.qinqSvlan}</span>
                  <span>{t.iface.qinqCvlan}</span>
                  <span />
                </div>
                {qinqPairs.map((pair, idx) => (
                  <div key={idx} className="qrow">
                    <input
                      inputMode="numeric"
                      value={pair.sv}
                      onChange={(e) =>
                        setQinqPairs((prev) => prev.map((x, i) => (i === idx ? { ...x, sv: e.target.value } : x)))
                      }
                      placeholder="100"
                    />
                    <input
                      value={pair.cv}
                      onChange={(e) =>
                        setQinqPairs((prev) => prev.map((x, i) => (i === idx ? { ...x, cv: e.target.value } : x)))
                      }
                      placeholder="200 / 200-210"
                    />
                    <button
                      type="button"
                      className="btn sm danger"
                      title={t.iface.qinqRemovePair}
                      onClick={() =>
                        setQinqPairs((prev) => (prev.length > 1 ? prev.filter((_, i) => i !== idx) : [{ sv: "", cv: "" }]))
                      }
                    >
                      ×
                    </button>
                  </div>
                ))}
                <button
                  type="button"
                  className="btn sm"
                  disabled={qinqRt && qinqPairs.length >= 1}
                  onClick={() => setQinqPairs((prev) => [...prev, { sv: "", cv: "" }])}
                >
                  {t.iface.qinqAddPair}
                </button>
              </div>
              <div className="hint">{t.iface.qinqHint}</div>
              <label>{t.iface.qinqOptionsLabel}</label>
              <div style={{ display: "flex", gap: 16 }}>
                <label className="chk">
                  <input type="checkbox" checked={qinqRt} onChange={(e) => setQinqRt(e.target.checked)} />{" "}
                  {t.iface.qinqRtProto}
                </label>
                <label className="chk">
                  <input type="checkbox" checked={qinqArp} onChange={(e) => setQinqArp(e.target.checked)} />{" "}
                  {t.iface.qinqArpBcast}
                </label>
              </div>
            </>
          ) : null}
        </>
      ) : null}

      {showTrunk ? (
        <>
          <div className="sect">{t.iface.trunkSection}</div>
          <label htmlFor="t_mode">{t.iface.trunkMode}</label>
          <Select id="t_mode" value={tMode} onChange={(e) => setTMode(e.target.value)}>
            {modes.map(([v, lbl]) => (
              <option key={v} value={v}>
                {lbl}
              </option>
            ))}
          </Select>
          {editing && (tCfg?.members?.length || 0) > 0 ? <div className="hint">{t.iface.trunkModeHint}</div> : null}

          <label htmlFor="t_hash">{t.iface.trunkHash}</label>
          <Select id="t_hash" value={tHash} onChange={(e) => setTHash(e.target.value)}>
            {hashes.map(([v, lbl]) => (
              <option key={v} value={v}>
                {lbl}
              </option>
            ))}
          </Select>

          <label htmlFor="t_min">{t.iface.trunkMinUp}</label>
          <input id="t_min" inputMode="numeric" value={tMinUp} onChange={(e) => setTMinUp(e.target.value)} />
          <div className="hint">{t.iface.trunkMinUpHint}</div>

          {tMode === "static" ? (
            <>
              <label htmlFor="t_max">{t.iface.trunkMaxActive}</label>
              <input
                id="t_max"
                inputMode="numeric"
                value={tMaxActive}
                onChange={(e) => setTMaxActive(e.target.value)}
                placeholder="1–64"
              />

              <label htmlFor="t_lto">{t.iface.trunkTimeout}</label>
              <Select id="t_lto" value={tTimeout} onChange={(e) => setTTimeout(e.target.value)}>
                <option value="slow">{lang === "en" ? "slow (30s)" : "slow (30 dtk)"}</option>
                <option value="fast">{lang === "en" ? "fast (1s)" : "fast (1 dtk)"}</option>
              </Select>

              <label>{t.iface.trunkPreempt}</label>
              <label className="chk">
                <input type="checkbox" checked={tPreempt} onChange={(e) => setTPreempt(e.target.checked)} />{" "}
                {t.iface.trunkPreemptCheck}
              </label>

              <label />
              <input
                inputMode="numeric"
                value={tPreemptDelay}
                onChange={(e) => setTPreemptDelay(e.target.value)}
                placeholder="0–180"
              />
            </>
          ) : null}

          <label>{t.iface.trunkMembers}</label>
          <div className="memlist">
            {memberCandidates.length ? (
              memberCandidates.map((x) => {
                const m = memberStatusMap[x.name];
                const info = m
                  ? `${m.status || ""}${m.lacp ? `, LACP ${m.lacp}` : ""}`
                  : `${x.oper}${x.description ? `, ${x.description}` : ""}`;
                const checked = tMembers.includes(x.name);
                return (
                  <label key={x.name}>
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) =>
                        setTMembers((prev) =>
                          e.target.checked ? [...prev, x.name] : prev.filter((n) => n !== x.name),
                        )
                      }
                    />
                    <span className="mono">{x.name}</span>{" "}
                    <span className="muted">
                      {speed(x.bandwidth)} · {info}
                    </span>
                  </label>
                );
              })
            ) : (
              <span className="muted">{t.iface.trunkNoCandidates}</span>
            )}
          </div>
        </>
      ) : null}
    </>
  );
};

const InterfaceDeleteBody: React.FC<{
  item: InterfaceItem;
  setPayload: (payload: unknown, resetPlan?: boolean) => void;
}> = ({ item, setPayload }) => {
  const { t } = useConsole();
  useEffect(() => {
    setPayload({ action: "delete", name: item.name }, false);
  }, [item.name, setPayload]);

  const ips = [...(item.ipv4 || []), ...(item.ipv6 || [])];
  return (
    <div style={{ gridColumn: "1 / -1" }}>{t.iface.deleteConfirmBody(item.name, ips)}</div>
  );
};

const BulkInterfaceForm: React.FC<{
  items: InterfaceItem[];
  presetAdmin?: "" | "up" | "down";
  setPayload: (payload: unknown, resetPlan?: boolean) => void;
}> = ({ items, presetAdmin = "", setPayload }) => {
  const { t } = useConsole();
  const [admin, setAdmin] = useState<string>(presetAdmin);
  const [mtu, setMtu] = useState("");
  const [descMode, setDescMode] = useState<"keep" | "set" | "clear">("keep");
  const [desc, setDesc] = useState("");

  useEffect(() => {
    const req: Record<string, unknown> = {
      action: "bulk_edit",
      names: items.map((i) => i.name),
      desc_mode: descMode,
    };
    if (admin) req.admin = admin;
    if (mtu.trim()) req.mtu = mtu.trim();
    if (descMode === "set") req.description = desc.trim();
    setPayload(req, true);
  }, [admin, desc, descMode, items, mtu, setPayload]);

  return (
    <>
      <label>{t.iface.bulkTargetsLabel}</label>
      <div className="chiplist">
        {items.map((i) => (
          <span key={i.name} className="ifchip mono">
            {i.name} <StatusPill value={i.admin} />
          </span>
        ))}
      </div>

      <label htmlFor="b_admin">{t.iface.adminLabel}</label>
      <Select id="b_admin" value={admin} onChange={(e) => setAdmin(e.target.value)}>
        <option value="">{t.iface.bulkAdminKeep}</option>
        <option value="up">up</option>
        <option value="down">down</option>
      </Select>

      <label htmlFor="b_mtu">{t.iface.mtuLabel}</label>
      <input
        id="b_mtu"
        inputMode="numeric"
        value={mtu}
        onChange={(e) => setMtu(e.target.value)}
        placeholder={t.iface.bulkMtuPlaceholder}
      />

      <label htmlFor="b_descmode">{t.iface.bulkDescMode}</label>
      <Select id="b_descmode" value={descMode} onChange={(e) => setDescMode(e.target.value as "keep" | "set" | "clear")}>
        <option value="keep">{t.iface.bulkDescKeep}</option>
        <option value="set">{t.iface.bulkDescSet}</option>
        <option value="clear">{t.iface.bulkDescClear}</option>
      </Select>

      {descMode === "set" ? (
        <>
          <label htmlFor="b_desc">{t.iface.descLabel}</label>
          <input id="b_desc" value={desc} onChange={(e) => setDesc(e.target.value)} />
        </>
      ) : null}
    </>
  );
};

const BulkInterfaceDeleteBody: React.FC<{
  items: InterfaceItem[];
  setPayload: (payload: unknown, resetPlan?: boolean) => void;
}> = ({ items, setPayload }) => {
  const { t } = useConsole();
  useEffect(() => {
    setPayload({ action: "bulk_delete", names: items.map((i) => i.name) }, false);
  }, [items, setPayload]);

  return (
    <>
      <div style={{ gridColumn: "1 / -1" }}>{t.iface.bulkDeleteBody(items.length)}</div>
      <div className="chiplist" style={{ gridColumn: "1 / -1" }}>
        {items.map((i) => (
          <span key={i.name} className="ifchip mono">
            {i.name}
          </span>
        ))}
      </div>
    </>
  );
};

export const InterfaceTab: React.FC = () => {
  const { activeRouter, interfaces, protectedIfs, pending, gw, errorText, openDialog, t } = useConsole();
  const [filter, setFilter] = useState("");
  const [physOnly, setPhysOnly] = useState(false);
  const [upOnly, setUpOnly] = useState(false);
  const [showSub, setShowSub] = useState(true);
  const [sortKey, setSortKey] = useState<string | null>(null);
  const [sortDir, setSortDir] = useState(1);
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const lastClickedRef = useRef<string | null>(null);
  const headChkRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setSelected(new Set());
    lastClickedRef.current = null;
  }, [activeRouter]);

  const phys = useMemo(() => interfaces.filter((i) => i.physical), [interfaces]);
  const up = useMemo(() => interfaces.filter((i) => i.oper === "up"), [interfaces]);
  const admDown = useMemo(() => interfaces.filter((i) => i.admin === "up" && i.oper !== "up"), [interfaces]);
  const errs = useMemo(() => interfaces.filter((i) => (i.rx_err || 0) + (i.tx_err || 0) > 0), [interfaces]);

  const rows = useMemo(() => {
    const q = filter.trim().toLowerCase();
    let list = interfaces.filter((i) => {
      if (physOnly && !i.physical) return false;
      if (upOnly && i.oper !== "up") return false;
      if (!physOnly && !showSub && i.class === "sub-interface") return false;
      if (!q) return true;
      return [i.name, i.description, i.vrf, ...(i.ipv4 || []), ...(i.ipv6 || []), ...(i.ipv6_ll || [])]
        .join(" ")
        .toLowerCase()
        .includes(q);
    });
    if (sortKey) {
      const val = (i: InterfaceItem): string | number | null | undefined => {
        if (sortKey === "errs") return (i.rx_err || 0) + (i.tx_err || 0) + (i.rx_drop || 0) + (i.tx_drop || 0);
        if (sortKey === "ipv4") return i.ipv4[0] || (i.ipv6 || [])[0] || "";
        if (sortKey === "in_use") return parseFloat(String(i.in_use ?? 0)) || 0;
        if (sortKey === "out_use") return parseFloat(String(i.out_use ?? 0)) || 0;
        return (i as unknown as Record<string, string | number | null | undefined>)[sortKey];
      };
      list = [...list].sort((a, b) => {
        const x = val(a);
        const y = val(b);
        return (
          (typeof x === "number" || typeof y === "number"
            ? Number(x ?? -1) - Number(y ?? -1)
            : String(x ?? "").localeCompare(String(y ?? ""), undefined, { numeric: true })) * sortDir
        );
      });
    }
    return list;
  }, [filter, interfaces, physOnly, showSub, sortDir, sortKey, upOnly]);

  const toggleSort = (k: string) => {
    if (sortKey === k) setSortDir((d) => -d);
    else {
      setSortKey(k);
      setSortDir(1);
    }
  };

  const thProps = (k: string, num = false) => ({
    className: `${num ? "num " : ""}sortable${sortKey === k ? (sortDir < 0 ? " sorted desc" : " sorted") : ""}`,
    onClick: () => toggleSort(k),
  });

  const openCreate = () => {
    openDialog({
      title: t.iface.createTitle,
      mode: "create",
      api: "/api/if",
      render: ({ setPayload }) => (
        <InterfaceForm editing={null} interfaces={interfaces} protectedIfs={protectedIfs} setPayload={setPayload} />
      ),
    });
  };

  const openEdit = (item: InterfaceItem) => {
    openDialog({
      title: t.iface.editTitle(item.name),
      mode: "edit",
      api: "/api/if",
      render: ({ setPayload }) => (
        <InterfaceForm editing={item} interfaces={interfaces} protectedIfs={protectedIfs} setPayload={setPayload} />
      ),
    });
  };

  const openDelete = (item: InterfaceItem) => {
    openDialog({
      title: t.iface.deleteTitle(item.name),
      mode: "delete",
      api: "/api/if",
      render: ({ setPayload }) => <InterfaceDeleteBody item={item} setPayload={setPayload} />,
    });
  };

  const selectableRows = useMemo(
    () => rows.filter((i) => i.type !== "NULL" && !protectedIfs.has(i.name)),
    [protectedIfs, rows],
  );
  const selectedItems = useMemo(
    () => interfaces.filter((i) => selected.has(i.name) && i.type !== "NULL" && !protectedIfs.has(i.name)),
    [interfaces, protectedIfs, selected],
  );
  const allVisibleSelected =
    selectableRows.length > 0 && selectableRows.every((i) => selected.has(i.name));
  const someVisibleSelected =
    selectableRows.some((i) => selected.has(i.name)) && !allVisibleSelected;
  const canBulkDelete =
    selectedItems.length > 0 && selectedItems.every((i) => i.class === "sub-interface" || DELETABLE.has(i.type));

  useEffect(() => {
    if (headChkRef.current) headChkRef.current.indeterminate = someVisibleSelected;
  }, [someVisibleSelected]);

  const toggleAllVisible = () => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (allVisibleSelected) selectableRows.forEach((i) => next.delete(i.name));
      else selectableRows.forEach((i) => next.add(i.name));
      return next;
    });
  };

  const toggleOne = (name: string, shiftKey: boolean) => {
    setSelected((prev) => {
      const next = new Set(prev);
      const selectableNames = selectableRows.map((i) => i.name);
      if (shiftKey && lastClickedRef.current && selectableNames.includes(lastClickedRef.current)) {
        const a = selectableNames.indexOf(lastClickedRef.current);
        const b = selectableNames.indexOf(name);
        if (a >= 0 && b >= 0) {
          const [lo, hi] = a < b ? [a, b] : [b, a];
          const turnOn = !prev.has(name);
          for (let idx = lo; idx <= hi; idx++) {
            if (turnOn) next.add(selectableNames[idx]);
            else next.delete(selectableNames[idx]);
          }
          lastClickedRef.current = name;
          return next;
        }
      }
      if (next.has(name)) next.delete(name);
      else next.add(name);
      lastClickedRef.current = name;
      return next;
    });
  };

  const openBulkEdit = (presetAdmin: "" | "up" | "down") => {
    const items = selectedItems;
    if (!items.length) return;
    const title =
      presetAdmin === "down"
        ? t.iface.bulkDisableTitle(items.length)
        : presetAdmin === "up"
          ? t.iface.bulkEnableTitle(items.length)
          : t.iface.bulkEditTitle(items.length);
    openDialog({
      title,
      mode: "edit",
      api: "/api/if",
      onSuccess: () => setSelected(new Set()),
      render: ({ setPayload }) => (
        <BulkInterfaceForm items={items} presetAdmin={presetAdmin} setPayload={setPayload} />
      ),
    });
  };

  const openBulkDelete = () => {
    const items = selectedItems;
    if (!items.length || !canBulkDelete) return;
    openDialog({
      title: t.iface.bulkDeleteTitle(items.length),
      mode: "delete",
      api: "/api/if",
      onSuccess: () => setSelected(new Set()),
      render: ({ setPayload }) => <BulkInterfaceDeleteBody items={items} setPayload={setPayload} />,
    });
  };

  const nqaBadgesFor = (ifName: string) => {
    if (!gw) return [];
    return gw.tests.filter((x) => x.interface === ifName || x.routes.some((r) => r.interface === ifName));
  };

  return (
    <section className="view">
      <div className="cards">
        <KpiCard
          label={t.iface.kpiTotal}
          value={interfaces.length}
          sub={t.iface.kpiTotalSub(phys.length, interfaces.length - phys.length)}
          tone="acc"
        />
        <KpiCard
          label={t.iface.kpiOperUp}
          value={
            <>
              {up.length}{" "}
              <span className="muted" style={{ fontSize: 14 }}>
                / {interfaces.length}
              </span>
            </>
          }
          sub={t.iface.kpiOperUpSub}
          tone="ok"
          pct={interfaces.length ? (100 * up.length) / interfaces.length : 0}
        />
        <KpiCard
          label={t.iface.kpiAdmDown}
          value={admDown.length}
          sub={admDown.length ? t.iface.kpiAdmDownWarn : t.iface.kpiAdmDownOk}
          tone={admDown.length ? "warn" : "ok"}
        />
        <KpiCard
          label={t.iface.kpiErrors}
          value={errs.length}
          sub={errs.length ? t.iface.kpiErrorsWarn : t.iface.kpiErrorsOk}
          tone={errs.length ? "bad" : "ok"}
        />
      </div>

      <div className="toolbar">
        <input
          type="search"
          placeholder={t.iface.searchPlaceholder}
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        />
        <label>
          <input type="checkbox" checked={physOnly} onChange={(e) => setPhysOnly(e.target.checked)} />{" "}
          {t.iface.filterPhysOnly}
        </label>
        <label>
          <input type="checkbox" checked={upOnly} onChange={(e) => setUpOnly(e.target.checked)} />{" "}
          {t.iface.filterUpOnly}
        </label>
        <label title={physOnly ? t.iface.filterSubIfDisabledTitle : undefined}>
          <input
            type="checkbox"
            checked={showSub}
            disabled={physOnly}
            onChange={(e) => setShowSub(e.target.checked)}
          />{" "}
          {t.iface.filterSubIf}
        </label>
        <span className="sp" />
        <button type="button" className="btn primary" disabled={Boolean(pending)} onClick={openCreate}>
          {t.iface.addBtn}
        </button>
      </div>

      {selectedItems.length > 0 ? (
        <div className="bulkbar">
          <span className="cnt">{t.iface.selectedCount(selectedItems.length)}</span>
          <button
            type="button"
            className="btn sm"
            disabled={Boolean(pending)}
            onClick={() => openBulkEdit("down")}
          >
            {t.iface.bulkDisableBtn}
          </button>
          <button
            type="button"
            className="btn sm"
            disabled={Boolean(pending)}
            onClick={() => openBulkEdit("up")}
          >
            {t.iface.bulkEnableBtn}
          </button>
          <button
            type="button"
            className="btn sm"
            disabled={Boolean(pending)}
            onClick={() => openBulkEdit("")}
          >
            {t.iface.bulkEditBtn}
          </button>
          <button
            type="button"
            className="btn sm danger"
            disabled={Boolean(pending) || !canBulkDelete}
            title={!canBulkDelete ? t.iface.bulkDeleteDisabledTitle : undefined}
            onClick={openBulkDelete}
          >
            {t.iface.bulkDeleteBtn}
          </button>
          <span className="sp" />
          <button type="button" className="btn sm" onClick={() => setSelected(new Set())}>
            {t.iface.bulkClearBtn}
          </button>
        </div>
      ) : null}

      <div className="tablewrap">
        <table>
          <thead>
            <tr>
              <th className="chkcol" title={t.iface.selectAllTitle}>
                <input
                  ref={headChkRef}
                  type="checkbox"
                  checked={allVisibleSelected}
                  disabled={!selectableRows.length}
                  onChange={toggleAllVisible}
                />
              </th>
              <th {...thProps("name")}>{t.iface.colInterface}</th>
              <th {...thProps("admin")}>{t.iface.colAdmin}</th>
              <th {...thProps("oper")}>{t.iface.colOper}</th>
              <th {...thProps("description")}>{t.iface.colDesc}</th>
              <th {...thProps("ipv4")}>{t.iface.colIpVrf}</th>
              <th {...thProps("bandwidth", true)}>{t.iface.colSpeedMtu}</th>
              <th {...thProps("in_bps", true)}>{t.iface.colIn}</th>
              <th {...thProps("out_bps", true)}>{t.iface.colOut}</th>
              <th {...thProps("errs", true)}>{t.iface.colErrDrop}</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {!interfaces.length && !errorText ? (
              <>
                <tr className="skel">
                  <td colSpan={11} />
                </tr>
                <tr className="skel">
                  <td colSpan={11} />
                </tr>
                <tr className="skel">
                  <td colSpan={11} />
                </tr>
              </>
            ) : !interfaces.length && errorText ? (
              <tr>
                <td colSpan={11} className="empty">
                  {t.iface.loadFailed}
                </td>
              </tr>
            ) : rows.length ? (
              rows.map((i) => {
                const e = (i.rx_err || 0) + (i.tx_err || 0);
                const d = (i.rx_drop || 0) + (i.tx_drop || 0);
                const ipLines: React.ReactNode[] = [];
                if (i.ipv4_main) ipLines.push(<span key="m">{i.ipv4_main}</span>);
                (i.ipv4_sub || []).forEach((a, idx) =>
                  ipLines.push(
                    <span key={`s-${idx}`}>
                      {a} <span className="muted">sub</span>
                    </span>,
                  ),
                );
                (i.ipv6 || []).forEach((a, idx) =>
                  ipLines.push(
                    <span key={`v6-${idx}`}>
                      {a} <span className="muted">v6</span>
                    </span>,
                  ),
                );
                (i.ipv6_ll || []).forEach((a, idx) =>
                  ipLines.push(
                    <span key={`ll-${idx}`}>
                      {a} <span className="muted">ll</span>
                    </span>,
                  ),
                );

                const locked = protectedIfs.has(i.name);
                const canDel = i.class === "sub-interface" || DELETABLE.has(i.type);
                const nqaList = nqaBadgesFor(i.name);
                const encapText =
                  i.class !== "sub-interface"
                    ? ""
                    : i.encap === "dot1q"
                      ? `dot1q ${(i as InterfaceItem & { vlan?: number | string }).vlan ?? ""}`
                      : i.encap === "qinq"
                        ? `QinQ ${(i.qinq?.vids || [])
                            .map((v) => {
                              const [sv, cv] = v.split(" ");
                              return `S${sv} C${cv}`;
                            })
                            .join(", ")}`
                        : t.iface.encapNone;

                const rowCls = [
                  i.class === "sub-interface" ? "sub" : "",
                  selected.has(i.name) && !locked && i.type !== "NULL" ? "selrow" : "",
                ]
                  .filter(Boolean)
                  .join(" ");

                return (
                  <tr key={i.name} className={rowCls || undefined}>
                    <td className="chkcol">
                      <input
                        type="checkbox"
                        disabled={locked || i.type === "NULL"}
                        checked={selected.has(i.name) && !locked && i.type !== "NULL"}
                        onChange={() => {}}
                        onClick={(ev) => {
                          ev.stopPropagation();
                          if (!locked && i.type !== "NULL") toggleOne(i.name, ev.shiftKey);
                        }}
                      />
                    </td>
                    <td className="mono wrap">
                      {i.name}
                      {i.trunk ? <span className="muted"> → {i.trunk}</span> : null}
                      {i.trunk_cfg ? (
                        <span className="tinfo">
                          {i.trunk_cfg.mode === "static" ? "LACP static" : i.trunk_cfg.mode} ·{" "}
                          {i.trunk_cfg.hash || "–"} · {i.trunk_cfg.up_members ?? 0}/{i.trunk_cfg.member_num ?? 0} up
                        </span>
                      ) : null}
                      {encapText ? <span className="tinfo">{encapText}</span> : null}
                      {nqaList.map((nqa) => {
                        const [label, cls] = t.gw.healthLabels[nqa.health] || [nqa.health, "warn"];
                        return (
                          <span
                            key={`${nqa.admin}/${nqa.name}`}
                            className={`nqabadge pill ${cls}`}
                            title={`NQA ${nqa.admin}/${nqa.name} → ${nqa.dest}`}
                          >
                            NQA {nqa.name}: {label}
                          </span>
                        );
                      })}
                    </td>
                    <td>
                      <StatusPill value={i.admin} />
                    </td>
                    <td>
                      <StatusPill value={i.oper} />
                    </td>
                    <td className="desc">{i.description}</td>
                    <td className="mono wrap">
                      {ipLines.length ? (
                        ipLines.map((node, idx) => (
                          <React.Fragment key={idx}>
                            {idx > 0 ? <br /> : null}
                            {node}
                          </React.Fragment>
                        ))
                      ) : (
                        <span className="muted">–</span>
                      )}
                      {i.vrf && i.vrf !== "_public_" ? <span className="tinfo">VRF {i.vrf}</span> : null}
                    </td>
                    <td className="num">
                      {speed(i.bandwidth)}
                      <span className="tinfo">MTU {i.mtu ?? "–"}</span>
                    </td>
                    <td className="num">
                      {bps(i.in_bps)}
                      <span className="tinfo">{i.in_use ?? "–"}</span>
                    </td>
                    <td className="num">
                      {bps(i.out_bps)}
                      <span className="tinfo">{i.out_use ?? "–"}</span>
                    </td>
                    <td className={`num ${e || d ? "" : "muted"}`}>
                      {e} / {d}
                    </td>
                    <td className="act">
                      {locked ? (
                        <span className="lock" title={t.iface.protectedTitle}>
                          <LockIcon /> {t.iface.protectedText}
                        </span>
                      ) : i.type === "NULL" ? null : (
                        <>
                          <button type="button" className="btn sm" disabled={Boolean(pending)} onClick={() => openEdit(i)}>
                            {t.common.edit}
                          </button>
                          {canDel ? (
                            <button
                              type="button"
                              className="btn sm danger"
                              disabled={Boolean(pending)}
                              onClick={() => openDelete(i)}
                            >
                              {t.common.delete}
                            </button>
                          ) : null}
                        </>
                      )}
                    </td>
                  </tr>
                );
              })
            ) : (
              <tr>
                <td colSpan={11} className="empty">
                  {t.iface.noMatch}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
};

import React, { useState } from "react";
import { apiFetch } from "../api";
import { useConsole } from "../context/ConsoleContext";
import type { RouterSummary } from "../types";

export const RoutersDrawer: React.FC<{ close: () => void }> = ({ close }) => {
  const { routers, activeRouter, loadRouters, switchRouter, toast, t } = useConsole();

  const [editing, setEditing] = useState<RouterSummary | null>(null);
  const [name, setName] = useState("");
  const [host, setHost] = useState("");
  const [port, setPort] = useState("830");
  const [cliPort, setCliPort] = useState("22");
  const [user, setUser] = useState("netconf");
  const [keyPath, setKeyPath] = useState("~/.ssh/id_rsa_netconf");
  const [password, setPassword] = useState("");
  const [legacyRsa, setLegacyRsa] = useState(true);
  const [hostkeyVerify, setHostkeyVerify] = useState(true);

  const [testingId, setTestingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ tone: "ok" | "bad" | ""; text?: string }>({ tone: "" });

  const startEdit = (r: RouterSummary) => {
    setEditing(r);
    setName(r.name);
    setHost(r.host);
    setPort(String(r.port ?? 830));
    setCliPort(String(r.cli_port ?? 22));
    setUser(r.user || "netconf");
    setKeyPath(r.key || "");
    setPassword("");
    setLegacyRsa(Boolean(r.legacy_rsa));
    setHostkeyVerify(Boolean(r.hostkey_verify));
    setStatusMsg({ tone: "" });
  };

  const resetForm = () => {
    setEditing(null);
    setName("");
    setHost("");
    setPort("830");
    setCliPort("22");
    setUser("netconf");
    setKeyPath("~/.ssh/id_rsa_netconf");
    setPassword("");
    setLegacyRsa(true);
    setHostkeyVerify(true);
  };

  const handleTest = async (rid: string) => {
    setTestingId(rid);
    setStatusMsg({ tone: "", text: t.routers.testingConnection });
    try {
      const j = await apiFetch<{
        router: RouterSummary;
        system?: { sys_name?: string; product_name?: string; product_version?: string };
      }>(`/api/routers/${encodeURIComponent(rid)}/test`, undefined, { method: "POST", includeRouterHeader: false });
      setStatusMsg({
        tone: "ok",
        text: t.routers.connectedInfo(
          j.system?.sys_name || j.router?.host || rid,
          j.system?.product_name || "–",
          j.system?.product_version || "–",
        ),
      });
      await loadRouters();
    } catch (e) {
      setStatusMsg({ tone: "bad", text: (e as Error).message });
    } finally {
      setTestingId(null);
    }
  };

  const handleDelete = async (rid: string) => {
    try {
      const j = await apiFetch<{ default: string }>(`/api/routers/${encodeURIComponent(rid)}`, undefined, {
        method: "DELETE",
        includeRouterHeader: false,
      });
      if (editing?.id === rid) resetForm();
      await loadRouters();
      if (activeRouter === rid) switchRouter(j.default);
      toast(t.routers.deletedToast, "ok", 3500);
    } catch (e) {
      setStatusMsg({ tone: "bad", text: (e as Error).message });
    }
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const payload = {
        name: name.trim(),
        host: host.trim(),
        port: port.trim(),
        cli_port: cliPort.trim(),
        user: user.trim(),
        key: keyPath.trim(),
        password,
        legacy_rsa: legacyRsa,
        hostkey_verify: hostkeyVerify,
      };
      const url = editing ? `/api/routers/${encodeURIComponent(editing.id)}` : "/api/routers";
      const j = await apiFetch<{ router: RouterSummary }>(url, undefined, {
        method: editing ? "PUT" : "POST",
        body: payload,
        includeRouterHeader: false,
      });
      toast(editing ? t.routers.updatedToast(j.router.name) : t.routers.addedToast(j.router.name), "ok", 4000);
      const editedId = editing?.id;
      resetForm();
      await loadRouters();
      if (editedId && editedId === activeRouter) switchRouter(editedId, true);
    } catch (e) {
      setStatusMsg({ tone: "bad", text: (e as Error).message });
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <div style={{ gridColumn: "1 / -1" }}>
        <div className="tablewrap" style={{ boxShadow: "none" }}>
          <table>
            <thead>
              <tr>
                <th>{t.routers.colRouter}</th>
                <th>{t.routers.colStatus}</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {routers.map((r) => (
                <tr key={r.id}>
                  <td>
                    <b>{r.name}</b>
                    <span className="tinfo mono">
                      {r.host}:{r.port} · CLI :{r.cli_port}
                    </span>
                  </td>
                  <td>
                    {r.pending ? (
                      <span className="pill warn">{t.routers.statusPending}</span>
                    ) : r.last_error ? (
                      <span className="pill down">{t.routers.statusError}</span>
                    ) : r.connected ? (
                      <span className="pill up">{t.routers.statusConnected}</span>
                    ) : (
                      <span className="pill off">{t.routers.statusIdle}</span>
                    )}
                  </td>
                  <td className="act">
                    {r.id === activeRouter ? (
                      <span className="pill up">{t.common.active}</span>
                    ) : (
                      <button
                        type="button"
                        className="btn sm"
                        onClick={() => {
                          close();
                          switchRouter(r.id);
                        }}
                      >
                        {t.common.select}
                      </button>
                    )}
                    <button
                      type="button"
                      className="btn sm"
                      disabled={testingId === r.id}
                      onClick={() => handleTest(r.id)}
                    >
                      {testingId === r.id ? "…" : t.common.test}
                    </button>
                    <button type="button" className="btn sm" onClick={() => startEdit(r)}>
                      {t.common.edit}
                    </button>
                    {routers.length > 1 ? (
                      <button type="button" className="btn sm danger" onClick={() => handleDelete(r.id)}>
                        {t.common.delete}
                      </button>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="sect">{editing ? t.routers.editSection(editing.name) : t.routers.addSection}</div>

      <label htmlFor="rtr_name">{t.routers.nameLabel}</label>
      <input
        id="rtr_name"
        value={name}
        onChange={(e) => setName(e.target.value)}
        placeholder={t.routers.namePlaceholder}
      />

      <label htmlFor="rtr_host">{t.routers.hostLabel}</label>
      <input
        id="rtr_host"
        value={host}
        onChange={(e) => setHost(e.target.value)}
        placeholder={t.routers.hostPlaceholder}
      />

      <label htmlFor="rtr_port">{t.routers.netconfPortLabel}</label>
      <input id="rtr_port" inputMode="numeric" value={port} onChange={(e) => setPort(e.target.value)} />

      <label htmlFor="rtr_cport">{t.routers.cliPortLabel}</label>
      <input id="rtr_cport" inputMode="numeric" value={cliPort} onChange={(e) => setCliPort(e.target.value)} />

      <label htmlFor="rtr_user">{t.routers.userLabel}</label>
      <input id="rtr_user" value={user} onChange={(e) => setUser(e.target.value)} placeholder="netconf" />

      <label htmlFor="rtr_key">{t.routers.keyLabel}</label>
      <input
        id="rtr_key"
        value={keyPath}
        onChange={(e) => setKeyPath(e.target.value)}
        placeholder={t.routers.keyPlaceholder}
      />

      <label htmlFor="rtr_pwd">{editing ? t.routers.passwordLabelEdit : t.routers.passwordLabelCreate}</label>
      <input
        id="rtr_pwd"
        type="password"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        placeholder={t.routers.passwordPlaceholder}
      />

      <label>{t.routers.sshOptionsLabel}</label>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "6px 16px" }}>
        <label className="chk">
          <input type="checkbox" checked={legacyRsa} onChange={(e) => setLegacyRsa(e.target.checked)} />{" "}
          {t.routers.legacyRsaLabel}
        </label>
        <label className="chk">
          <input type="checkbox" checked={hostkeyVerify} onChange={(e) => setHostkeyVerify(e.target.checked)} />{" "}
          {t.routers.hostkeyVerifyLabel}
        </label>
      </div>

      <div className="rbar" style={{ marginTop: 6 }}>
        <button type="button" className="btn primary" disabled={saving} onClick={handleSave}>
          {editing ? t.routers.saveChangesBtn : t.routers.addRouterBtn}
        </button>
        {editing ? (
          <button type="button" className="btn" onClick={resetForm}>
            {t.routers.cancelEditBtn}
          </button>
        ) : null}
      </div>

      {statusMsg.text ? (
        <div style={{ gridColumn: "1 / -1" }} className={`msg ${statusMsg.tone}`.trim()}>
          {statusMsg.text}
        </div>
      ) : null}
    </>
  );
};

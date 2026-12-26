import { useState } from "react";
import { api } from "../api.js";
import { TemplateButton } from "./AdminStatus.jsx";
import { Badge, Button, ConfirmModal, Dialog, Field, Panel, Toggle, inputCls } from "./ui.jsx";

const LIMITS = [
  ["autoWindowHours", "Length of one window, in hours"], ["autoWindowRequests", "Runs in a window"], ["autoWindowSlides", "Slides in a window"],
  ["autoWeeklyRequests", "Runs in a week"], ["autoWeeklySlides", "Slides in a week"], ["autoMaxSlidesPerDeck", "Slides in one presentation"],
];

function Row({ title, note, children }) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-4">
      <div className="min-w-0 flex-[1_1_16rem]">
        <p className="text-body font-medium text-fg">{title}</p>
        {note && <p className="text-sm text-fg-muted">{note}</p>}
      </div>
      <div className="flex flex-wrap items-center gap-2">{children}</div>
    </div>
  );
}

// A number that saves itself when it is finished: on Enter, or on leaving it.
function Amount({ label, setting, onSave, unit = "", empty = "" }) {
  const now = setting.value ?? "";
  const [typed, setTyped] = useState(null);
  const finish = () => { if (typed !== null && typed.trim() !== String(now)) onSave(typed.trim() === "" ? null : typed.trim()); setTyped(null); };
  return (
    <span className="flex items-center gap-2 text-sm text-fg-muted">
      <input type="number" min="1" aria-label={label} value={typed ?? now} placeholder={empty} onChange={(e) => setTyped(e.target.value)} onBlur={finish}
        onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); if (e.key === "Escape") setTyped(null); }} className={`${inputCls} w-24! text-right tabular-nums`} />{unit}
    </span>
  );
}

export default function AdminSettings({ stats, autoKey, onChanged }) {
  const s = stats.system, set = s.settings ?? {};
  const [failed, setFailed] = useState(null), [asking, setAsking] = useState(false), [busy, setBusy] = useState(false), [keying, setKeying] = useState(false), [removing, setRemoving] = useState(false);
  const save = async (name, value) => { setFailed(null); try { await api.adminSetSetting(name, value); await onChanged(); } catch (e) { setFailed(e.message); } };
  async function switchMode() {
    setBusy(true);
    try { await api.adminSetHosted(!stats.hosted); window.location.reload(); } catch (e) { setFailed(e.message); setAsking(false); setBusy(false); }
  }
  async function removeKey() {
    setBusy(true);
    try { await api.adminClearAutoKey(); await onChanged(); } catch (e) { setFailed(e.message); } finally { setBusy(false); setRemoving(false); }
  }
  return (
    <div className="space-y-6">
      {failed && <p role="alert" className="rounded-md bg-danger/10 px-4 py-3 text-sm text-danger">{failed}</p>}
      <Panel className="rows">
        {set.openRegistration && <Row title="New people can sign up"><Toggle label="New people can sign up" checked={Boolean(set.openRegistration.value)} onChange={(on) => save("openRegistration", on)} /></Row>}
        {set.sweepDays && <Row title="Delete work nobody opens" note={set.sweepDays.value ? null : "Off: everything is kept."}><Amount label="Days before unopened work is deleted" setting={set.sweepDays} empty="Never" unit="days" onSave={(v) => save("sweepDays", v)} /></Row>}
        <Row title="Report template" note={s.donor?.plain ? "The plain one that comes with the app" : s.donor?.ok ? s.donor.detail : "None yet"}><TemplateButton variant="outline" onChanged={onChanged}>{s.donor?.ok && !s.donor.plain ? "Replace" : "Upload"}</TemplateButton></Row>
        <Row title="Shared model" note={autoKey?.serves ? `Everyone can use it. Its key ends in ${autoKey.hint.replace("…", "")}.` : "Off: everyone brings their own key."}>
          {autoKey?.serves && s.auto?.ok != null && <Badge tone={s.auto.ok ? "good" : "bad"}>{s.auto.ok ? "Answering" : "Not answering"}</Badge>}
          {autoKey?.source !== "env" && <Button variant="outline" onClick={() => setKeying(true)}>{autoKey?.set ? "Change key" : "Add a key"}</Button>}
          {autoKey?.source === "stored" && <Button onClick={() => setRemoving(true)}>Turn off</Button>}
        </Row>
      </Panel>

      {autoKey?.serves && (
        <Panel className="rows">
          <h2 className="px-5 py-4 text-title font-semibold text-fg">What one person can use</h2>
          {LIMITS.filter(([k]) => set[k]).map(([k, label]) => <Row key={k} title={label}><Amount label={label} setting={set[k]} onSave={(v) => save(k, v)} /></Row>)}
        </Panel>
      )}

      <details className="group rounded-card border border-line bg-panel" data-admin-technical>
        <summary className="cursor-pointer px-5 py-4 text-body font-medium text-fg marker:text-fg-faint">Technical details</summary>
        <dl className="grid gap-x-6 gap-y-2 border-t border-line px-5 py-4 text-sm sm:grid-cols-[12rem_1fr] [&>dt]:text-fg-muted">
          <dt>Runs as</dt>
          <dd className="flex flex-wrap items-center gap-3">{stats.hosted ? "A site for many people" : "One person's own computer"}<Button size="sm" variant="outline" onClick={() => setAsking(true)}>Switch</Button></dd>
          <dt>Model on this computer</dt><dd>{s.ollamaOk ? "Ollama answers" : "None"}</dd>
          <dt>Web search</dt><dd>{[...(s.searchKeys ?? []), s.searxngOk ? "Built-in search working" : "Built-in search not answering"].join(", ")}</dd>
          <dt>Email</dt><dd>{s.mailOk ? "Working" : "Not set up"}</dd>
          <dt>Institution used when none is set</dt><dd>{s.identity?.name ?? "None"}</dd>
          {s.roles?.reachable && s.roles.roles.map((r) => <RoleLine key={r.role} role={r} />)}
          <dt>Free space</dt><dd>{(s.diskFree ?? "").trim().split(/\s+/)[3] ?? "Unknown"}</dd>
          <dt>Running for</dt><dd>{s.uptime >= 86400 ? `${Math.floor(s.uptime / 86400)} days` : `${(s.uptime / 3600).toFixed(1)} hours`}, Node {s.node}</dd>
        </dl>
      </details>

      {asking && <ConfirmModal title={stats.hosted ? "Run it for one person?" : "Run it for many people?"} busy={busy} confirmLabel="Switch" onCancel={() => setAsking(false)} onConfirm={switchMode}
        body={stats.hosted ? "It uses a model on this computer as well as API keys. The page reloads." : "Everyone brings their own API key, and models on this computer are not used. The page reloads."} />}
      {removing && <ConfirmModal title="Turn the shared model off?" body="People without a key of their own cannot write anything until they add one." confirmLabel="Turn off" danger busy={busy} onCancel={() => setRemoving(false)} onConfirm={removeKey} />}
      {keying && <SharedKey safe={autoKey?.pepperSet !== false} onClose={() => setKeying(false)} onChanged={onChanged} />}
    </div>
  );
}

function RoleLine({ role }) {
  const fine = role.status === "ok" || role.status === "provider";
  return <><dt>Model for {role.role}</dt><dd className={fine ? "" : "text-amber"}>{role.resolved ?? "None installed"}{role.status === "fallback" && ` (instead of ${role.configured})`}</dd></>;
}

function SharedKey({ safe, onClose, onChanged }) {
  const [key, setKey] = useState(""), [busy, setBusy] = useState(false), [failed, setFailed] = useState(null);
  async function store(event) {
    event.preventDefault();
    setBusy(true); setFailed(null);
    try {
      const out = await api.adminSetAutoKey(key.trim());
      await onChanged();
      if (out.health?.ok === false) setFailed(`Saved, but the model did not answer: ${out.health.detail}`); else onClose();
    } catch (e) { setFailed(e.message); } finally { setBusy(false); }
  }
  return (
    <Dialog title="Shared model key" onClose={onClose}>
      <form onSubmit={store} className="space-y-4">
        {!safe && <p role="alert" className="rounded-md bg-amber/10 px-4 py-3 text-sm text-amber">Set FORGE_KEY_PEPPER on the server first. Without it the key is not stored safely.</p>}
        <Field label="Key" type="password" autoComplete="off" value={key} onChange={setKey} autoFocus />
        <p className="text-sm text-fg-muted">Everyone on this site writes with it, and you pay for what they use. It is stored encrypted and never shown again.</p>
        {failed && <p role="alert" className="text-sm text-danger">{failed}</p>}
        <div className="flex justify-end gap-2"><Button variant="outline" onClick={onClose}>Cancel</Button><Button type="submit" variant="ink" disabled={!key.trim()} loading={busy}>Save key</Button></div>
      </form>
    </Dialog>
  );
}

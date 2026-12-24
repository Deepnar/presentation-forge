// Connecting an AI service: paste a key, say whose it is when the key does not
// say so itself, and Forge checks it before keeping it.
import { useEffect, useState } from "react";
import { api } from "../api.js";
import { useModels } from "../lib/useModels.js";
import { modelsChanged } from "../lib/modelMode.js";
import ModelPicker from "./chat/ModelPicker.jsx";
import { Button, ConfirmModal, Field, Loading, Select, Skeleton } from "./ui.jsx";

const CUSTOM = "custom";

export default function AiConnection({ ready = true, onChanged }) {
  const [providers, setProviders] = useState([]);
  const [now, setNow] = useState(undefined); // undefined until asked, null when nothing is connected
  const [editing, setEditing] = useState(false);
  const [key, setKey] = useState(""), [provider, setProvider] = useState(""), [address, setAddress] = useState(""), [model, setModel] = useState("");
  const [accept, setAccept] = useState(false), [busy, setBusy] = useState(false), [leaving, setLeaving] = useState(false);
  const [note, setNote] = useState(null), models = useModels();

  const take = (c) => setNow(c ?? null);
  useEffect(() => { api.connection().then((r) => { setProviders(r.providers); take(r.connection); }).catch((err) => { take(null); setNote({ bad: true, text: err.message }); }); }, []);

  function typeKey(value) {
    setKey(value);
    const theirs = providers.find((p) => p.keys.some((k) => value.trim().startsWith(k)));
    if (theirs) setProvider(theirs.id);
  }
  async function run(work, done) {
    setBusy(true); setNote(null);
    try { const r = await work(); take(r.connection); setNote({ bad: Boolean(r.warning), text: r.warning ?? done }); modelsChanged(); onChanged?.(); return true; }
    catch (err) { setNote({ bad: true, text: err.message }); return false; }
    finally { setBusy(false); }
  }
  async function connect(e) {
    e.preventDefault();
    const ok = await run(() => api.connect({ provider, key: key.trim(), acceptCosts: accept, ...(provider === CUSTOM ? { address, model: model.trim() || undefined } : {}) }), "Connected.");
    if (ok) { setKey(""); setAccept(false); setEditing(false); }
  }
  if (now === undefined) return <Loading><div className="space-y-3"><Skeleton className="h-5 w-64" /><Skeleton className="h-10 w-full" /></div></Loading>;
  const said = note && <p role={note.bad ? "alert" : "status"} className={`arrive text-sm leading-relaxed ${note.bad ? "text-danger" : "text-success"}`}>{note.text}</p>;
  const chosen = providers.find((p) => p.id === provider), locked = !ready || busy;

  if (now && !editing) {
    return (
      <div data-connection={now.provider} className="space-y-4">
        <div className="rows">
          <div className="flex min-h-14 flex-wrap items-center justify-between gap-3 py-2">
            <p className="text-sm text-fg">{now.label}<span className="ml-2 text-fg-muted">key ending in {now.keyEnds}</span></p>
            <span className="flex gap-1">
              <Button size="sm" disabled={busy} onClick={() => { setEditing(true); setNote(null); }}>Change</Button>
              <Button size="sm" disabled={busy} onClick={() => setLeaving(true)}>Disconnect</Button>
            </span>
          </div>
          <div className="flex min-h-14 flex-wrap items-center justify-between gap-3 py-2">
            <p className="text-sm text-fg">Model</p>
            <ModelPicker models={models} value="" disabled={busy} onPick={() => api.connection().then((r) => take(r.connection)).catch(() => {})} onConnect={() => setEditing(true)} />
          </div>
        </div>
        {said}
        {leaving && <ConfirmModal title={`Disconnect ${now.label}?`} body="The key is deleted from Forge. Your work stays." confirmLabel="Disconnect" onCancel={() => setLeaving(false)}
          onConfirm={() => { setLeaving(false); run(() => api.disconnect(), "Disconnected."); }} />}
      </div>
    );
  }
  return (
    <form data-connect onSubmit={connect} className="space-y-4">
      <Field id="connect-key" type="password" autoComplete="off" label="API key" hint="Kept encrypted, sent only to its own service." value={key} disabled={locked} onChange={typeKey} placeholder="Paste it here" />
      <div>
        <label htmlFor="connect-provider" className="mb-1.5 block text-ui font-medium text-fg-muted">Whose key is it?</label>
        <Select id="connect-provider" value={provider} disabled={locked} onChange={setProvider}>
          <option value="" disabled>Choose</option>
          {providers.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
          <option value={CUSTOM}>Another service</option>
        </Select>
        {chosen?.keyPage && <a href={chosen.keyPage} target="_blank" rel="noreferrer" className="mt-1.5 inline-block text-ui text-fg-muted underline underline-offset-4 hover:text-fg">Get a key from {chosen.label}</a>}
      </div>
      {provider === CUSTOM && (
        <div className="arrive space-y-4">
          <Field id="connect-address" label="Its address" hint="Its help pages call this the base URL. It has to speak the OpenAI format." value={address} disabled={busy} onChange={setAddress} placeholder="https://api.example.com/v1" />
          <Field id="connect-model" label="Model, if you know it" value={model} disabled={busy} onChange={setModel} />
        </div>
      )}
      <label className="flex items-start gap-3 text-sm leading-relaxed text-fg-muted">
        <input type="checkbox" data-accept-costs checked={accept} onChange={(e) => setAccept(e.target.checked)} className="mt-1 h-4 w-4 flex-none accent-[var(--color-ember)]" />
        <span>My provider bills this key directly. Its prices and my spending there are my responsibility; Forge's count is an estimate.</span>
      </label>
      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" variant="primary" loading={busy} disabled={!ready || !key.trim() || !provider || !accept || (provider === CUSTOM && !address.trim())}>{busy ? "Checking the key…" : "Connect"}</Button>
        {now && <Button disabled={busy} onClick={() => { setEditing(false); setNote(null); }}>Keep the current one</Button>}
      </div>
      {said}
    </form>
  );
}

// Connecting an AI service: paste a key, say whose it is when the key does not
// say so itself, and Forge checks it before keeping it.
import { useEffect, useState } from "react";
import { api } from "../api.js";
import { Button, ConfirmModal, Spinner, inputCls } from "./ui.jsx";

const CUSTOM = "custom";

export default function AiConnection({ ready = true, onChanged }) {
  const [providers, setProviders] = useState([]);
  const [now, setNow] = useState(undefined); // undefined until asked, null when nothing is connected
  const [editing, setEditing] = useState(false);
  const [key, setKey] = useState(""), [provider, setProvider] = useState(""), [address, setAddress] = useState(""), [model, setModel] = useState("");
  const [accept, setAccept] = useState(false), [busy, setBusy] = useState(false), [leaving, setLeaving] = useState(false);
  const [note, setNote] = useState(null), [pick, setPick] = useState("");

  const take = (c) => { setNow(c ?? null); setPick(c?.model ?? ""); };
  useEffect(() => { api.connection().then((r) => { setProviders(r.providers); take(r.connection); }).catch((err) => { take(null); setNote({ bad: true, text: err.message }); }); }, []);

  function typeKey(value) {
    setKey(value);
    const theirs = providers.find((p) => p.keys.some((k) => value.trim().startsWith(k)));
    if (theirs) setProvider(theirs.id);
  }
  async function run(work, done) {
    setBusy(true); setNote(null);
    try { const r = await work(); take(r.connection); setNote({ bad: Boolean(r.warning), text: r.warning ?? done }); onChanged?.(); return true; }
    catch (err) { setNote({ bad: true, text: err.message }); return false; }
    finally { setBusy(false); }
  }
  async function connect(e) {
    e.preventDefault();
    const ok = await run(() => api.connect({ provider, key: key.trim(), acceptCosts: accept, ...(provider === CUSTOM ? { address, model: model.trim() || undefined } : {}) }), "Connected. Everything Forge writes now uses it.");
    if (ok) { setKey(""); setAccept(false); setEditing(false); }
  }
  const choose = () => {
    if (!pick.trim() || pick.trim() === now.model) return setPick(now.model ?? "");
    run(() => api.connectionModel(pick.trim()), "Model changed.").then((ok) => { if (!ok) setPick(now.model ?? ""); });
  };

  if (now === undefined) return <Spinner />;
  const said = note && <p role={note.bad ? "alert" : "status"} className={`text-[14px] leading-relaxed ${note.bad ? "text-danger" : "text-success"}`}>{note.text}</p>;
  const label = "mb-1 block text-[14px] text-fg";
  const chosen = providers.find((p) => p.id === provider);

  if (now && !editing) {
    return (
      <div data-connection={now.provider} className="space-y-4">
        <p className="text-[15px] text-fg">Connected to <strong className="font-medium">{now.label}</strong> <span className="text-fg-muted">with the key ending in {now.keyEnds}</span></p>
        <div>
          <label className={label} htmlFor="connection-model">Model <span className="text-fg-muted">{now.models?.length ? `(${now.models.length} on this key)` : ""}</span></label>
          <input id="connection-model" list="connection-models" value={pick} disabled={busy} onFocus={(e) => e.target.select()} onChange={(e) => setPick(e.target.value)} onBlur={choose}
            onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }} placeholder="Type to search" className={inputCls} />
          <datalist id="connection-models">
            {now.models?.map((m) => <option key={m.id} value={m.id}>{[m.name !== m.id && m.name, m.free && "free", m.tested && "tested with Forge"].filter(Boolean).join(" · ")}</option>)}
          </datalist>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" disabled={busy} onClick={() => { setEditing(true); setNote(null); }}>Use another key</Button>
          <Button variant="outline" disabled={busy} onClick={() => setLeaving(true)}>Disconnect</Button>
          {busy && <Spinner />}
        </div>
        {said}
        {leaving && <ConfirmModal title={`Disconnect ${now.label}?`} body="The key is deleted from Forge. Your decks stay as they are." confirmLabel="Disconnect" onCancel={() => setLeaving(false)}
          onConfirm={() => { setLeaving(false); run(() => api.disconnect(), "Disconnected."); }} />}
      </div>
    );
  }
  return (
    <form data-connect onSubmit={connect} className="space-y-4">
      <div>
        <label className={label} htmlFor="connect-key">API key</label>
        <input id="connect-key" type="password" autoComplete="off" value={key} disabled={!ready || busy} onChange={(e) => typeKey(e.target.value)} placeholder="Paste the key from your AI provider" className={`${inputCls} font-mono`} />
        <p className="mt-1 text-[13px] leading-relaxed text-fg-muted">Stored encrypted. It is sent to the service it belongs to and nowhere else.</p>
      </div>
      <div>
        <label className={label} htmlFor="connect-provider">Whose key is it?</label>
        <select id="connect-provider" value={provider} disabled={!ready || busy} onChange={(e) => setProvider(e.target.value)} className={inputCls}>
          <option value="" disabled>Choose the provider</option>
          {providers.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
          <option value={CUSTOM}>Another service</option>
        </select>
        {chosen?.keyPage && <a href={chosen.keyPage} target="_blank" rel="noreferrer" className="mt-1 inline-block text-[13px] text-fg-muted underline underline-offset-4 hover:text-fg">Get a key from {chosen.label}</a>}
      </div>
      {provider === CUSTOM && (
        <>
          <div>
            <label className={label} htmlFor="connect-address">Its address</label>
            <input id="connect-address" value={address} disabled={busy} onChange={(e) => setAddress(e.target.value)} placeholder="https://api.example.com/v1" className={inputCls} />
            <p className="mt-1 text-[13px] leading-relaxed text-fg-muted">The service's help pages call it the base URL. It has to accept requests in the OpenAI format, as most do.</p>
          </div>
          <div>
            <label className={label} htmlFor="connect-model">Model <span className="text-fg-muted">(only if you know it)</span></label>
            <input id="connect-model" value={model} disabled={busy} onChange={(e) => setModel(e.target.value)} className={inputCls} />
          </div>
        </>
      )}
      <label className="flex items-start gap-3 text-[14px] leading-relaxed text-fg-muted">
        <input type="checkbox" data-accept-costs checked={accept} onChange={(e) => setAccept(e.target.checked)} className="mt-1 h-4 w-4 accent-[var(--color-ember)]" />
        <span>I understand my provider bills this key directly. Its prices, my balance and my spending cap with them are my responsibility; Forge's count is an estimate, not their invoice.</span>
      </label>
      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" variant="primary" disabled={busy || !ready || !key.trim() || !provider || !accept || (provider === CUSTOM && !address.trim())}>{busy ? "Checking the key…" : "Connect"}</Button>
        {now && <Button variant="outline" disabled={busy} onClick={() => { setEditing(false); setNote(null); }}>Keep the current one</Button>}
        {busy && <Spinner />}
      </div>
      {said}
    </form>
  );
}

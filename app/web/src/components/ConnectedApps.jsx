// The keys other apps work with here, and how each app is told about them.
import { useEffect, useState } from "react";
import { api } from "../api.js";
import { appSetups } from "../lib/appSetups.js";
import { Button, ConfirmModal, IconButton, Segmented, Skeleton, inputCls } from "./ui.jsx";
import { TrashIcon } from "./icons.jsx";
import CopyButton from "./CopyButton.jsx";

const day = (iso) => new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });

export default function ConnectedApps() {
  const [state, setState] = useState(null), [name, setName] = useState(""), [made, setMade] = useState(null);
  const [app, setApp] = useState("claude-code"), [removing, setRemoving] = useState(null), [busy, setBusy] = useState(false), [error, setError] = useState("");
  const load = () => Promise.all([api.accessKeys(), api.connectedApps()]).then(([k, a]) => setState({ ...k, apps: a.apps }), (e) => { setState({ keys: [], apps: [] }); setError(e.message); });
  useEffect(() => { load(); }, []);

  async function run(work) {
    setBusy(true); setError("");
    try { await work(); await load(); } catch (e) { setError(e.message); } finally { setBusy(false); }
  }
  const make = (e) => { e.preventDefault(); run(async () => { setMade((await api.createAccessKey(name)).key); setName(""); }); };

  if (!state) return <div className="space-y-4"><Skeleton className="h-24" /><Skeleton className="h-40" /></div>;
  const setups = appSetups({ address: `${location.origin}/mcp`, program: state.program, key: made?.key }), setup = setups.find((s) => s.id === app) ?? setups[0];
  return (
    <div data-connected-apps className="space-y-7">
      <header>
        <h3 className="text-body font-medium text-fg">Work on your presentations from another AI app</h3>
        <p className="mt-1 text-sm leading-relaxed text-fg-muted">An app you give a key to can list, read, make and change your presentations and hand you the file. Its own AI does the writing, so nothing is taken from your AI key here. It cannot delete anything, and it never sees your password.</p>
      </header>

      <form onSubmit={make} className="flex flex-wrap items-end gap-3">
        <label className="min-w-0 flex-1 basis-52 text-sm text-fg-muted">Which app is the key for?
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} placeholder="Claude on my laptop" className={`${inputCls} mt-1.5`} />
        </label>
        <Button type="submit" variant="primary" loading={busy}>Make a key</Button>
      </form>
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}

      {made && (
        <section data-new-key aria-label="Your new key" className="arrive rounded-card border border-ember p-4">
          <p className="text-sm font-medium text-fg">Copy this key now. It is not shown again.</p>
          <div className="mt-2 flex items-center gap-2">
            <code className="min-w-0 flex-1 text-sm text-fg [overflow-wrap:anywhere]">{made.key}</code>
            <CopyButton text={made.key} what="the key" />
          </div>
        </section>
      )}

      <section>
        <h3 className="mb-3 text-body font-medium text-fg">Connect an app</h3>
        <Segmented label="App" size="sm" className="flex-wrap" value={setup.id} onChange={setApp} options={setups.map((s) => ({ value: s.id, label: s.label }))} />
        <p className="mt-3 text-sm text-fg-muted">{setup.how}</p>
        <div className="mt-2 flex items-start gap-2 rounded-md bg-sunken p-3">
          <pre tabIndex={0} aria-label={`${setup.label} setup`} className="min-w-0 flex-1 whitespace-pre-wrap text-ui leading-relaxed text-fg [overflow-wrap:anywhere]"><code>{setup.text}</code></pre>
          <CopyButton text={setup.text} what={`the ${setup.label} setup`} className="-my-1" />
        </div>
        {!made && <p className="mt-2 text-ui text-fg-faint">Put your own key where it says YOUR_KEY.</p>}
        <p className="mt-2 text-ui text-fg-faint">Claude and ChatGPT in a browser need no key. {/^https:/.test(location.origin) ? <>Add <strong className="text-fg">{location.origin}/mcp</strong> there as a custom connector, and say yes when you are sent here.</> : "They can only reach a Forge that is on the web, not one on this computer."}</p>
      </section>

      {state.keys.length > 0 && (
        <section>
          <h3 className="mb-1 text-body font-medium text-fg">Your keys</h3>
          <ul className="rows">
            {state.keys.map((k) => (
              <li key={k.id} data-access-key className="flex items-center gap-2 py-3">
                <div className="min-w-0 flex-1">
                  <div className="truncate text-body text-fg">{k.name}</div>
                  <div className="text-ui text-fg-muted">Ends in {k.hint}. {k.lastUsed ? `Last used ${day(k.lastUsed)}` : "Not used yet"}.</div>
                </div>
                <IconButton label={`Remove ${k.name}`} icon={TrashIcon} onClick={() => setRemoving(k)} />
              </li>
            ))}
          </ul>
        </section>
      )}
      {state.apps.length > 0 && (
        <section>
          <h3 className="mb-1 text-body font-medium text-fg">Apps you said yes to</h3>
          <ul className="rows">
            {state.apps.map((a) => (
              <li key={a.id} data-connected-app className="flex items-center gap-2 py-3">
                <div className="min-w-0 flex-1">
                  <div className="truncate text-body text-fg">{a.name}</div>
                  <div className="text-ui text-fg-muted">{a.host}, since {day(a.createdAt)}. {a.lastUsed ? `Last used ${day(a.lastUsed)}` : "Not used yet"}.</div>
                </div>
                <IconButton label={`Disconnect ${a.name}`} icon={TrashIcon} onClick={() => setRemoving({ ...a, app: true })} />
              </li>
            ))}
          </ul>
        </section>
      )}
      {removing && <ConfirmModal title={`Remove ${removing.name}?`} body="The app stops working here at once. Your presentations stay." confirmLabel="Remove" danger onCancel={() => setRemoving(null)}
        onConfirm={() => { const k = removing; setRemoving(null); run(async () => { await (k.app ? api.disconnectApp(k.id) : api.deleteAccessKey(k.id)); if (made?.id === k.id) setMade(null); }); }} />}
    </div>
  );
}

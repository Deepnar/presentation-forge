import { useState } from "react";
import { api } from "../api.js";
import ActionMenu from "./ActionMenu.jsx";
import { Badge, Button, ConfirmModal, Dialog, Field, Panel, SearchField } from "./ui.jsx";
import { MoreIcon } from "./icons.jsx";

const PAGE = 50;
const day = (at) => (at ? new Date(at).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }) : "");
const menuButton = "tap grid h-9 w-9 shrink-0 place-items-center rounded-md text-fg-muted transition-colors hover:bg-hover hover:text-fg";

const ASKS = {
  admin: (p) => ({ title: `Make ${p.name} an admin?`, body: "They will see this page and can change everything on it.", confirmLabel: "Make admin", run: () => api.adminSetRole(p.email, "admin") }),
  user: (p) => ({ title: `Remove ${p.name} as admin?`, body: "They keep their account and their work.", confirmLabel: "Remove", run: () => api.adminSetRole(p.email, "user") }),
  usage: (p) => ({ title: `Start ${p.name}'s usage from zero?`, body: "They can use the shared model again straight away.", confirmLabel: "Reset", run: () => api.adminClearUsage(p.email) }),
  delete: (p) => ({ title: `Delete ${p.name}?`, body: `The account ${p.email} and everything in it. This cannot be undone.`, confirmLabel: "Delete", danger: true, run: () => api.adminDeleteUser(p.email) }),
};

export default function AdminPeople({ people, me, shared, onChanged }) {
  const [query, setQuery] = useState(""), [shown, setShown] = useState(PAGE);
  const [ask, setAsk] = useState(null), [busy, setBusy] = useState(false), [failed, setFailed] = useState(null);
  const [cleaning, setCleaning] = useState(false);
  const words = query.trim().toLowerCase();
  const found = people.filter((p) => !words || `${p.name} ${p.email}`.toLowerCase().includes(words));

  async function confirm() {
    setBusy(true); setFailed(null);
    try { await ask.run(); await onChanged(); setAsk(null); } catch (e) { setFailed(e.message); } finally { setBusy(false); }
  }
  const open = (kind, person) => { setFailed(null); setAsk(ASKS[kind](person)); };

  return (
    <Panel>
      <div className="flex items-center gap-2 border-b border-line p-3">
        <SearchField label="Search people" placeholder="Search by name or email" value={query} onChange={(v) => { setQuery(v); setShown(PAGE); }} className="w-full max-w-sm" />
        <span className="flex-1" />
        <ActionMenu label="More about people" className={menuButton} items={[{ key: "old", label: "Delete unused accounts…", onSelect: () => setCleaning(true) }]}><MoreIcon className="h-5 w-5" /></ActionMenu>
      </div>
      <ul className="rows" data-admin-people>
        {found.slice(0, shown).map((p) => (
          <li key={p.email} className="flex items-center gap-3 px-4 py-3">
            <span aria-hidden="true" className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-sunken text-sm font-semibold uppercase text-fg-muted">{p.name?.[0] ?? "?"}</span>
            <div className="min-w-0 flex-1">
              <p className="flex items-center gap-2 text-sm font-medium text-fg"><span className="truncate">{p.name}</span>{p.admin && <Badge>Admin</Badge>}{p.email === me && <Badge>You</Badge>}</p>
              <p className="truncate text-ui text-fg-muted">{p.email}</p>
            </div>
            {shared && <span className="hidden shrink-0 text-ui tabular-nums text-fg-muted sm:block">{p.usage?.weekRequests ? `${p.usage.weekRequests} runs this week` : ""}</span>}
            <span className="hidden shrink-0 text-ui text-fg-faint md:block">Joined {day(p.createdAt)}</span>
            <ActionMenu label={`Actions for ${p.name}`} className={menuButton} items={[
              p.admin ? { key: "user", label: "Remove as admin", onSelect: () => open("user", p) } : { key: "admin", label: "Make admin", onSelect: () => open("admin", p) },
              shared && p.usage?.weekRequests > 0 && { key: "usage", label: "Reset usage", onSelect: () => open("usage", p) },
              { key: "delete", label: "Delete…", danger: true, disabled: p.email === me, onSelect: () => open("delete", p) },
            ]}><MoreIcon className="h-5 w-5" /></ActionMenu>
          </li>
        ))}
        {!found.length && <li className="px-5 py-8 text-center text-sm text-fg-muted">Nobody matches “{query}”.</li>}
      </ul>
      {found.length > shown && <div className="border-t border-line p-3 text-center"><Button onClick={() => setShown((n) => n + PAGE)}>Show more</Button></div>}
      {ask && <ConfirmModal {...ask} busy={busy} error={failed} onCancel={() => setAsk(null)} onConfirm={confirm} />}
      {cleaning && <Cleanup onClose={() => setCleaning(false)} onChanged={onChanged} />}
    </Panel>
  );
}

// Accounts nobody used. The server decides who can be in the list; an account
// with any work in it never is.
function Cleanup({ onClose, onChanged }) {
  const [days, setDays] = useState("30"), [pattern, setPattern] = useState("");
  const [found, setFound] = useState(null), [typed, setTyped] = useState(""), [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(null), [done, setDone] = useState(null);
  const which = { olderThanDays: Number(days) || 30, emailPattern: pattern.trim() };
  const change = (set) => (value) => { set(value); setFound(null); setTyped(""); setFailed(null); };
  async function run(work) { setBusy(true); setFailed(null); try { await work(); } catch (e) { setFailed(e.message); } finally { setBusy(false); } }
  const find = () => run(async () => { setFound(await api.adminCleanupPreview(which)); setTyped(""); });
  const remove = () => run(async () => {
    const out = await api.adminCleanupRun({ ...which, token: found.token, confirm: typed });
    setDone(`${out.deleted} deleted${out.failed?.length ? `, ${out.failed.length} could not be` : ""}.`); setFound(null);
    await onChanged();
  });
  const armed = found?.count > 0 && typed.trim().toLowerCase() === found.phrase;
  return (
    <Dialog title="Delete unused accounts" onClose={onClose} footer={
      found?.count ? <Button variant="danger" disabled={!armed} loading={busy} onClick={remove}>Delete {found.count}</Button>
        : <Button variant="ink" loading={busy} onClick={find}>Find them</Button>
    }>
      <p className="mb-5 text-sm text-fg-muted">Only accounts that never made anything. Admins are never included.</p>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Older than, in days" type="number" min="7" value={days} onChange={change(setDays)} />
        <Field label="Email contains (optional)" value={pattern} onChange={change(setPattern)} />
      </div>
      {found && (found.count === 0 ? <p role="status" className="mt-5 text-sm text-fg">No unused accounts match.</p> : (
        <>
          <ul className="rows mt-5 max-h-52 overflow-y-auto rounded-md border border-line">
            {found.selected.map((p) => <li key={p.email} className="flex gap-3 px-3 py-2 text-sm"><span className="min-w-0 flex-1 truncate text-fg">{p.email}</span><span className="text-fg-faint">{day(p.createdAt)}</span></li>)}
          </ul>
          <Field className="mt-4" label={`Type “${found.phrase}” to confirm. This cannot be undone.`} value={typed} onChange={setTyped} />
        </>
      ))}
      {done && <p role="status" className="mt-5 text-sm text-success">{done}</p>}
      {failed && <p role="alert" className="mt-4 text-sm text-danger">{failed}</p>}
    </Dialog>
  );
}

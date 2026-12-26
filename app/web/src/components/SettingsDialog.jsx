import { useEffect, useState } from "react";
import { api } from "../api.js";
import { getAppearance, setAppearance, subscribeAppearance } from "../lib/appearance.js";
import { Badge, Button, ConfirmModal, Dialog, Segmented, Skeleton } from "./ui.jsx";
import { BookmarkIcon, BuildingIcon, KeyIcon, LinkIcon, MoonIcon, ScreenIcon, SunIcon, UserIcon } from "./icons.jsx";
import AiConnection from "./AiConnection.jsx";
import ConnectedApps from "./ConnectedApps.jsx";
import { TokenLimit } from "./TokenLimit.jsx";
import { IdentitySection, PresetsSection } from "./SettingsSections.jsx";
import { modelsChanged, setModelMode } from "../lib/modelMode.js";

const TABS = [
  { id: "general", label: "General", icon: UserIcon },
  { id: "model", label: "AI model", icon: KeyIcon },
  { id: "institution", label: "Institution", icon: BuildingIcon },
  { id: "formats", label: "Saved formats", icon: BookmarkIcon },
  { id: "apps", label: "Connected apps", icon: LinkIcon },
];
const KINDS = { research: "Research and outlines", slides: "Writing slides", report: "Reports", script: "Speaker scripts", assistant: "The Assistant", edit: "Edits in chat" };

// On a phone the row of tabs is wider than the window.
const inView = (button) => button?.scrollIntoView({ block: "nearest", inline: "nearest" });

// Everything a person sets, in one window: who they are, what writes for them,
// what their work says about where they study, and the formats they keep.
export default function SettingsDialog({ tab, onTab, onClose, user, identity, onIdentityChanged, onLogout }) {
  if (!tab) return null;
  return (
    <Dialog title="Settings" onClose={onClose} width="54rem" tall bare>
      <div className="flex min-h-0 w-full flex-col sm:flex-row">
        <nav aria-label="Settings" className="flex shrink-0 gap-1 overflow-x-auto border-b border-line p-3 sm:w-52 sm:flex-col sm:border-b-0 sm:border-r">
          {TABS.map(({ id, label, icon: Icon }) => (
            <button key={id} ref={tab === id ? inView : undefined} type="button" aria-current={tab === id ? "true" : undefined} onClick={() => onTab(id)}
              className={`tap flex h-10 shrink-0 items-center gap-2.5 rounded-md px-3 text-sm font-medium transition-colors ${tab === id ? "bg-hover text-fg" : "text-fg-muted hover:bg-hover hover:text-fg"}`}>
              <Icon className="h-[18px] w-[18px]" />{label}
            </button>
          ))}
        </nav>
        <div key={tab} className="fade-in min-h-0 min-w-0 flex-1 overflow-y-auto overscroll-contain p-6">
          {tab === "general" && <General user={user} onLogout={() => { onClose(); onLogout(); }} />}
          {tab === "model" && <Model />}
          {tab === "institution" && <IdentitySection identity={identity} onIdentityChanged={onIdentityChanged} />}
          {tab === "formats" && <PresetsSection />}
          {tab === "apps" && <ConnectedApps />}
        </div>
      </div>
    </Dialog>
  );
}

function General({ user, onLogout }) {
  const [appearance, setAppearanceState] = useState(getAppearance), [leaving, setLeaving] = useState(false);
  useEffect(() => subscribeAppearance((m) => setAppearanceState(m)), []);
  const name = user?.name ?? "Account";
  return (
    <div className="rows [&>*]:py-5 [&>*:first-child]:pt-0">
      <div className="flex items-center gap-4">
        <span aria-hidden="true" className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-hover text-title font-semibold uppercase text-fg ring-1 ring-inset ring-line-strong">{name[0] ?? "?"}</span>
        <div className="min-w-0 flex-1">
          <div className="truncate text-body font-medium text-fg">{name}</div>
          <div className="truncate text-sm text-fg-muted">{user?.email}</div>
        </div>
        <Button variant="outline" onClick={() => setLeaving(true)}>Log out</Button>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="text-body font-medium text-fg">Appearance</span>
        <Segmented label="Appearance" value={appearance} onChange={setAppearance} options={[
          { value: "light", label: "Light", icon: <SunIcon className="h-4 w-4" /> },
          { value: "dark", label: "Dark", icon: <MoonIcon className="h-4 w-4" /> },
          { value: "system", label: "System", icon: <ScreenIcon className="h-4 w-4" /> },
        ]} />
      </div>
      {leaving && <ConfirmModal title="Log out?" body="Your work stays in your account." confirmLabel="Log out" onCancel={() => setLeaving(false)} onConfirm={onLogout} />}
    </div>
  );
}

function Meter({ label, used, cap }) {
  const open = cap == null || !Number.isFinite(cap);
  const pct = open ? 0 : Math.min(100, Math.round((used / Math.max(1, cap)) * 100));
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3 text-sm">
        <span className="text-fg">{label}</span>
        <span className="tabular-nums text-fg-muted">{open ? `${used.toLocaleString()}, no limit` : `${used.toLocaleString()} of ${cap.toLocaleString()}`}</span>
      </div>
      {!open && <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-sunken"><div className={`h-full rounded-full ${pct >= 90 ? "bg-danger" : "bg-fg"}`} style={{ width: `${pct}%` }} /></div>}
    </div>
  );
}

function Model() {
  const [auto, setAuto] = useState(null), [cloud, setCloud] = useState(null);
  const [ready, setReady] = useState(true), [budget, setBudget] = useState(null);
  const [usage, setUsage] = useState(null), [limits, setLimits] = useState(null);
  const [busy, setBusy] = useState(false), [note, setNote] = useState(null); // { good, text }
  const [adding, setAdding] = useState(false); // the key form is open; nothing changes until a key is connected

  useEffect(() => {
    api.cloud().then((r) => { setCloud(r.cloud ?? null); setReady(r.keyStorageReady !== false); setBudget(r.budget ?? null); }).catch(() => {});
    api.autoStatus().then((r) => { setAuto(r.auto ?? {}); setLimits(r.limits ?? null); }).catch(() => setAuto({}));
    api.autoUsage().then((r) => { setUsage(r.usage); setLimits(r.limits); }).catch(() => {});
  }, []);

  async function reload() {
    const [r, a] = await Promise.all([api.cloud(), api.autoStatus()]);
    setCloud(r.cloud); setBudget(r.budget ?? null); setAuto(a.auto ?? {});
    setModelMode(r.cloud?.route ?? "auto");
    modelsChanged();
  }
  async function run(work) {
    setBusy(true); setNote(null);
    try { setNote(await work() ?? null); } catch (e) { setNote({ good: false, text: e.message }); } finally { setBusy(false); }
  }
  const test = () => run(async () => { const r = await api.autoTest(); return { good: r.ok, text: r.detail }; });
  const saveBudget = (limit) => (limit >= 10_000 && limit <= 5_000_000 ? run(async () => { const r = await api.cloudBudget(limit); setBudget(r.budget); return { good: true, text: "Saved" }; }) : undefined);
  const setRoute = (route) => run(async () => { await api.cloudRoute(route); await reload(); });

  if (!auto) return <div className="space-y-4"><Skeleton className="h-24" /><Skeleton className="h-40" /></div>;

  const local = auto.kind === "local", gateway = Boolean(auto.configured) && !local;
  // With no model of the install's own, a key is the only choice there is.
  const route = adding || !auto.configured ? "cloud" : cloud?.route ?? auto.route ?? "auto";
  const choices = [
    { value: "cloud", title: "Your own key", body: "Any provider you have a key with. They bill you." },
    local ? { value: "auto", title: "This computer", body: "A model in Ollama. Free, and nothing is sent away." }
      : gateway ? { value: "auto", title: "Shared model", body: "Free, within this site's limits." }
        : { value: "soon", title: "Forge model", body: "Coming soon. No key needed.", soon: true },
  ];
  const said = note && <span role={note.good ? "status" : "alert"} className={`text-sm ${note.good ? "text-success" : "text-danger"}`}>{note.text}</span>;

  return (
    <div className="space-y-7">
      <div role="radiogroup" aria-label="AI model" className="grid gap-3 sm:grid-cols-2">
          {choices.map(({ value, title, body, soon }) => {
            const on = route === value;
            return (
              <button key={value} type="button" role="radio" aria-checked={on} disabled={busy || soon}
                onClick={() => {
                  if (on) return;
                  if (value === "cloud" && !cloud?.keySet) return setAdding(true);
                  setAdding(false);
                  if (value !== cloud?.route) setRoute(value);
                }}
                className={`rounded-card border p-4 text-left transition-colors ${on ? "border-fg ring-1 ring-fg" : "border-line-strong hover:border-fg-faint"} ${soon ? "opacity-55" : ""}`}>
                <span className="block text-body font-medium text-fg">{title}</span>
                <span className="mt-0.5 block text-sm text-fg-muted">{body}</span>
              </button>
            );
          })}
      </div>

      {route === "auto" && (
        <section className="space-y-4">
          {gateway && usage && limits && (
            <>
              <Meter label={`Requests, last ${limits.windowHours} hours`} used={usage.window.requests} cap={limits.windowRequests} />
              <Meter label="Requests, last 7 days" used={usage.week.requests} cap={limits.weeklyRequests} />
              <Meter label="Slides, last 7 days" used={usage.week.slides} cap={limits.weeklySlides} />
            </>
          )}
          <div className="flex flex-wrap items-center gap-3">
            <Badge tone={auto.keySet ? "good" : "bad"}>{auto.keySet ? "Ready" : "Unavailable"}</Badge>
            <Button variant="outline" onClick={test} loading={busy}>Test it</Button>
            {said}
          </div>
        </section>
      )}

      {route === "cloud" && (
        <>
          {!ready && <p role="alert" className="rounded-md bg-danger/10 px-4 py-3 text-sm text-danger">This site cannot store keys yet. Ask the person who runs it to turn on key storage.</p>}
          <AiConnection ready={ready} onChanged={() => reload().catch(() => {})} />
          {budget && (
            <section className="border-t border-line pt-6">
              <h3 className="text-body font-medium text-fg">Daily limit</h3>
              <p className="mb-4 mt-0.5 text-sm text-fg-muted">Forge asks before it goes past this. A researched deck of 22 slides takes about {budget.typicalDeckEstimate.toLocaleString()} tokens.</p>
              <div className="mb-5" data-budget-used>
                <Meter label="Used in the last 24 hours" used={budget.tokens} cap={budget.limit} />
                {budget.byKind?.length > 0 && (
                  <details className="mt-2 text-sm text-fg-muted">
                    <summary className="cursor-pointer hover:text-fg">What used it</summary>
                    <ul className="mt-2 grid gap-1">
                      {budget.byKind.map((k) => <li key={k.kind} className="flex justify-between gap-3"><span>{KINDS[k.kind] ?? "Other"}</span><span className="tabular-nums">{k.tokens.toLocaleString()}</span></li>)}
                    </ul>
                  </details>
                )}
              </div>
              <TokenLimit name="account-limit" value={budget.limit} onChange={saveBudget} perDeck={budget.typicalDeckEstimate} disabled={busy} />
              {said && <div className="mt-2">{said}</div>}
            </section>
          )}
        </>
      )}
    </div>
  );
}

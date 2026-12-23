import { useEffect, useState } from "react";
import { api } from "../api.js";
import { getAppearance, setAppearance, subscribeAppearance } from "../lib/appearance.js";
import { Button, Spinner, ConfirmModal } from "./ui.jsx";
import AiConnection from "./AiConnection.jsx";
import { TokenLimit } from "./TokenLimit.jsx";
import { modelsChanged, setModelMode } from "../lib/modelMode.js";

const KINDS = { research: "Research and outlines", slides: "Writing slides", report: "Reports", script: "Speaker scripts", assistant: "The Assistant", edit: "Edits in chat" };

const APPEARANCES = [
  {
    value: "light",
    title: "Light",
    icon: (
      <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
        <circle cx="12" cy="12" r="4" />
        <path d="M12 2v2m0 16v2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4M2 12h2m16 0h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
      </svg>
    ),
  },
  {
    value: "dark",
    title: "Dark",
    icon: (
      <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z" />
      </svg>
    ),
  },
  {
    value: "system",
    title: "Follow the system",
    icon: (
      <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <rect x="3" y="4" width="18" height="12" rx="2" />
        <path d="M8 20h8" />
      </svg>
    ),
  },
];

export default function ProfileModal({ open, onClose, user, onLogout }) {
  const [appearance, setAppearanceState] = useState(getAppearance);
  useEffect(() => subscribeAppearance((m) => setAppearanceState(m)), []);
  const [auto, setAuto] = useState(null);
  const [cloud, setCloud] = useState(null);
  const [keyStorageReady, setKeyStorageReady] = useState(true);
  const [byokBudget, setByokBudgetState] = useState(null);
  const [usage, setUsage] = useState(null);
  const [limits, setLimits] = useState(null);
  const [busy, setBusy] = useState(false);
  const [state, setState] = useState({ status: "idle", message: "" });
  const [confirmLogout, setConfirmLogout] = useState(false);
  const [adding, setAdding] = useState(false); // the key form is open; nothing changes until a key is connected

  useEffect(() => {
    if (!open) return;
    setAdding(false);
    api.cloud().then((r) => {
      setCloud(r.cloud ?? null);
      setKeyStorageReady(r.keyStorageReady !== false);
      setByokBudgetState(r.budget ?? null);
    }).catch(() => {});
    api.autoStatus().then((r) => { setAuto(r.auto ?? null); setLimits(r.limits ?? null); }).catch(() => {});
    api.autoUsage().then((r) => { setUsage(r.usage); setLimits(r.limits); }).catch(() => {});
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e) => { if (e.key === "Escape") onClose?.(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  async function reload() {
    const [r, a] = await Promise.all([api.cloud(), api.autoStatus()]);
    setCloud(r.cloud); setByokBudgetState(r.budget ?? null); setAuto(a.auto ?? null);
    setModelMode(r.cloud?.route ?? "auto");
    modelsChanged();
  }
  async function testAuto() {
    setBusy(true); setState({ status: "busy", message: "Testing the connection…" });
    try { const r = await api.autoTest(); setState(r.ok ? { status: "saved", message: r.detail } : { status: "error", message: r.detail }); } catch (e) { setState({ status: "error", message: e.message }); } finally { setBusy(false); }
  }
  async function saveBudget(limit) {
    if (!(limit >= 10_000 && limit <= 5_000_000)) return;
    setBusy(true); setState({ status: "busy", message: "" });
    try {
      const r = await api.cloudBudget(limit);
      setByokBudgetState(r.budget);
      setState({ status: "saved", message: "Daily limit saved" });
    } catch (e) { setState({ status: "error", message: e.message }); } finally { setBusy(false); }
  }
  async function setRoute(route) {
    setBusy(true); try { await api.cloudRoute(route); await reload(); setState({ status: "idle", message: "" }); } catch (e) { setState({ status: "error", message: e.message }); } finally { setBusy(false); }
  }

  if (!open) return null;
  const name = user?.name ?? "Account";
  // With no model of the install's own, a key is the only choice there is.
  const route = adding || (auto && !auto.configured) ? "cloud" : cloud?.route ?? auto?.route ?? "auto";
  const local = auto?.kind === "local", gateway = Boolean(auto?.configured) && !local;
  const showAuto = route === "auto" && (local || gateway);
  const showCloud = route === "cloud";

  const meter = (label, used, cap) => {
    const open = cap == null || !Number.isFinite(cap);
    const pct = open ? 0 : Math.min(100, Math.round((used / Math.max(1, cap)) * 100));
    return (
      <div key={label}>
        <div className="flex items-baseline justify-between gap-3 text-[14px]">
          <span className="text-fg">{label}</span>
          <span className="tabular-nums text-fg-muted">{open ? `${used.toLocaleString()}, no limit` : `${used.toLocaleString()} of ${cap.toLocaleString()}`}</span>
        </div>
        {!open && <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-sunken"><div className={`h-full rounded-full ${pct >= 90 ? "bg-danger" : "bg-ember"}`} style={{ width: `${pct}%` }} /></div>}
      </div>
    );
  };
  const note = state.status === "saved"
    ? <span role="status" className="text-[14px] text-success">{state.message}</span>
    : state.status === "error"
      ? <span role="alert" className="text-[14px] text-danger">{state.message}</span>
      : null;
  const card = "rounded-2xl border border-line bg-panel p-5";
  const heading = "text-[16px] font-medium text-fg";
  const help = "mt-1 text-[14px] leading-relaxed text-fg-muted";

  return (
    <div className="fade-in fixed inset-0 z-50 grid place-items-center bg-[var(--color-overlay)] p-4 backdrop-blur-md" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose?.(); }}>
      <div role="dialog" aria-modal="true" aria-labelledby="profile-title" className="fade-in flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-[1.5rem] border border-line bg-base shadow-[var(--shadow-float)]">
        <header className="flex shrink-0 items-center gap-3 px-6 pb-2 pt-6">
          <h2 id="profile-title" className="min-w-0 flex-1 text-[24px] font-medium tracking-tight text-fg">Your account</h2>
          <button onClick={onClose} className="grid h-9 w-9 place-items-center rounded-full text-fg-muted transition hover:bg-hover hover:text-fg" aria-label="Close">
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M18 6 6 18M6 6l12 12" /></svg>
          </button>
        </header>
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-6 pb-6 pt-4">
          <section className={`${card} flex items-center gap-4`}>
            <span aria-hidden className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-ember text-[18px] font-medium uppercase text-on-ember">{name[0] ?? "?"}</span>
            <div className="min-w-0 flex-1">
              <div className="truncate text-[16px] font-medium text-fg">{name}</div>
              <div className="truncate text-[14px] text-fg-muted">{user?.email}</div>
            </div>
            <Button variant="outline" onClick={() => setConfirmLogout(true)}>Log out</Button>
          </section>

          {/* Appearance lives in Settings too, with its swatches. This is the
              two-second version, next to the account it belongs to. */}
          <section className={card}>
            <div className={heading}>Appearance</div>
            <p className={help}>Changes the app, not your decks: each deck keeps its own theme.</p>
            <div role="radiogroup" aria-label="Appearance" className="mt-4 grid grid-cols-3 gap-1 rounded-pill bg-sunken p-1">
              {APPEARANCES.map((o) => {
                const on = appearance === o.value;
                return (
                  <button
                    key={o.value}
                    role="radio"
                    aria-checked={on}
                    onClick={() => setAppearance(o.value)}
                    className={`flex items-center justify-center gap-2 rounded-pill py-2 text-[14px] font-medium transition ${on ? "bg-panel text-fg shadow-[var(--shadow-card)]" : "text-fg-muted hover:text-fg"}`}
                  >
                    <span aria-hidden className="[&>svg]:h-4 [&>svg]:w-4">{o.icon}</span>
                    {o.title}
                  </button>
                );
              })}
            </div>
          </section>

          <section className={card}>
            <div className={heading}>AI model</div>
            <p className={help}>Which model writes your decks and answers the Assistant.</p>
            <div role="radiogroup" aria-label="AI model" className="mt-4 grid gap-2 sm:grid-cols-2">
              {auto && [
                ["cloud", "Your own key", "Any AI provider you have a key with. They bill you, not Forge."],
                local ? ["auto", "This computer", "A model in Ollama on this machine. Free, and nothing is sent away."]
                  : gateway ? ["auto", "Auto", "Free, provided by this install, within its limits."]
                    : ["soon", "Forge model", "Coming soon. Nothing to set up and no key needed."],
              ].map(([value, title, body]) => {
                const on = route === value;
                const blocked = value === "soon";
                return (
                  <button
                    key={value}
                    role="radio"
                    aria-checked={on}
                    disabled={busy || blocked}
                    onClick={() => {
                      if (on) return;
                      if (value === "cloud" && !cloud?.keySet) return setAdding(true);
                      setAdding(false);
                      if (value !== cloud?.route) setRoute(value);
                    }}
                    className={`rounded-xl border p-4 text-left transition ${on ? "border-ember bg-panel ring-2 ring-[var(--color-ember-glow)]" : "border-line hover:border-line-strong"} ${blocked ? "opacity-50" : ""}`}
                  >
                    <div className="flex items-center gap-2 text-[15px] font-medium text-fg">
                      <span aria-hidden className={`grid h-4 w-4 place-items-center rounded-full border-2 ${on ? "border-ember" : "border-line-strong"}`}>{on && <span className="h-1.5 w-1.5 rounded-full bg-ember" />}</span>
                      {title}
                    </div>
                    <div className="mt-1 text-[14px] leading-snug text-fg-muted">{body}</div>
                  </button>
                );
              })}
            </div>
          </section>

          {showAuto && (
            <section className={card}>
              <div className="flex items-center justify-between gap-3">
                <div className={heading}>{local ? "On this computer" : "Auto this week"}</div>
                <span className={`text-[14px] ${auto?.keySet ? "text-success" : "text-danger"}`}>{auto?.keySet ? "Ready" : "Unavailable"}</span>
              </div>
              {gateway && usage && limits && (
                <div className="mt-4 space-y-3">
                  {meter(`Requests, last ${limits.windowHours} hours`, usage.window.requests, limits.windowRequests)}
                  {meter("Requests, last 7 days", usage.week.requests, limits.weeklyRequests)}
                  {meter("Slides, last 7 days", usage.week.slides, limits.weeklySlides)}
                </div>
              )}
              <div className="mt-4 flex flex-wrap items-center gap-3">
                <Button variant="outline" onClick={testAuto} disabled={busy}>Test the connection</Button>
                {busy && <Spinner />}
                {note}
              </div>
            </section>
          )}

          {showCloud && (
            <section className={card}>
              <div className={heading}>Your AI connection</div>
              <p className={`${help} mb-4`}>Connect once. It writes decks, reports and scripts and answers the Assistant.</p>
              {!keyStorageReady && (
                <p role="alert" className="mb-4 rounded-xl border border-danger/30 bg-danger/10 px-4 py-3 text-[14px] leading-relaxed text-danger">
                  This install cannot store keys yet. Ask the person who runs it to turn on key storage.
                </p>
              )}
              <AiConnection ready={keyStorageReady} onChanged={() => reload().catch(() => {})} />
              {byokBudget && (
                <div className="mt-5 rounded-xl bg-sunken p-4">
                  <div className="text-[15px] font-medium text-fg">Daily limit</div>
                  <p className="mb-3 mt-0.5 text-[14px] leading-relaxed text-fg-muted">Forge asks before it goes past this in 24 hours. It protects you from a surprise on your provider's bill.</p>
                  <div className="mb-4" data-budget-used>
                    {meter("Used in the last 24 hours", byokBudget.tokens, byokBudget.limit)}
                    {byokBudget.byKind?.length > 0 && (
                      <ul className="mt-2 grid gap-1 text-[14px]">
                        {byokBudget.byKind.map((k) => <li key={k.kind} className="flex justify-between gap-3 text-fg-muted"><span>{KINDS[k.kind] ?? "Other"}</span><span className="tabular-nums">{k.tokens.toLocaleString()}</span></li>)}
                      </ul>
                    )}
                  </div>
                  <TokenLimit name="account-limit" value={byokBudget.limit} onChange={saveBudget} perDeck={byokBudget.typicalDeckEstimate} disabled={busy} />
                  {note && <div className="mt-2">{note}</div>}
                  <p className="mt-3 text-[14px] leading-relaxed text-fg-muted">
                    A typical researched deck of about 22 slides takes around {byokBudget.typicalDeckEstimate.toLocaleString()} tokens; your provider and topic change the real total. Keep a spending limit with your provider too: their records decide what you pay.
                  </p>
                </div>
              )}
            </section>
          )}
        </div>
        {confirmLogout && (
          <ConfirmModal title="Log out?" body="Your work stays in your account." confirmLabel="Log out" onCancel={() => setConfirmLogout(false)} onConfirm={() => { setConfirmLogout(false); onClose?.(); onLogout?.(); }} />
        )}
      </div>
    </div>
  );
}

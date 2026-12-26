// Which model writes: every one the person's key can use, the ones on this
// computer, and the shared one where a site has it. Searched, not scrolled.
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { api } from "../../api.js";
import { CheckIcon, ChevronDown, SearchIcon, SparkleIcon } from "../icons.jsx";
import { Skeleton } from "../ui.jsx";
import { modelsChanged, setModelMode } from "../../lib/modelMode.js";

const SHARED = "";
// The model decks are made with and looked at before a release.
const JUDGED = /nemotron-3[.-]5-lightning/i;
/** A model's name without the address in front of it. */
export const shortModel = (id) => String(id ?? "").replace(/^.*\//, "").replace(/:(free|latest)$/, "").replace(/-GGUF(:.*)?$/i, "");

export default function ModelPicker({ models, value, disabled = false, onPick, onConnect }) {
  const { cloud, auto, installed, usual, mode, hosted, ready } = models;
  const id = useId(), panel = useRef(null), button = useRef(null), input = useRef(null);
  const [open, setOpen] = useState(false), [connection, setConnection] = useState(undefined), [query, setQuery] = useState(""), [at, setAt] = useState(0), [error, setError] = useState("");
  const shared = auto && auto.kind !== "local";
  const none = ready && !cloud && !shared && !installed.length;
  const now = value || (mode === "cloud" ? cloud?.models[0] : shared ? SHARED : usual) || SHARED;

  useEffect(() => {
    if (!open) return;
    let live = true;
    setError("");
    api.connection().then((r) => { if (live) setConnection(r.connection ?? null); }).catch((err) => { if (live) { setConnection(null); setError(err.message); } });
    return () => { live = false; };
  }, [open]);
  useEffect(() => {
    const node = panel.current;
    const toggled = (e) => { const is = e.newState === "open"; setOpen(is); if (is) { setQuery(""); setAt(0); input.current?.focus(); } };
    node?.addEventListener("toggle", toggled);
    return () => node?.removeEventListener("toggle", toggled);
  }, [none, ready]);

  const found = useMemo(() => {
    const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const fits = (m) => words.every((w) => `${m.name} ${m.id} ${m.free ? "free" : ""}`.toLowerCase().includes(w));
    const keyed = connection?.models?.length ? connection.models : (cloud?.models ?? []).map((m) => ({ id: m, name: shortModel(m) }));
    return [
      cloud && { key: "key", title: connection?.label ?? cloud.label, own: Boolean(connection), items: keyed.map((m) => ({ ...m, route: "cloud" })) },
      !hosted && installed.length > 0 && { key: "here", title: "On this computer", items: installed.map((m) => ({ id: m, name: shortModel(m), route: "auto", local: true })) },
      shared && { key: "shared", title: "Shared", items: [{ id: SHARED, name: "The site's own model", route: "auto" }] },
    ].filter(Boolean).map((g) => ({ ...g, items: g.items.filter(fits) })).filter((g) => g.items.length);
  }, [connection, cloud, installed, shared, hosted, query]);
  const groups = [...found];
  // A service that does not list its models still takes one by name.
  if (query.trim() && !groups.length && connection) groups.push({ key: "typed", title: connection.label, own: true, items: [{ id: query.trim(), name: `Use “${query.trim()}”`, route: "cloud" }] });
  const flat = groups.flatMap((g) => g.items.map((m) => ({ ...m, own: g.own })));
  useEffect(() => { panel.current?.querySelector('[data-at="true"]')?.scrollIntoView({ block: "nearest" }); }, [at, query]);

  async function pick(m) {
    panel.current.hidePopover();
    try {
      // The key's own model is the account's choice: the editor writes with it too.
      if (m.route === "cloud" && m.own) await api.connectionModel(m.id);
      if (m.route !== mode) { await api.cloudRoute(m.route); setModelMode(m.route); }
      onPick(m.own || m.id === SHARED ? "" : m.id);
      modelsChanged();
    } catch (err) { setError(err.message); panel.current.showPopover({ source: button.current }); }
  }
  function keys(e) {
    const to = { ArrowDown: at + 1, ArrowUp: at - 1 }[e.key];
    if (to !== undefined) { e.preventDefault(); if (flat.length) setAt((to + flat.length) % flat.length); }
    if (e.key === "Enter") { e.preventDefault(); if (flat[at]) pick(flat[at]); }
  }

  if (!ready) return <Skeleton className="h-8 w-28 rounded-full" />;
  if (none) return <button type="button" data-model-picker data-needs-key onClick={onConnect} className="press model-pill model-pill-ask"><SparkleIcon className="h-4 w-4" />Connect your AI key</button>;
  let index = -1;
  return (
    <>
      <button ref={button} type="button" data-model-picker popoverTarget={id} aria-haspopup="dialog" aria-expanded={open} disabled={disabled} title="Which model writes" className="press model-pill">
        <span className="truncate">{now ? shortModel(now) : "Shared model"}</span><ChevronDown className="h-3.5 w-3.5 flex-none" />
      </button>
      <div ref={panel} id={id} popover="auto" role="dialog" aria-label="Which model writes" className="model-panel">
        <div className="flex items-center gap-2 px-3.5 pb-2 pt-3">
          <SearchIcon className="h-4 w-4 flex-none text-fg-faint" />
          <input ref={input} value={query} onChange={(e) => { setQuery(e.target.value); setAt(0); }} onKeyDown={keys} role="combobox" aria-expanded="true" aria-controls={`${id}-list`} aria-activedescendant={flat[at] ? `${id}-${at}` : undefined}
            aria-label="Search models" placeholder="Search models" autoComplete="off" spellCheck={false} className="min-w-0 flex-1 bg-transparent text-sm text-fg outline-none! placeholder:text-fg-faint" />
        </div>
        <div id={`${id}-list`} role="listbox" aria-label="Models" className="model-list">
          {open && connection === undefined && cloud && <div className="space-y-2 p-2">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-9" />)}</div>}
          {(connection !== undefined || !cloud) && groups.map((g) => (
            <div key={g.key} role="group" aria-label={g.title}>
              <p className="menu-heading">{g.title}</p>
              {g.items.map((m) => {
                const i = ++index, chosen = m.id === now && (m.route === mode || !cloud);
                return (
                  <button key={m.id} id={`${id}-${i}`} type="button" role="option" aria-selected={chosen} tabIndex={-1} data-model={m.id} data-at={i === at} onPointerMove={() => i !== at && setAt(i)} onClick={() => pick(flat[i])} className="model-row">
                    <span className="min-w-0 flex-1 truncate" title={m.id}>{m.name.replace(/\s*\(free\)$/i, "")}</span>
                    {(JUDGED.test(m.id) || m.tested) && <span className="model-tag">{JUDGED.test(m.id) ? "Tested" : "Suggested"}</span>}
                    {m.free && <span className="model-tag model-tag-free">Free</span>}
                    {chosen && <CheckIcon className="h-4 w-4 flex-none text-ember" />}
                  </button>
                );
              })}
            </div>
          ))}
          {!flat.length && connection !== undefined && <p className="px-3 py-6 text-center text-sm text-fg-muted">No model matches.</p>}
        </div>
        <p data-model-note className="border-t border-line px-4 py-2.5 text-ui leading-relaxed text-fg-muted">Forge is tested on Nemotron 3.5 Lightning, a free 30B model. A stronger one should do better; a much smaller one may write thinner slides.</p>
        {error && <p role="alert" className="px-4 pb-2 text-ui text-danger">{error}</p>}
        <button type="button" onClick={() => { panel.current.hidePopover(); onConnect(); }} className="model-foot">{cloud ? "Change the key" : "Connect your AI key"}</button>
      </div>
    </>
  );
}

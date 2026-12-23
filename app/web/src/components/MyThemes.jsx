// The person's own themes: made from colours and fonts, or from a PowerPoint,
// and chosen anywhere a theme is.
import { useEffect, useRef, useState } from "react";
import { api } from "../api.js";
import { sceneToSvg } from "../../../../packages/editor/scene-svg.js";
import { forgetTheme } from "../lib/briefing.js";
import ThemeMiniCard from "./ThemeMiniCard.jsx";
import { Button, ConfirmModal, Field, Panel, Spinner, inputCls } from "./ui.jsx";

const COLOURS = [
  ["background", "Background"], ["text", "Text"], ["accent", "Main colour"], ["accent2", "Second colour"],
];
const START = { background: "#FFFFFF", text: "#1F2A44", accent: "#C2410C", accent2: "#0F766E" };

function ThemeForm({ theme, built, onSaved, onCancel }) {
  const [name, setName] = useState(theme?.label ?? "");
  const [base, setBase] = useState(theme?.base ?? "warm-humanist");
  const [ownColours, setOwnColours] = useState(!theme || Boolean(theme.colours));
  const [colours, setColours] = useState(() => {
    const had = theme?.colours ?? {};
    return { ...had, ...Object.fromEntries(COLOURS.map(([key]) => [key, had[key] ?? (key === "accent2" ? had.accent : null) ?? START[key]])) };
  });
  const [fonts, setFonts] = useState({ heading: theme?.ownFonts?.heading ?? "", body: theme?.ownFonts?.body ?? "" });
  const [families, setFamilies] = useState([]);
  const [seen, setSeen] = useState({ scenes: null, notes: [], error: null });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const form = useRef(null);

  useEffect(() => { api.fonts().then((r) => setFamilies(r.families)).catch(() => {}); }, []);
  useEffect(() => { form.current?.scrollIntoView({ block: "nearest" }); form.current?.querySelector("input")?.focus(); }, []);

  const body = { base, colours: ownColours ? colours : null, fonts: { heading: fonts.heading || null, body: fonts.body || null } };
  const asked = JSON.stringify(body);
  const empty = !ownColours && !fonts.heading && !fonts.body;
  useEffect(() => {
    if (empty) { setSeen({ scenes: null, notes: [], error: null }); return undefined; }
    const ctrl = new AbortController();
    const wait = setTimeout(() => {
      api.previewMyTheme(JSON.parse(asked), ctrl.signal)
        .then((r) => setSeen({ scenes: r.scenes, notes: r.notes, error: null }))
        .catch((err) => { if (!ctrl.signal.aborted) setSeen((s) => ({ ...s, notes: [], error: err.message })); });
    }, 250);
    return () => { clearTimeout(wait); ctrl.abort(); };
  }, [asked, empty]);

  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    setBusy(true); setError(null);
    try { onSaved(await api.saveMyTheme({ id: theme?.id, name, ...body })); }
    catch (err) { setError(err.message); setBusy(false); }
  }

  const select = "w-full appearance-none";
  return (
    <Panel className="mb-6 p-5">
      <form ref={form} data-my-theme-form onSubmit={submit} className="grid gap-6 lg:grid-cols-2">
        <div className="flex flex-col gap-4">
          <Field label="Name" value={name} onChange={setName} placeholder="College theme" />
          <label className="block">
            <div className="mb-1.5 text-[12px] font-medium text-fg-faint">Layout and style from</div>
            <select value={base} onChange={(e) => setBase(e.target.value)} className={`${inputCls} ${select}`}>
              {built.map((t) => <option key={t.name} value={t.name}>{t.label}</option>)}
            </select>
          </label>
          <fieldset className="flex flex-col gap-2">
            <label className="flex items-center gap-2 text-[13px] text-fg-muted">
              <input type="checkbox" checked={ownColours} onChange={(e) => setOwnColours(e.target.checked)} /> Use my own colours
            </label>
            {ownColours && (
              <div className="grid grid-cols-2 gap-2">
                {COLOURS.map(([key, label]) => (
                  <label key={key} className="flex items-center gap-2 text-[12.5px] text-fg-muted">
                    <input type="color" name={key} value={colours[key]} onChange={(e) => setColours((c) => ({ ...c, [key]: e.target.value.toUpperCase() }))}
                      className="h-8 w-10 flex-none cursor-pointer rounded border border-line bg-transparent p-0.5" />
                    {label}
                  </label>
                ))}
              </div>
            )}
          </fieldset>
          <div className="grid grid-cols-2 gap-3">
            {[["heading", "Heading font"], ["body", "Text font"]].map(([key, label]) => (
              <label key={key} className="block">
                <div className="mb-1.5 text-[12px] font-medium text-fg-faint">{label}</div>
                <select value={fonts[key]} onChange={(e) => setFonts((f) => ({ ...f, [key]: e.target.value }))} className={`${inputCls} ${select}`}>
                  <option value="">The theme's own</option>
                  {[...new Set([...(fonts[key] ? [fonts[key]] : []), ...families])].map((f) => <option key={f} value={f}>{f}</option>)}
                </select>
              </label>
            ))}
          </div>
        </div>
        <div className="flex flex-col gap-3">
          <div data-my-theme-preview className={`grid gap-3 ${seen.error ? "opacity-40" : ""}`}>
            {seen.scenes?.map((scene) => (
              <div key={scene.id} className="overflow-hidden rounded-lg border border-line [&>svg]:block [&>svg]:h-auto [&>svg]:w-full" dangerouslySetInnerHTML={{ __html: sceneToSvg(scene) }} />
            ))}
          </div>
          {seen.error && <p role="alert" className="text-[12.5px] text-danger">{seen.error}</p>}
          {seen.notes.map((n) => <p key={n} role="status" className="text-[12.5px] text-fg-muted">{n}</p>)}
        </div>
        <div className="flex items-center justify-end gap-2 lg:col-span-2">
          {error && <p role="alert" className="mr-auto text-[12.5px] text-danger">{error}</p>}
          <Button type="button" variant="outline" onClick={onCancel} disabled={busy}>Cancel</Button>
          <Button type="submit" variant="primary" disabled={busy || empty || !name.trim() || Boolean(seen.error)}>{busy ? "Saving…" : "Save theme"}</Button>
        </div>
      </form>
    </Panel>
  );
}

export default function MyThemes({ own, built, defaultTheme, onChanged, onDefault }) {
  const [editing, setEditing] = useState(null); // null, "new" or a theme
  const [removing, setRemoving] = useState(null);
  const [state, setState] = useState({ busy: false, error: null, said: null });
  const file = useRef(null);

  async function fromFile(f) {
    setState({ busy: true, error: null, said: null });
    try {
      const theme = await api.myThemeFromPptx(f);
      onChanged([theme, ...own]);
      setState({ busy: false, error: null, said: `Saved “${theme.label}”.${theme.notes.length ? ` ${theme.notes.join("; ")}.` : ""}` });
    } catch (err) { setState({ busy: false, error: err.message, said: null }); }
  }
  async function remove() {
    const theme = removing.theme;
    setRemoving({ theme, busy: true });
    try {
      await api.deleteMyTheme(theme.id);
      forgetTheme(theme.name);
      onChanged(own.filter((t) => t.id !== theme.id));
      setRemoving(null);
    } catch (err) { setRemoving({ theme, error: err.message }); }
  }

  return (
    <section data-my-themes aria-labelledby="my-themes" className="mb-10">
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <h2 id="my-themes" className="mr-auto text-[18px] font-semibold">Your themes</h2>
        <input ref={file} type="file" accept=".pptx" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) fromFile(f); }} />
        <Button variant="outline" disabled={state.busy} onClick={() => file.current?.click()}>{state.busy ? <><Spinner /> Reading…</> : "From a PowerPoint"}</Button>
        <Button variant="outline" onClick={() => setEditing("new")}>New theme</Button>
      </div>
      {state.error && <p role="alert" className="mb-3 text-[13px] text-danger">{state.error}</p>}
      {state.said && <p role="status" className="mb-3 text-[13px] text-fg-muted">{state.said}</p>}
      {editing && (
        <ThemeForm key={editing.id ?? "new"} theme={editing === "new" ? null : editing} built={built} onCancel={() => setEditing(null)}
          onSaved={(theme) => { onChanged(editing === "new" ? [theme, ...own] : own.map((t) => (t.id === theme.id ? theme : t))); setEditing(null); setState({ busy: false, error: null, said: `Saved “${theme.label}”.` }); }} />
      )}
      {own.length === 0 && !editing && (
        <p className="text-[14px] text-fg-muted">Use your college's or company's PowerPoint, or pick your own colours and fonts. Your themes appear wherever you choose a theme.</p>
      )}
      <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
        {own.map((t) => (
          <div key={t.id} data-my-theme={t.id}>
            <ThemeMiniCard theme={t} selected={t.name === defaultTheme} defaultTheme={t.name === defaultTheme} onClick={() => onDefault(t.name)} />
            <div className="mt-1 flex justify-end gap-1">
              <Button size="sm" aria-label={`Edit ${t.label}`} onClick={() => setEditing(t)}>Edit</Button>
              <Button size="sm" aria-label={`Delete ${t.label}`} onClick={() => setRemoving({ theme: t })}>Delete</Button>
            </div>
          </div>
        ))}
      </div>
      {removing && (
        <ConfirmModal title={`Delete “${removing.theme.label}”?`} body="Decks already made in it keep their look." confirmLabel="Delete" danger
          busy={removing.busy} error={removing.error} onCancel={() => setRemoving(null)} onConfirm={remove} />
      )}
    </section>
  );
}

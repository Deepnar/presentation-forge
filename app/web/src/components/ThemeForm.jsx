// A theme of the person's own: a layout and style to start from, with their
// colours and fonts, seen as it is made.
import { useEffect, useRef, useState } from "react";
import { api } from "../api.js";
import { sceneToSvg } from "../../../../packages/editor/scene-svg.js";
import { Button, Field, Segmented, Select } from "./ui.jsx";
import ColourButton from "./ColourPanel.jsx";

const COLOURS = [
  ["background", "Background"], ["text", "Text"], ["accent", "Main colour"], ["accent2", "Second colour"],
];
// A new one begins in the colours of the theme it is made from.
const paletteOf = (theme) => {
  const p = theme?.palette ?? {}, from = { background: p.bg, text: p.ink, accent: p.accent, accent2: p.accent_alt };
  return Object.fromEntries(COLOURS.map(([key]) => [key, /^#?[0-9a-f]{6}$/i.test(from[key] ?? "") ? `#${from[key].replace("#", "").toUpperCase()}` : START[key]]));
};
const START = { background: "#FFFFFF", text: "#1F2A44", accent: "#C2410C", accent2: "#0F766E" };

export default function ThemeForm({ theme, start = "warm-humanist", built, onSaved, onCancel }) {
  const [name, setName] = useState(theme?.label ?? "");
  const [base, setBase] = useState(theme?.base ?? start);
  const [ownColours, setOwnColours] = useState(!theme || Boolean(theme.colours));
  const [colours, setColours] = useState(() => {
    const had = theme?.colours ?? {};
    if (!theme) return paletteOf(built.find((t) => t.name === start));
    return { ...had, ...Object.fromEntries(COLOURS.map(([key]) => [key, had[key] ?? (key === "accent2" ? had.accent : null) ?? START[key]])) };
  });
  const picked = useRef(Boolean(theme));
  const startFrom = (next) => { setBase(next); if (!picked.current) setColours(paletteOf(built.find((t) => t.name === next))); };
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

  return (
    <section className="arrive">
      <form ref={form} data-my-theme-form onSubmit={submit} className="grid gap-8 lg:grid-cols-2">
        <div className="flex flex-col gap-5">
          <Field label="Name" value={name} onChange={setName} placeholder="College theme" />
          <Labelled label="Layout and style from"><Select label="Layout and style from" value={base} onChange={startFrom} options={built.map((t) => ({ value: t.name, label: t.label }))} /></Labelled>
          <fieldset className="space-y-3">
            <Segmented label="Colours" value={ownColours} onChange={setOwnColours} options={[{ value: true, label: "My colours" }, { value: false, label: "The theme's own" }]} />
            {ownColours && (
              <div className="grid grid-cols-2 gap-3">
                {COLOURS.map(([key, label]) => (
                  <div key={key} data-theme-colour={key} className="flex items-center gap-2.5 text-sm text-fg">
                    <ColourButton label={label} value={colours[key].slice(1)} onCommit={(hex) => { picked.current = true; setColours((c) => ({ ...c, [key]: `#${hex.toUpperCase()}` })); }} />{label}
                  </div>
                ))}
              </div>
            )}
          </fieldset>
          <div className="grid grid-cols-2 gap-3">
            {[["heading", "Heading font"], ["body", "Text font"]].map(([key, label]) => (
              <Labelled key={key} label={label}><Select label={label} value={fonts[key]} onChange={(v) => setFonts((f) => ({ ...f, [key]: v }))}
                options={[{ value: "", label: "The theme's own" }, ...[...new Set([...(fonts[key] ? [fonts[key]] : []), ...families])].map((f) => ({ value: f, label: f }))]} /></Labelled>
            ))}
          </div>
        </div>
        <div className="flex flex-col gap-3">
          <div data-my-theme-preview className={`grid gap-3 ${seen.error ? "opacity-40" : ""}`}>
            {seen.scenes?.map((scene) => (
              <div key={scene.id} className="thumb" dangerouslySetInnerHTML={{ __html: sceneToSvg(scene) }} />
            ))}
          </div>
          {seen.error && <p role="alert" className="text-ui text-danger">{seen.error}</p>}
          {seen.notes.map((n) => <p key={n} role="status" className="text-ui text-fg-muted">{n}</p>)}
        </div>
        <div className="flex items-center justify-end gap-2 lg:col-span-2">
          {error && <p role="alert" className="mr-auto text-ui text-danger">{error}</p>}
          <Button type="button" variant="outline" onClick={onCancel} disabled={busy}>Cancel</Button>
          <Button type="submit" variant="primary" loading={busy} disabled={empty || !name.trim() || Boolean(seen.error)}>Save theme</Button>
        </div>
      </form>
    </section>
  );
}
const Labelled = ({ label, children }) => <div><span className="mb-1.5 block text-ui font-medium text-fg-muted">{label}</span>{children}</div>;

// Pick a project's theme and light or dark, then apply: the server restyles
// every slide and keeps the person's edits. Lives in the slide panel while
// nothing is selected.
import { useEffect, useRef, useState } from "react";
import { api } from "../api.js";
import ThemeOptions from "./ThemeOptions.jsx";

export default function ThemePicker({ current, busy, error, onApply, look = null, onTakeLook = null, onRemoveLook = null, onKeepLook = null }) {
  const lookInput = useRef(null);
  const [themes, setThemes] = useState(null);
  // One of the person's saved themes is chosen by its own reference; the
  // project's theme record holds the built-in one underneath.
  const chosen = look?.id ?? current?.name ?? "";
  const [name, setName] = useState(chosen);
  const [mode, setMode] = useState(current?.variant === "dark" ? "dark" : "light");
  const [keeping, setKeeping] = useState(null);
  const [reload, setReload] = useState(0);
  useEffect(() => {
    let live = true;
    api.allThemes().then((r) => { if (live) setThemes(r.themes); }).catch(() => { if (live) setThemes([]); });
    return () => { live = false; };
  }, [reload]);
  useEffect(() => { setName(chosen); setMode(current?.variant === "dark" ? "dark" : "light"); }, [chosen, current?.variant]);
  useEffect(() => { setKeeping(null); }, [look?.source]);
  const edited = look?.id && name === look.id && themes?.some((t) => t.name === look.id && t.updatedAt !== look.updatedAt);
  const changed = name && (name !== chosen || edited || mode !== (current?.variant === "dark" ? "dark" : "light"));
  async function keep() {
    setKeeping({ busy: true });
    try { const theme = await onKeepLook(look.source.replace(/\.[a-z0-9]+$/i, "").slice(0, 60)); setKeeping({ said: `Saved as “${theme.label}”. Choose it for any deck.` }); setReload((n) => n + 1); }
    catch (err) { setKeeping({ error: err.message }); }
  }
  const swatch = themes?.find((t) => t.name === name)?.palette;
  const seg = (on) => `flex-1 rounded px-2 py-1 text-[12.5px] ${on ? "bg-raised text-fg" : "text-fg-muted hover:text-fg"}`;
  return (
    <div data-theme-picker className="flex flex-col gap-1.5 border-t border-line pt-2">
      <label className="text-[12px] text-fg-faint" htmlFor="project-theme">Theme</label>
      <div className="flex items-center gap-2">
        {swatch && (
          <span aria-hidden="true" className="flex h-5 w-8 flex-none overflow-hidden rounded border border-line">
            {["bg", "ink", "accent"].map((k) => <span key={k} style={{ flex: 1, background: `#${String(swatch[k]?.hex ?? swatch[k] ?? "ccc").replace(/^#/, "")}` }} />)}
          </span>
        )}
        <select id="project-theme" value={name} disabled={!themes || busy} onChange={(e) => setName(e.target.value)}
          className="min-w-0 flex-1 rounded border border-line bg-panel px-1.5 py-1 text-[12.5px] text-fg">
          {!themes && <option value={name}>{look?.id ? look.source : current?.name ?? "Loading…"}</option>}
          {themes && <ThemeOptions themes={themes} value={name} removedLabel={look?.source} />}
        </select>
      </div>
      <div role="group" aria-label="Appearance" className="flex gap-1 rounded border border-line p-0.5">
        <button type="button" aria-pressed={mode === "light"} disabled={busy} onClick={() => setMode("light")} className={seg(mode === "light")}>Light</button>
        <button type="button" aria-pressed={mode === "dark"} disabled={busy} onClick={() => setMode("dark")} className={seg(mode === "dark")}>Dark</button>
      </div>
      <button type="button" data-theme-apply disabled={!changed || busy} onClick={() => onApply(name, mode)}
        className="rounded border border-line px-2 py-1 text-[12.5px] text-fg hover:bg-raised disabled:opacity-40">
        {busy ? "Restyling…" : edited ? "Take your theme's changes" : "Apply theme"}
      </button>
      {onTakeLook && !look?.id && (
        <div data-look className="flex flex-col gap-1">
          <input ref={lookInput} type="file" accept=".pptx" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) onTakeLook(f); }} />
          {look ? (
            <>
              <div className="flex items-center justify-between gap-2">
                <span className="flex min-w-0 items-center gap-1.5 text-[12px] text-fg-muted">
                  <span aria-hidden="true" className="flex h-4 w-8 flex-none overflow-hidden rounded border border-line">
                    {["lt1", "dk1", "accent1", "accent2"].map((k) => <span key={k} style={{ flex: 1, background: `#${look.scheme?.[k] ?? "cccccc"}` }} />)}
                  </span>
                  <span className="truncate" title={look.source}>Look of {look.source}</span>
                </span>
                <button type="button" data-remove-look disabled={busy} onClick={onRemoveLook}
                  className="flex-none text-[12px] text-fg-faint hover:text-fg disabled:opacity-40">Remove</button>
              </div>
              {onKeepLook && !keeping?.said && (
                <button type="button" data-keep-look disabled={busy || keeping?.busy} onClick={keep} title="Keep these colours and fonts for your other decks"
                  className="self-start text-[12px] text-fg-muted hover:text-fg disabled:opacity-40">Save as my theme</button>
              )}
              {keeping?.said && <div role="status" className="text-[11.5px] text-fg-muted">{keeping.said}</div>}
              {keeping?.error && <div role="alert" className="text-[12px] text-danger">{keeping.error}</div>}
              {look.notes?.length > 0 && <div className="text-[11.5px] text-fg-faint">Kept from the theme: {look.notes.join("; ")}.</div>}
            </>
          ) : (
            <button type="button" data-take-look disabled={busy} onClick={() => lookInput.current?.click()}
              title="Use the colours and fonts of a PowerPoint file"
              className="self-start text-[12px] text-fg-muted hover:text-fg disabled:opacity-40">Use a PowerPoint's look…</button>
          )}
        </div>
      )}
      {error && <div role="alert" className="text-[12px] text-danger">{error}</div>}
    </div>
  );
}

// A project's look, light and dark versions side by side: press a theme and every slide is restyled, the person's
// own edits kept.
import { useEffect, useRef, useState } from "react";
import { api } from "../api.js";
import ThemeMiniCard, { moveBetweenRadios } from "./ThemeMiniCard.jsx";
import { Button, IconButton, SearchField, Skeleton } from "./ui.jsx";
import { CloseIcon, UploadIcon } from "./icons.jsx";
import { Ground, toneOf } from "./ThemeShow.jsx";

export default function ThemePicker({ current, busy, error, onApply, look = null, onTakeLook = null, onRemoveLook = null, onKeepLook = null }) {
  const lookInput = useRef(null);
  const [themes, setThemes] = useState(null);
  const [query, setQuery] = useState("");
  // One of the person's saved themes is chosen by its own reference; the
  // project's theme record holds the built-in one underneath.
  const [asked, setAsked] = useState(null);
  const [keeping, setKeeping] = useState(null);
  const [reload, setReload] = useState(0);
  // A deck darkened before themes came in pairs keeps its own dark colours and
  // stands with the dark version. One of the person's own is darkened as it was.
  const mode = current?.variant === "dark" ? "dark" : "light";
  const base = themes?.find((t) => t.name === current?.name), other = !look?.id && base?.pair ? base.pair : null;
  const turned = mode === "dark" && other && toneOf(base) === "light";
  const chosen = look?.id ?? (turned ? other : current?.name) ?? "";
  const ground = !other || turned ? mode : toneOf(base);
  useEffect(() => {
    let live = true;
    api.allThemes().then((r) => { if (live) setThemes(r.themes); }).catch(() => { if (live) setThemes([]); });
    return () => { live = false; };
  }, [reload]);
  useEffect(() => { if (!busy) setAsked(null); }, [busy, chosen, mode]);
  useEffect(() => { setKeeping(null); }, [look?.source]);
  const edited = look?.id && themes?.some((t) => t.name === look.id && t.updatedAt !== look.updatedAt);
  function apply(name, how = name.startsWith("my:") ? mode : "light") { if (busy || (name === chosen && how === mode)) return; setAsked(name); onApply(name, how); }
  const turn = (to) => { if (to === ground) return; if (!other) apply(chosen, to); else apply(turned ? current.name : other); };
  async function keep() {
    setKeeping({ busy: true });
    try { const theme = await onKeepLook(look.source.replace(/\.[a-z0-9]+$/i, "").slice(0, 60)); setKeeping({ said: `Saved as “${theme.label}”` }); setReload((n) => n + 1); }
    catch (err) { setKeeping({ error: err.message }); }
  }
  const q = query.trim().toLowerCase();
  // The one in use when the panel opened stands first, and stays there.
  const first = useRef(chosen);
  const shown = [...(themes ?? [])].sort((a, b) => (b.name === first.current) - (a.name === first.current)).filter((t) => !q || `${t.label} ${t.summary ?? ""}`.toLowerCase().includes(q));
  return (
    <div data-theme-picker data-busy={busy || undefined} className="space-y-4">
      <Ground className="flex w-full" value={ground} disabled={busy} onChange={turn} />
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      {edited && <Button variant="outline" data-theme-apply loading={busy} className="w-full" onClick={() => { setAsked(look.id); onApply(look.id, mode); }}>Take your theme's changes</Button>}
      {onTakeLook && !look?.id && (
        <div data-look>
          <input ref={lookInput} type="file" accept=".pptx" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) onTakeLook(f); }} />
          {look ? (
            <div className="arrive rounded-md bg-sunken p-3">
              <div className="flex items-center gap-2.5">
                <span aria-hidden="true" className="flex h-6 w-10 flex-none overflow-hidden rounded-sm">
                  {["lt1", "dk1", "accent1", "accent2"].map((k) => <span key={k} className="flex-1" style={{ background: `#${look.scheme?.[k] ?? "cccccc"}` }} />)}
                </span>
                <span className="min-w-0 flex-1 truncate text-sm text-fg" title={look.source}>{look.source}</span>
                <IconButton size="sm" label="Remove this look" icon={CloseIcon} data-remove-look disabled={busy} onClick={onRemoveLook} />
              </div>
              {look.notes?.length > 0 && <p className="mt-1.5 text-ui text-fg-muted">Kept from the theme: {look.notes.join("; ")}.</p>}
              {onKeepLook && !keeping?.said && <Button size="sm" variant="outline" data-keep-look className="mt-2.5" loading={keeping?.busy} disabled={busy} onClick={keep}>Save as my theme</Button>}
              {keeping?.said && <p role="status" className="mt-2 text-ui text-fg-muted">{keeping.said}</p>}
              {keeping?.error && <p role="alert" className="mt-2 text-ui text-danger">{keeping.error}</p>}
            </div>
          ) : <Button variant="outline" data-take-look className="w-full" disabled={busy} onClick={() => lookInput.current?.click()}><UploadIcon className="h-4 w-4" />Use a PowerPoint's look</Button>}
        </div>
      )}
      <SearchField value={query} onChange={setQuery} label="Search themes" placeholder="Search themes" onKeyDown={(e) => e.stopPropagation()} />
      <div role="radiogroup" aria-label="Theme" onKeyDown={moveBetweenRadios} className="settle space-y-4">
        {!themes && [0, 1, 2, 3].map((i) => <Skeleton key={i} className="aspect-[32/9] w-full" />)}
        {shown.map((t) => <ThemeMiniCard key={t.name} theme={t} selected={(asked ?? chosen) === t.name} busy={busy && asked === t.name} disabled={busy} note={t.mine ? "Yours" : null} onClick={() => apply(t.name)} />)}
        {themes && shown.length === 0 && <p className="py-4 text-center text-sm text-fg-muted">No theme matches.</p>}
      </div>
    </div>
  );
}

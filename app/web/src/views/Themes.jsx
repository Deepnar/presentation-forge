// The person's themes: every look there is, to open and see whole, to keep as
// the usual one, to start from, or to make into their own.
import { useEffect, useMemo, useRef, useState } from "react";
import { api } from "../api.js";
import ThemeForm from "../components/ThemeForm.jsx";
import { Preview, Swatches, TONES, ThemeSheet, toneOf, useGallery } from "../components/ThemeShow.jsx";
import { Button, ConfirmModal, Dialog, Empty, Page, SearchField, Segmented, Skeleton, Toast } from "../components/ui.jsx";
import { PlusIcon, StarIcon, UploadIcon } from "../components/icons.jsx";
import { forgetTheme, setUsualTheme, usualTheme } from "../lib/usualTheme.js";

const GRID = "grid grid-cols-[repeat(auto-fill,minmax(min(20rem,100%),1fr))] gap-5";

export default function Themes({ onStart }) {
  const [themes, setThemes] = useState(null), [ownKnown, setOwnKnown] = useState(false), [failed, setFailed] = useState(false);
  const [query, setQuery] = useState(""), [tone, setTone] = useState("all"), [usual, setUsual] = useState(usualTheme);
  const [open, setOpen] = useState(null), [making, setMaking] = useState(null), [removing, setRemoving] = useState(null);
  const [reading, setReading] = useState(false), [error, setError] = useState(null), [said, setSaid] = useState(null); // { text, undo }
  const gallery = useGallery(), file = useRef(null);

  const load = () => { setFailed(false); api.allThemes().then((r) => { setThemes(r.themes); setOwnKnown(r.ownKnown); }).catch(() => setFailed(true)); };
  useEffect(load, []);
  useEffect(() => {
    if (!said) return undefined;
    const t = setTimeout(() => setSaid(null), 5000);
    return () => clearTimeout(t);
  }, [said]);

  const built = useMemo(() => themes?.filter((t) => !t.mine) ?? [], [themes]), own = useMemo(() => themes?.filter((t) => t.mine) ?? [], [themes]);
  const q = query.trim().toLowerCase();
  const fits = (t) => (tone === "all" || toneOf(t) === tone) && (!q || `${t.label} ${t.name} ${t.summary ?? ""}`.toLowerCase().includes(q));
  const mine = own.filter(fits), rest = built.filter(fits), current = open && themes?.find((t) => t.name === open);
  function keep(name) { setUsualTheme(name); setUsual(name); }
  function choose(theme) {
    const before = usual, next = theme.name === usual ? "" : theme.name;
    keep(next);
    setSaid({ text: next ? `New presentations start in ${theme.label}` : "New presentations get a look that suits them", undo: () => keep(before) });
  }
  const changeOwn = (next) => { setThemes([...next, ...built]); if (usual.startsWith("my:") && !next.some((t) => t.name === usual)) keep(""); };
  async function fromFile(f) {
    setReading(true); setError(null);
    try {
      const theme = await api.myThemeFromPptx(f);
      changeOwn([theme, ...own]); setOpen(theme.name);
      setSaid({ text: `Saved “${theme.label}”.${theme.notes.length ? ` ${theme.notes.join("; ")}.` : ""}` });
    } catch (err) { setError(err.message); }
    setReading(false);
  }
  async function remove() {
    const { theme } = removing;
    setRemoving({ theme, busy: true });
    try { await api.deleteMyTheme(theme.id); forgetTheme(theme.name); changeOwn(own.filter((t) => t.id !== theme.id)); setRemoving(null); }
    catch (err) { setRemoving({ theme, error: err.message }); }
  }
  const tiles = (list) => <ul className={`settle ${GRID}`}>{list.map((t) => <Tile key={t.name} theme={t} scenes={gallery?.get(t.name)} usual={t.name === usual} onOpen={() => setOpen(t.name)} onUsual={() => choose(t)} />)}</ul>;

  return (
    <Page title="Themes" className="max-w-[88rem]" actions={ownKnown && <>
      <input ref={file} type="file" accept=".pptx" hidden data-theme-file onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) fromFile(f); }} />
      <Button variant="outline" loading={reading} onClick={() => file.current?.click()}>{!reading && <UploadIcon className="h-4 w-4" />}From a PowerPoint</Button>
      <Button variant="ink" data-new-theme onClick={() => setMaking({})}><PlusIcon className="h-4 w-4" />New theme</Button>
    </>}>
      <div className="mb-6 flex flex-wrap items-center gap-3">
        <SearchField value={query} onChange={setQuery} label="Search themes" placeholder="Editorial, bold, calm" className="w-full sm:w-80" />
        <Segmented label="Ground" value={tone} onChange={setTone} options={TONES.map(([value, label]) => ({ value, label }))} />
        {themes && <span role="status" className="text-sm text-fg-faint">{mine.length + rest.length} themes</span>}
      </div>
      {error && <p role="alert" className="mb-4 text-ui text-danger">{error}</p>}
      {failed && <Empty title="The themes could not be loaded" action={<Button variant="outline" onClick={load}>Try again</Button>} />}
      {!themes && !failed && <div role="status" aria-label="Loading themes" className={GRID}>{[0, 1, 2, 3, 4, 5].map((i) => <Skeleton key={i} className="aspect-[4/3] w-full rounded-card" />)}</div>}
      {themes && !mine.length && !rest.length && <Empty title={q ? `Nothing matches “${query.trim()}”` : "No theme like that"} action={<Button variant="outline" onClick={() => { setQuery(""); setTone("all"); }}>Show every theme</Button>} />}
      {mine.length > 0 && <section aria-labelledby="own-themes" data-my-themes className="mb-10"><h2 id="own-themes" className="mb-4 text-title font-semibold">Yours</h2>{tiles(mine)}</section>}
      {rest.length > 0 && <section aria-labelledby="built-themes"><h2 id="built-themes" className={mine.length ? "mb-4 text-title font-semibold" : "sr-only"}>Every theme</h2>{tiles(rest)}</section>}

      {current && <ThemeDialog theme={current} scenes={gallery?.get(current.name)} usual={current.name === usual} onClose={() => setOpen(null)} onPair={setOpen} onUsual={() => choose(current)}
        onStart={() => onStart(current.name)} onMake={ownKnown ? () => { setOpen(null); setMaking(current.mine ? { theme: current } : { start: current.name }); } : null}
        onDelete={current.mine ? () => { setOpen(null); setRemoving({ theme: current }); } : null} />}
      {making && <Dialog title={making.theme ? `Edit ${making.theme.label}` : "New theme"} width="64rem" onClose={() => setMaking(null)}>
        <ThemeForm theme={making.theme ?? null} start={making.start} built={built} onCancel={() => setMaking(null)}
          onSaved={(theme) => { changeOwn(making.theme ? own.map((t) => (t.id === theme.id ? theme : t)) : [theme, ...own]); setMaking(null); setSaid({ text: `Saved “${theme.label}”.` }); }} />
      </Dialog>}
      {removing && <ConfirmModal title={`Delete “${removing.theme.label}”?`} body="Decks already made in it keep their look." confirmLabel="Delete" danger busy={removing.busy} error={removing.error} onCancel={() => setRemoving(null)} onConfirm={remove} />}
      {said && <Toast onClose={() => setSaid(null)} action={said.undo && <Button size="sm" onClick={() => { said.undo(); setSaid(null); }}>Undo</Button>}>{said.text}</Toast>}
    </Page>
  );
}

function Tile({ theme, scenes, usual, onOpen, onUsual }) {
  return (
    <li data-theme-tile={theme.name} data-my-theme={theme.mine ? theme.id : undefined} className={`theme-tile ${usual ? "theme-tile-usual" : ""}`}>
      <button type="button" data-theme-open aria-label={`See ${theme.label}`} onClick={onOpen}>
        <span className="theme-look block"><Preview theme={theme} scenes={scenes} /><Preview theme={theme} scenes={scenes} index={scenes ? 2 : 1} /></span>
        <span className="flex items-center justify-between gap-3"><span className="min-w-0 truncate font-medium text-fg">{theme.label}</span><Swatches theme={theme} /></span>
        {theme.summary && <span className="mt-1 line-clamp-2 text-ui leading-relaxed text-fg-muted">{theme.summary}</span>}
      </button>
      <button type="button" data-theme-usual aria-pressed={usual} aria-label={`Use ${theme.label} for new presentations`} title={usual ? "Your usual look" : "Make it your usual look"} onClick={onUsual} className={`theme-star press ${usual ? "" : "reveal"}`}><StarIcon aria-hidden="true" className="h-4 w-4" /></button>
    </li>
  );
}

function ThemeDialog({ theme, scenes, usual, onClose, onPair, onUsual, onStart, onMake, onDelete }) {
  // A theme of the person's own is drawn when it is opened.
  const [drawn, setDrawn] = useState(null);
  useEffect(() => {
    if (!theme.mine) return undefined;
    const stop = new AbortController();
    api.previewMyTheme({ base: theme.base, colours: theme.colours ?? null, fonts: { heading: theme.ownFonts?.heading ?? null, body: theme.ownFonts?.body ?? null } }, stop.signal).then((r) => setDrawn(r.scenes)).catch(() => {});
    return () => stop.abort();
  }, [theme]);
  return (
    <Dialog title={theme.label} width="60rem" tall data-theme-dialog={theme.name} onClose={onClose} footer={<>
      {onDelete && <Button variant="danger" onClick={onDelete}>Delete…</Button>}
      {onMake && <Button className="mr-auto" onClick={onMake}>{theme.mine ? "Edit" : "Make it my own"}</Button>}
      <Button variant="outline" aria-pressed={usual} onClick={onUsual}><StarIcon className={`h-4 w-4 ${usual ? "fill-current text-ember" : ""}`} />{usual ? "Your usual look" : "Make it my usual look"}</Button>
      <Button variant="primary" data-theme-start onClick={onStart}>Start a presentation</Button>
    </>}>
      {theme.summary && <p className="mb-5 max-w-2xl text-body leading-relaxed text-fg-muted">{theme.summary}</p>}
      <ThemeSheet theme={theme} scenes={scenes ?? drawn} onPair={onPair} />
    </Dialog>
  );
}

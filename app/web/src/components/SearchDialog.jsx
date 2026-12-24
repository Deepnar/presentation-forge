import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { api } from "../api.js";
import { apiList } from "../lib/v2project.js";
import { catalogEntries, filterCatalog } from "../lib/projectCatalog.js";
import { relative } from "../lib/time.js";
import { ChatsIcon, CloseIcon, PaletteIcon, PencilNewIcon, SearchIcon, SlidesIcon } from "./icons.jsx";
import { IconButton, Spinner } from "./ui.jsx";

// One place to find anything of one's own: a chat, a project by its name or by
// what its slides say, a theme. The arrows move, Enter opens.
export default function SearchDialog({ chats, onClose, onChat, onProject, onGenerated, onThemes, onNew }) {
  const node = useRef(null), id = useId();
  const [query, setQuery] = useState(""), [at, setAt] = useState(0);
  const [saved, setSaved] = useState(null), [made, setMade] = useState([]), [themes, setThemes] = useState([]), [hits, setHits] = useState([]);
  useLayoutEffect(() => { const d = node.current; d.showModal(); return () => { if (d.open) d.close(); }; }, []);
  useEffect(() => {
    let live = true;
    apiList().then((r) => live && setSaved(r)).catch(() => live && setSaved([]));
    api.decks().then((r) => live && setMade(r.decks)).catch(() => {});
    api.allThemes().then((r) => live && setThemes(r.themes)).catch(() => {});
    return () => { live = false; };
  }, []);
  const words = query.trim().toLowerCase();
  useEffect(() => {
    setHits([]);
    if (words.length < 3) return undefined;
    const stop = new AbortController();
    const timer = setTimeout(() => api.searchDecks(words, { signal: stop.signal }).then((r) => setHits(r.hits)).catch(() => {}), 220);
    return () => { clearTimeout(timer); stop.abort(); };
  }, [words]);

  const groups = useMemo(() => {
    const has = (...texts) => texts.some((t) => String(t ?? "").toLowerCase().includes(words));
    const talk = chats.filter((c) => (c.topic || c.produced) && (!words || has(c.title, c.topic))).sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
    const works = filterCatalog(catalogEntries(saved ?? [], made), { query, hits });
    return [
      { name: null, rows: words ? [] : [{ key: "new", icon: PencilNewIcon, label: "New chat", run: onNew }] },
      { name: "Chats", rows: talk.slice(0, words ? 8 : 5).map((c) => ({ key: `c-${c.id}`, icon: ChatsIcon, label: c.title, note: relative(c.updatedAt), run: () => onChat(c.id) })) },
      { name: "Projects", rows: works.slice(0, words ? 12 : 5).map((p) => ({ key: p.key, icon: SlidesIcon, label: p.title, note: p.updated ? relative(p.updated) : "", run: () => (p.kind === "saved" ? onProject(p.id) : onGenerated(p.value)) })) },
      { name: "Themes", rows: words ? themes.filter((t) => has(t.label, t.name)).slice(0, 5).map((t) => ({ key: `t-${t.name}`, icon: PaletteIcon, label: t.label ?? t.name, run: () => onThemes(t.name) })) : [] },
    ].filter((g) => g.rows.length);
  }, [chats, saved, made, themes, hits, words]);
  const rows = groups.flatMap((g) => g.rows), chosen = rows[Math.min(at, rows.length - 1)];
  useEffect(() => { setAt(0); }, [words]);
  useEffect(() => { node.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: "nearest" }); }, [at, words]);
  const run = (r) => { if (!r) return; onClose(); r.run(); };
  const onKey = (e) => {
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (step && rows.length) { e.preventDefault(); setAt((n) => (Math.min(n, rows.length - 1) + step + rows.length) % rows.length); }
    if (e.key === "Enter" && !e.nativeEvent.isComposing) { e.preventDefault(); run(chosen); }
  };
  return (
    <dialog ref={node} aria-label="Search" data-search-dialog className="dialog search-dialog" onCancel={(e) => { e.preventDefault(); onClose(); }} onPointerDown={(e) => { if (e.target === node.current) onClose(); }}>
      <div className="flex max-h-[inherit] flex-col">
        <div className="flex flex-none items-center gap-3 border-b border-line py-2 pl-5 pr-2.5">
          <SearchIcon aria-hidden="true" className="h-5 w-5 flex-none text-fg-muted" />
          <input autoFocus data-search-input role="combobox" aria-expanded="true" aria-controls={`${id}-list`} aria-activedescendant={chosen ? `${id}-${chosen.key}` : undefined} aria-label="Search chats, projects and themes" placeholder="Search chats, projects and themes"
            value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={onKey} className="h-11 min-w-0 flex-1 bg-transparent text-[1rem] text-fg outline-none! placeholder:text-fg-faint" />
          <IconButton label="Close search" icon={CloseIcon} onClick={onClose} />
        </div>
        <div id={`${id}-list`} role="listbox" aria-label="Results" className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-2">
          {groups.map((g) => (
            <div key={g.name ?? "first"} role="group" aria-label={g.name ?? "Start"}>
              {g.name && <p aria-hidden="true" className="px-3 pb-1 pt-3 text-ui text-fg-faint">{g.name}</p>}
              {g.rows.map((r) => (
                <div key={r.key} id={`${id}-${r.key}`} role="option" aria-selected={chosen === r} data-search-row={r.key} onPointerMove={() => { const i = rows.indexOf(r); if (i !== at) setAt(i); }} onClick={() => run(r)} className="search-row">
                  <r.icon aria-hidden="true" className="h-[18px] w-[18px] flex-none text-fg-muted" /><span className="min-w-0 flex-1 truncate">{r.label}</span>{r.note && <span className="flex-none text-ui text-fg-faint">{r.note}</span>}
                </div>
              ))}
            </div>
          ))}
          {!rows.length && <p role="status" className="px-3 py-10 text-center text-sm text-fg-muted">{saved === null ? <Spinner /> : `Nothing with “${query.trim()}” in it.`}</p>}
        </div>
      </div>
    </dialog>
  );
}

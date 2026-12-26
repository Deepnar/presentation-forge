// Every kind of slide there is, drawn in the look the presentation has, in
// groups and by search: for the next slide in the editor and for the first
// one of a new presentation.
import { useEffect, useMemo, useState } from "react";
import { Dialog, SearchField, Skeleton, Spinner } from "./ui.jsx";
import { apiSlideTypes } from "../lib/v2project.js";

/** The kinds a project (or a theme) has, as pictures. */
export async function drawnTypes(where) {
  const [{ groups, types }, { ensureDeckFonts, sceneToSvg }] = await Promise.all([apiSlideTypes(where), import("../lib/drawing.js")]);
  await ensureDeckFonts(types.map((t) => t.scene)).catch(() => {});
  return { groups, types: types.map(({ scene, ...t }) => ({ ...t, words: `${t.type} ${t.name} ${t.about}`, svg: sceneToSvg(scene, { wrapText: true }) })) };
}

/** Where nothing is saved there is no theme to compile in: the plain layouts, coloured like the slide beside them. */
export async function drawnTemplates(sibling) {
  const [{ LAYOUT_CATEGORIES, listLayoutTemplates, buildLayoutScene }, { sceneToSvg }] = await Promise.all([import("../../../../packages/editor/layout-templates.js"), import("../lib/drawing.js")]);
  let n = 0;
  return { groups: LAYOUT_CATEGORIES, types: listLayoutTemplates().map((t) => ({
    type: t.id, group: t.category, name: t.name, about: t.useCase, words: [t.name, t.description, t.useCase, ...(t.legacyAliases ?? [])].join(" "),
    svg: sceneToSvg(buildLayoutScene(t.id, sibling, { newId: () => `h-preview-${++n}` }), { wrapText: true }) })) };
}

export default function SlideTypes({ title, load, busy = false, onPick, onClose, ...props }) {
  const [all, setAll] = useState(null), [error, setError] = useState(null), [query, setQuery] = useState(""), [group, setGroup] = useState("all"), [picked, setPicked] = useState(null);
  useEffect(() => {
    let live = true;
    load().then((out) => live && setAll(out), (err) => live && setError(err.message));
    return () => { live = false; };
    // Drawn once, for the look there is when it opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const shown = useMemo(() => (all?.groups ?? []).map((g) => ({ ...g, types: all.types.filter((t) => t.group === g.id && (group === "all" || group === g.id) && words.every((w) => `${t.words} ${g.name}`.toLowerCase().includes(w))) })).filter((g) => g.types.length), [all, group, query]);
  return (
    <Dialog title={title} onClose={onClose} width="62rem" tall {...props}>
      <SearchField data-gallery-search autoFocus value={query} onChange={setQuery} placeholder="Search: chart, steps, compare" label="Search kinds of slide" className="mb-3" />
      <div className="type-groups">
        {[{ id: "all", name: "All" }, ...(all?.groups ?? [])].map((g) => (
          <button key={g.id} type="button" data-gallery-cat={g.id} aria-pressed={group === g.id} onClick={() => setGroup(g.id)}
            className={`press tap h-8 flex-none rounded-full px-3.5 text-ui font-medium transition-colors ${group === g.id ? "bg-accent text-on-accent" : "bg-sunken text-fg-muted hover:bg-hover hover:text-fg"}`}>{g.name}</button>
        ))}
      </div>
      {error ? <p role="alert" className="py-10 text-center text-sm text-danger">{error}</p>
        : !all ? <div role="status" aria-label="Drawing the slides" className="type-grid">{Array.from({ length: 9 }, (_, i) => <Skeleton key={i} className="aspect-video rounded-card" />)}</div>
        : shown.map((g) => (
          <section key={g.id} aria-label={g.name} className="mb-7">
            {group === "all" && <h3 className="mb-3 text-sm font-semibold text-fg">{g.name}</h3>}
            <div className="type-grid" data-gallery-grid>
              {g.types.map((t) => (
                <button key={t.type} type="button" data-gallery-card={t.type} disabled={busy} aria-busy={busy && picked === t.type} title={t.about} onClick={() => { setPicked(t.type); onPick(t.type); }} className="type-card lift group">
                  <span data-gallery-preview={t.type} dangerouslySetInnerHTML={{ __html: t.svg }} className="thumb block bg-white" />
                  <span className="mt-2 flex items-center gap-2 text-sm font-medium text-fg">{t.name}{busy && picked === t.type && <Spinner />}</span>
                </button>
              ))}
            </div>
          </section>
        ))}
      {all && !shown.length && <p className="py-10 text-center text-sm text-fg-muted">Nothing matches “{query}”.</p>}
    </Dialog>
  );
}

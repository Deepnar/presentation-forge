// Everything that can be put on a slide, in one searchable place. Press a
// thing to add it, or drag it to where it should stand.
import { useEffect, useMemo, useState } from "react";
import { SHAPE_FORMS } from "../../../../packages/core/shapes.ts";
import { buildInsertElement } from "../../../../packages/editor/layout-templates.js";
import { FRAME_GRIDS } from "../../../../packages/editor/scene-text.js";
import { sceneToSvg } from "../../../../packages/editor/scene-svg.js";
import { api } from "../api.js";
import { apiListAssets } from "../lib/v2project.js";
import { ICON_LIST, LineIcon } from "./IconPicker.jsx";
import { ChevronIcon, SearchIcon, UploadIcon } from "./icons.jsx";
import { Button, Empty, inputCls } from "./ui.jsx";

export const DRAG_TYPE = "application/x-forge-element";
const RECENT = "forge.recentElements";

const CHARTS = [["bar", "Columns", "bar vertical"], ["hbar", "Bars", "horizontal"], ["stacked", "Stacked", "columns parts"], ["line", "Line", "trend"], ["area", "Area", "trend filled"], ["pie", "Pie", "share"], ["doughnut", "Ring", "doughnut share"], ["scatter", "Scatter", "points xy"]];
const FRAMES = { one: "One picture", two: "Two pictures", three: "Three pictures", four: "Four pictures", six: "Six pictures" };
const TABLES = [["small", "Small table", 3, 3], ["wide", "Wide table", 5, 4], ["long", "Long table", 3, 6]];

const Outline = ({ form }) => {
  const known = SHAPE_FORMS[form], tall = known.aspect ? 26 : 22, wide = known.aspect ? Math.min(34, 26 * known.aspect) : 34;
  const x = (40 - wide) / 2, y = (32 - tall) / 2;
  return (
    <svg viewBox="0 0 40 32" aria-hidden="true" className="h-8 w-10">
      {known.stroke ? <g stroke="currentColor" strokeWidth="2" fill="currentColor"><path d={`M${known.heads === 2 ? 8 : 3} 16H${known.heads ? 32 : 37}`} />{known.heads > 0 && <path stroke="none" d="M38 16l-8-4v8z" />}{known.heads === 2 && <path stroke="none" d="M2 16l8-4v8z" />}</g>
        : known.path ? <path transform={`translate(${x} ${y})`} d={known.path(wide, tall)} fill="currentColor" />
          : form === "ellipse" ? <ellipse cx="20" cy="16" rx={wide / 2} ry={tall / 2} fill="currentColor" /> : <rect x={x} y={y} width={wide} height={tall} rx={form === "roundRect" ? 5 : 0} fill="currentColor" />}
    </svg>
  );
};
const Grid = ({ name }) => {
  const [cols, rows] = FRAME_GRIDS[name], w = (34 - 2 * (cols - 1)) / cols, h = (24 - 2 * (rows - 1)) / rows;
  return <svg viewBox="0 0 40 32" aria-hidden="true" className="h-8 w-10">{Array.from({ length: cols * rows }, (_, i) => <rect key={i} x={3 + (i % cols) * (w + 2)} y={4 + Math.floor(i / cols) * (h + 2)} width={w} height={h} rx="1.5" fill="none" stroke="currentColor" strokeWidth="1.5" />)}</svg>;
};

// A thing drawn as it will look on this very slide.
function Sample({ slide, make }) {
  const svg = useMemo(() => {
    try {
      const { z, ...el } = make(slide);
      return sceneToSvg({ width: 13.333, height: 7.5, background: slide.background, elements: [el] }).replace(/viewBox="[^"]*"/, `viewBox="${(el.x - 0.2) * 96} ${(el.y - 0.2) * 96} ${(el.w + 0.4) * 96} ${(el.h + 0.4) * 96}"`);
    } catch { return ""; }
  }, [slide?.id, slide?.background?.fill]);
  return <span aria-hidden="true" className="element-sample" style={{ background: `#${slide?.background?.fill ?? "FFFFFF"}` }} dangerouslySetInnerHTML={{ __html: svg }} />;
}
const tableRows = (cols, rows) => Array.from({ length: rows }, (_, r) => Array.from({ length: cols }, (_, c) => (r === 0 ? `Column ${c + 1}` : "")));

function catalogue() {
  const shapes = Object.entries(SHAPE_FORMS), shape = ([form, k]) => ({ id: `shape:${form}`, name: k.label, words: `${k.words} shape`, look: <Outline form={form} />, add: { kind: "shape", form } });
  return [
    { id: "shapes", name: "Shapes", cols: 5, items: shapes.filter(([, k]) => !k.stroke).map(shape) },
    { id: "lines", name: "Lines and arrows", cols: 5, items: shapes.filter(([, k]) => k.stroke).map(shape) },
    { id: "icons", name: "Icons", cols: 6, items: ICON_LIST.map(({ name, label, words, group }) => ({ id: `icon:${name}`, name: label, words: `${words} icon`, group, look: <LineIcon name={name} />, add: { kind: "icon", name } })), first: "circle-check star lightbulb target rocket users chart-column clock zap leaf cog graduation-cap".split(" ").map((name) => ({ id: `icon:${name}` })) },
    { id: "frames", name: "Picture frames", cols: 5, items: Object.entries(FRAMES).map(([name, label]) => ({ id: `frame:${name}`, name: label, words: "frame grid photo image", look: <Grid name={name} />, add: { kind: "frames", name } })) },
    { id: "charts", name: "Charts", cols: 2, wide: true, items: CHARTS.map(([chartKind, name, words]) => ({ id: `chart:${chartKind}`, name, words: `${words} chart graph`, sample: (s) => buildInsertElement("chart", s, { newId: () => "sample", chartKind }), add: { kind: "chart", chartKind } })) },
    { id: "tables", name: "Tables", cols: 2, wide: true, items: TABLES.map(([id, name, cols, rows]) => ({ id: `table:${id}`, name, words: "table rows columns grid", sample: (s) => buildInsertElement("table", s, { newId: () => "sample", rows: tableRows(cols, rows) }), add: { kind: "table", rows: tableRows(cols, rows) } })) },
  ];
}
const GROUPS = catalogue(), ALL = new Map(GROUPS.flatMap((g) => g.items.map((it) => [it.id, it])));
for (const g of GROUPS) if (g.first) g.first = g.first.map((it) => ALL.get(it.id));
const readRecent = () => { try { return JSON.parse(localStorage.getItem(RECENT) ?? "[]").filter((id) => ALL.has(id)).slice(0, 10); } catch { return []; } };

function Thing({ item, slide, onAdd }) {
  return (
    <button type="button" data-element={item.id} title={item.name} aria-label={item.name} draggable onClick={() => onAdd(item.add, item.id)}
      onDragStart={(e) => { e.dataTransfer.effectAllowed = "copy"; e.dataTransfer.setData(DRAG_TYPE, JSON.stringify({ ...item.add, id: item.id })); }} className={`element ${item.sample ? "element-wide" : ""}`}>
      {item.sample ? <><Sample slide={slide} make={item.sample} /><span className="mt-1.5 block text-ui text-fg-muted">{item.name}</span></> : item.look}
    </button>
  );
}

export default function EditorElements({ slide, projectId, deck = null, backgrounds, version, busy, onAdd, onUpload }) {
  const [query, setQuery] = useState(""), [only, setOnly] = useState(null), [recent, setRecent] = useState(readRecent), [pictures, setPictures] = useState([]), [given, setGiven] = useState([]);
  useEffect(() => {
    if (!projectId) return undefined;
    let live = true;
    apiListAssets(projectId).then((list) => { if (live) setPictures(list); }).catch(() => {});
    return () => { live = false; };
  }, [projectId, version]);
  // What came with the files this was made from and is on no slide yet.
  useEffect(() => {
    let live = true;
    if (deck) api.figures(deck).then((list) => { if (live) setGiven(list); }).catch(() => {});
    return () => { live = false; };
  }, [deck]);
  const mine = [...pictures.filter((p) => !backgrounds.has(p.src)), ...given.filter((g) => !pictures.some((p) => p.src === g.src))];
  const add = (thing, id) => {
    if (id && ALL.has(id)) {
      const next = [id, ...recent.filter((x) => x !== id)].slice(0, 10);
      setRecent(next);
      try { localStorage.setItem(RECENT, JSON.stringify(next)); } catch { /* only this visit then */ }
    }
    onAdd(thing);
  };
  const want = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const found = want.length ? [...ALL.values()].filter((it) => { const said = `${it.name} ${it.words}`.toLowerCase(); return want.every((w) => said.includes(w)); }) : null;
  const shown = only ? GROUPS.filter((g) => g.id === only) : GROUPS;
  const grid = (items, cols) => <div className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>{items.map((it) => <Thing key={it.id} item={it} slide={slide} onAdd={add} />)}</div>;
  return (
    <div data-elements className="space-y-5">
      <label className="relative block">
        <SearchIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-faint" />
        <input type="search" aria-label="Search elements" placeholder="Search elements" value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => { if (e.key === "Escape" && query) setQuery(""); e.stopPropagation(); }} className={`${inputCls} pl-9!`} />
      </label>
      {found ? (
        found.length ? <><div className={found.some((i) => !i.sample) ? "" : "hidden"}>{grid(found.filter((i) => !i.sample), 5)}</div>{grid(found.filter((i) => i.sample), 2)}</> : <Empty title="Nothing by that name" />
      ) : (
        <>
          {!only && recent.length > 0 && <section aria-label="Used lately"><h3 className="mb-2 text-sm font-semibold">Used lately</h3><div className="grid grid-cols-5 gap-1.5">{recent.map((id) => ALL.get(id)).map((it) => <Thing key={it.id} item={it.sample ? { ...it, sample: null, look: <span className="text-caption leading-tight">{it.name}</span> } : it} slide={slide} onAdd={add} />)}</div></section>}
          {!only && projectId && (
            <section aria-label="Your pictures">
              <div className="mb-2 flex items-center justify-between"><h3 className="text-sm font-semibold">Your pictures</h3><Button size="sm" variant="ghost" loading={busy} onClick={onUpload}><UploadIcon className="h-4 w-4" />Upload</Button></div>
              {mine.length > 0 && <div className="grid grid-cols-3 gap-1.5">{mine.slice(0, 30).map((p) => {
                const thing = { kind: "picture", src: p.src, width: p.width, height: p.height, ...(p.url ? { url: p.url, alt: p.caption } : {}) };
                return <button key={p.src} type="button" data-element-picture aria-label={p.caption ? `Add ${p.caption}` : "Add this picture"} draggable onClick={() => add(thing)} onDragStart={(e) => { e.dataTransfer.effectAllowed = "copy"; e.dataTransfer.setData(DRAG_TYPE, JSON.stringify(thing)); }} className="element element-picture"><img src={p.url ?? p.src.replace(/^asset:/, "/api/v2/assets/")} alt="" loading="lazy" draggable={false} /></button>;
              })}</div>}
            </section>
          )}
          {shown.map((g) => {
            const some = only || g.items.length <= g.cols * 2 + 2 ? g.items : g.first ?? g.items.slice(0, g.cols * 2);
            return (
              <section key={g.id} aria-label={g.name} className={only ? "arrive" : ""}>
                <div className="mb-2 flex min-h-7 items-center justify-between">
                  {only ? <button type="button" onClick={() => setOnly(null)} className="flex items-center gap-1 text-sm font-semibold"><ChevronIcon className="h-4 w-4 rotate-180" />{g.name}</button> : <h3 className="text-sm font-semibold">{g.name}</h3>}
                  {some.length < g.items.length && <button type="button" onClick={() => setOnly(g.id)} className="rounded-md px-2 py-1 text-ui text-fg-muted hover:bg-hover hover:text-fg">See all</button>}
                </div>
                {only && some[0].group ? [...new Set(some.map((it) => it.group))].map((name) => <div key={name} className="mb-3"><h4 className="mb-1 text-caption text-fg-faint">{name}</h4>{grid(some.filter((it) => it.group === name), g.cols)}</div>) : grid(some, g.cols)}
              </section>
            );
          })}
        </>
      )}
    </div>
  );
}

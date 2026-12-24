// What the selected thing on a slide looks like: text, shapes, charts and
// tables. Each control writes one undoable change through the editor.
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { chartFromText } from "../../../../packages/editor/chart-table.js";
import { apiListFiles, apiReadFile } from "../lib/v2project.js";
import { SHAPE_FORMS } from "../../../../packages/core/shapes.ts";
import { iconWeight } from "../../../../packages/core/icons.ts";
import { chartColour } from "../../../../packages/editor/scene-chart.js";
import ColourInput from "./ColourPanel.jsx";
import { Button, IconButton, Toggle, inputCls } from "./ui.jsx";
import ActionMenu from "./ActionMenu.jsx";
import { AlignCenterIcon, AlignLeftIcon, AlignRightIcon, CheckIcon, LinkIcon, ListIcon, MinusIcon, PlusIcon, SpacingIcon, StrikeIcon } from "./icons.jsx";

const hex = (value, fallback) => (/^[0-9A-Fa-f]{6}$/.test(value ?? "") ? `#${value}` : fallback);
const small = `${inputCls} h-9! px-2.5!`;
const cell = "h-8 rounded-sm border border-line-strong bg-field px-2 text-ui text-fg outline-none";
export const Row = ({ label, children }) => <div className="flex min-h-10 items-center justify-between gap-3"><span className="text-sm text-fg-muted">{label}</span><span className="flex items-center gap-2">{children}</span></div>;
const Heading = ({ children }) => <h3 className="text-sm font-semibold text-fg">{children}</h3>;

export function NumberInput({ label, value, min, max, onCommit, placeholder = "", className = "" }) {
  const [typed, setTyped] = useState(null);
  function finish() {
    const n = Number(typed);
    if (typed !== null && typed.trim() !== "" && Number.isFinite(n) && n !== value) onCommit(Math.min(max, Math.max(min, n)));
    setTyped(null);
  }
  return (
    <input aria-label={label} title={label} inputMode="decimal" value={typed ?? value ?? ""} placeholder={placeholder} onFocus={(e) => e.target.select()} onChange={(e) => setTyped(e.target.value)} onBlur={finish}
      onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); finish(); } else if (e.key === "Escape") setTyped(null); e.stopPropagation(); }} className={`text-center tabular-nums ${className}`} />
  );
}

const runsOf = (paragraphs) => (paragraphs ?? []).flatMap((p) => p?.runs ?? []);
const same = (list, read) => (list.length && list.every((x) => read(x) === read(list[0])) ? read(list[0]) : undefined);
const isBold = (r) => r.bold === true || (r.bold === undefined && r.weight >= 600);
const SIDES = [["left", "Align left", AlignLeftIcon], ["center", "Align centre", AlignCenterIcon], ["right", "Align right", AlignRightIcon]];

// A small sheet under a toolbar button.
export function Under({ label, icon: Icon, on = false, children, ...props }) {
  const id = useId(), sheet = useRef(null), [open, setOpen] = useState(false);
  useEffect(() => { const n = sheet.current, set = (e) => setOpen(e.newState === "open"); n.addEventListener("beforetoggle", set); return () => n.removeEventListener("beforetoggle", set); }, []);
  return (
    <>
      <IconButton label={label} icon={Icon} on={on || open} popoverTarget={id} aria-haspopup="dialog" {...props} />
      <div ref={sheet} id={id} popover="auto" role="dialog" aria-label={label} className="under-sheet" onKeyDown={(e) => { if (e.key !== "Escape") e.stopPropagation(); }}>{open && children(() => sheet.current.hidePopover())}</div>
    </>
  );
}

export const Slide = ({ label, value, min, max, step, shown, onCommit }) => {
  const [at, setAt] = useState(value);
  useEffect(() => setAt(value), [value]);
  const send = () => { if (at !== value) onCommit(at); };
  return (
    <label className="block py-1.5">
      <span className="mb-1.5 flex justify-between text-ui text-fg-muted"><span>{label}</span><span className="tabular-nums text-fg">{shown(at)}</span></span>
      <input type="range" aria-label={label} min={min} max={max} step={step} value={at} onChange={(e) => setAt(Number(e.target.value))} onPointerUp={send} onKeyUp={send} onBlur={send} className="zoom-slide w-full!" />
    </label>
  );
};

function LinkForm({ value, onCommit, onDone }) {
  const [address, setAddress] = useState(value ?? ""), [error, setError] = useState(null);
  function save(e) {
    e.preventDefault();
    const typed = address.trim(), full = !typed || /^(https?:|mailto:)/i.test(typed) ? typed : /^[^\s@/]+@[^\s@/]+$/.test(typed) ? `mailto:${typed}` : `https://${typed}`;
    if (full && !/^(https?:\/\/[^\s<>"/]+\.[^\s<>"]+|mailto:[^\s<>"]+)$/i.test(full)) { setError("That is not an address"); return; }
    if ((full || null) !== (value ?? null)) onCommit(full || null);
    onDone();
  }
  return (
    <form onSubmit={save} className="space-y-2">
      <input autoFocus aria-label="Link address" value={address} onChange={(e) => { setAddress(e.target.value); setError(null); }} placeholder="example.org or a mail address" className={small} />
      {error && <p role="alert" className="text-ui text-danger">{error}</p>}
      <div className="flex justify-end gap-2">
        {value && <Button size="sm" onClick={() => { onCommit(null); onDone(); }}>Remove</Button>}
        <Button size="sm" variant="ink" type="submit">Save link</Button>
      </div>
    </form>
  );
}

const LISTS = [["bullet", "Dots"], ["number", "Numbers"], [null, "No list"]];

// Size, bold, italic, underline, side and colour for the whole box: on the
// toolbar while text is selected, the way every other editor has it.
export function TextControls({ element, onCommit, families = [] }) {
  const runs = runsOf(element.paragraphs), size = same(runs, (r) => r.size), align = same(element.paragraphs ?? [], (p) => p.align ?? "left");
  const step = (by) => onCommit({ size: Math.min(144, Math.max(6, Math.round(size + by))) });
  const flag = (key, read, label, mark, style) => {
    const on = runs.length > 0 && runs.every(read);
    return <IconButton label={label} on={on} onClick={() => onCommit({ [key]: !on })}><span aria-hidden="true" className={`text-body leading-none ${style}`}>{mark}</span></IconButton>;
  };
  const family = same(runs, (r) => r.family), link = same(runs, (r) => r.link) ?? null;
  const list = same(element.paragraphs ?? [], (p) => (p.numbered ? "number" : p.bullet ? "bullet" : null));
  const mixed = size === undefined ? "The lines have different sizes. Set each one in Format." : null;
  return (
    <div role="group" aria-label="Text" data-text-controls={element.id} className="flex items-center gap-0.5">
      {families.length > 0 && (
        <select aria-label="Font" title="Font" value={family ?? ""} onChange={(e) => onCommit({ family: e.target.value })} className={`${cell} mr-1 w-32`}>
          {!family && <option value="" disabled>Mixed</option>}
          {[...new Set([...(family ? [family] : []), ...families])].map((f) => <option key={f} value={f}>{f}</option>)}
        </select>
      )}
      <IconButton label={mixed ?? "Smaller text"} icon={MinusIcon} disabled={Boolean(mixed)} onClick={() => step(-2)} />
      <NumberInput label="Text size" value={size} min={6} max={144} placeholder="Mix" onCommit={(n) => onCommit({ size: n })} className={`${cell} w-12`} />
      <IconButton label={mixed ?? "Larger text"} icon={PlusIcon} disabled={Boolean(mixed)} onClick={() => step(2)} />
      <span className="mx-1 h-5 w-px bg-line" />
      {flag("bold", isBold, "Bold", "B", "font-bold")}
      {flag("italic", (r) => r.italic === true, "Italic", "I", "italic font-medium")}
      {flag("underline", (r) => r.underline === true, "Underline", "U", "underline underline-offset-2 font-medium")}
      <IconButton label="Strike through" icon={StrikeIcon} on={runs.length > 0 && runs.every((r) => r.strike === true)} onClick={() => onCommit({ strike: runs.every((r) => r.strike === true) ? null : true })} />
      <ColourInput label="Text colour" value={hex(same(runs, (r) => r.color), "#000000")} onCommit={(color) => onCommit({ color })} className="mx-1" />
      <span className="mx-1 h-5 w-px bg-line" />
      {SIDES.map(([side, label, Icon]) => <IconButton key={side} label={label} icon={Icon} on={align === side} onClick={() => onCommit({ align: side })} />)}
      <ActionMenu label="List" data-list-menu className={`press grid h-9 w-9 place-items-center rounded-md transition-colors hover:bg-hover ${list ? "bg-hover text-fg" : "text-fg-muted"}`}
        items={LISTS.map(([key, name]) => ({ key: String(key), label: <span className="flex items-center justify-between gap-6">{name}{list === key && <CheckIcon className="h-4 w-4" />}</span>, attrs: { "data-list": key ?? "none" }, onSelect: () => onCommit({ list: key }) }))}><ListIcon className="h-[18px] w-[18px]" /></ActionMenu>
      <Under label="Spacing and letters" icon={SpacingIcon} data-text-more>
        {() => (
          <>
            <Slide label="Between lines" min={0.8} max={2.5} step={0.05} value={same(runs, (r) => r.line) ?? 1.2} shown={(n) => n.toFixed(2)} onCommit={(line) => onCommit({ line })} />
            <Slide label="Between letters" min={-2} max={12} step={0.25} value={same(runs, (r) => r.tracking) ?? 0} shown={(n) => `${n} pt`} onCommit={(tracking) => onCommit({ tracking })} />
            <Row label="Capitals"><Toggle label="Capitals" checked={runs.every((r) => r.transform === "upper")} onChange={(on) => onCommit({ transform: on ? "upper" : null })} /></Row>
          </>
        )}
      </Under>
      <Under label="Link" icon={LinkIcon} on={Boolean(link)} data-text-link>{(close) => <LinkForm value={link} onCommit={(to) => onCommit({ link: to })} onDone={close} />}</Under>
    </div>
  );
}

export function StylePanel({ element, onCommit }) {
  const shape = element.shape ?? {}, lined = shape.stroke !== undefined;
  if (shape.icon) return (
    <section data-style-panel={element.id} aria-label="Icon">
      <Heading>Icon</Heading>
      <Row label="Colour"><ColourInput label="Icon colour" value={hex(shape.stroke, "#000000")} onCommit={(stroke) => onCommit({ stroke })} /></Row>
      <Slide label="Thickness" value={Math.round(iconWeight(element.w, element.h, shape.strokeWidth) * 4) / 4} min={0.5} max={Math.max(6, Math.round(Math.min(element.w, element.h) * 10))} step={0.25} shown={(n) => `${n} pt`} onCommit={(strokeWidth) => onCommit({ strokeWidth })} />
    </section>
  );
  if (SHAPE_FORMS[shape.form]?.stroke) return (
    <section data-style-panel={element.id} aria-label="Line">
      <Heading>Line</Heading>
      <Row label="Colour and width">
        <ColourInput label="Line colour" value={hex(shape.stroke, "#000000")} onCommit={(stroke) => onCommit({ stroke })} />
        <NumberInput label="Line width" value={shape.strokeWidth ?? 2} min={0.5} max={24} onCommit={(strokeWidth) => onCommit({ strokeWidth })} className={`${cell} w-14`} />
      </Row>
    </section>
  );
  return (
    <section data-style-panel={element.id} aria-label="Shape">
      <Heading>Shape</Heading>
      <Row label="Fill"><ColourInput label="Shape fill" value={hex(shape.fill, "#ffffff")} onCommit={(fill) => onCommit({ fill })} /></Row>
      <Row label="Outline"><Toggle label="Outline" checked={lined} onChange={(on) => onCommit({ stroke: on ? "333333" : null })} /></Row>
      {lined && (
        <Row label="Outline colour and width">
          <ColourInput label="Shape stroke" value={hex(shape.stroke, "#000000")} onCommit={(stroke) => onCommit({ stroke })} />
          <NumberInput label="Stroke width" value={shape.strokeWidth ?? 1} min={0} max={24} onCommit={(strokeWidth) => onCommit({ strokeWidth })} className={`${cell} w-14`} />
        </Row>
      )}
    </section>
  );
}

// What anything can have: how far one sees through it, and a shadow.
export function EffectsPanel({ element, onLook }) {
  return (
    <section data-effects={element.id} aria-label="Effects">
      <Heading>Effects</Heading>
      <Slide label="See-through" value={Math.round((1 - (element.opacity ?? 1)) * 100)} min={0} max={95} step={5} shown={(v) => `${v}%`} onCommit={(v) => onLook({ opacity: v ? Math.round(100 - v) / 100 : null })} />
      {element.kind !== "text" && <Row label="Shadow"><Toggle label="Shadow" checked={element.shadow === true} onChange={(on) => onLook({ shadow: on ? true : null })} /></Row>}
    </section>
  );
}

const bare = (c) => c.replace(/^#/, "").toUpperCase();

function ChartColours({ chart, onLook }) {
  const round = chart.chartKind === "pie" || chart.chartKind === "doughnut";
  const names = round ? chart.categories : chart.series.map((s) => s.name), now = names.slice(0, 12).map((_, i) => chartColour(i, chart.colors));
  return (
    <div data-chart-colours className="border-t border-line pt-2">
      {names.slice(0, 12).map((name, i) => <Row key={i} label={name || `Series ${i + 1}`}><ColourInput label={`Colour of ${name || `series ${i + 1}`}`} value={`#${now[i]}`} onCommit={(c) => onLook({ colors: now.map((x, j) => (j === i ? bare(c) : x)) })} /></Row>)}
    </div>
  );
}

const TABLE_PARTS = [["headerFill", "Heading row"], ["headerColor", "Heading words"], ["bodyColor", "Words"], ["gridColor", "Lines"]];
function TableColours({ table, onLook }) {
  return <div data-table-colours className="border-t border-line pt-2">{TABLE_PARTS.filter(([k]) => table.header || !k.startsWith("header")).map(([k, name]) => <Row key={k} label={name}><ColourInput label={`${name} colour`} value={hex(table.layout?.[k], "#888888")} onCommit={(c) => onLook({ [k]: bare(c) })} /></Row>)}</div>;
}

// One line at a time, for a box whose lines differ. Only boxes whose lines
// each have a single style come here.
export function TextFormatPanel({ element, onCommit }) {
  const lines = element.paragraphs ?? [];
  return (
    <section data-text-format-panel={element.id} aria-label="Text">
      <Heading>{lines.length > 1 ? "Each line" : "Text"}</Heading>
      <ul className="mt-1">
        {lines.map((p, i) => {
          const run = p.runs[0], n = i + 1;
          return (
            <li key={i} className="border-t border-line py-2 first:border-0">
              {lines.length > 1 && <p className="mb-1 truncate text-ui text-fg-muted">{run.text || "Empty line"}</p>}
              <div className="flex items-center gap-1">
                <NumberInput label={`Paragraph ${n} size`} value={run.size} min={6} max={144} placeholder="Auto" onCommit={(size) => onCommit(i, { size })} className={`${cell} w-14`} />
                <IconButton size="sm" label={`Paragraph ${n} bold`} on={isBold(run)} onClick={() => onCommit(i, { bold: !isBold(run) })}><span aria-hidden="true" className="font-bold">B</span></IconButton>
                <IconButton size="sm" label={`Paragraph ${n} italic`} on={run.italic === true} onClick={() => onCommit(i, { italic: run.italic !== true })}><span aria-hidden="true" className="italic">I</span></IconButton>
                <ColourInput label={`Paragraph ${n} color`} value={hex(run.color, "#000000")} onCommit={(color) => onCommit(i, { color })} className="ml-auto" />
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

const KINDS = [["bar", "Columns"], ["hbar", "Bars"], ["stacked", "Stacked"], ["line", "Line"], ["area", "Area"], ["pie", "Pie"], ["doughnut", "Ring"], ["scatter", "Scatter"]];
const KIND_LOOKS = {
  bar: <path d="M5 20V11h3v9M11 20V5h3v15M17 20v-6h3v6" />, hbar: <path d="M4 5h9v3H4M4 11h15v3H4M4 17h6v3H4" />,
  stacked: <path d="M5 20V9h4v11M5 14h4M15 20V4h4v16M15 11h4" />, line: <path d="m3 17 5-6 5 3 8-9" />,
  area: <path d="M3 20v-4l5-6 5 3 8-8v15z" fill="currentColor" fillOpacity=".25" />, pie: <path d="M12 3a9 9 0 1 0 9 9h-9z" />,
  doughnut: <><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="4" /></>, scatter: <g fill="currentColor"><circle cx="6" cy="16" r="1.5" /><circle cx="10" cy="9" r="1.5" /><circle cx="15" cy="13" r="1.5" /><circle cx="19" cy="6" r="1.5" /></g>,
};

// Chart-data editor: a draft matrix over the chart's authoritative
// data, kept as RAW STRINGS until Apply. Nothing is coerced: empty or
// non-numeric cells block Apply with the cell named, and added categories
// and series start empty so the full-matrix rule cannot be satisfied by
// accident. One Apply submits one element.setChartData; Cancel restores the
// committed values; failures keep the draft. Remounted per element+revision,
// so undo and reselection refresh the grid. Only Apply writes.
// Data can also come in whole: cells pasted from a spreadsheet, or one of
// the project's CSV files (packages/editor/chart-table.js reads both). It
// lands in the draft like typed cells, so Apply still decides.
export function ChartDataPanel({ element, onCommit, onDraftChange, onLook = null, projectId = null }) {
  const chart = element.chart ?? {};
  const seed = () => ({
    kind: chart.chartKind ?? "bar",
    categories: [...(chart.categories ?? [])],
    series: (chart.series ?? []).map((s) => ({ name: s.name, values: s.values.map((v) => String(v)) })),
  });
  const [draft, setDraft] = useState(seed);
  const [error, setError] = useState(null);
  const [filled, setFilled] = useState(null);
  const [dataFiles, setDataFiles] = useState([]);
  useEffect(() => {
    if (!projectId) return undefined;
    let live = true;
    apiListFiles(projectId).then((files) => { if (live) setDataFiles((files ?? []).filter((f) => f.kind === "csv")); }).catch(() => {});
    return () => { live = false; };
  }, [projectId]);
  function fillFrom(text, from) {
    const out = chartFromText(text);
    if (out.error) { setError(`${from}: ${out.error}`); setFilled(null); return; }
    const kind = (draft.kind === "pie" || draft.kind === "doughnut") && out.series.length > 1 ? "bar" : draft.kind;
    setDraft({ kind, categories: out.categories, series: out.series.map((s) => ({ name: s.name, values: s.values.map(String) })) });
    setError(null);
    setFilled(`Filled from ${from}: ${out.series.length} series × ${out.categories.length} categories${out.notes.length ? `; ${out.notes.join("; ")}` : ""}. Apply to use it.`);
  }
  function onPaste(e) {
    const text = e.clipboardData?.getData("text/plain") ?? "";
    if (!/[\t\n]/.test(text.trim())) return;
    e.preventDefault();
    fillFrom(text, "pasted cells");
  }
  async function fillFromFile(fileId) {
    const file = dataFiles.find((f) => f.id === fileId);
    if (!file) return;
    try {
      const read = await apiReadFile(projectId, fileId);
      // A file longer than one page ends mid-row; the tail is dropped.
      const text = read.nextOffset != null ? read.text.slice(0, read.text.lastIndexOf("\n")) : read.text;
      fillFrom(text, file.name);
    } catch (err) { setError(`${file.name}: ${err.message}`); }
  }
  const dirty = JSON.stringify(draft) !== JSON.stringify(seed());
  useLayoutEffect(() => { onDraftChange?.(element.id, dirty); return () => onDraftChange?.(element.id, false); }, [element.id, dirty, onDraftChange]);
  function setCell(si, ci, value) {
    setDraft((d) => ({ ...d, series: d.series.map((s, i) => (i === si ? { ...s, values: s.values.map((v, j) => (j === ci ? value : v)) } : s)) }));
  }
  function apply() {
    const categories = draft.categories.map((c) => String(c));
    const series = [];
    for (let si = 0; si < draft.series.length; si++) {
      const row = draft.series[si];
      const name = String(row.name ?? "").trim();
      if (!name) { setError(`Series ${si + 1} needs a name.`); return; }
      const values = [];
      for (let ci = 0; ci < categories.length; ci++) {
        const raw = String(row.values[ci] ?? "").trim();
        const at = `${name}, ${categories[ci] || `category ${ci + 1}`}`;
        if (!raw) { setError(`${at}: fill every cell.`); return; }
        const n = Number(raw);
        if (!Number.isFinite(n)) { setError(`${at}: “${raw}” is not a number.`); return; }
        values.push(n);
      }
      series.push({ name, values });
    }
    if (categories.length === 0) { setError("A chart needs at least one category."); return; }
    if (series.length === 0) { setError("A chart needs at least one series."); return; }
    setError(null);
    onCommit?.({ chartKind: draft.kind, categories, series });
  }
  function cancel() { setDraft(seed()); setError(null); setFilled(null); }
  const commitOnEnter = (e) => { if (e.key === "Enter") apply(); };
  const round = draft.kind === "pie" || draft.kind === "doughnut";
  return (
    <section data-chart-editor={element.id} aria-label="Chart" className="space-y-3">
      <Heading>Chart</Heading>
      <div className="flex gap-2">
        {dataFiles.length > 0 && (
          <select aria-label="Fill from a data file" data-chart-from-file value="" onChange={(e) => fillFromFile(e.target.value)} className={small}>
            <option value="">Fill from file…</option>
            {dataFiles.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
          </select>
        )}
      </div>
      <div role="radiogroup" aria-label="Chart type" className="grid grid-cols-4 gap-1.5">
        {KINDS.map(([k, name]) => (
          <button key={k} type="button" role="radio" aria-checked={draft.kind === k} data-chart-kind={k} onClick={() => setDraft((d) => ({ ...d, kind: k }))} className="element element-kind">
            <svg viewBox="0 0 24 24" aria-hidden="true" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">{KIND_LOOKS[k]}</svg><span className="text-caption">{name}</span>
          </button>
        ))}
      </div>
      {filled && <p data-chart-filled className="text-ui text-fg-muted">{filled}</p>}
      {round && draft.series.length > 1 && <p className="text-ui text-amber">This type shows one series. Remove the others first.</p>}
      <div className="overflow-x-auto">
        <table onPaste={onPaste} title="Paste cells from a spreadsheet to fill the chart" className="border-separate border-spacing-1 -m-1">
          <thead>
            <tr>
              <th className="text-left text-caption font-medium text-fg-faint">Category</th>
              {draft.series.map((s, si) => (
                <th key={si}><input aria-label={`Series ${si + 1} name`} value={s.name} className={`${cell} w-24 font-medium`} onChange={(e) => setDraft((d) => ({ ...d, series: d.series.map((x, i) => (i === si ? { ...x, name: e.target.value } : x)) }))} onKeyDown={commitOnEnter} /></th>
              ))}
            </tr>
          </thead>
          <tbody>
            {draft.categories.map((c, ci) => (
              <tr key={ci}>
                <td><input aria-label={`Category ${ci + 1} label`} value={c} className={`${cell} w-28`} onChange={(e) => setDraft((d) => ({ ...d, categories: d.categories.map((x, j) => (j === ci ? e.target.value : x)) }))} onKeyDown={commitOnEnter} /></td>
                {draft.series.map((s, si) => (
                  <td key={si}><input aria-label={`Value ${s.name || si + 1} ${c || ci + 1}`} value={s.values[ci] ?? ""} inputMode="decimal" className={`${cell} w-24 tabular-nums`} onChange={(e) => setCell(si, ci, e.target.value)} onKeyDown={commitOnEnter} /></td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="grid grid-cols-2 gap-1.5">
        <Button size="sm" variant="outline" onClick={() => setDraft((d) => ({ ...d, categories: [...d.categories, `Category ${d.categories.length + 1}`], series: d.series.map((s) => ({ ...s, values: [...s.values, ""] })) }))}>+ Category</Button>
        <Button size="sm" variant="outline" disabled={draft.categories.length <= 1} onClick={() => setDraft((d) => ({ ...d, categories: d.categories.slice(0, -1), series: d.series.map((s) => ({ ...s, values: s.values.slice(0, -1) })) }))}>− Category</Button>
        <Button size="sm" variant="outline" onClick={() => setDraft((d) => ({ ...d, series: [...d.series, { name: `Series ${d.series.length + 1}`, values: d.categories.map(() => "") }] }))}>+ Series</Button>
        <Button size="sm" variant="outline" disabled={draft.series.length <= 1} onClick={() => setDraft((d) => ({ ...d, series: d.series.slice(0, -1) }))}>− Series</Button>
      </div>
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      <Decide dirty={dirty} onApply={apply} onCancel={cancel} />
      {onLook && <ChartColours chart={chart} onLook={onLook} />}
    </section>
  );
}

const Decide = ({ dirty, onApply, onCancel }) => (
  <div className="flex justify-end gap-2">
    <Button size="sm" disabled={!dirty} onClick={onCancel}>Cancel</Button>
    <Button size="sm" variant="ink" onClick={onApply}>Apply</Button>
  </div>
);

// Table-data editor: a draft grid of plain strings, never parsed: "00123"
// stays "00123". Rows and columns are added and removed at the end. One Apply
// submits one element.setTableData; Cancel restores the committed cells;
// failures keep the draft. Only Apply writes.
export function TableDataPanel({ element, onCommit, onDraftChange, onLook = null }) {
  const table = element.table ?? {};
  const seed = () => (table.rows ?? []).map((r) => [...r]);
  const [draft, setDraft] = useState(seed);
  const [error, setError] = useState(null);
  const dirty = JSON.stringify(draft) !== JSON.stringify(seed());
  useLayoutEffect(() => { onDraftChange?.(element.id, dirty); return () => onDraftChange?.(element.id, false); }, [element.id, dirty, onDraftChange]);
  const cols = draft.reduce((n, r) => Math.max(n, r.length), 0);
  const header = table.header === true;
  const setCell = (ri, ci, value) => setDraft((d) => d.map((row, i) => (i === ri ? row.map((c, j) => (j === ci ? value : c)) : row)));
  function apply() {
    if (draft.length === 0) { setError("A table needs at least one row."); return; }
    setError(null);
    onCommit?.(draft.map((r) => [...r]));
  }
  function cancel() { setDraft(seed()); setError(null); }
  return (
    <section data-table-editor={element.id} aria-label="Table" className="space-y-3">
      <Heading>Table</Heading>
      <div className="overflow-x-auto">
        <table className="border-separate border-spacing-1 -m-1">
          <tbody>
            {draft.map((row, ri) => (
              <tr key={ri}>
                {row.map((text, ci) => (
                  <td key={ci}><input aria-label={header && ri === 0 ? `Header column ${ci + 1}` : `Row ${ri + 1} column ${ci + 1}`} value={text} className={`${cell} w-28 ${header && ri === 0 ? "font-semibold" : ""}`}
                    onChange={(e) => setCell(ri, ci, e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") apply(); }} /></td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="grid grid-cols-2 gap-1.5">
        <Button size="sm" variant="outline" onClick={() => setDraft((d) => [...d, new Array(d.reduce((n, r) => Math.max(n, r.length), 0)).fill("")])}>+ Row</Button>
        <Button size="sm" variant="outline" disabled={draft.length <= 1} onClick={() => setDraft((d) => d.slice(0, -1))}>− Row</Button>
        <Button size="sm" variant="outline" onClick={() => setDraft((d) => d.map((r) => [...r, ""]))}>+ Column</Button>
        <Button size="sm" variant="outline" disabled={cols <= 1} onClick={() => setDraft((d) => d.map((r) => r.slice(0, -1)))}>− Column</Button>
      </div>
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      <Decide dirty={dirty} onApply={apply} onCancel={cancel} />
      {onLook && <TableColours table={table} onLook={onLook} />}
    </section>
  );
}

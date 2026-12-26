// @forge/model — command types. Every human and agent mutation of a scene
// goes through these, so history (undo/redo), autosave, and preservation
// share one seam. Each apply returns its inverse.
//
// These command shapes are internal compile-time contracts (hand-written:
// no schema is authoritative for them yet). When commands become agent
// tool/API inputs, the external tool input gets runtime validation;
// no schema is created purely for ceremony before then.

import { findElement, humanId } from "./scene.ts";
import { remintCitationId } from "./citations.ts";
import type { Entrance } from "./motion.ts";
import type { SlideScene, SceneElement, Paragraph, TextRun } from "./scene.generated.ts";

export type ElementMove = { type: "element.move"; id: string; x: number; y: number };
export type ElementResize = { type: "element.resize"; id: string; w: number; h: number };
// Atomic origin-plus-extent update for resize handles on the top and
// left edges, which move x/y as well as w/h. One command, one
// inverse, one history entry — never a move+resize pair that could
// half-land. element.resize stays for extent-only callers.
export type ElementSetGeometry = { type: "element.setGeometry"; id: string; x: number; y: number; w: number; h: number };
// Narrow shape-appearance update: fill, stroke, and stroke width are
// the owned keys. Only keys PRESENT in the command are touched, so a
// partial update never wipes an unmentioned key; an explicit null
// REMOVES the key (restoring absence). fillAlpha/strokeAlpha/form
// ride along untouched. The inverse applyCommand returns uses the
// same representation, so undo restores exact prior appearance —
// including a previously absent stroke — rather than layering over it.
export type StylePatchValue = string | null;
export type ElementSetStyle = {
  type: "element.setStyle";
  id: string;
  style: { fill?: StylePatchValue; stroke?: StylePatchValue; strokeWidth?: number | null; icon?: string };
};
// Text-appearance update, the way a slide editor's text toolbar works:
// the whole element, one paragraph (paragraphIndex), or a range of
// characters within one paragraph (paragraphIndex + range) — runs are
// split at the range's edges so only those words change, and adjacent
// runs left identical are merged back. Run keys: color, size, bold,
// italic, underline, family; paragraph key: align. Only keys PRESENT in
// the patch are touched; explicit null REMOVES the key (restoring
// absence, which matters: bold:false differs from an absent bold when
// weight >= 600). Other run keys (weight, tracking, line, transform,
// role) ride along. The inverse restores prior paragraphs wholesale,
// so undo is exact regardless of which keys were mentioned.
export type TextStylePatch = {
  color?: string | null;
  size?: number | null;
  bold?: boolean | null;
  italic?: boolean | null;
  underline?: boolean | null;
  family?: string | null;
  strike?: boolean | null;
  link?: string | null;
  transform?: "upper" | null;
  tracking?: number | null;
  line?: number | null;
  align?: "left" | "center" | "right" | null;
  list?: "bullet" | "number" | null;
};
export type ElementSetTextStyle = {
  type: "element.setTextStyle";
  id: string;
  paragraphIndex?: number;
  range?: { start: number; end: number };
  style: TextStylePatch;
};

export const RUN_STYLE_KEYS = ["color", "size", "bold", "italic", "underline", "family", "strike", "link", "transform", "tracking", "line"] as const;

// Why a text style cannot be written, or null.
export function textStyleError(style: Record<string, unknown>): string | null {
  const known = [...RUN_STYLE_KEYS, "align", "list"] as string[], given = Object.keys(style).filter((k) => style[k] !== undefined);
  if (given.some((k) => !known.includes(k))) return "style has unknown keys";
  if (!given.length) return `needs at least one of ${known.join(", ")}`;
  const num = (min: number, max: number) => (v: unknown) => typeof v === "number" && Number.isFinite(v) && v >= min && v <= max;
  const one = (...of: string[]) => (v: unknown) => of.includes(v as string);
  const flag = (v: unknown) => typeof v === "boolean", like = (re: RegExp) => (v: unknown) => typeof v === "string" && re.test(v);
  const rules: Record<string, [(v: unknown) => boolean, string]> = {
    color: [like(/^[0-9A-Fa-f]{6}$/), "a 6-digit hex color"],
    size: [num(Number.MIN_VALUE, Infinity), "a positive finite number"],
    bold: [flag, "a boolean"], italic: [flag, "a boolean"], underline: [flag, "a boolean"], strike: [flag, "a boolean"],
    family: [like(/^[A-Za-z0-9][A-Za-z0-9 .'-]{0,62}$/), "a font family name"],
    link: [like(/^(https?:\/\/|mailto:)[^\s<>"]{1,1990}$/), "a web or mail address"],
    transform: [one("upper"), "upper"], tracking: [num(-5, 30), "from -5 to 30 points"], line: [num(0.7, 3), "from 0.7 to 3 lines"],
    align: [one("left", "center", "right"), "left, center, right"], list: [one("bullet", "number"), "bullet, number"],
  };
  for (const k of given) if (style[k] !== null && !rules[k][0](style[k])) return `${k} must be ${rules[k][1]} or null`;
  return null;
}

// What stands before a paragraph of a list.
export function listMark(paras: Paragraph[], i: number): string {
  if (paras[i].bullet) return "• ";
  if (!paras[i].numbered) return "";
  let n = 1;
  while (i - n >= 0 && paras[i - n].numbered) n++;
  return `${n}. `;
}

// The paragraphs after a style patch — pure, shared by the command and by
// the engine's "would this change anything" check.
export function styleParagraphs(paras: Paragraph[], { paragraphIndex, range, style }: { paragraphIndex?: number; range?: { start: number; end: number }; style: TextStylePatch }): Paragraph[] {
  const idxs = paragraphIndex !== undefined ? [paragraphIndex] : paras.map((_, i) => i);
  const patchRun = (run: TextRun): TextRun => {
    const out = { ...run } as Record<string, unknown>;
    for (const k of RUN_STYLE_KEYS) {
      const v = style[k];
      if (v === undefined) continue;
      if (v === null) delete out[k];
      else out[k] = v;
    }
    return out as unknown as TextRun;
  };
  const same = (a: TextRun, b: TextRun): boolean => {
    const { text: _a, ...ra } = a, { text: _b, ...rb } = b;
    const ka = Object.keys(ra).sort(), kb = Object.keys(rb).sort();
    return ka.length === kb.length && ka.every((k, i) => k === kb[i] && (ra as Record<string, unknown>)[k] === (rb as Record<string, unknown>)[k]);
  };
  const merge = (runs: TextRun[]): TextRun[] => runs.reduce<TextRun[]>((out, r) => {
    const last = out[out.length - 1];
    if (last && same(last, r)) out[out.length - 1] = { ...last, text: last.text + r.text };
    else if (r.text !== "" || runs.length === 1) out.push(r);
    return out;
  }, []);
  return paras.map((p, i) => {
    if (!idxs.includes(i)) return p;
    const runs = Array.isArray(p.runs) ? p.runs : [];
    let next: TextRun[];
    if (range) {
      // Split each run at the range's edges, style what falls inside.
      next = [];
      let at = 0;
      for (const run of runs) {
        const text = run.text ?? "", a = at, b = at + text.length;
        at = b;
        const lo = Math.max(a, range.start), hi = Math.min(b, range.end);
        if (hi <= lo) { next.push(run); continue; }
        if (lo > a) next.push({ ...run, text: text.slice(0, lo - a) });
        next.push(patchRun({ ...run, text: text.slice(lo - a, hi - a) }));
        if (hi < b) next.push({ ...run, text: text.slice(hi - a) });
      }
      next = merge(next);
    } else {
      next = merge(runs.map(patchRun));
    }
    const out: Paragraph = { ...p, runs: next };
    if (style.align !== undefined) {
      if (style.align === null) delete (out as { align?: string }).align;
      else out.align = style.align;
    }
    if (style.list !== undefined) {
      delete out.bullet; delete out.numbered;
      if (style.list === "bullet") out.bullet = true;
      if (style.list === "number") out.numbered = true;
    }
    return out;
  });
}
export type ElementSetTextStyleInverse = {
  type: "element.setTextStyle";
  id: string;
  paragraphs: Paragraph[] | undefined;
};
// Narrow chart-data update: categories, series (names + numeric
// values), and chart-kind changes over the SAME data contract the
// compiler emits. Absent keys ride along untouched. Lengths must
// agree exactly (every series holds one value per category) —
// there are no missing cells, no silent zero-fills, and no string
// coercion. Conversions to pie/doughnut with more than one series
// are rejected (native OOXML keeps a single <c:ser>; the V2-5A
// silent-loss bug), as is any payload that would leave the chart
// empty. Label typography (chart.labels) always rides along —
// data edits never restyle. The inverse restores the prior chart
// wholesale, so undo is exact.
export const CHART_KINDS = ["bar", "hbar", "stacked", "line", "area", "pie", "doughnut", "scatter"] as const;
export type ChartKind = typeof CHART_KINDS[number];
export type ChartSeriesInput = { name: string; values: number[] };
export type ElementSetChartData = {
  type: "element.setChartData";
  id: string;
  chart: { chartKind?: ChartKind; categories?: string[]; series?: ChartSeriesInput[] };
};
export type ElementSetChartDataInverse = {
  type: "element.setChartData";
  id: string;
  priorChart: { chartKind: ChartKind; categories: string[]; series: ChartSeriesInput[] };
};
// Narrow table-data update: the full cell matrix, verbatim strings.
// Structural edits (add/remove rows and columns) travel as complete
// replacement matrices — never deltas, never padding — so a short
// row cannot silently drop populated cells elsewhere. The header
// flag is preserved, never toggled, by this command; header WORDING
// edits arrive as first-row cells. Layout, typography, and geometry
// ride along untouched. The inverse restores prior rows wholesale
// under a distinct priorRows key, validated like any payload.
export type ElementSetTableData = {
  type: "element.setTableData";
  id: string;
  table: { rows: string[][] };
};
export type ElementSetTableDataInverse = {
  type: "element.setTableData";
  id: string;
  priorRows: string[][];
};
// The picture an image element shows. Its box, order and place in the
// layout stay as they are, so a frame the compiler left empty is filled
// where it stands. The inverse carries the prior picture under its own key.
export type ScenePicture = NonNullable<SceneElement["image"]>;
export type ElementSetImage = { type: "element.setImage"; id: string; image: ScenePicture };
export type ElementSetImageInverse = { type: "element.setImage"; id: string; priorImage: ScenePicture };
// Draw-order move for a top-level element: remove from the array,
// insert at the clamped index, then rewrite z as the rank
// (z := array position for every top-level element). z IS the
// order both projections sort by, so the rewrite is what makes
// the move visible — array order mirrors it for readability.
// Nested group children are refused (re-boxing a child would
// silently cross its parent's coordinate frame); reorder the
// group unit instead. Locked elements refuse; locked neighbors
// are simply passed over.
export type ElementReorder = { type: "element.reorder"; id: string; toIndex: number };
export type ElementReorderInverse = { type: "element.reorder"; id: string; toIndex: number };
// User lock toggle. Only the boolean travels; absence and false
// are behaviorally identical everywhere the flag is read, so the
// inverse normalizes to a boolean. System chrome (locked +
// compiler provenance + no semantic ref) is rejected at the
// adapter — the engine enforces kind/lock-unknown checks only.
// How an element looks beyond its own payload: how far one sees through it,
// its shadow, a chart's series colours, a table's four. Only keys present are
// touched, null takes one away, and the inverse is the same command. How it
// comes in while presenting is set the same way, though it is no style.
export const TABLE_COLOURS = ["headerFill", "headerColor", "bodyColor", "gridColor"] as const;
export type ElementLook = { opacity?: number | null; shadow?: true | null; entrance?: Entrance | null; colors?: string[] | null } & { [K in typeof TABLE_COLOURS[number]]?: string | null };
export type ElementSetLook = { type: "element.setLook"; id: string; look: ElementLook };
export type ElementSetLocked = { type: "element.setLocked"; id: string; locked: boolean };
// Degrees clockwise about the element's centre; 0 removes the key.
export type ElementSetRotation = { type: "element.setRotation"; id: string; rotation: number };
// Visibility toggle. Hidden elements stay in the scene verbatim
// and vanish from both projections (omitted, never rasterized).
export type ElementSetVisibility = { type: "element.setVisibility"; id: string; hidden: boolean };
export type ElementUpdateText = { type: "element.updateText"; id: string; paragraphs: Paragraph[] };
// An update inverse restores whatever the element held — including absent
// paragraphs — so it carries the wider shape rather than weakening the
// forward command.
export type ElementUpdateTextInverse = { type: "element.updateText"; id: string; paragraphs: Paragraph[] | undefined };
export type SceneElementInput = Partial<SceneElement> & Pick<SceneElement, "kind" | "x" | "y" | "w" | "h">;
export type ElementAdd = { type: "element.add"; element: SceneElementInput; index?: number };
export type ElementDelete = { type: "element.delete"; id: string };
export type DeckCommand = ElementMove | ElementResize | ElementSetGeometry | ElementSetStyle | ElementSetTextStyle | ElementSetTextStyleInverse | ElementSetChartData | ElementSetChartDataInverse | ElementSetTableData | ElementSetTableDataInverse | ElementSetImage | ElementSetImageInverse | ElementSetLook | ElementReorder | ElementReorderInverse | ElementSetLocked | ElementSetRotation | ElementSetVisibility | ElementUpdateText | ElementUpdateTextInverse | ElementAdd | ElementDelete;

// Detached is NOT read-only: the scene is authoritative against compiler
// reflow, but the user owns it more strongly, so manual commands still
// apply. Only locked elements reject edits here.
function assertEditable(el: SceneElement): void {
  if (el.locked) throw new Error(`element ${el.id} is locked`);
}

function markCustomized(scene: SlideScene, el: SceneElement, geometry = true): void {
  if (el.provenance === "compiler") el.provenance = "human";
  if (geometry) el.customized = true;
  if (scene.layoutState === "managed") scene.layoutState = "customized";
}

// Text ownership is recorded separately from geometry: a moved
// element keeps compiler-refreshed text on regeneration, while a
// rewritten element keeps its human paragraphs (see recompileSlide
// and docs/history/V2-5A-EDITOR-ARCHITECTURE.md §10). One boolean, set only
// here, is the whole extension — no field-level CRDT.
function markContentCustomized(scene: SlideScene, el: SceneElement): void {
  if (el.provenance === "compiler") el.provenance = "human";
  el.contentCustomized = true;
  if (scene.layoutState === "managed") scene.layoutState = "customized";
}

// Chart-data ownership is recorded separately from geometry: a
// moved or resized chart keeps compiler-refreshed data on
// regeneration, while edited values, labels, and kind survive as
// the human payload (see recompileSlide). One boolean covering
// the whole chart content contract (kind + categories + series —
// a pie's single series and a bar's many are inseparable), set
// only here. Label typography stays compiler-owned always.
function markDataCustomized(scene: SlideScene, el: SceneElement): void {
  if (el.provenance === "compiler") el.provenance = "human";
  el.dataCustomized = true;
  if (scene.layoutState === "managed") scene.layoutState = "customized";
}

// Table-data ownership is recorded separately from geometry: a
// moved table keeps compiler-refreshed rows on regeneration,
// while edited cells survive as the human matrix (see
// recompileSlide). One boolean covering rows (the header flag
// rides with the matrix verbatim), set only here. Layout and
// typography stay compiler-owned always.
function markTableCustomized(scene: SlideScene, el: SceneElement): void {
  if (el.provenance === "compiler") el.provenance = "human";
  el.tableCustomized = true;
  if (scene.layoutState === "managed") scene.layoutState = "customized";
}

// Shared semantic validators, used by forward AND restore paths
// alike (§11): an inverse-shaped payload submitted directly must
// face the same rules as an ordinary edit, so restoring can never
// install data a forward commit would refuse.
function assertChartPayload(kind: string, cats: unknown, series: unknown, id: string): asserts cats is string[] {
  const categories = cats as string[];
  const list = series as ChartSeriesInput[];
  if (!Array.isArray(categories) || categories.length === 0) {
    throw new Error(`element ${id}: chart needs at least one category`);
  }
  if (!Array.isArray(list) || list.length === 0) {
    throw new Error(`element ${id}: chart needs at least one series`);
  }
  for (const s of list) {
    if (!s || typeof s.name !== "string" || s.name.trim().length === 0) {
      throw new Error(`element ${id}: every series needs a non-empty name`);
    }
    if (!Array.isArray(s.values) || s.values.length !== categories.length) {
      throw new Error(`element ${id}: series "${s.name}" holds ${s.values?.length ?? 0} values for ${categories.length} categories`);
    }
    for (const v of s.values) {
      if (typeof v !== "number" || !Number.isFinite(v)) {
        throw new Error(`element ${id}: series "${s.name}" carries a non-finite value`);
      }
    }
  }
  for (const c of categories) {
    if (typeof c !== "string") throw new Error(`element ${id}: every category must be a string`);
  }
  // Fail-closed conversion gate (the V2-5A lesson): native
  // pie/doughnut keeps a single <c:ser>, so a multi-series
  // payload under those kinds would silently drop data.
  if ((kind === "pie" || kind === "doughnut") && list.length > 1) {
    throw new Error(`element ${id}: ${kind} cannot keep ${list.length} series in native output — split the data or pick a cartesian kind`);
  }
}

// Full-matrix rule for tables: rectangular, at least one row and
// one column, every cell a string kept VERBATIM (no numeric
// parsing — "00123" and "₹1,25,000" are text). Ragged input is
// rejected rather than padded: padding is a projection concern,
// and accepting ragged matrices would let a short row silently
// drop populated cells elsewhere.
function assertTableMatrix(rows: unknown, id: string): asserts rows is string[][] {
  if (!Array.isArray(rows) || rows.length === 0) {
    throw new Error(`element ${id}: a table needs at least one row`);
  }
  const width = (rows[0] as unknown[]).length;
  if (!Array.isArray(rows[0]) || width === 0) {
    throw new Error(`element ${id}: a table needs at least one column`);
  }
  rows.forEach((row, ri) => {
    if (!Array.isArray(row) || row.length !== width) {
      throw new Error(`element ${id}: row ${ri + 1} holds ${Array.isArray(row) ? row.length : 0} cells for a ${width}-column table — supply the full matrix`);
    }
    row.forEach((cell, ci) => {
      if (typeof cell !== "string") {
        throw new Error(`element ${id}: cell r${ri + 1}c${ci + 1} must be a string`);
      }
    });
  });
}
// a recolored heading keeps compiler-refreshed wording on
// regeneration while keeping its human paint, and rewritten wording
// keeps flowing through the content rule. One boolean, set only
// here — the narrow formatCustomized extension, mirroring style.
function markFormatCustomized(scene: SlideScene, el: SceneElement): void {
  if (el.provenance === "compiler") el.provenance = "human";
  el.formatCustomized = true;
  if (scene.layoutState === "managed") scene.layoutState = "customized";
}

// Appearance ownership is recorded separately from geometry and
// text for the same reason content is: a resized compiler shape
// must keep its theme fill on regeneration, while a restyled one
// keeps its human fill (see recompileSlide). One boolean, set only
// here — the narrow styleCustomized extension.
function markStyleCustomized(scene: SlideScene, el: SceneElement): void {
  if (el.provenance === "compiler") el.provenance = "human";
  el.styleCustomized = true;
  if (scene.layoutState === "managed") scene.layoutState = "customized";
}

// A line's far end is a slide point, not an offset, so when the element
// that carries it moves — the line itself, or a group holding it at any
// depth — the far end moves by the same delta, or the line would stretch.
function carryLineEnds(el: SceneElement, dx: number, dy: number): void {
  if (dx === 0 && dy === 0) return;
  const r = (n: number) => Math.round(n * 1000) / 1000;
  const walk = (e: SceneElement): void => {
    if (e.kind === "line" && e.line) {
      if (typeof e.line.x2 === "number") e.line.x2 = r(e.line.x2 + dx);
      if (typeof e.line.y2 === "number") e.line.y2 = r(e.line.y2 + dy);
    }
    for (const c of e.group?.children ?? []) walk(c);
  };
  walk(el);
}

export function applyCommand(scene: SlideScene, cmd: DeckCommand): DeckCommand {
  switch (cmd.type) {
    case "element.move": {
      const el = findElement(scene, cmd.id);
      if (!el) throw new Error(`unknown element ${cmd.id}`);
      assertEditable(el);
      const prev = { x: el.x, y: el.y };
      // The inverse move carries line ends back by the same rule.
      carryLineEnds(el, cmd.x - el.x, cmd.y - el.y);
      el.x = cmd.x;
      el.y = cmd.y;
      markCustomized(scene, el);
      return { type: "element.move", id: cmd.id, ...prev };
    }
    case "element.resize": {
      const el = findElement(scene, cmd.id);
      if (!el) throw new Error(`unknown element ${cmd.id}`);
      assertEditable(el);
      const prev = { w: el.w, h: el.h };
      el.w = cmd.w;
      el.h = cmd.h;
      markCustomized(scene, el);
      return { type: "element.resize", id: cmd.id, ...prev };
    }
    case "element.setGeometry": {
      const el = findElement(scene, cmd.id);
      if (!el) throw new Error(`unknown element ${cmd.id}`);
      assertEditable(el);
      const prev = { x: el.x, y: el.y, w: el.w, h: el.h };
      // A group's members sit relative to it; lines inside keep their far
      // ends with them when its origin moves.
      if (el.kind === "group") carryLineEnds(el, cmd.x - el.x, cmd.y - el.y);
      el.x = cmd.x;
      el.y = cmd.y;
      el.w = cmd.w;
      el.h = cmd.h;
      markCustomized(scene, el);
      return { type: "element.setGeometry", id: cmd.id, ...prev };
    }
    case "element.setStyle": {
      const el = findElement(scene, cmd.id);
      if (!el) throw new Error(`unknown element ${cmd.id}`);
      if (el.kind !== "shape") throw new Error(`element ${cmd.id} is not a shape`);
      assertEditable(el);
      const prev: ElementSetStyle["style"] = {};
      const curShape = el.shape ?? {};
      const next: Record<string, string | number> = { ...curShape };
      // Unmentioned keys ride along untouched (LIFO undo needs no
      // pin: nothing can change them between forward and inverse).
      if (cmd.style.fill !== undefined) {
        prev.fill = curShape.fill ?? null;
        if (cmd.style.fill === null) delete next.fill;
        else next.fill = cmd.style.fill;
      }
      if (cmd.style.stroke !== undefined) {
        prev.stroke = curShape.stroke ?? null;
        if (cmd.style.stroke === null) delete next.stroke;
        else next.stroke = cmd.style.stroke;
      }
      if (cmd.style.strokeWidth !== undefined) {
        prev.strokeWidth = curShape.strokeWidth ?? null;
        if (cmd.style.strokeWidth === null) delete next.strokeWidth;
        else next.strokeWidth = cmd.style.strokeWidth;
      }
      // Which icon it is, for a shape that is one.
      if (cmd.style.icon !== undefined) {
        if (!curShape.icon) throw new Error(`element ${cmd.id} is not an icon`);
        prev.icon = curShape.icon;
        next.icon = cmd.style.icon;
      }
      el.shape = next;
      markStyleCustomized(scene, el);
      return { type: "element.setStyle", id: cmd.id, style: prev };
    }
    case "element.setTextStyle": {
      const el = findElement(scene, cmd.id);
      if (!el) throw new Error(`unknown element ${cmd.id}`);
      if (el.kind !== "text") throw new Error(`element ${cmd.id} is not text`);
      assertEditable(el);
      // Restore path (the inverse): wholesale prior paragraphs.
      if ("paragraphs" in cmd) {
        const before = el.paragraphs;
        el.paragraphs = (cmd as ElementSetTextStyleInverse).paragraphs;
        markFormatCustomized(scene, el);
        return { type: "element.setTextStyle", id: cmd.id, paragraphs: before };
      }
      const forward = cmd as ElementSetTextStyle;
      const paras = el.paragraphs ?? [];
      if (forward.paragraphIndex !== undefined && (forward.paragraphIndex < 0 || forward.paragraphIndex >= paras.length)) {
        throw new Error(`paragraph ${forward.paragraphIndex} out of range for element ${cmd.id}`);
      }
      if (forward.range) {
        const len = (paras[forward.paragraphIndex as number]?.runs ?? []).reduce((n, r) => n + (r.text ?? "").length, 0);
        if (forward.range.end > len) throw new Error(`range ends past paragraph ${forward.paragraphIndex} of element ${cmd.id}`);
      }
      const prev = el.paragraphs;
      el.paragraphs = styleParagraphs(paras, forward);
      markFormatCustomized(scene, el);
      return { type: "element.setTextStyle", id: cmd.id, paragraphs: prev };
    }
    case "element.setChartData": {
      const el = findElement(scene, cmd.id);
      if (!el) throw new Error(`unknown element ${cmd.id}`);
      if (el.kind !== "chart") throw new Error(`element ${cmd.id} is not a chart`);
      assertEditable(el);
      // Restore path (the inverse, keyed by priorChart): wholesale
      // prior chart, validated like any payload (§11 — a directly
      // submitted restore faces the same semantic gate).
      if ("priorChart" in cmd) {
        const restore = (cmd as ElementSetChartDataInverse).priorChart;
        assertChartPayload(restore.chartKind, restore.categories, restore.series, String(cmd.id));
        const beforeChart = el.chart;
        el.chart = { ...(el.chart ?? {}), chartKind: restore.chartKind, categories: [...restore.categories], series: restore.series.map((s) => ({ name: s.name, values: [...s.values] })) };
        markDataCustomized(scene, el);
        return {
          type: "element.setChartData",
          id: cmd.id,
          priorChart: {
            chartKind: (beforeChart?.chartKind ?? "bar") as ChartKind,
            categories: [...(beforeChart?.categories ?? [])],
            series: (beforeChart?.series ?? []).map((s) => ({ name: s.name, values: [...s.values] })),
          },
        };
      }
      const forward = cmd as ElementSetChartData;
      const cur = el.chart ?? { chartKind: "bar" as ChartKind, categories: [] as string[], series: [] as ChartSeriesInput[] };
      const nextKind = forward.chart.chartKind ?? (cur as { chartKind?: ChartKind }).chartKind ?? "bar";
      const nextCats = forward.chart.categories ?? [...((cur as { categories?: string[] }).categories ?? [])];
      const nextSeries = (forward.chart.series ?? (cur as { series?: ChartSeriesInput[] }).series ?? []).map((s) => ({ name: s.name, values: [...s.values] }));
      assertChartPayload(nextKind, nextCats, nextSeries, String(cmd.id));
      const prevChart = el.chart;
      el.chart = {
        ...(el.chart ?? {}),
        chartKind: nextKind,
        categories: nextCats,
        series: nextSeries,
      };
      markDataCustomized(scene, el);
      return {
        type: "element.setChartData",
        id: cmd.id,
        priorChart: {
          chartKind: (prevChart?.chartKind ?? "bar") as ChartKind,
          categories: [...(prevChart?.categories ?? [])],
          series: (prevChart?.series ?? []).map((s) => ({ name: s.name, values: [...s.values] })),
        },
      };
    }
    case "element.setTableData": {
      const el = findElement(scene, cmd.id);
      if (!el) throw new Error(`unknown element ${cmd.id}`);
      if (el.kind !== "table") throw new Error(`element ${cmd.id} is not a table`);
      assertEditable(el);
      // Restore path (the inverse, keyed by priorRows): wholesale
      // prior matrix, validated like any payload (§11).
      if ("priorRows" in cmd) {
        const restore = (cmd as ElementSetTableDataInverse).priorRows;
        assertTableMatrix(restore, String(cmd.id));
        const beforeRows = el.table?.rows;
        el.table = { ...(el.table ?? { rows: [] }), rows: restore.map((r) => [...r]) };
        markTableCustomized(scene, el);
        return {
          type: "element.setTableData",
          id: cmd.id,
          priorRows: (beforeRows ?? []).map((r) => [...r]),
        };
      }
      const forward = cmd as ElementSetTableData;
      const nextRows = (forward.table.rows ?? []).map((r) => [...r]);
      assertTableMatrix(nextRows, String(cmd.id));
      const prevRows = el.table?.rows;
      el.table = { ...(el.table ?? { rows: [] }), rows: nextRows };
      markTableCustomized(scene, el);
      return {
        type: "element.setTableData",
        id: cmd.id,
        priorRows: (prevRows ?? []).map((r) => [...r]),
      };
    }
    case "element.setImage": {
      const el = findElement(scene, cmd.id);
      if (!el) throw new Error(`unknown element ${cmd.id}`);
      if (el.kind !== "image") throw new Error(`element ${cmd.id} is not an image`);
      assertEditable(el);
      const prior = { ...(el.image ?? { src: "", alt: "" }) };
      const next = "priorImage" in cmd ? cmd.priorImage : cmd.image;
      el.image = { ...next };
      markDataCustomized(scene, el);
      return { type: "element.setImage", id: cmd.id, priorImage: prior };
    }
    case "element.updateText": {
      const el = findElement(scene, cmd.id);
      if (!el) throw new Error(`unknown element ${cmd.id}`);
      if (el.kind !== "text") throw new Error(`element ${cmd.id} is not text`);
      assertEditable(el);
      const prev = { paragraphs: el.paragraphs };
      el.paragraphs = cmd.paragraphs;
      markContentCustomized(scene, el);
      return { type: "element.updateText", id: cmd.id, ...prev };
    }
    case "element.add": {
      // A new element lands on top: compiled slides rank in steps of ten, so
      // the element count alone would slide it under the compiled content.
      const top = scene.elements.reduce((m, e) => Math.max(m, e.z ?? 0), -1) + 1;
      const el: SceneElement = { id: cmd.element.id ?? humanId(), provenance: "human", z: top, ...cmd.element };
      // Explicit index restores exact position on undo-delete; the
      // default appends. Out-of-range indices clamp to the end.
      const at = cmd.index === undefined ? scene.elements.length : Math.max(0, Math.min(cmd.index, scene.elements.length));
      scene.elements.splice(at, 0, el);
      if (scene.layoutState === "managed") scene.layoutState = "customized";
      return { type: "element.delete", id: el.id };
    }
    case "element.delete": {
      const i = scene.elements.findIndex((e) => e.id === cmd.id);
      if (i < 0) throw new Error(`unknown element ${cmd.id}`);
      if (scene.elements[i].locked) throw new Error(`element ${cmd.id} is locked`);
      const [removed] = scene.elements.splice(i, 1);
      if (scene.layoutState === "managed") scene.layoutState = "customized";
      return { type: "element.add", element: removed, index: i };
    }
    case "element.reorder": {
      const i = scene.elements.findIndex((e) => e.id === cmd.id);
      if (i < 0) {
        if (!findElement(scene, cmd.id)) throw new Error(`unknown element ${cmd.id}`);
        throw new Error(`element ${cmd.id} lives inside a group — reorder the group unit instead`);
      }
      const el = scene.elements[i];
      assertEditable(el);
      const [removed] = scene.elements.splice(i, 1);
      const at = Math.max(0, Math.min(cmd.toIndex, scene.elements.length));
      scene.elements.splice(at, 0, removed);
      // z is the rank both projections sort by: rewrite the whole
      // top level so the array and the ranks say the same thing.
      scene.elements.forEach((e, zi) => {
        e.z = zi;
      });
      markCustomized(scene, removed);
      return { type: "element.reorder", id: cmd.id, toIndex: i };
    }
    case "element.setLook": {
      const el = findElement(scene, cmd.id);
      if (!el) throw new Error(`unknown element ${cmd.id}`);
      assertEditable(el);
      const prior: Record<string, unknown> = {};
      for (const [key, value] of Object.entries(cmd.look)) {
        if (value === undefined) continue;
        const own = key === "opacity" || key === "shadow" || key === "entrance", chart = key === "colors";
        if (!own && el.kind !== (chart ? "chart" : "table")) throw new Error(`element ${cmd.id} (${el.kind}) has no ${key}`);
        if (key === "entrance" && !scene.elements.includes(el)) throw new Error(`element ${cmd.id} comes in with the group it is in`);
        const at = (own ? el : chart ? (el.chart = { ...el.chart! }) : ((el.table = { ...el.table! }).layout = { ...el.table!.layout })) as Record<string, unknown>;
        prior[key] = at[key] ?? null;
        if (value === null) delete at[key];
        else at[key] = structuredClone(value);
      }
      if (Object.keys(prior).some((k) => k !== "entrance")) markStyleCustomized(scene, el);
      return { type: "element.setLook", id: cmd.id, look: prior as ElementLook };
    }
    case "element.setRotation": {
      const el = findElement(scene, cmd.id);
      if (!el) throw new Error(`unknown element ${cmd.id}`);
      if (el.kind !== "text" && el.kind !== "shape" && el.kind !== "image") {
        throw new Error(`element ${cmd.id} (${el.kind}) does not rotate`);
      }
      assertEditable(el);
      const prev = el.rotation ?? 0;
      // Normalised to (-180, 180] so undo and comparisons stay exact;
      // upright is absence, like every other default in the scene.
      let r = Math.round((((cmd.rotation % 360) + 540) % 360 - 180) * 10) / 10;
      if (r === -180) r = 180;
      if (r === 0) delete el.rotation;
      else el.rotation = r;
      markCustomized(scene, el);
      return { type: "element.setRotation", id: cmd.id, rotation: prev };
    }
    case "element.setLocked": {
      const el = findElement(scene, cmd.id);
      if (!el) throw new Error(`unknown element ${cmd.id}`);
      // The header, the emblem and the footer come locked so nothing moves
      // them by accident; a person who unlocks one makes it their own. No
      // tool the Assistant has can lock or unlock.
      const prev = el.locked === true;
      // Absence and false read identically everywhere; normalize to
      // absence so undo and re-show comparisons stay byte-exact.
      if (cmd.locked) el.locked = true;
      else delete el.locked;
      markCustomized(scene, el, false);
      return { type: "element.setLocked", id: cmd.id, locked: prev };
    }
    case "element.setVisibility": {
      const el = findElement(scene, cmd.id);
      if (!el) throw new Error(`unknown element ${cmd.id}`);
      assertEditable(el);
      const prev = el.hidden === true;
      if (cmd.hidden) el.hidden = true;
      else delete el.hidden;
      markCustomized(scene, el, false);
      return { type: "element.setVisibility", id: cmd.id, hidden: prev };
    }
  }
}

// Deck-level ops shared with slide add/delete/duplicate/reorder. These are
// pure functions over a scenes array so the UI and the agent use one path.
export function insertScene(scenes: SlideScene[], scene: SlideScene, index: number = scenes.length): SlideScene[] {
  const next = [...scenes];
  next.splice(index, 0, scene);
  return next;
}

export function deleteScene(scenes: SlideScene[], id: string): SlideScene[] {
  if (scenes.length <= 1) throw new Error("a deck must keep at least one slide");
  return scenes.filter((s) => s.id !== id);
}

// Every identity in a deck, slides and nested group children
// alike: the collision domain for duplication.
function deckIds(scenes: SlideScene[]): Set<string> {
  const out = new Set<string>();
  const walk = (els: SceneElement[]): void => {
    for (const el of els ?? []) {
      out.add(el.id);
      walk(el.group?.children ?? []);
    }
  };
  for (const s of scenes) {
    out.add(s.id);
    walk(s.elements);
  }
  return out;
}

// Deterministic copy numbering per base slide: `X-copy`,
// `X-copy-2`, … Derooting first keeps duplicate-of-duplicate on
// the same readable sequence instead of stacking `-copy-copy`.
// Pure over the deck, so the adapter can predict the engine's
// choice on identical state (and retry on divergence).
export function planDuplicateId(scenes: SlideScene[], id: string): string {
  const base = id.replace(/-copy(-\d+)?$/, "");
  const taken = deckIds(scenes);
  if (!taken.has(`${base}-copy`)) return `${base}-copy`;
  let n = 2;
  while (taken.has(`${base}-copy-${n}`)) n++;
  return `${base}-copy-${n}`;
}

export function duplicateScene(scenes: SlideScene[], id: string): { scenes: SlideScene[]; id: string } {
  const i = scenes.findIndex((s) => s.id === id);
  if (i < 0) throw new Error(`unknown slide ${id}`);
  const taken = deckIds(scenes);
  // Deep independence: structured clone, then EVERY element id —
  // including nested group children — remapped against the live
  // deck domain, so no identity survives twice and a second
  // duplication can never collide with the first.
  const copy: SlideScene = JSON.parse(JSON.stringify(scenes[i]));
  const fresh = (oldId: string): string => {
    const base = oldId.replace(/-copy(-\d+)?$/, "");
    if (!taken.has(`${base}-copy`)) {
      taken.add(`${base}-copy`);
      return `${base}-copy`;
    }
    let n = 2;
    while (taken.has(`${base}-copy-${n}`)) n++;
    taken.add(`${base}-copy-${n}`);
    return `${base}-copy-${n}`;
  };
  const mapped = new Map<string, string[]>();
  const remap = (els: SceneElement[]): void => {
    for (const el of els ?? []) {
      const oldId = el.id;
      el.id = fresh(oldId);
      mapped.set(oldId, [...(mapped.get(oldId) ?? []), el.id]);
      // The copy is human-owned work: compiler provenance would let
      // a future regeneration reconcile it as the original's
      // semantic twin. Locked chrome keeps its provenance — it is
      // institutional marks, not authored content.
      if (!el.locked && el.provenance === "compiler") el.provenance = "human";
      remap(el.group?.children ?? []);
    }
  };
  remap(copy.elements);
  const newId = planDuplicateId(scenes, id);
  taken.add(newId);
  copy.id = newId;
  const citationIds = new Set(scenes.flatMap(s => (s.citations ?? []).map(c => c.id)));
  for (const c of copy.citations ?? []) {
    c.id = remintCitationId(c.id, citationIds);
    if (c.target.slideId !== id) continue;
    if (c.target.kind === "slide") c.target.slideId = newId;
    else {
      const matches = mapped.get(c.target.elementId);
      if (matches?.length !== 1) continue;
      c.target = { kind: "element", slideId: newId, elementId: matches[0] };
    }
  }
  // A duplicated slide is human-arranged by definition; a managed
  // source stays managed only when already hands-off.
  if (copy.layoutState === "managed") copy.layoutState = "customized";
  const next = [...scenes];
  next.splice(i + 1, 0, copy);
  return { scenes: next, id: newId };
}

// Narrow layout-ownership transition for the Detach action:
// managed/customized become hands-off; detached stays detached
// (a no-op the engine backstop reports). No reattach path is
// exposed — only undo restores the prior state, through the
// synthesized inverse below (see the engine's slide handling).
export function setSlideLayoutState(
  scenes: SlideScene[],
  id: string,
  layoutState: SlideScene["layoutState"],
): SlideScene[] {
  if (layoutState !== "managed" && layoutState !== "customized" && layoutState !== "detached") {
    throw new Error(`unknown layout state ${layoutState}`);
  }
  const i = scenes.findIndex((s) => s.id === id);
  if (i < 0) throw new Error(`unknown slide ${id}`);
  return scenes.map((s, si) => (si === i ? { ...s, layoutState } : s));
}

export function reorderScene(scenes: SlideScene[], id: string, toIndex: number): SlideScene[] {
  const from = scenes.findIndex((s) => s.id === id);
  if (from < 0) throw new Error(`unknown slide ${id}`);
  const next = scenes.filter((s) => s.id !== id);
  next.splice(Math.max(0, Math.min(toIndex, next.length)), 0, scenes[from]);
  return next;
}

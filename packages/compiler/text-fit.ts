// Fits text into the box a layout gave it. It only makes text smaller, never
// cuts it, and never moves the box. What does not fit at the smallest readable
// size is reported.

import { fitOneLine, fitStyledStack, fitLineHeight, uniformFloorBound, heightOf, lineCount, measure, wordFragments, type FitStyle, type StyledStackItem } from "../core/fit.ts";
import type { SceneElement, Paragraph } from "../model/scene.generated.ts";
import type { DesignSystem } from "../model/design.generated.ts";
import { resolveRunStyle } from "./typography.ts";

export interface FitDiagnostic {
  slideId: string;
  elementId: string;
  semanticRef?: string;
  role: string;
  kind: "floor-hit" | "word-floor-hit" | "table-cell-overflow" | "chart-label-overflow" | "chart-fallback-table";
  message: string;
}

export interface RoleRun {
  text: string;
  role: string;
  size?: number;
  color?: string;
  bold?: boolean;
  italic?: boolean;
  family?: string;
  weight?: number;
  tracking?: number;
  line?: number;
  transform?: "upper";
}

export interface RoleParagraph {
  runs: RoleRun[];
  align?: "left" | "center" | "right";
  bullet?: boolean;
  spaceBefore?: number;
}

export interface FitBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

// Fraction of an allocated region below which frameless text
// recenters instead of top-anchoring. Dense regions keep
// byte-identical geometry: the threshold only fires on sparse ones.
const SPARSE_CENTER_THRESHOLD = 0.5;
// Slack absorbing measurement-heuristic mismatch so a centered box
// still seats its content at nominal size with no new diagnostics.
const SPARSE_CENTER_SLACK = 0.25;

export interface TableCellMeasure {
  lines: number;
  lineH: number;
  needH: number;
  word: string | null;
  wordW: number;
}

// How tall a cell's text is. Each hard-broken line wraps on its own and an empty
// one still takes a line. A word wider than the column is reported, never
// broken.
export function measureTableCells(
  design: DesignSystem,
  rows: string[][],
  header: boolean,
  colWidths: number[],
  padding: number,
): TableCellMeasure[][] {
  const bodySize = design.roles.body?.size ?? 13;
  const bodyStyle = resolveRunStyle(design, "body", {}).fit;
  // Headers render bold, so demand measures the bold advance rather
  // than the regular one it would otherwise underestimate.
  const headStyle = resolveRunStyle(design, "body", { weight: 700, size: bodySize }).fit;
  return rows.map((row, ri) => {
    const isHeader = header && ri === 0;
    const style = isHeader ? headStyle : bodyStyle;
    const lineH = style.size / 72 * (style.line ?? 1.35);
    return colWidths.map((cw, ci) => {
      const cellW = Math.max(0.1, cw - 2 * padding);
      let lines = 0;
      let word: string | null = null;
      let wordW = 0;
      for (const segment of String(row[ci] ?? "").split("\n")) {
        lines += Math.max(1, lineCount(segment, cellW, style));
        for (const w of segment.split(/\s+/).filter(Boolean)) {
          // Fragments, not whole hyphenated tokens: the longest
          // fragment that cannot fit is the true offender.
          for (const frag of wordFragments(w)) {
            const fw = measure(frag, style);
            if (fw > cellW && (word === null || frag.length > word.length)) {
              word = frag;
              wordW = fw;
            }
          }
        }
      }
      return { lines, lineH, needH: lines * lineH + 2 * padding, word, wordW };
    });
  });
}

// Wrapped line count for chart legend entries at the caption
// metrics both renderers share. Measurement only; the capacity
// verdict belongs to the compiler.
export function measureLegendLines(design: DesignSystem, names: string[], width: number): { lines: number; lineH: number } {
  const { fit } = resolveRunStyle(design, "caption", {});
  const lineH = fit.size / 72 * (fit.line ?? 1.35);
  const lines = names.reduce((n, name) => n + Math.max(1, lineCount(name, Math.max(0.5, width), fit)), 0);
  return { lines, lineH };
}

// Inches of space between paragraphs. None is drawn above the first.
const spaceIn = (paras: readonly { spaceBefore?: number }[]): number =>
  paras.slice(1).reduce((n, p) => n + (p.spaceBefore ?? 0), 0) / 72;

// Space between points as a share of their size, and the least worth drawing.
export const POINT_GAP = 0.6, POINT_GAP_WIDE = 1.25;
const POINT_GAP_MIN = 2;

// A list whose region has room left over is drawn with space between its
// points, so where one ends is seen before it is read. Room only: the space
// is what the text leaves, never a reason to set it smaller.
export function spacedPoints(design: DesignSystem, region: FitBox, paras: RoleParagraph[]): RoleParagraph[] {
  if (paras.length < 2) return paras;
  const room = region.h - nominalContentHeight(design, paras, region.w) - SPARSE_CENTER_SLACK;
  const size = Math.max(...paras.flatMap((p) => p.runs.map((r) => resolveRunStyle(design, r.role, r).run.size)));
  // A few short points are spread wider, over a slide they would leave empty.
  const share = (room * 72) / (paras.length - 1), wide = Math.max(size * POINT_GAP, Math.min(size * POINT_GAP_WIDE, share * 0.6));
  const gap = Math.round(Math.min(wide, share) * 10) / 10;
  return gap < POINT_GAP_MIN ? paras : paras.map((p) => ({ ...p, spaceBefore: gap }));
}

// How tall these paragraphs are at full size, each measured by its largest run,
// so a layout can size its regions before the text is fitted.
export function nominalContentHeight(design: DesignSystem, paras: RoleParagraph[], width: number): number {
  let total = spaceIn(paras);
  for (const p of paras) {
    let best: { size: number; fit: FitStyle } | null = null;
    for (const r of p.runs) {
      const { run, fit } = resolveRunStyle(design, r.role, r);
      if (!best || run.size > best.size) best = { size: run.size, fit };
    }
    if (!best) continue;
    total += heightOf(p.runs.map((r) => r.text).join(""), width, best.fit, best.fit.line ?? 1.35);
  }
  return total;
}

// Centres short text in its region before it is fitted, so what is measured is
// what is drawn. The caller decides which text may be centred.
export function centerSparseBox(design: DesignSystem, region: FitBox, paras: RoleParagraph[]): FitBox {
  const contentH = nominalContentHeight(design, paras, region.w);
  if (!(contentH > 0) || contentH + SPARSE_CENTER_SLACK >= SPARSE_CENTER_THRESHOLD * region.h) {
    return region;
  }
  const h = contentH + SPARSE_CENTER_SLACK;
  return { ...region, y: region.y + (region.h - h) / 2, h };
}

export type FitPolicy = "wrap" | "one-line" | "stat";

interface StyledRun {
  text: string;
  role: string;
  style: FitStyle;
  size: number;
  color: string;
  family: string;
  weight: number;
  tracking: number;
  line: number;
  transform?: "upper";
  bold?: boolean;
  italic?: boolean;
}

interface StyledPara {
  runs: StyledRun[];
  align?: "left" | "center" | "right";
  bullet?: boolean;
  spaceBefore?: number;
}

function styleRuns(
  design: DesignSystem,
  paragraphs: RoleParagraph[],
): StyledPara[] {
  return paragraphs.map((p) => ({
    runs: p.runs.map((r) => {
      const { run, fit } = resolveRunStyle(design, r.role, r);
      return {
        text: r.text,
        role: r.role,
        style: fit,
        size: run.size,
        color: run.color,
        family: run.family,
        weight: run.weight,
        tracking: run.tracking,
        line: run.line,
        ...(run.transform !== undefined ? { transform: run.transform } : {}),
        ...(run.bold !== undefined ? { bold: run.bold } : {}),
        ...(run.italic !== undefined ? { italic: run.italic } : {}),
      };
    }),
    ...(p.align !== undefined ? { align: p.align } : {}),
    ...(p.bullet !== undefined ? { bullet: p.bullet } : {}),
    ...(p.spaceBefore !== undefined ? { spaceBefore: p.spaceBefore } : {}),
  }));
}

function paraText(p: StyledPara): string {
  return p.runs.map((r) => r.text).join("");
}

function allWords(paras: StyledPara[]): { word: string; style: FitStyle }[] {
  const out: { word: string; style: FitStyle }[] = [];
  for (const p of paras) {
    for (const r of p.runs) {
      for (const word of r.text.split(/\s+/).filter(Boolean)) {
        out.push({ word, style: r.style });
      }
    }
  }
  return out;
}

function emitDiagnostic(
  sink: FitDiagnostic[],
  slideId: string,
  elementId: string,
  semanticRef: string | undefined,
  role: string,
  kind: FitDiagnostic["kind"],
  message: string,
): void {
  const diag: FitDiagnostic = { slideId, elementId, role, kind, message };
  if (semanticRef !== undefined) diag.semanticRef = semanticRef;
  if (!sink.some((d) => d.elementId === elementId && d.kind === kind && d.message === message)) {
    sink.push(diag);
  }
}

function drainEvents(
  sink: FitDiagnostic[],
  slideId: string,
  elementId: string,
  semanticRef: string | undefined,
  role: string,
  kind: FitDiagnostic["kind"],
  events: string[],
): void {
  for (const message of events) emitDiagnostic(sink, slideId, elementId, semanticRef, role, kind, message);
}

const round1 = (n: number): number => Math.round(n * 10) / 10;

// A paragraph with several runs is measured by its largest one. The smallest
// allowed size is still checked for every run (uniformFloorBound).
function paraStyle(p: StyledPara): StyledRun | null {
  let best: StyledRun | null = null;
  for (const r of p.runs) {
    if (!best || r.size > best.size) best = r;
  }
  return best;
}

function stackItems(paras: StyledPara[]): StyledStackItem[] {
  const items: StyledStackItem[] = [];
  for (const p of paras) {
    const rep = paraStyle(p);
    if (!rep) continue;
    items.push({
      text: paraText(p),
      style: rep.style,
      runStyles: p.runs.map((r) => r.style),
    });
  }
  return items;
}

function runStylesOf(paras: StyledPara[]): FitStyle[] {
  return paras.flatMap((p) => p.runs.map((r) => r.style));
}

interface ScalePart {
  scale: number;
  role: string;
  // Deterministic overflow label, e.g. word "budget…".
  label: string;
}

// Combine independently fitted components (stack, word guard,
// vertical) under one shared scale that cannot cross the element
// floor bound. Components the bound overrules overflow by
// construction, so each one diagnoses instead of failing silently.
function resolveUniformScale(
  bound: number,
  parts: ScalePart[],
  slideId: string,
  elementId: string,
  semanticRef: string | undefined,
  sink: FitDiagnostic[],
): number {
  let scale = 1;
  for (const p of parts) scale = Math.min(scale, p.scale);
  scale = Math.max(bound, scale);
  for (const p of parts) {
    if (p.scale < scale - 1e-9) {
      emitDiagnostic(sink, slideId, elementId, semanticRef, p.role, "floor-hit",
        `${p.role} ${p.label} overflows at the uniform floor scale (kept readable, not shrunk)`);
    }
  }
  return scale;
}

function shortWord(word: string): string {
  return word.length > 32 ? `${word.slice(0, 32)}…` : word;
}

function applyScale(paras: StyledPara[], scale: number): Paragraph[] {
  return paras.map((p) => ({
    runs: p.runs.map((r) => {
      const out: Paragraph["runs"][number] = {
        text: r.text,
        size: round1(r.size * scale),
        color: r.color,
        role: r.role,
        family: r.family,
        weight: r.weight,
        tracking: r.tracking,
        line: r.line,
      };
      if (r.transform !== undefined) out.transform = r.transform;
      if (r.bold !== undefined) out.bold = r.bold;
      if (r.italic !== undefined) out.italic = r.italic;
      return out;
    }),
    ...(p.align !== undefined ? { align: p.align } : {}),
    ...(p.bullet !== undefined ? { bullet: p.bullet } : {}),
    ...(p.spaceBefore !== undefined ? { spaceBefore: p.spaceBefore } : {}),
  }));
}

interface WordPart extends ScalePart {
  word: string;
}

function wordGuardParts(
  paras: StyledPara[],
  width: number,
  sink: FitDiagnostic[],
  slideId: string,
  elementId: string,
  semanticRef: string | undefined,
): WordPart[] {
  const parts: WordPart[] = [];
  for (const { word, style } of allWords(paras)) {
    const events: string[] = [];
    const s = fitOneLine(word, width, style, { events });
    drainEvents(sink, slideId, elementId, semanticRef, style._role ?? "text", "word-floor-hit", events);
    parts.push({ scale: s, role: style._role ?? "text", label: `word "${shortWord(word)}"`, word });
  }
  return parts;
}

// Paragraph-aware wrap fit: every paragraph measured with the style
// actually drawn for it (fitStyledStack), longest-word guard per
// word style, one uniform scale under the strongest floor ratio
// across every run. No floor/step/min arithmetic lives here.
function fitWrap(
  paras: StyledPara[],
  box: FitBox,
  slideId: string,
  elementId: string,
  semanticRef: string | undefined,
  sink: FitDiagnostic[],
): Paragraph[] {
  if (!paras.length) return [];
  const items = stackItems(paras);
  const bound = uniformFloorBound(runStylesOf(paras));
  const parts: ScalePart[] = [];
  if (items.length) {
    const wrapEvents: string[] = [];
    const stackScale = fitStyledStack(items, box.w, Math.max(0.1, box.h - spaceIn(paras)), { events: wrapEvents });
    const firstPara = paras.find((p) => p.runs.length > 0);
    const repRole = (firstPara && paraStyle(firstPara)?.role) ?? "text";
    drainEvents(sink, slideId, elementId, semanticRef, repRole, "floor-hit", wrapEvents);
    parts.push({ scale: stackScale, role: repRole, label: "paragraph stack" });
  }
  for (const w of wordGuardParts(paras, box.w, sink, slideId, elementId, semanticRef)) {
    parts.push(w);
  }
  if (!parts.length) return applyScale(paras, 1);
  const scale = resolveUniformScale(bound, parts, slideId, elementId, semanticRef, sink);
  return applyScale(paras, scale);
}

function fitOneLineEl(
  paras: StyledPara[],
  box: FitBox,
  slideId: string,
  elementId: string,
  semanticRef: string | undefined,
  sink: FitDiagnostic[],
): Paragraph[] {
  if (!paras.length) return [];
  const bound = uniformFloorBound(runStylesOf(paras), { min: 0.5 });
  const parts: ScalePart[] = [];
  for (const p of paras) {
    for (const r of p.runs) {
      const events: string[] = [];
      const s = fitOneLine(r.text || " ", box.w, r.style, { events });
      drainEvents(sink, slideId, elementId, semanticRef, r.role, "word-floor-hit", events);
      parts.push({ scale: s, role: r.role, label: `run "${shortWord(r.text || " ")}"` });
    }
  }
  // One line still owns vertical space: every run's line must fit
  // the box height under the same shrink-stop semantics as the width
  // fit. The tightest vertical budget wins, floor-safe like the rest.
  for (const p of paras) {
    for (const r of p.runs) {
      const vEvents: string[] = [];
      const vScale = fitLineHeight(r.style, box.h, { events: vEvents });
      drainEvents(sink, slideId, elementId, semanticRef, r.role, "floor-hit", vEvents);
      parts.push({ scale: vScale, role: r.role, label: "line height" });
    }
  }
  if (!parts.length) return applyScale(paras, 1);
  const scale = resolveUniformScale(bound, parts, slideId, elementId, semanticRef, sink);
  return applyScale(paras, scale);
}

// Stat elements carry two typographic hierarchies: the value (stat
// role, one line) and the label (body/caption role, may wrap). A long
// label must not force the numeric value down to body size, so each
// fits inside its own deterministic sub-budget of the element box.
function fitStat(
  paras: StyledPara[],
  box: FitBox,
  slideId: string,
  elementId: string,
  semanticRef: string | undefined,
  sink: FitDiagnostic[],
): Paragraph[] {
  if (paras.length < 2) return fitWrap(paras, box, slideId, elementId, semanticRef, sink);
  const [valuePara, ...labelParas] = paras;
  const valueRep = paraStyle(valuePara);
  const valueNominalH = valueRep ? (valueRep.size / 72) * (valueRep.style.line ?? 1) : 0.5;
  const valueH = Math.min(box.h * 0.62, valueNominalH + 0.12);
  const labelH = Math.max(0.15, box.h - valueH - 0.05);
  const valueBound = uniformFloorBound(valuePara.runs.map((r) => r.style), { min: 0.5 });
  const valueParts: ScalePart[] = [];
  for (const r of valuePara.runs) {
    const events: string[] = [];
    const s = fitOneLine(r.text || " ", box.w, r.style, { events });
    drainEvents(sink, slideId, elementId, semanticRef, r.role, "word-floor-hit", events);
    valueParts.push({ scale: s, role: r.role, label: `run "${shortWord(r.text || " ")}"` });
  }
  for (const r of valuePara.runs) {
    const vEvents: string[] = [];
    const vScale = fitLineHeight(r.style, valueH, { events: vEvents });
    drainEvents(sink, slideId, elementId, semanticRef, r.role, "floor-hit", vEvents);
    valueParts.push({ scale: vScale, role: r.role, label: "line height" });
  }
  const valueScale = valuePara.runs.length
    ? resolveUniformScale(valueBound, valueParts, slideId, elementId, semanticRef, sink)
    : 1;
  const labelBound = uniformFloorBound(runStylesOf(labelParas));
  const labelParts: ScalePart[] = [];
  const labelItems = stackItems(labelParas);
  if (labelItems.length && labelParas.some((p) => paraText(p).trim())) {
    const wrapEvents: string[] = [];
    const stackScale = fitStyledStack(labelItems, box.w, labelH, { events: wrapEvents });
    const firstLabel = labelParas.find((p) => p.runs.length > 0);
    const labelRepRole = (firstLabel && paraStyle(firstLabel)?.role) ?? "text";
    drainEvents(sink, slideId, elementId, semanticRef, labelRepRole, "floor-hit", wrapEvents);
    labelParts.push({ scale: stackScale, role: labelRepRole, label: "paragraph stack" });
  }
  for (const w of wordGuardParts(labelParas, box.w, sink, slideId, elementId, semanticRef)) {
    labelParts.push(w);
  }
  const labelScale = labelParts.length
    ? resolveUniformScale(labelBound, labelParts, slideId, elementId, semanticRef, sink)
    : 1;
  return [
    ...applyScale([valuePara], valueScale),
    ...applyScale(labelParas, labelScale),
  ];
}

interface FitCtxArgs {
  slideId: string;
  elementId: string;
  semanticRef: string | undefined;
  sink: FitDiagnostic[];
}

// One dispatch for every fit, fresh or refit: the stored/emitted
// policy decides the semantics, never IDs, text, sizes, or roles.
function fitWithPolicy(
  styled: StyledPara[],
  box: FitBox,
  policy: FitPolicy,
  ctx: FitCtxArgs,
): Paragraph[] {
  if (policy === "stat") {
    return fitStat(styled, box, ctx.slideId, ctx.elementId, ctx.semanticRef, ctx.sink);
  }
  if (policy === "one-line") {
    return fitOneLineEl(styled, box, ctx.slideId, ctx.elementId, ctx.semanticRef, ctx.sink);
  }
  return fitWrap(styled, box, ctx.slideId, ctx.elementId, ctx.semanticRef, ctx.sink);
}

export interface FittedTextInput {
  id: string;
  semanticRef?: string;
  box: FitBox;
  paragraphs: RoleParagraph[];
  z: number;
  slideId: string;
  policy?: FitPolicy;
  sink: FitDiagnostic[];
}

export function fittedTextEl(
  design: DesignSystem,
  input: FittedTextInput,
): SceneElement {
  const styled = styleRuns(design, input.paragraphs);
  const policy = input.policy ?? "wrap";
  const paragraphs = fitWithPolicy(styled, input.box, policy, {
    slideId: input.slideId, elementId: input.id, semanticRef: input.semanticRef, sink: input.sink,
  });
  const el: SceneElement = {
    id: input.id,
    kind: "text",
    x: input.box.x,
    y: input.box.y,
    w: input.box.w,
    h: input.box.h,
    z: input.z,
    provenance: "compiler",
    paragraphs,
    // Compiler/render metadata, not Layer-A intent: lets customized
    // recompilation refit with the same policy the fresh compile used.
    // Renderers ignore it.
    fitPolicy: policy,
  };
  if (input.semanticRef !== undefined) el.semanticRef = input.semanticRef;
  return el;
}

// Fits text again in a box a person changed, starting from its present size, and
// only smaller. The box is not touched. Text without a stored role is left
// alone.
export function refitTextEl(
  design: DesignSystem,
  el: SceneElement,
  slideId: string,
  sink: FitDiagnostic[],
): void {
  if (el.kind !== "text" || !el.paragraphs?.length) return;
  const styled: StyledPara[] = [];
  for (const p of el.paragraphs) {
    const runs: StyledRun[] = [];
    for (const r of p.runs) {
      if (!r.role) return;
      const { fit } = resolveRunStyle(design, r.role, {
        family: r.family,
        weight: r.weight,
        size: r.size ?? 12,
        tracking: r.tracking,
        line: r.line,
        transform: r.transform,
      });
      runs.push({
        text: r.text,
        role: r.role,
        style: fit,
        size: r.size ?? 12,
        color: (r.color ?? "111111").replace(/^#/, ""),
        family: r.family ?? "",
        weight: r.weight ?? 400,
        tracking: r.tracking ?? 0,
        line: r.line ?? 1.35,
        ...(r.transform !== undefined ? { transform: r.transform } : {}),
        ...(r.bold !== undefined ? { bold: r.bold } : {}),
        ...(r.italic !== undefined ? { italic: r.italic } : {}),
      });
    }
    styled.push({
      runs,
      ...(p.align !== undefined ? { align: p.align } : {}),
      ...(p.bullet !== undefined ? { bullet: p.bullet } : {}),
      ...(p.spaceBefore !== undefined ? { spaceBefore: p.spaceBefore } : {}),
    });
  }
  el.paragraphs = fitWithPolicy(styled, { x: el.x, y: el.y, w: el.w, h: el.h }, el.fitPolicy ?? "wrap", {
    slideId, elementId: el.id, semanticRef: el.semanticRef, sink,
  });
}

// A list item that carries its own marker ("1. ", "✓ ", "○ ") takes no dot
// beside it.
export const ownsMarker = (text: string): boolean => /^(?:\d{1,2}[.)]|\[\d{1,2}\]|[\u2713\u2714\u2717\u2718\u25CB\u2610\u2611])\s/.test(text);

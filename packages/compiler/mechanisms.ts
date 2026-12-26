// @forge/compiler — deterministic composition mechanisms (HOW).
// V2-3C planning decides WHAT strategy each slide uses; this module
// realizes the 12 selectable families as editable scene geometry from
// structured intent + plan + DesignSystem. No prose parsing, no model
// calls. V2-3E-3 emits locked chrome from an explicit adapter plan;
// content fitting stays V2-3E-1 behavior.
// Every authored block gets a primary semantic carrier; nothing is
// silently dropped. Deferred families (taper/timeline/set-overlap/
// term-glossary) are NOT implemented here.

import type { SlideIntent, ContentBlock } from "../model/intent.generated.ts";
import type { DesignSystem } from "../model/design.generated.ts";
import type { SlideScene, SceneElement } from "../model/scene.generated.ts";
import type { SlideCompositionPlan } from "./composition.ts";
import { SCENE_W, SCENE_H } from "../model/scene-constants.ts";
import { CONTENT_FOOTER_RESERVE } from "../core/chrome.ts";
import { fittedTextEl, ownsMarker, centerSparseBox, POINT_GAP, POINT_GAP_WIDE, spacedPoints, nominalContentHeight, measureTableCells, measureLegendLines, type FitDiagnostic, type FitPolicy, type RoleParagraph, type TableCellMeasure } from "./text-fit.ts";
import { measure, wordFragments } from "../core/fit.ts";
import { maxColumns, splitWidths } from "../core/table.ts";
import { chartSeries, contrast } from "../core/chartpalette.ts";
import { iconFor } from "../core/icons.ts";
import { isBeside } from "./layout-choice.js";
import { resolveRunStyle } from "./typography.ts";
import { emitChromeElements, type SlideChromePlan } from "./chrome.ts";
import { cardFillOf, sceneBackground, designForSurface, type SlideBackgrounds } from "./background.ts";

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface ParaRun {
  text: string;
  role: string;
  size?: number;
  color?: string;
  bold?: boolean;
  italic?: boolean;
}

interface Para {
  runs: ParaRun[];
  align?: "left" | "center" | "right";
  bullet?: boolean;
  spaceBefore?: number;
}

function contentBox(design: DesignSystem): Box & { bottom: number } {
  const m = design.grid.margins;
  const bottom = SCENE_H - m.bottom - CONTENT_FOOTER_RESERVE;
  return {
    x: m.left,
    y: m.top,
    w: SCENE_W - m.left - m.right,
    h: bottom - m.top,
    bottom,
  };
}

function roleSize(design: DesignSystem, role: string, fallback: number): number {
  return design.roles[role]?.size ?? fallback;
}

function ink(design: DesignSystem): string {
  return design.palette.ink.hex;
}

interface FitCtx {
  design: DesignSystem;
  slideId: string;
  sink: FitDiagnostic[];
  policy?: FitPolicy;
}

function fitOf(ctx: MechanismCtx): FitCtx {
  return { design: ctx.design, slideId: ctx.slide.id, sink: ctx.sink };
}

// Single choke point for compiler text: every kind:text element is
// resolved against its DesignSystem role and fitted inside its
// allocated box. Mechanisms own geometry; the fitter owns scale.
function textEl(
  id: string,
  semanticRef: string | undefined,
  box: Box,
  paragraphs: Para[],
  z: number,
  fit: FitCtx,
): SceneElement {
  return fittedTextEl(fit.design, {
    id,
    ...(semanticRef !== undefined ? { semanticRef } : {}),
    box,
    paragraphs: paragraphs as RoleParagraph[],
    z,
    slideId: fit.slideId,
    ...(fit.policy !== undefined ? { policy: fit.policy } : {}),
    sink: fit.sink,
  });
}

function shapeEl(
  id: string,
  semanticRef: string | undefined,
  box: Box,
  form: "rect" | "roundRect" | "ellipse",
  fill: string,
  z: number,
): SceneElement {
  return {
    id, kind: "shape", x: box.x, y: box.y, w: box.w, h: box.h, z,
    provenance: "compiler", ...(semanticRef !== undefined ? { semanticRef } : {}),
    shape: { form, fill },
  };
}

// Card tiles resolve the declared cardFill (with alpha) rather than
// the flat surface: translucent themes layer over their plate instead
// of covering it. Accent rules and tone rails keep shapeEl — they are
// signal, not surface, and never translucent.
function cardEl(
  id: string,
  semanticRef: string | undefined,
  box: Box,
  form: "rect" | "roundRect" | "ellipse",
  design: DesignSystem,
  z: number,
): SceneElement {
  const card = cardFillOf(design);
  return {
    id, kind: "shape", x: box.x, y: box.y, w: box.w, h: box.h, z,
    provenance: "compiler", ...(semanticRef !== undefined ? { semanticRef } : {}),
    shape: {
      form, fill: card.hex,
      ...(card.alpha !== undefined && card.alpha < 1 ? { fillAlpha: card.alpha } : {}),
    },
  };
}

// Set large, a card's name has to stand out by more than its weight.
const NAMED_FROM = 18;
const labelSize = (design: DesignSystem, body: number, over: boolean): number =>
  over && body >= NAMED_FROM ? Math.max(body, Math.min(body + 4, roleSize(design, "heading", 30) * 0.86)) : body;

function blockParas(block: ContentBlock, design: DesignSystem): { paras: Para[]; policy: FitPolicy } {
  const inkColor = ink(design);
  const bodySize = roleSize(design, "body", 13);
  switch (block.kind) {
    case "list":
      return {
        paras: (block.items ?? []).map((item) => ({
          runs: [{ text: item, role: "body", size: bodySize, color: inkColor }],
          align: "left" as const,
          bullet: !ownsMarker(item),
        })),
        policy: "wrap",
      };
    case "stat":
      return {
        paras: [
          { runs: [{ text: block.value ?? "", role: "stat", bold: true, color: inkColor }], align: "left" as const },
          { runs: [{ text: block.label ?? "", role: "body", size: bodySize, color: inkColor }], align: "left" as const },
        ],
        policy: "stat",
      };
    case "quote":
      return {
        paras: [{ runs: [{ text: block.text ?? "", role: "body", size: bodySize, italic: true, color: inkColor }], align: "left" as const }],
        policy: "wrap",
      };
    default: {
      const paras: Para[] = [];
      if (block.label) paras.push({ runs: [{ text: block.label, role: "body", size: labelSize(design, bodySize, Boolean(block.text ?? block.items?.length)), bold: true, color: inkColor }], align: "left" as const });
      const body = block.text ?? (block.items ?? []).join("\n");
      if (body) paras.push({ runs: [{ text: body, role: "body", size: bodySize, color: inkColor }], align: "left" as const });
      if (!paras.length) paras.push({ runs: [{ text: "", role: "body", size: bodySize, color: inkColor }], align: "left" as const });
      return { paras, policy: "wrap" };
    }
  }
}

// Outside a card, where it heads the text, an icon stands beside it.
const ICON_SIDE = 0.36, ICON_ASIDE = 0.5;
const iconAside = (block: ContentBlock, width: number): number =>
  block.icon && block.kind === "text" && width >= 2.4 ? ICON_ASIDE : 0;

function iconEl(ctx: MechanismCtx, block: ContentBlock, x: number, y: number, side: number, z: number, ground: string): SceneElement {
  const { palette } = ctx.design;
  return {
    id: `${ctx.slide.id}:${block.id}:icon`, kind: "shape", x, y, w: side, h: side, z, provenance: "compiler", semanticRef: block.id,
    shape: { icon: iconFor(block.icon, `${block.label ?? ""} ${block.text ?? ""}`)!, stroke: contrast(palette.accent.hex, ground) >= 3 ? palette.accent.hex : ink(ctx.design) },
  };
}

function primaryId(slideId: string, blockId: string): string {
  return `${slideId}:${blockId}:content`;
}

// Vertical cell padding, in inches, shared by the table layout
// contract and both projections. Small enough to keep rows compact,
// large enough that glyphs never touch row rules.
const TABLE_CELL_PAD = 0.05;

// Resolved Layer-C table presentation. Mirrors the schema-backed
// SceneElement table layout field; renderers project it verbatim.
interface TableLayout {
  rowHeights: number[];
  colWidths: number[];
  headerFill: string;
  headerColor: string;
  headerSize: number;
  headerBold: boolean;
  bodyColor: string;
  bodySize: number;
  fontFamily: string;
  padding: number;
  gridColor: string;
}

// Per-cell capacity assessment, positioned by row and column.
// Measured facts come from the fitting layer; the compiler only
// assembles row heights and emits overflow diagnostics.
interface CellAssessment extends TableCellMeasure {
  row: number;
  col: number;
}

// Deterministic table layout: authored rows + allocated region +
// DesignSystem roles/palette in, resolved Layer-C presentation out.
// Every cell is measured at its resolved column width with its
// header/body metrics, so row heights are true wrapped heights —
// the shape PowerPoint's own wrapping converges to — rather than
// one-line guesses. Short tables shrink to their content; dense
// tables keep the full region with even rows, and the per-cell
// assessment lets the caller diagnose genuine overflow instead of
// silently squeezing. Cell values are never read, rounded,
// reordered, or reformatted here — only measured, never fitted:
// table text stays nominal and overflow diagnoses.
function tableLayout(
  design: DesignSystem,
  rows: string[][],
  header: boolean,
  region: Box,
): { height: number; layout: TableLayout; cells: CellAssessment[][]; natural: number } {
  const bodySize = roleSize(design, "body", 13);
  const cols = maxColumns(rows);
  const colWidths = splitWidths(region.w, cols);
  const layout: TableLayout = {
    rowHeights: [],
    colWidths,
    headerFill: cardFillOf(design).hex,
    headerColor: design.palette.ink.hex,
    headerSize: bodySize,
    headerBold: true,
    bodyColor: design.palette.ink.hex,
    bodySize,
    fontFamily: design.roles.body?.family ?? "",
    padding: TABLE_CELL_PAD,
    gridColor: design.palette.rule.hex,
  };
  const n = rows.length;
  if (n === 0) return { height: region.h, layout, cells: [], natural: region.h };
  const measured = measureTableCells(design, rows, header, colWidths, TABLE_CELL_PAD);
  const cells = measured.map((mrow, ri) => mrow.map((m, ci) => ({ row: ri, col: ci, ...m })));
  const needRows = cells.map((cs) => Math.max(...cs.map((c) => c.needH)));
  const natural = needRows.reduce((a, b) => a + b, 0);
  if (natural <= region.h) {
    layout.rowHeights = [...needRows];
    return { height: Math.max(0.05, natural), layout, cells, natural };
  }
  const each = region.h / n;
  layout.rowHeights = rows.map(() => each);
  // Exact-sum enforcement: fp division must not leave the contract
  // claiming a total the element box does not have.
  layout.rowHeights[n - 1] += region.h - layout.rowHeights.reduce((a, b) => a + b, 0);
  return { height: region.h, layout, cells, natural };
}

const round2 = (n: number): number => Math.round(n * 100) / 100;

function tableElement(
  id: string,
  semanticRef: string,
  box: Box,
  rows: string[][],
  header: boolean,
  z: number,
  design: DesignSystem,
  fit: { slideId: string; sink: FitDiagnostic[] },
): SceneElement {
  const { height, layout, cells } = tableLayout(design, rows, header, box);
  const shortToken = (t: string): string => (t.length > 32 ? `${t.slice(0, 32)}…` : t);
  for (const row of cells) {
    for (const c of row) {
      const role = c.row === 0 && header ? "header" : "body";
      // A word wider than its column breaks mid-word in PowerPoint
      // with no report from any fitter — every fragment fits. The
      // finding names the token so the author can shorten it.
      if (c.word !== null) {
        fit.sink.push({
          slideId: fit.slideId, elementId: id, semanticRef,
          role,
          kind: "table-cell-overflow",
          message: `table cell r${c.row + 1}c${c.col + 1} token "${shortToken(c.word)}" needs ${round2(c.wordW)}in in a ${round2(Math.max(0.1, layout.colWidths[c.col] - 2 * TABLE_CELL_PAD))}in column — shorten the token`,
        });
        continue;
      }
      // Height overflow fires only when the text itself exceeds
      // the row: padding squeeze is cosmetic (and PowerPoint
      // reflows wrapped rows regardless), while text past the row
      // is structural. This keeps dense-but-honest tables quiet.
      if (c.lines * c.lineH > (layout.rowHeights[c.row] ?? 0) + 1e-9) {
        fit.sink.push({
          slideId: fit.slideId, elementId: id, semanticRef,
          role,
          kind: "table-cell-overflow",
          message: `table cell r${c.row + 1}c${c.col + 1} needs ${round2(c.needH)}in for ${c.lines} lines, row has ${round2(layout.rowHeights[c.row] ?? 0)}in — cut cell copy`,
        });
      }
    }
  }
  return {
    id, kind: "table", x: box.x, y: box.y, w: box.w, h: height, z,
    provenance: "compiler", semanticRef,
    table: { rows: rows.map((r) => [...r]), header, layout },
  };
}

// The theme's own series colours, every one legible on the slide's ground.
// Deriving a ramp searches the hue circle, and one slide compiles several
// times while its size is chosen, so each palette is derived once.
const chartRamps = new Map<string, string[]>();
function chartColors(design: DesignSystem, count: number): [string, ...string[]] {
  const n = Math.min(12, Math.max(1, count));
  const palette = { accent: design.palette.accent.hex, accent_alt: design.palette.accentAlt.hex, bg: design.palette.bg.hex };
  const declared = design.chart?.series?.map((c) => c.hex);
  const key = JSON.stringify([palette, declared, n]);
  let ramp = chartRamps.get(key);
  if (!ramp) {
    ramp = chartSeries({ palette, tokens: declared?.length ? { chart: { series: declared } } : {} }, n).map((c) => c.replace(/^#/, "").toUpperCase());
    if (chartRamps.size > 200) chartRamps.clear();
    chartRamps.set(key, ramp);
  }
  return [...ramp] as [string, ...string[]];
}

// Primary semantic carrier for any block in a region. Every kind maps to
// a native editable element; this is the no-silent-loss guarantee.
function renderBlockPrimary(
  ctx: MechanismCtx,
  block: ContentBlock,
  region: Box,
  z: number,
  opts?: { sparse?: "center" | "top" },
): SceneElement {
  const design = ctx.design;
  const slideId = ctx.slide.id;
  const id = primaryId(slideId, block.id);
  const fitBase = { design, slideId, sink: ctx.sink };
  switch (block.kind) {
    case "image":
      return {
        id, kind: "image", x: region.x, y: region.y, w: region.w, h: region.h, z,
        provenance: "compiler", semanticRef: block.id,
        image: { src: block.src ?? "", alt: block.alt ?? "", ...(block.fit ? { fit: block.fit } : {}), ...(block.find && !block.src ? { find: { ...block.find } } : {}) },
      };
    case "chart": {
      const kind = chartKindFor(block);
      const series = block.series ?? [];
      if ((kind === "pie" || kind === "doughnut") && series.length > 1) {
        // Preservation fallback: native pie/doughnut charts carry a
        // single series (verified: multi-series pies collapse to one
        // <c:ser> in OOXML), so emitting a chart would silently drop
        // data in export. Emit the exact values as an editable table
        // instead — the same honest-fallback policy as data-table
        // scenes. Identity is unchanged (same id/semanticRef the
        // chart would carry); the diagnostic explains the swap.
        // Chart capacity rules do not apply to the table; its own
        // cell fitting diagnoses instead.
        fitBase.sink.push({
          slideId, elementId: id, semanticRef: block.id, role: "table",
          kind: "chart-fallback-table",
          message: `${kind} with ${series.length} series cannot keep every series in a native chart — exact values as an editable table`,
        });
        const header = ["", ...series.map((s) => s.name)];
        const rows = (block.categories ?? []).map((c, ci) => [c, ...series.map((s) => String(s.values[ci] ?? ""))]);
        return tableElement(id, block.id, region, [header, ...rows], true, z, design, fitBase);
      }
      const labels = chartLabelStyle(design, kind === "pie" || kind === "doughnut");
      assessChartCapacity(design, block, region, { slideId, elementId: id, semanticRef: block.id, sink: ctx.sink });
      return {
        id, kind: "chart", x: region.x, y: region.y, w: region.w, h: region.h, z,
        provenance: "compiler", semanticRef: block.id,
        chart: {
          chartKind: chartKindFor(block),
          categories: [...(block.categories ?? [])],
          series: (block.series ?? []).map((s) => ({ name: s.name, values: [...s.values] })),
          colors: chartColors(design, kind === "pie" || kind === "doughnut" ? block.categories?.length ?? 1 : series.length),
          labels,
        },
      };
    }
    case "table": {
      const table = tableElement(id, block.id, region, block.rows ?? [], block.header === true, z, design, { slideId, sink: ctx.sink });
      if (block.columnAlign?.length) table.table!.columnAlign = [...block.columnAlign];
      if (block.emphasisRows?.length) {
        table.table!.emphasisRows = [...block.emphasisRows];
        table.table!.layout!.emphasisColor = design.palette.accent.hex;
      }
      return table;
    }
    default: {
      const built = blockParas(block, design), policy = built.policy;
      // Only a slide's one list: two side by side would be spaced differently.
      const paras = block.kind === "list" && ctx.slide.blocks.filter((b) => b.kind === "list").length === 1
        ? spacedPoints(design, region, built.paras as RoleParagraph[]) as Para[] : built.paras;
      // A box no taller than its words, for frameless running text only. A
      // divider's stands in the middle; a content slide's starts where every
      // other slide's does, so nothing jumps from one slide to the next.
      // Stats keep their tile geometry; images, charts, and tables
      // never reach this branch. Measurement lives in text-fit.ts so
      // mechanisms never do height arithmetic for layout.
      const hug = opts?.sparse !== undefined &&
        (block.kind === "text" || block.kind === "list" || block.kind === "quote" || block.kind === "callout");
      const seated = hug ? centerSparseBox(design, region, paras as RoleParagraph[]) : region;
      const box = opts?.sparse === "top" ? { ...seated, y: region.y } : seated;
      return textEl(id, block.id, box, paras, z, { ...fitBase, policy });
    }
  }
}

// Deterministic caveat label from the authored enum. No invented prose:
// the label IS the semantic metadata, upper-cased for badge treatment.
export function caveatLabel(uncertainty: string): string {
  return uncertainty.toUpperCase().replace(/-/g, " ");
}

function toneFor(outcomeTreatments: { blockId: string; tone: string }[], block: ContentBlock): string {
  const t = outcomeTreatments.find((o) => o.blockId === block.id);
  return t?.tone ?? "neutral";
}

// Structural tone rail: cautionary content gets a narrow rule rail at
// the region's left edge instead of accent-forward treatment. The rail
// never covers content: it occupies a 0.08in edge band outside the
// content box. No red/green semantics, no factual rewrite.
// Balanced/neutral/affirming add no rail.

// Proportional space distribution that always yields finite, positive
// heights. Content may overflow its box textually (V2-3E fit exposes
// that); the compilePlannedSlide canvas clamp keeps every footprint
// in-bounds as a last resort.
function distribute(available: number, weights: number[], floor: number): number[] {
  if (!weights.length) return [];
  const total = weights.reduce((a, b) => a + b, 0) || 1;
  const shares = weights.map((w) => Math.max(floor, (available * w) / total));
  const sum = shares.reduce((a, b) => a + b, 0);
  if (sum <= available) return shares;
  return shares.map((s) => Math.max(0.2, (s / sum) * available));
}

// Heights that follow what each part says: its need and some air, so a card
// with little in it is a small card and not a tall empty one. When the parts
// need the whole space it is shared out by need instead.
const AIR = 1.18, AIR_MAX = 0.6;
function snug(available: number, needs: number[], floor: number, least = floor): number[] {
  const own = needs.map((n) => Math.max(least, Math.min(n * AIR, n + AIR_MAX)));
  return own.reduce((a, b) => a + b, 0) <= available ? own : distribute(available, needs, floor);
}

// Parts that say little still make a whole slide: they grow together towards
// this share of the room, and none past this many times what it needs, where
// it would be an empty box with a word in it.
const FILLS = 0.9, FILL_MOST = 2.3;
// Running text that leaves half the room is seated lower in it, by a share of
// what is spare. Less than that and it starts where every other slide does.
const lowered = (spare: number, share: number): number => (spare > 1.2 ? (spare - 0.6) * share : 0);
function filled(available: number, heights: number[], share = FILLS): number[] {
  const sum = heights.reduce((a, b) => a + b, 0), k = Math.min(share < 1 ? FILL_MOST : Infinity, (available * share) / Math.max(0.1, sum));
  return k > 1 ? heights.map((h) => h * k) : heights;
}

// Where a card's text starts, so what is spare stands above it as much as
// below: `need` is the measured demand, its planning slack included.
const cardInset = (h: number, need: number, least: number): number =>
  Math.max(least, (h - need + CAPACITY_SLACK) / 2);
// What stays clear below the text's box. A text with room around it is given
// that room, or the estimate that seated it would also call it too tight.
// A caveat keeps its margin: it stands at the foot of the card.
const cardFoot = (block: ContentBlock, inset: number, least: number, full: number): number => (inset > least && block.uncertainty === undefined ? 0.05 : full);

// Status badge band: authored implementation status reads as a
// small filled (implemented) or hollow (planned) square plus an
// eyebrow word in the block's own ink — distinguishable in
// monochrome by shape fill, never by color alone, and legible on
// any ground because word and mark outline use ink while only the
// implemented fill uses accent. Unspecified blocks get no badge
// and no reservation. The band is allocated before fitting like
// the caveat band; tone rails and caveats keep their edges.
const STATUS_H = 0.3;
const STATUS_GAP = 0.05;
const STATUS_MARK = 0.12;

function statusWord(status: "implemented" | "planned"): string {
  return status === "implemented" ? "Implemented" : "Planned";
}

function statusEls(
  ctx: MechanismCtx,
  block: ContentBlock,
  band: Box,
  takeZ: () => number,
): SceneElement[] {
  const design = ctx.design;
  const status = block.status as "implemented" | "planned";
  const my = band.y + (STATUS_H - STATUS_MARK) / 2;
  const mark: SceneElement = {
    id: `${ctx.slide.id}:${block.id}:status-mark`,
    kind: "shape", x: band.x, y: my, w: STATUS_MARK, h: STATUS_MARK, z: takeZ(),
    provenance: "compiler", semanticRef: block.id,
    shape: status === "implemented"
      ? { form: "rect", fill: design.palette.accent.hex }
      : { form: "rect", fill: "FFFFFF", fillAlpha: 0, stroke: design.palette.ink.hex, strokeWidth: 1 },
  };
  const word = textEl(
    `${ctx.slide.id}:${block.id}:status`,
    block.id,
    { x: band.x + STATUS_MARK + 0.12, y: band.y, w: Math.max(0.5, band.w - STATUS_MARK - 0.12), h: STATUS_H },
    [{ runs: [{ text: statusWord(status), role: "eyebrow", color: design.palette.ink.hex }], align: "left" as const }],
    takeZ(),
    { design, slideId: ctx.slide.id, sink: ctx.sink },
  );
  return [mark, word];
}

// Caveat band height and the gap attaching a caveat to a centered
// carrier. The gap matches inter-block rhythm; attachment never
// moves text, only chooses where the reserved band sits.
const CAVEAT_H = 0.35;
const CAVEAT_GAP = 0.1;

// Capacity planning slack, in inches, added to every measured text
// demand. The fitter remains the authority — this absorbs
// heuristic/grid fp edges so an exactly-fitting allocation seats at
// nominal scale instead of misfiring a diagnostic, mirroring the
// sparse-centering slack's reasoning. Generous is safe (trailing
// whitespace); tight is not (spurious floor-hits).
const CAPACITY_SLACK = 0.25;
// The part of it a crowded slide may take back.
const SLACK_GIVE = 0.2;
// Minimum useful heights: a side card below this reads as a sliver
// whatever it holds; a support block below this cannot carry a line.
const MIN_SIDE_ROW = 0.8;
const MIN_SUPPORT = 0.4;

interface MechanismCtx {
  slide: SlideIntent;
  comp: SlideCompositionPlan;
  design: DesignSystem;
  box: Box & { bottom: number };
  sink: FitDiagnostic[];
  // Canonical top-right crest reservation for the standard content
  // title box, applied BEFORE fitting. Zero when no primary crest
  // earns reservation. Divider/full-bleed titles are untouched.
  topRightReserve: number;
  // Where the title stands when the rest of the slide is narrower than it,
  // because a picture stands beside it. Absent: over the box.
  frame?: Box;
  // A picture that takes one place of a card grid, and which one.
  tile?: { block: ContentBlock; first: boolean };
  // Height reserved under the title for the slide's context lines (a
  // section name, a standfirst), drawn once by compilePlannedSlide.
  contextH?: number;
  // Text a mechanism could not seat on the slide at a readable size and
  // moved to the speaker notes instead of overflowing; compilePlannedSlide
  // appends it to the slide's notes.
  folded?: string[];
}

// Places one block's primary carrier plus its semantic treatments in a
// region. The single call site for block realization keeps survival,
// tone, and caveat behavior uniform across families, including custom
// native branches (pass `render` to build a non-default primary, e.g.
// the chart-to-table fallback, while keeping shared treatments).
// Caveats own reserved space inside the region; the tone rail occupies
// a narrow edge band beside the primary carrier, never covering
// content. The rail follows the carrier's actual box, so it annotates
// centered content exactly rather than the full allocation.
function placePrimary(
  ctx: MechanismCtx,
  els: SceneElement[],
  block: ContentBlock,
  region: Box,
  takeZ: () => number,
  render?: (region: Box, z: number) => SceneElement,
  opts?: { sparse?: "center" | "top" },
): SceneElement {
  const needsCaveat = block.uncertainty !== undefined;
  const caveatH = needsCaveat ? CAVEAT_H : 0;
  const needsStatus = block.status === "implemented" || block.status === "planned";
  const statusH = needsStatus ? STATUS_H + STATUS_GAP : 0;
  const tone = toneFor(ctx.comp.outcomeTreatments, block);
  const railW = tone === "cautionary" ? 0.12 : 0;
  const aside = render ? 0 : iconAside(block, region.w - railW);
  const contentRegion: Box = {
    x: region.x + railW + aside,
    y: region.y + statusH,
    w: Math.max(0.1, region.w - railW - aside),
    h: Math.max(0.2, region.h - statusH - (needsCaveat ? caveatH + 0.05 : 0)),
  };
  if (needsStatus) {
    els.push(...statusEls(ctx, block, { x: region.x + railW, y: region.y, w: Math.max(0.1, region.w - railW), h: STATUS_H }, takeZ));
  }
  const primary = render
    ? render(contentRegion, takeZ())
    : renderBlockPrimary(ctx, block, contentRegion, takeZ(), opts);
  els.push(primary);
  if (aside) els.push(iconEl(ctx, block, region.x + railW, primary.y + 0.03, ICON_SIDE, takeZ(), ctx.design.palette.bg.hex));
  if (tone === "cautionary") {
    els.push(shapeEl(`${ctx.slide.id}:${block.id}:tone`, block.id,
      { x: region.x, y: primary.y, w: 0.08, h: primary.h }, "rect",
      ctx.design.palette.rule.hex, takeZ()));
  }
  if (needsCaveat) {
    // Attached caveats follow a centered frameless carrier (carrier
    // bottom + gap); everything else keeps the historical
    // region-bottom band. Attachment is proven to fit whenever
    // centering fired, and the fallback guards fp edges and future
    // callers — so the band never leaves the region and never covers
    // the primary, the next block, takeaway reserves, or chrome.
    // Tables, charts, images, stats, custom renders, and framed
    // content always take the region-bottom band by design: native
    // table geometry plus unit-caption interplay make attachment
    // unsafe there without per-cell measurement, which is V2-3F-8's
    // boundary, not this slice's.
    const centered = !render && primary.kind === "text" &&
      (primary.y !== contentRegion.y || primary.h !== contentRegion.h);
    const attachedY = primary.y + primary.h + CAVEAT_GAP;
    const box = centered && attachedY + CAVEAT_H <= region.y + region.h + 1e-9
      ? { x: primary.x, y: attachedY, w: primary.w, h: CAVEAT_H }
      : { x: region.x, y: region.y + region.h - caveatH, w: region.w, h: caveatH };
    const el = caveatEl(ctx, block, box, takeZ());
    if (el) els.push(el);
  }
  return primary;
}

function caveatEl(
  ctx: MechanismCtx,
  block: ContentBlock,
  box: Box,
  z: number,
): SceneElement | null {
  if (block.uncertainty === undefined) return null;
  const design = ctx.design;
  return textEl(
    `${ctx.slide.id}:${block.id}:caveat`,
    block.id,
    box,
    [{ runs: [{ text: caveatLabel(block.uncertainty), role: "caption", bold: true, color: design.palette.inkMuted.hex }], align: "left" as const }],
    z,
    { design, slideId: ctx.slide.id, sink: ctx.sink },
  );
}

const TITLE_MIN_H = 0.55;
const TITLE_MAX_H = 1.6;

function titleBox(ctx: MechanismCtx, rs: { role: string; size: number }, z: number): { el: SceneElement; below: number } {
  const { slide, design } = ctx, box = ctx.frame ?? ctx.box;
  // The heading narrows for the crest reservation with a positive
  // minimum; the fitter measures this narrower box, never the full
  // width. Crest-side geometry, not a redesign.
  const w = Math.max(1.0, box.w - ctx.topRightReserve);
  const paras = [{ runs: [{ text: slide.title ?? "", role: rs.role, size: rs.size, bold: true, color: ink(design) }], align: "left" as const }];
  // As tall as its lines: a one-line title leaves the rest of the band to
  // the slide, and a long one gets its third line before the fitter shrinks.
  const h = Math.min(TITLE_MAX_H, Math.max(TITLE_MIN_H, nominalContentHeight(design, paras as RoleParagraph[], w) + 0.06));
  const el = textEl(
    `${slide.id}:title:heading`,
    undefined,
    { x: box.x, y: box.y, w, h },
    paras,
    z,
    { design, slideId: slide.id, sink: ctx.sink },
  );
  return { el, below: box.y + h + 0.15 + (ctx.contextH ?? 0) };
}

const isContext = (b: ContentBlock): boolean => b.kind === "callout" && b.emphasis === "context";
// Context callouts frame the slide rather than carry it, directly under the
// title and ahead of whatever the family draws. An unlabelled one is the
// slide's subtitle: a sentence, in the body face a step above the body and
// muted. A labelled one (the section, a note) is a caption line.
const SUBTITLE_MIN = 13, SUBTITLE_MAX = 16;
const CONTEXT_LINES = 3;
// Between those lines and the slide proper, where there is room for it.
const CONTEXT_GAP = 0.16;

function contextParas(design: DesignSystem, block: ContentBlock): RoleParagraph[] {
  const color = design.palette.inkMuted.hex;
  if (!block.label) {
    const size = Math.min(SUBTITLE_MAX, Math.max(SUBTITLE_MIN, roleSize(design, "body", 13) * 1.08));
    return [{ runs: [{ text: block.text ?? "", role: "body", size, color }], align: "left" as const }] as RoleParagraph[];
  }
  return [{ runs: [
    { text: `${block.label} \u00b7 `, role: "caption", bold: true, color },
    { text: block.text ?? "", role: "caption", color },
  ], align: "left" as const }] as RoleParagraph[];
}

// The height each context line needs under the title: its own lines, up to
// three; longer still, the fitter says so.
export function contextHeights(design: DesignSystem, blocks: ContentBlock[], width: number): number[] {
  return blocks.map((block) => {
    const paras = contextParas(design, block);
    const one = nominalContentHeight(design, [{ ...paras[0], runs: paras[0].runs.map((r) => ({ ...r, text: "x" })) }], width);
    return Math.min(one * CONTEXT_LINES, Math.max(one, nominalContentHeight(design, paras, width))) + 0.06;
  });
}

function contextLines(ctx: MechanismCtx, blocks: ContentBlock[], top: number, takeZ: () => number): SceneElement[] {
  const { x, w } = ctx.frame ?? ctx.box;
  const heights = contextHeights(ctx.design, blocks, w);
  let y = top;
  return blocks.map((block, i) => {
    const el = textEl(`${ctx.slide.id}:${block.id}:context`, block.id,
      { x, y, w, h: heights[i] },
      contextParas(ctx.design, block) as never,
      takeZ(), fitOf(ctx));
    y += heights[i];
    return el;
  });
}

// Decks converted before 2026-12-22 stored their subtitle with the label
// "Context", which the slide then printed.
const unlabelled = (block: ContentBlock): ContentBlock =>
  isContext(block) && block.label === "Context" ? { ...block, label: undefined } : block;

// One title style for every content slide, however little is on it. The
// display face belongs to the covers and section slides.
function headlineSize(ctx: MechanismCtx): { role: string; size: number } {
  return { role: "heading", size: roleSize(ctx.design, "heading", 30) };
}

function takeawayReserve(ctx: MechanismCtx): number {
  if (!ctx.slide.takeaway || ctx.comp.takeawayTreatment === "none") return 0;
  if (ctx.comp.takeawayTreatment === "verdict") return 0.9;
  return 0.6;
}

function takeawayEls(ctx: MechanismCtx, titleBelow: number, contentBottom: number, z: number): SceneElement[] {
  const { slide, design, box, comp } = ctx;
  if (!slide.takeaway) return [];
  const color = ink(design);
  const bodySize = roleSize(design, "body", 13);
  const fitBase = { design, slideId: slide.id, sink: ctx.sink };
  switch (comp.takeawayTreatment) {
    case "headline":
      return [textEl(`${slide.id}:takeaway:headline`, undefined,
        { x: box.x, y: titleBelow, w: box.w, h: 0.7 },
        [{ runs: [{ text: slide.takeaway, role: "body", size: bodySize + 2, bold: true, color }], align: "left" as const }], z, fitBase)];
    case "verdict":
      return [textEl(`${slide.id}:takeaway:verdict`, undefined,
        { x: box.x, y: contentBottom - 0.8, w: box.w, h: 0.8 },
        [{ runs: [{ text: slide.takeaway, role: "body", size: bodySize, bold: true, color: design.palette.accent.hex }], align: "center" as const }], z, fitBase)];
    case "annotation":
      return [textEl(`${slide.id}:takeaway:annotation`, undefined,
        { x: box.x, y: contentBottom - 0.5, w: box.w, h: 0.5 },
        [{ runs: [{ text: slide.takeaway, role: "caption", italic: true, color: design.palette.inkMuted.hex }], align: "left" as const }], z, fitBase)];
    default:
      return [];
  }
}

// A slide needs a block, so one with nothing under its heading carries the
// heading again. The heading then stands for both.
const bare = (words = ""): string => words.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
const saysTitle = (slide: SlideIntent, block: ContentBlock): boolean => block.kind === "text" && !block.label && bare(block.text) !== "" && bare(block.text) === bare(slide.title);

const LARGE_TITLE = [66, 60, 54, 48], UNDER_TITLE = 20;
function dividerScene(ctx: MechanismCtx, takeZ: () => number): SceneElement[] {
  const { slide, design, box, comp } = ctx;
  const els: SceneElement[] = [];
  const titleParas = (size?: number) => [{ runs: [{ text: slide.title ?? "", role: "display", bold: true, color: ink(design), ...(size ? { size } : {}) }], align: "center" as const }] as RoleParagraph[];
  const titleDemand = (size?: number, share = 0.92) => nominalContentHeight(design, titleParas(size), box.w * share) + 0.1;
  // The title of a talk or a part is what its slide is for: as large as it
  // goes in two lines, with room to spare for its longest word.
  const usual = roleSize(design, "display", 40), longest = Math.max(1, ...(slide.title ?? "").split(/\s+/).map((w) => w.length));
  const large = LARGE_TITLE.find((size) => size > usual && longest * size * 0.7 < box.w * 72 && titleDemand(size) <= (size / 72) * 2.9);
  const titleH = Math.min(2.8, Math.max(0.9, titleDemand(large)));
  // Lines of about one length: as narrow as they go without one more of them.
  let share = 0.92;
  if (titleDemand(large) > ((large ?? usual) / 72) * 1.7 + 0.1) while (share > 0.45 && titleDemand(large, share - 0.04) <= titleDemand(large) + 0.01) share -= 0.04;
  const titleW = share < 0.92 ? box.w * Math.min(1, share + 0.05) : box.w;
  // What it says under itself follows closely, and both stand as one group a
  // little above the middle. Names and the like keep to the foot.
  const roomy = design.roles.body && roleSize(design, "body", 13) < UNDER_TITLE ? scaledDesign(design, UNDER_TITLE, 1) : design;
  const rest = slide.blocks.filter((b) => !saysTitle(slide, b)), again = slide.blocks.find((b) => saysTitle(slide, b));
  const lead = rest[0]?.kind === "text" && rest[0].emphasis !== "context" ? rest[0] : null, others = lead ? rest.slice(1) : rest;
  const leadH = lead ? Math.min(2, textDemand(roomy, lead, box.w * 0.8) + 0.1) : 0;
  const bottom = box.bottom - takeawayReserve(ctx), total = bottom - box.y;
  const takeH = slide.takeaway && comp.takeawayTreatment !== "none" ? 0.9 : 0;
  const words = others.every((b) => ["text", "callout"].includes(b.kind));
  const othersH = !others.length ? 0 : words ? Math.min(total * 0.4, others.reduce((n, b) => n + textDemand(design, b, box.w) + 0.15, 0)) : total * 0.55;
  const group = titleH + (lead ? leadH + 0.15 : 0) + takeH;
  let y = box.y + Math.max(0, total - othersH - group) * (others.length && !words ? 0.3 : 0.45);
  els.push(textEl(`${slide.id}:title:heading`, again?.id, { x: box.x + (box.w - titleW) / 2, y, w: titleW, h: titleH }, titleParas(large), takeZ(), fitOf(ctx)));
  y += titleH + 0.15;
  const put = (block: ContentBlock, from: MechanismCtx, region: Box) => {
    const el = placePrimary(from, els, block, region, takeZ, undefined, { sparse: "center" });
    if (el.kind === "text" && el.paragraphs) for (const p of el.paragraphs) p.align = "center";
  };
  if (lead) { put(lead, { ...ctx, design: roomy }, { x: box.x + box.w * 0.1, y, w: box.w * 0.8, h: leadH }); y += leadH; }
  if (takeH) { els.push(...takeawayEls(ctx, y, bottom, takeZ())); y += takeH; }
  const from = Math.max(y + 0.1, words ? bottom - othersH : y + 0.1);
  const heights = distribute(Math.max(0.4, bottom - from), others.map((b) => (words ? textDemand(design, b, box.w) : 1)), 0.3);
  others.reduce((at, block, i) => { put(block, ctx, { x: box.x, y: at, w: box.w, h: Math.max(0.2, heights[i] - 0.1) }); return at + heights[i]; }, from);
  return els;
}

// Texts one under another. A lone one has the slide to spread its points in;
// several follow each other closely instead of each floating in its share.
function stackHeights(ctx: MechanismCtx, available: number, width: number): number[] {
  const { blocks } = ctx.slide;
  const flows = blocks.length > 1 && blocks.every((b) => ["text", "list", "quote", "callout"].includes(b.kind));
  if (!flows) return distribute(available, blocks.map(() => 1), 0.4);
  const gap = (roleSize(ctx.design, "body", 13) * (blocks.filter((b) => b.kind === "list").length === 1 ? POINT_GAP_WIDE : POINT_GAP)) / 72;
  return snug(available, blocks.map((b) => textDemand(ctx.design, b, width) + statusBand(b) + 0.15 + (b.kind === "list" ? gap * ((b.items?.length ?? 1) - 1) : 0)), 0.4);
}

function proseListScene(ctx: MechanismCtx, takeZ: () => number): SceneElement[] {
  const { slide, design, box, comp } = ctx;
  const els: SceneElement[] = [];
  const { el: title, below } = titleBox(ctx, headlineSize(ctx), takeZ());
  els.push(title);
  const hasHeadlineTakeaway = slide.takeaway !== undefined && comp.takeawayTreatment === "headline";
  let y = hasHeadlineTakeaway ? below + 0.7 : below;
  if (hasHeadlineTakeaway) els.push(...takeawayEls(ctx, below, box.bottom, takeZ()));
  const bottom = box.bottom - takeawayReserve(ctx) - (hasHeadlineTakeaway ? 0 : 0);
  void bottom;
  const contentBottom = box.bottom - (comp.takeawayTreatment === "verdict" || comp.takeawayTreatment === "annotation" ? 0.6 : 0);
  const heights = stackHeights(ctx, Math.max(0.4, contentBottom - y), comp.variantKey === "prose-list/evidence" ? box.w - 0.25 : box.w);
  const only = slide.blocks.length === 1 ? slide.blocks[0] : null;
  if (only?.kind === "list" && comp.variantKey !== "prose-list/evidence" && only.uncertainty === undefined && !only.status) {
    // A few short points alone on a slide stand on a panel, which holds the
    // room they leave; beside a picture it is as tall as the picture.
    const room = contentBottom - y, inset = 0.4, n = only.items?.length ?? 1;
    const need = textDemand(design, only, box.w - inset * 2) + ((n - 1) * roleSize(design, "body", 13) * POINT_GAP_WIDE) / 72;
    if (need + inset < room * (ctx.frame ? 1 : 0.85)) {
      const h = ctx.frame ? room : filled(room, [need + inset * 2])[0], ruleZ = takeZ();
      els.push(cardEl(`${slide.id}:${only.id}:frame`, only.id, { x: box.x, y, w: box.w, h }, "roundRect", design, ruleZ));
      els.push(shapeEl(`${slide.id}:${only.id}:rule`, only.id, { x: box.x, y, w: 0.08, h }, "rect", design.palette.accent.hex, takeZ()));
      const list = placePrimary(ctx, els, only, { x: box.x + inset, y: y + 0.15, w: box.w - inset * 2, h: h - 0.3 }, takeZ);
      list.valign = "middle";
      if (comp.takeawayTreatment === "verdict" || comp.takeawayTreatment === "annotation") els.push(...takeawayEls(ctx, y + h, box.bottom, takeZ()));
      return els;
    }
  }
  slide.blocks.forEach((block, i) => {
    const h = heights[i];
    if (comp.variantKey === "prose-list/evidence") {
      // The rule annotates the carrier: build the carrier first so the
      // rule follows its actual (possibly centered) geometry. The rule
      // keeps its established array position and z sequence; only its
      // y/h track the carrier instead of the full allocation.
      const ruleZ = takeZ();
      const primary = placePrimary(ctx, els, block, { x: box.x + 0.25, y, w: box.w - 0.25, h: Math.max(0.2, h - 0.15) }, takeZ, undefined, { sparse: "top" });
      els.splice(els.indexOf(primary), 0, shapeEl(`${slide.id}:${block.id}:rule`, block.id,
        { x: box.x, y: primary.y, w: 0.06, h: primary.h }, "rect", design.palette.accent.hex, ruleZ));
    } else {
      placePrimary(ctx, els, block, { x: box.x, y, w: box.w, h: Math.max(0.2, h - 0.15) }, takeZ, undefined, { sparse: "top" });
    }
    y += h;
  });
  if (comp.takeawayTreatment === "verdict" || comp.takeawayTreatment === "annotation") {
    els.push(...takeawayEls(ctx, y, box.bottom, takeZ()));
  }
  return els;
}

// A muted caption on an axis or lane: one line, or in a narrow gutter two.
function axisText(ctx: MechanismCtx, id: string, box: Box, text: string, align: "left" | "center" | "right", takeZ: () => number, policy: FitPolicy = "one-line"): SceneElement {
  return { ...textEl(id, undefined, box,
    [{ runs: [{ text, role: "caption", color: ctx.design.palette.inkMuted.hex }], align }],
    takeZ(), { ...fitOf(ctx), policy }), valign: "middle" as const };
}

// Four blocks as a 2x2 between two axes, first block top-left, then
// top-right, bottom-left, bottom-right. The x axis reads along the bottom,
// the y axis down a left gutter (scenes draw no rotated text).
function quadrantGrid(ctx: MechanismCtx, top: number, bottom: number, takeZ: () => number): SceneElement[] {
  const { slide, design, box } = ctx;
  const els: SceneElement[] = [];
  const axes = slide.axes ?? {};
  const gutter = axes.y ? 1.5 : 0, footer = axes.x ? 0.4 : 0;
  const gx = box.x + gutter, gw = box.w - gutter, gh = bottom - top - footer;
  const cx = gx + gw / 2, cy = top + gh / 2, inset = 0.12;
  els.push(shapeEl(`${slide.id}:axis-x:rule`, undefined, { x: gx, y: cy - 0.015, w: gw, h: 0.03 }, "rect", design.palette.rule.hex, takeZ()));
  els.push(shapeEl(`${slide.id}:axis-y:rule`, undefined, { x: cx - 0.015, y: top, w: 0.03, h: gh }, "rect", design.palette.rule.hex, takeZ()));
  const cellW = gw / 2 - inset * 2, cellH = gh / 2 - inset * 2;
  slide.blocks.forEach((block, i) => {
    const cell = { x: (i % 2 ? cx : gx) + inset, y: (i < 2 ? top : cy) + inset, w: cellW, h: cellH };
    els.push(cardEl(`${slide.id}:${block.id}:frame`, block.id, cell, "roundRect", design, takeZ()));
    placePrimary(ctx, els, block, { x: cell.x + 0.2, y: cell.y + 0.12, w: cell.w - 0.4, h: cell.h - 0.24 }, takeZ);
  });
  if (axes.x) {
    const row = { y: bottom - footer + 0.05, h: 0.3 };
    if (axes.x.low) els.push(axisText(ctx, `${slide.id}:axis-x:low`, { x: gx, ...row, w: gw / 3 }, axes.x.low, "left", takeZ));
    if (axes.x.label) els.push(axisText(ctx, `${slide.id}:axis-x:label`, { x: gx + gw / 3, ...row, w: gw / 3 }, axes.x.label, "center", takeZ));
    if (axes.x.high) els.push(axisText(ctx, `${slide.id}:axis-x:high`, { x: gx + (2 * gw) / 3, ...row, w: gw / 3 }, axes.x.high, "right", takeZ));
  }
  if (axes.y) {
    const col = { x: box.x, w: gutter - 0.15 };
    if (axes.y.high) els.push(axisText(ctx, `${slide.id}:axis-y:high`, { ...col, y: top, h: 0.5 }, axes.y.high, "right", takeZ, "wrap"));
    if (axes.y.label) els.push(axisText(ctx, `${slide.id}:axis-y:label`, { ...col, y: cy - 0.25, h: 0.5 }, axes.y.label, "right", takeZ, "wrap"));
    if (axes.y.low) els.push(axisText(ctx, `${slide.id}:axis-y:low`, { ...col, y: top + gh - 0.5, h: 0.5 }, axes.y.low, "right", takeZ, "wrap"));
  }
  return els;
}

// One row per block group, in the order groups first appear: the group's
// name on the left, its blocks as cards across the row, and the x axis's
// ticks (a roadmap's time periods) as a header above the rows.
function laneGrid(ctx: MechanismCtx, top: number, bottom: number, takeZ: () => number): SceneElement[] {
  const { slide, design, box } = ctx;
  const els: SceneElement[] = [];
  const lanes: { name: string; blocks: ContentBlock[] }[] = [];
  for (const block of slide.blocks) {
    const name = block.group ?? "";
    let lane = lanes.find((l) => l.name === name);
    if (!lane) lanes.push(lane = { name, blocks: [] });
    lane.blocks.push(block);
  }
  const ticks = slide.axes?.x?.ticks ?? [];
  const headH = ticks.length ? 0.36 : 0;
  const labelW = Math.min(2.0, box.w * 0.17);
  const areaX = box.x + labelW + 0.3, areaW = box.w - labelW - 0.3;
  if (ticks.length) {
    const tw = areaW / ticks.length;
    ticks.forEach((tick, i) => els.push(axisText(ctx, `${slide.id}:axis-x:tick-${i}`, { x: areaX + i * tw, y: top, w: tw, h: 0.3 }, tick, "center", takeZ)));
  }
  const rowsTop = top + headH;
  const rowH = (bottom - rowsTop) / Math.max(1, lanes.length);
  lanes.forEach((lane, li) => {
    const ry = rowsTop + li * rowH;
    const owner = lane.blocks[0].id;
    if (lane.name) {
      els.push({ ...textEl(`${slide.id}:lane-${li}:label`, owner, { x: box.x, y: ry, w: labelW, h: rowH - 0.1 },
        [{ runs: [{ text: lane.name, role: "subhead", bold: true, color: ink(design) }], align: "left" as const }],
        takeZ(), fitOf(ctx)), valign: "middle" as const });
    }
    const cards = lane.blocks.filter((b) => b.text || b.label);
    const slot = areaW / Math.max(1, cards.length);
    const cardW = Math.max(1.2, Math.min(3.4, slot - 0.18));
    cards.forEach((block, ci) => {
      const x = areaX + (ci + 0.5) * slot - cardW / 2;
      const frame = { x, y: ry + 0.05, w: cardW, h: rowH - 0.15 };
      els.push(cardEl(`${slide.id}:${block.id}:frame`, block.id, frame, "roundRect", design, takeZ()));
      const text = placePrimary(ctx, els, block, { x: x + 0.12, y: frame.y + 0.06, w: cardW - 0.24, h: frame.h - 0.12 }, takeZ);
      if (text.kind === "text") {
        text.valign = "middle";
        for (const p of text.paragraphs ?? []) p.align = "center";
      }
    });
    if (li < lanes.length - 1) {
      els.push(shapeEl(`${slide.id}:lane-${li}:rule`, owner, { x: box.x, y: ry + rowH - 0.0075, w: box.w, h: 0.015 }, "rect", design.palette.rule.hex, takeZ()));
    }
  });
  return els;
}

// Two to four sets as translucent overlapping circles, each named above or
// below its circle with its members listed inside — the legacy geometry.
const VENN_UNIT: Record<number, { x: number; y: number }[]> = {
  2: [{ x: -0.28, y: 0 }, { x: 0.28, y: 0 }],
  3: [{ x: 0, y: -0.255 }, { x: -0.391, y: 0.17 }, { x: 0.391, y: 0.17 }],
  4: [{ x: -0.32, y: -0.272 }, { x: 0.32, y: -0.272 }, { x: -0.32, y: 0.272 }, { x: 0.32, y: 0.272 }],
};
function vennSets(ctx: MechanismCtx, top: number, bottom: number, takeZ: () => number): SceneElement[] {
  const { slide, design, box } = ctx;
  const els: SceneElement[] = [];
  const unit = VENN_UNIT[slide.blocks.length];
  const labelH = 0.42;
  const above = unit.map((u) => u.y <= 0);
  const bands = (above.some(Boolean) ? labelH : 0) + (above.some((a) => !a) ? labelH : 0);
  const spanUp = Math.max(...unit.map((u) => -u.y + 0.5)), spanDown = Math.max(...unit.map((u) => u.y + 0.5));
  const d = Math.max(1.0, Math.min(3.2, box.w / 3.4, (bottom - top - bands) / (spanUp + spanDown)));
  const cx = box.x + box.w / 2;
  const cy = top + (above.some(Boolean) ? labelH : 0) + spanUp * d;
  const centres = unit.map((u) => ({ x: cx + u.x * d, y: cy + u.y * d }));
  const fills = [design.palette.accent.hex, design.palette.accentAlt.hex, design.palette.inkMuted.hex, design.palette.rule.hex];
  // Circles first so every label and list draws above every circle.
  slide.blocks.forEach((block, i) => {
    const c = centres[i];
    els.push({
      id: `${slide.id}:${block.id}:frame`, kind: "shape", x: c.x - d / 2, y: c.y - d / 2, w: d, h: d, z: takeZ(),
      provenance: "compiler", semanticRef: block.id,
      shape: { form: "ellipse", fill: fills[i % fills.length], fillAlpha: 0.38 },
    });
  });
  slide.blocks.forEach((block, i) => {
    const c = centres[i];
    // A circle's text keeps clear of its nearest neighbour on the same row.
    const row = centres.filter((o, j) => j !== i && Math.abs(o.y - c.y) < 0.2);
    const room = row.length ? Math.max(0.9, Math.min(2.4, ...row.map((o) => Math.abs(o.x - c.x) - 0.12))) : 2.4;
    if (block.label) {
      els.push({ ...textEl(`${slide.id}:${block.id}:label`, block.id,
        { x: c.x - room / 2, y: above[i] ? c.y - d / 2 - labelH : c.y + d / 2 + 0.07, w: room, h: 0.35 },
        [{ runs: [{ text: block.label, role: "caption", bold: true, color: ink(design) }], align: "center" as const }],
        takeZ(), { ...fitOf(ctx), policy: "one-line" }), valign: "middle" as const });
    }
    const items = block.items ?? (block.text ? [block.text] : []);
    if (items.length) {
      const h = Math.min(d * 0.7, items.length * 0.32);
      // Members sit toward the circle's own side, out of the shared middle.
      const ix = c.x + (c.x - cx) * 0.45, iy = c.y + (c.y - cy) * 0.45;
      const w = Math.min(room, d * 0.6);
      els.push({ ...textEl(`${slide.id}:${block.id}:content`, block.id,
        { x: ix - w / 2, y: iy - h / 2, w, h },
        items.map((t) => ({ runs: [{ text: t, role: "caption", color: ink(design) }], align: "center" as const })),
        takeZ(), fitOf(ctx)), valign: "middle" as const });
    }
  });
  return els;
}

function cardGridScene(ctx: MechanismCtx, takeZ: () => number): SceneElement[] {
  const { slide, design, box, comp } = ctx;
  const els: SceneElement[] = [];
  const { el: title, below } = titleBox(ctx, headlineSize(ctx), takeZ());
  els.push(title);
  const hasHeadlineTakeaway = slide.takeaway !== undefined && comp.takeawayTreatment === "headline";
  let y = hasHeadlineTakeaway ? below + 0.7 : below;
  if (hasHeadlineTakeaway) els.push(...takeawayEls(ctx, below, box.bottom, takeZ()));
  // A verdict is 0.8in tall, so it needs that and a gap above it — the
  // comparison family's 0.9; the grid fills to `bottom` exactly.
  const bottom = box.bottom - (comp.takeawayTreatment === "verdict" && slide.takeaway ? 0.9
    : comp.takeawayTreatment === "verdict" || comp.takeawayTreatment === "annotation" ? 0.6 : 0);
  const arranged = slide.layoutHint?.arrangement === "quadrants" && slide.blocks.length === 4 ? quadrantGrid(ctx, y, bottom, takeZ)
    : slide.layoutHint?.arrangement === "lanes" ? laneGrid(ctx, y, bottom, takeZ)
    : slide.layoutHint?.arrangement === "venn" && slide.blocks.length >= 2 && slide.blocks.length <= 4 ? vennSets(ctx, y, bottom, takeZ)
    : null;
  if (arranged) {
    els.push(...arranged);
    if (comp.takeawayTreatment === "verdict" || comp.takeawayTreatment === "annotation") {
      els.push(...takeawayEls(ctx, bottom, box.bottom, takeZ()));
    }
    return els;
  }
  const primaries = slide.blocks.filter((b) => comp.emphasisTargets.includes(b.id));
  const rest = slide.blocks.filter((b) => !comp.emphasisTargets.includes(b.id));
  // In the corner of the grid, so the cards are still read in their order.
  if (ctx.tile) rest.splice(ctx.tile.first ? 0 : rest.length === 3 ? 1 : 2, 0, ctx.tile.block);
  const gap = 0.3;
  // An authored icon heads its card; the block's own content starts below it.
  const iconH = 0.5;
  const placeCard = (block: ContentBlock, region: Box) => {
    if (!block.icon) return placePrimary(ctx, els, block, region, takeZ);
    const iconless = { ...block, icon: undefined };
    const side = Math.min(iconH, region.h / 2) - 0.08;
    els.push(iconEl(ctx, block, region.x + 0.05, region.y, side, takeZ(), cardFillOf(design).hex));
    const below = Math.min(iconH, region.h / 2);
    return placePrimary(ctx, els, iconless, { ...region, y: region.y + below, h: Math.max(0.2, region.h - below) }, takeZ);
  };
  const primaryNeed = primaries.map((b) => textDemand(design, { ...b, icon: undefined }, box.w - 0.6) + statusBand(b) + (b.icon ? iconH : 0));
  const primaryHeights = rest.length
    ? distribute(Math.max(0.4, bottom - y) - gap * primaries.length, primaries.map(() => 1.6), 0.8)
    : filled(Math.max(0.4, bottom - y) - gap * primaries.length, snug(Math.max(0.4, bottom - y) - gap * primaries.length, primaryNeed.map((n) => n + 0.3), 0.8, 1.3), ctx.frame ? 1 : FILLS);
  primaries.forEach((block, pi) => {
    const h = primaryHeights[pi];
    els.push(cardEl(`${slide.id}:${block.id}:frame`, block.id,
      { x: box.x, y, w: box.w, h }, "roundRect", design, takeZ()));
    const inset = cardInset(h, primaryNeed[pi], 0.15);
    placeCard(block, { x: box.x + 0.3, y: y + inset, w: box.w - 0.6, h: Math.max(0.2, h - inset - cardFoot(block, inset, 0.15, 0.15)) });
    y += h + gap;
  });
  if (rest.length) {
    const dense = comp.densityClass === "dense";
    // Columns by what the cards hold: each candidate is tried against the
    // tallest card it would make, the first that seats every card wins,
    // else the one that overflows least. Four cards are always two by two —
    // three and an orphan wastes the row the orphan sits in.
    const n = rest.length;
    // Three stand side by side, or one under another when they say more.
    const candidates = n <= 2 ? [n] : n === 3 ? [3, 1, 2] : n === 4 ? [2] : dense ? [3, 2] : [2, 3];
    const room = Math.max(0.4, bottom - y);
    const cardText = (block: ContentBlock, w: number) => block === ctx.tile?.block ? TILE_H : textDemand(design, { ...block, icon: undefined }, w - 0.5) + statusBand(block) + 0.3 + (block.icon ? iconH : 0);
    const shapeFor = (c: number) => {
      const r = Math.ceil(n / c), w = (box.w - gap * (c - 1)) / c;
      const rowNeed = Array.from({ length: r }, (_, ri) => Math.max(...rest.slice(ri * c, ri * c + c).map((b) => cardText(b, w))));
      const need = rowNeed.reduce((t, h) => t + h, 0) + gap * (r - 1);
      return { c, r, w, rowNeed, over: need / room };
    };
    const shapes = candidates.map(shapeFor);
    const shape = shapes.find((sh) => sh.over <= 1) ?? shapes.reduce((a, b) => (b.over < a.over ? b : a));
    const cols = shape.c, rows = shape.r, cw = shape.w;
    // One height per row, shared by what each row holds — a row of long
    // references gets more of the slide than a row of short ones.
    const heights = filled(room - gap * (rows - 1), snug(room - gap * (rows - 1), shape.rowNeed, 0.6, 1.3), ctx.frame ? 1 : FILLS);
    let ri = 0;
    rest.forEach((block, i) => {
      if (i % cols === 0 && i > 0) {
        y += heights[ri] + gap;
        ri++;
      }
      const ch = heights[Math.min(ri, heights.length - 1)];
      const cx = box.x + (i % cols) * (cw + gap);
      if (block === ctx.tile?.block) { placePrimary(ctx, els, block, { x: cx, y, w: cw, h: ch }, takeZ); return; }
      els.push(cardEl(`${slide.id}:${block.id}:frame`, block.id,
        { x: cx, y, w: cw, h: ch }, "roundRect", design, takeZ()));
      const inset = cardInset(ch, shape.rowNeed[ri] - 0.3, 0.15);
      placeCard(block, { x: cx + 0.25, y: y + inset, w: cw - 0.5, h: Math.max(0.2, ch - inset - cardFoot(block, inset, 0.15, 0.15)) });
    });
  }
  if (comp.takeawayTreatment === "verdict" || comp.takeawayTreatment === "annotation") {
    els.push(...takeawayEls(ctx, y, box.bottom, takeZ()));
  }
  return els;
}

// Status badge reservation the shared placement path takes for
// status-bearing blocks, mirroring the caveat band below. Demand
// models must include it wherever they promise fit, or the badge
// band silently eats the text budget it was allocated before.
function statusBand(block: ContentBlock): number {
  return block.status === "implemented" || block.status === "planned" ? STATUS_H + STATUS_GAP : 0;
}

// Nominal vertical demand of one block's flowing text at a carrier
// width: measured paragraphs plus planning slack plus the caveat
// band the shared placement path reserves for uncertain blocks.
// Pure measurement — fitting verifies inside the chosen geometry.
function textDemand(design: DesignSystem, block: ContentBlock, width: number): number {
  const { paras } = blockParas(block, design);
  return nominalContentHeight(design, paras, width - iconAside(block, width)) + CAPACITY_SLACK
    + (block.uncertainty !== undefined ? CAVEAT_H + 0.05 : 0);
}

// Intrinsic minimum for support blocks whose content is not flowing
// text: tables resolve their real natural height through the table
// layout contract; charts and images size by aspect the compiler
// must not probe, so they plan at the card minimum and the fitter
// keeps them honest.
function supportDemand(ctx: MechanismCtx, block: ContentBlock, width: number): number {
  const caveat = block.uncertainty !== undefined ? CAVEAT_H + 0.05 : 0;
  if (block.kind === "table") {
    const { height } = tableLayout(ctx.design, block.rows ?? [], block.header === true,
      { x: 0, y: 0, w: width, h: 1e6 });
    return height + caveat + statusBand(block);
  }
  if (block.kind === "chart" || block.kind === "image") {
    return MIN_SIDE_ROW + caveat + statusBand(block);
  }
  return textDemand(ctx.design, block, width) + statusBand(block);
}

// One side card's outer height: text demand inside the carrier
// insets (matching the frame/text geometry below) plus the card
// chrome, never below the card minimum. The cautionary rail takes
// width, not height, but it narrows the carrier the demand is
// measured against.
function sideDemand(ctx: MechanismCtx, block: ContentBlock, textW: number): number {
  const railW = toneFor(ctx.comp.outcomeTreatments, block) === "cautionary" ? 0.12 : 0;
  return Math.max(MIN_SIDE_ROW, textDemand(ctx.design, block, Math.max(0.5, textW - railW)) + 0.4 + statusBand(block));
}

function comparisonScene(ctx: MechanismCtx, takeZ: () => number): SceneElement[] {
  const { slide, design, box, comp } = ctx;
  const els: SceneElement[] = [];
  const { el: title, below } = titleBox(ctx, headlineSize(ctx), takeZ());
  els.push(title);
  const hasHeadlineTakeaway = slide.takeaway !== undefined && comp.takeawayTreatment === "headline";
  let y = hasHeadlineTakeaway ? below + 0.7 : below;
  if (hasHeadlineTakeaway) els.push(...takeawayEls(ctx, below, box.bottom, takeZ()));
  const sides = slide.blocks.filter((b) => b.kind === "text");
  const support = slide.blocks.filter((b) => b.kind !== "text");
  const gap = 0.4;
  const cols = Math.min(Math.max(sides.length, 1), 3);
  const cw = (box.w - gap * (cols - 1)) / cols;
  const verdictReserve = comp.takeawayTreatment === "verdict" && slide.takeaway ? 0.9 : 0;
  const bottom = box.bottom - verdictReserve - (comp.takeawayTreatment === "annotation" ? 0.6 : 0);
  // Capacity-aware allocation: measure demand before dividing the
  // region, replacing the fixed supporting-content reservation.
  // Sides are what the family is named for, so they are served
  // first; support shares whatever the sides leave. Peer cards in
  // one row share the row's maximum demand, keeping alignment.
  // Fitting runs after final geometry is chosen and diagnoses
  // genuine overflow honestly — nothing shrinks below its floor.
  const textW = cw - 0.6;
  const sideRows = Math.ceil(sides.length / cols);
  const rowDemands: number[] = [];
  for (let r = 0; r < sideRows; r++) {
    let row = MIN_SIDE_ROW;
    for (let i = r * cols; i < Math.min(sides.length, (r + 1) * cols); i++) {
      row = Math.max(row, sideDemand(ctx, sides[i], textW));
    }
    rowDemands.push(row);
  }
  const rowsH = rowDemands.reduce((a, b) => a + b, 0) + gap * sideRows;
  // A lone callout carries the verdict styling of this comparison: a rule
  // above its text, which starts clear of it.
  const ruled = (b: { kind: string }) => b.kind === "callout" && comp.takeawayTreatment !== "verdict" && !slide.takeaway;
  const ruleGap = 0.16;
  const supportDemands = support.map((b) => Math.max(MIN_SUPPORT, supportDemand(ctx, b, box.w)) + (ruled(b) ? ruleGap : 0));
  const supportH = supportDemands.reduce((a, b) => a + b, 0) + 0.1 * support.length;
  const available = bottom - y;
  let rowHs: number[];
  let supHs: number[];
  // What is missing comes out of the planning slack first: every part gives
  // up the same little, and no text is set smaller for want of a margin.
  const over = rowsH + supportH - available;
  const underCards = support.length ? gap - Math.max(0, Math.min(gap / 2, over)) : gap;
  const short = (over - (gap - underCards)) / (sideRows + support.length);
  if (short <= SLACK_GIVE) {
    const give = Math.max(0, short);
    rowHs = give ? rowDemands.map((h) => h - give) : filled(available - supportH - gap * sideRows, rowDemands, ctx.frame ? 1 : FILLS);
    supHs = supportDemands.map((h) => h - give);
  } else {
    // Scarce space splits proportional to need: each row keeps at
    // least the card minimum, support at least one line, and
    // anything still short of demand overflows into a fit diagnostic
    // rather than shrinking below readability.
    rowHs = rowsH <= available
      ? rowDemands
      : distribute(available - gap * sideRows, rowDemands, MIN_SIDE_ROW);
    const used = rowHs.reduce((a, b) => a + b, 0) + gap * sideRows;
    const rest = available - used;
    supHs = rest - 0.1 * support.length >= supportH - 0.1 * support.length
      ? supportDemands
      : distribute(Math.max(0.4, rest - 0.1 * support.length), supportDemands, MIN_SUPPORT);
  }
  let ri = 0;
  sides.forEach((block, i) => {
    if (i % cols === 0 && i > 0) {
      y += rowHs[ri] + gap;
      ri++;
    }
    const h = rowHs[Math.min(ri, rowHs.length - 1)];
    const x = box.x + (i % cols) * (cw + gap);
    els.push(cardEl(`${slide.id}:${block.id}:frame`, block.id,
      { x, y, w: cw, h }, "roundRect", design, takeZ()));
    const inset = cardInset(h, rowDemands[ri] - 0.4, 0.2);
    placePrimary(ctx, els, block, { x: x + 0.3, y: y + inset, w: cw - 0.6, h: Math.max(0.2, h - inset - cardFoot(block, inset, 0.2, 0.15)) }, takeZ);
  });
  y += rowHs[rowHs.length - 1] + (short <= SLACK_GIVE ? underCards : gap);
  const supportHeights = supHs;
  support.forEach((block, i) => {
    const h = supportHeights[i];
    if (ruled(block)) {
      // Outcome and uncertainty treatments still apply orthogonally.
      placePrimary(ctx, els, block, { x: box.x, y: y + ruleGap, w: box.w, h: Math.max(0.2, h - ruleGap) }, takeZ);
      els.push(shapeEl(`${slide.id}:${block.id}:rule`, block.id,
        { x: box.x, y, w: box.w, h: 0.06 }, "rect", design.palette.accent.hex, takeZ()));
    } else {
      placePrimary(ctx, els, block, { x: box.x, y, w: box.w, h }, takeZ);
    }
    y += h + 0.1;
  });
  if (comp.takeawayTreatment === "verdict" || comp.takeawayTreatment === "annotation") {
    els.push(...takeawayEls(ctx, y, box.bottom, takeZ()));
  }
  return els;
}

function dataTableScene(ctx: MechanismCtx, takeZ: () => number): SceneElement[] {
  const { slide, design, box, comp } = ctx;
  const els: SceneElement[] = [];
  const { el: title, below } = titleBox(ctx, headlineSize(ctx), takeZ());
  els.push(title);
  const hasHeadlineTakeaway = slide.takeaway !== undefined && comp.takeawayTreatment === "headline";
  let y = hasHeadlineTakeaway ? below + 0.7 : below;
  if (hasHeadlineTakeaway) els.push(...takeawayEls(ctx, below, box.bottom, takeZ()));
  const bottom = box.bottom - (comp.takeawayTreatment === "verdict" || comp.takeawayTreatment === "annotation" ? 0.6 : 0);
  const heights = distribute(Math.max(0.4, bottom - y) - 0.1 * slide.blocks.length, slide.blocks.map(() => 1), 0.5);
  slide.blocks.forEach((block, i) => {
    const h = heights[i];
    if (block.kind === "table") {
      placePrimary(ctx, els, block, { x: box.x, y, w: box.w, h }, takeZ);
    } else if (block.kind === "chart") {
      // Honest fallback: exact values as an editable table, never a fake chart.
      const series = block.series ?? [];
      const header = ["", ...series.map((s) => s.name)];
      const rows = (block.categories ?? []).map((c, ci) => [c, ...series.map((s) => String(s.values[ci] ?? ""))]);
      const capH = block.unit !== undefined ? 0.3 : 0;
      const tableRegion = { x: box.x, y, w: box.w, h: Math.max(0.2, h - capH) };
      placePrimary(ctx, els, block, tableRegion, takeZ, (region, z) => tableElement(
        primaryId(slide.id, block.id), block.id, region,
        [header, ...rows], true, z, design, { slideId: slide.id, sink: ctx.sink },
      ));
      if (block.unit !== undefined) {
        els.push(textEl(`${slide.id}:${block.id}:caption`, block.id,
          { x: box.x, y: y + h - capH, w: box.w, h: capH },
          [{ runs: [{ text: `Unit: ${block.unit}. Values as authored.`, role: "caption", color: design.palette.inkMuted.hex }], align: "left" as const }],
          takeZ(), fitOf(ctx)));
      }
    } else {
      placePrimary(ctx, els, block, { x: box.x, y, w: box.w, h }, takeZ);
    }
    y += h + 0.1;
  });
  if (comp.takeawayTreatment === "verdict" || comp.takeawayTreatment === "annotation") {
    els.push(...takeawayEls(ctx, y, box.bottom, takeZ()));
  }
  return els;
}

function metricScene(ctx: MechanismCtx, takeZ: () => number): SceneElement[] {
  const { slide, design, box, comp } = ctx;
  const els: SceneElement[] = [];
  const { el: title, below } = titleBox(ctx, headlineSize(ctx), takeZ());
  els.push(title);
  const hasHeadlineTakeaway = slide.takeaway !== undefined && comp.takeawayTreatment === "headline";
  let y = hasHeadlineTakeaway ? below + 0.7 : below;
  if (hasHeadlineTakeaway) els.push(...takeawayEls(ctx, below, box.bottom, takeZ()));
  const bottom = box.bottom - (comp.takeawayTreatment === "verdict" || comp.takeawayTreatment === "annotation" ? 0.6 : 0);
  const stats = slide.blocks.filter((b) => b.kind === "stat");
  const rest = slide.blocks.filter((b) => b.kind !== "stat");
  const gap = 0.3;
  const restNeeds = rest.map((b) => supportDemand(ctx, b, box.w));
  if (stats.length) {
    // Primary stats claim double width shares; tone never changes shares.
    const shares = stats.map((b) => (comp.emphasisTargets.includes(b.id) ? 2 : 1));
    const total = shares.reduce((a, b) => a + b, 0);
    // Tiles take 55% of the room, or what their tallest stat needs (value,
    // label and its line of detail) when that is more, up to all of it.
    // What stands below keeps the height its words need, or a short number
    // stands large over a paragraph squeezed small.
    const under = restNeeds.reduce((sum, n) => sum + n * AIR + 0.1, gap);
    const room = bottom - y - (rest.length ? Math.min((bottom - y) * 0.6, Math.max(1.4, under)) : 0);
    const widths = shares.map((sh) => ((box.w - gap * (stats.length - 1)) * sh) / total);
    // 0.4in of padding plus a line of slack: the value's tall line and the
    // label's short ones sit less tightly than the estimate assumes.
    const need = Math.max(...stats.map((b, i) => textDemand(design, b, widths[i] - 0.6))) + 0.65;
    // With nothing below them the tiles are the slide: they take the room, and
    // what each says stands in its middle.
    const alone = !rest.length;
    const tileH = Math.max(1.2, alone ? room : Math.min(room, Math.max(room * 0.8, need)));
    const own = stats.map((b, i) => Math.min(tileH - 0.4, textDemand(design, b, widths[i] - 0.6) + 0.25));
    // One height for all of them, the tallest's, or the numbers stand on a stair.
    const from = Math.max(0.2, (tileH - Math.max(...own)) / 2);
    let x = box.x;
    stats.forEach((block, i) => {
      const w = widths[i];
      els.push(cardEl(`${slide.id}:${block.id}:frame`, block.id,
        { x, y, w, h: tileH }, "roundRect", design, takeZ()));
      placePrimary(ctx, els, block, { x: x + 0.3, y: y + from, w: w - 0.6, h: alone ? own[i] : tileH - from - 0.2 }, takeZ);
      x += w + gap;
    });
    y += tileH + gap;
  }
  const heights = snug(Math.max(0.4, bottom - y) - 0.1 * rest.length, restNeeds, 0.4);
  rest.forEach((block, i) => {
    const h = heights[i];
    placePrimary(ctx, els, block, { x: box.x, y, w: box.w, h }, takeZ);
    y += h + 0.1;
  });
  if (comp.takeawayTreatment === "verdict" || comp.takeawayTreatment === "annotation") {
    els.push(...takeawayEls(ctx, y, box.bottom, takeZ()));
  }
  return els;
}

const MEASURE_KIND: Record<string, "bar" | "hbar" | "line" | "pie" | "doughnut" | "area"> = {
  comparison: "bar",
  trend: "line",
  composition: "doughnut",
};

function chartKindFor(block: ContentBlock): "bar" | "hbar" | "line" | "pie" | "doughnut" | "area" {
  if (block.chartKind !== undefined) return block.chartKind;
  if (block.measure !== undefined) return MEASURE_KIND[block.measure] ?? "bar";
  return "bar";
}

// Resolved chart label typography: the caption role's family and
// nominal size in the muted ink secondary text deserves. Labels
// never shrink — the size below is the floor as well as the
// nominal, so unreadable labels diagnose instead of shrinking.
// A pie has no axes to crowd, so its few words are read from the back row.
const ROUND_LABEL = 16;
function chartLabelStyle(design: DesignSystem, round = false): { family: string; size: number; color: string } {
  const { run } = resolveRunStyle(design, "caption", { color: design.palette.inkMuted.hex });
  return { family: run.family, size: round ? Math.max(ROUND_LABEL, run.size) : run.size, color: run.color };
}

const shortLabel = (t: string): string => (t.length > 40 ? `${t.slice(0, 40)}…` : t);

// Bounded native chart capacity assessment. PowerPoint lays out
// axes and legends by client rules the scene cannot see, so the
// compiler checks what it can prove with footprint arithmetic
// alone: no word wider than the chart itself (impossible
// everywhere), no category word wider than its slot on cartesian
// charts (collides at any size), no label line taller than its row
// on hbar charts, and no legend volume larger than the chart. Full
// sentences that merely wrap are PowerPoint's own wrapping to
// absorb — only unbreakable words and exhausted space diagnose.
function assessChartCapacity(
  design: DesignSystem,
  block: ContentBlock,
  region: Box,
  report: { slideId: string; elementId: string; semanticRef: string; sink: FitDiagnostic[] },
): void {
  const { fit } = resolveRunStyle(design, "caption", {});
  const lineH = fit.size / 72 * (fit.line ?? 1.35);
  const emit = (message: string): void => {
    report.sink.push({
      slideId: report.slideId, elementId: report.elementId, semanticRef: report.semanticRef,
      role: "caption", kind: "chart-label-overflow", message,
    });
  };
  const cats = (block.categories ?? []).map((c) => String(c ?? ""));
  const names = (block.series ?? []).map((s) => String(s.name ?? ""));
  const kind = chartKindFor(block);
  const wordsOf = (t: string): string[] => t.split(/\s+/).filter(Boolean);
  const longest = (t: string): { word: string; w: number } => {
    let word = "";
    let w = 0;
    // Hyphen fragments, matching the table word rule: renderers
    // break after hyphens, so only unbreakable fragments count.
    for (const cand of wordsOf(t).flatMap(wordFragments)) {
      const cw = measure(cand, fit);
      if (cw > w) {
        word = cand;
        w = cw;
      }
    }
    return { word, w };
  };
  const cartesian = kind === "bar" || kind === "line" || kind === "area";
  const slotW = region.w / Math.max(1, cats.length);
  for (const label of cats) {
    const { word, w } = longest(label);
    if (word === "") continue;
    if (w > Math.max(0.1, region.w)) {
      emit(`chart ${kind} label "${shortLabel(label)}" carries a ${round2(w)}in word in a ${round2(region.w)}in chart — shorten the label`);
    } else if (cartesian && w > Math.max(0.1, slotW)) {
      emit(`chart ${kind} category "${shortLabel(label)}" needs ${round2(w)}in in a ${round2(slotW)}in slot — shorten the label or widen the chart`);
    }
  }
  for (const label of names) {
    const { word, w } = longest(label);
    if (word === "") continue;
    if (w > Math.max(0.1, region.w)) {
      emit(`chart ${kind} series "${shortLabel(label)}" carries a ${round2(w)}in word in a ${round2(region.w)}in chart — shorten the name`);
    }
  }
  if (kind === "hbar") {
    const slotH = region.h / Math.max(1, cats.length);
    if (cats.length > 0 && lineH > slotH) {
      emit(`chart hbar has ${cats.length} rows in ${round2(region.h)}in — labels need ${round2(lineH)}in each; cut categories or grow the chart`);
    }
  }
  const legend = (kind === "pie" || kind === "doughnut") && names.length <= 1 && cats.length ? cats : names;
  const { lines: legendLines, lineH: legendLineH } = measureLegendLines(design, legend, region.w);
  if (legendLines * legendLineH > region.h) {
    emit(`chart ${kind} legend needs ${round2(legendLines * legendLineH)}in in a ${round2(region.h)}in chart — shorten series names`);
  }
}

function chartScene(ctx: MechanismCtx, takeZ: () => number): SceneElement[] {
  const { slide, design, box, comp } = ctx;
  const els: SceneElement[] = [];
  const { el: title, below } = titleBox(ctx, headlineSize(ctx), takeZ());
  els.push(title);
  const hasHeadlineTakeaway = slide.takeaway !== undefined && comp.takeawayTreatment === "headline";
  let y = hasHeadlineTakeaway ? below + 0.7 : below;
  if (hasHeadlineTakeaway) els.push(...takeawayEls(ctx, below, box.bottom, takeZ()));
  const bottom = box.bottom - (comp.takeawayTreatment === "verdict" || comp.takeawayTreatment === "annotation" ? 0.6 : 0);
  const charts = slide.blocks.filter((b) => b.kind === "chart");
  const rest = slide.blocks.filter((b) => b.kind !== "chart");
  // A pie is as large as its box is high, so what is said of it goes beside it.
  const round = charts.length === 1 && rest.length > 0 && rest.every((b) => b.kind === "text" || b.kind === "list") && box.w >= 9 && ["pie", "doughnut"].includes(chartKindFor(charts[0]));
  const chartH = round ? bottom - y : rest.length
    ? Math.max(1.5, (bottom - y) * (comp.densityClass === "sparse" ? 0.7 : 0.6))
    : Math.max(1.5, bottom - y);
  // Three or more charts with nothing beside them are small multiples: a
  // two-column grid, so each keeps a readable height.
  const grid = charts.length >= 3 && !rest.length;
  const cols = grid ? 2 : 1, rowsN = Math.ceil(charts.length / cols);
  const cellW = grid ? (box.w - 0.4) / 2 : round ? box.w * 0.58 : box.w;
  charts.forEach((block, i) => {
    const h = grid ? (chartH - 0.3 * (rowsN - 1)) / rowsN
      : charts.length > 1 ? Math.max(1.0, (chartH - 0.3 * (charts.length - 1)) / charts.length) : chartH;
    const cy = y + (grid ? Math.floor(i / cols) * (h + 0.3) : charts.length > 1 ? i * (h + 0.3) : 0);
    const cx = box.x + (grid ? (i % cols) * (cellW + 0.4) : 0);
    // Every slice carries its own share, so "percent" under the pie says nothing.
    const unit = ["pie", "doughnut"].includes(chartKindFor(block)) && /^(?:%|per ?cent(?:age)?)$/i.test(block.unit ?? "") ? undefined : block.unit;
    const capH = (unit !== undefined ? 0.3 : 0) + (block.caption ? 0.4 : 0);
    const chartRegion = { x: cx, y: cy, w: cellW, h: Math.max(0.4, h - capH) };
    placePrimary(ctx, els, block, chartRegion, takeZ);
    let ty = cy + Math.max(0.4, h - capH);
    if (unit !== undefined) {
      els.push(textEl(`${slide.id}:${block.id}:unit`, block.id,
        { x: cx, y: ty, w: cellW, h: 0.3 },
        [{ runs: [{ text: `Unit: ${unit}`, role: "caption", color: design.palette.inkMuted.hex }], align: "left" as const }],
        takeZ(), fitOf(ctx)));
      ty += 0.3;
    }
    if (block.caption) {
      els.push(textEl(`${slide.id}:${block.id}:caption`, block.id,
        { x: cx, y: ty, w: cellW, h: 0.4 },
        [{ runs: [{ text: block.caption, role: "caption", color: design.palette.inkMuted.hex }], align: "center" as const }],
        takeZ(), fitOf(ctx)));
    }
  });
  let ry = round ? y : y + chartH + 0.2;
  const aside = round ? { x: box.x + cellW + 0.4, w: box.w - cellW - 0.4 } : { x: box.x, w: box.w };
  const heights = distribute(Math.max(0.4, bottom - ry) - 0.1 * rest.length, rest.map(() => 1), 0.3);
  rest.forEach((block, i) => {
    const h = heights[i];
    placePrimary(ctx, els, block, { ...aside, y: ry, h }, takeZ);
    ry += h + 0.1;
  });
  if (comp.takeawayTreatment === "verdict" || comp.takeawayTreatment === "annotation") {
    els.push(...takeawayEls(ctx, ry, box.bottom, takeZ()));
  }
  return els;
}

function sequenceScene(ctx: MechanismCtx, takeZ: () => number): SceneElement[] {
  const { slide, design, box, comp } = ctx;
  const els: SceneElement[] = [];
  const { el: title, below } = titleBox(ctx, headlineSize(ctx), takeZ());
  els.push(title);
  const hasHeadlineTakeaway = slide.takeaway !== undefined && comp.takeawayTreatment === "headline";
  let y = hasHeadlineTakeaway ? below + 0.7 : below;
  if (hasHeadlineTakeaway) els.push(...takeawayEls(ctx, below, box.bottom, takeZ()));
  const bottom = box.bottom - (comp.takeawayTreatment === "verdict" || comp.takeawayTreatment === "annotation" ? 0.6 : 0);
  const steps = slide.blocks.filter((b) => b.kind === "text");
  const rest = slide.blocks.filter((b) => b.kind !== "text");
  const gap = 0.3;
  if (comp.variantKey === "sequence/cycle" && steps.length >= 2) {
    // Closed arrangement on an ellipse; authored order defines cycle
    // order; numbered badges plus connectors carry direction (no
    // arrowhead primitive exists in the scene contract).
    const cx = box.x + box.w / 2;
    const cy = (y + bottom) / 2;
    const rx = Math.max(0.5, box.w / 2 - 1.2);
    const ry = Math.max(0.8, (bottom - y) / 2 - 0.8);
    const cw = 2.2;
    const ch = 1.1;
    steps.forEach((block, i) => {
      const ang = (2 * Math.PI * i) / steps.length - Math.PI / 2;
      const px = cx + rx * Math.cos(ang) - cw / 2;
      const py = cy + ry * Math.sin(ang) - ch / 2;
      els.push(cardEl(`${slide.id}:${block.id}:frame`, block.id,
        { x: px, y: py, w: cw, h: ch }, "ellipse", design, takeZ()));
      placePrimary(ctx, els, block, { x: px + 0.2, y: py + 0.15, w: cw - 0.4, h: ch - 0.3 }, takeZ);
      const nx = cx + rx * Math.cos((2 * Math.PI * (i + 1)) / steps.length - Math.PI / 2);
      const ny = cy + ry * Math.sin((2 * Math.PI * (i + 1)) / steps.length - Math.PI / 2);
      els.push({
        id: `${slide.id}:${block.id}:link`, kind: "line",
        x: px + cw / 2, y: py + ch / 2, w: 0.01, h: 0.01, z: takeZ(),
        provenance: "compiler", semanticRef: block.id,
        line: { x2: nx, y2: ny, stroke: design.palette.rule.hex, strokeWidth: 1.5 },
      });
    });
    y = bottom;
  } else if (slide.layoutHint?.flowDirection === "down" && steps.length >= 2) {
    // Top to bottom: a rail of numbered chips with each step beside its
    // chip. Element IDs match the across layout (frame, badge, link), so
    // switching direction keeps any human edit tied to the same step.
    const n = steps.length;
    const chip = 0.5;
    const railX = box.x + 0.34;
    const textX = railX + 0.6;
    const textW = box.x + box.w - textX;
    const rowGap = 0.12;
    const avail = Math.max(0.8, bottom - y) - (rest.length ? 1.2 : 0);
    const rowH = Math.max(chip, (avail - rowGap * (n - 1)) / n);
    steps.forEach((block, i) => {
      const ry = y + i * (rowH + rowGap);
      const cy = ry + rowH / 2;
      if (i < n - 1) {
        els.push({
          id: `${slide.id}:${block.id}:link`, kind: "line",
          x: railX, y: cy + chip / 2, w: 0.01, h: 0.01, z: takeZ(),
          provenance: "compiler", semanticRef: block.id,
          line: { x2: railX, y2: cy + rowH + rowGap - chip / 2, stroke: design.palette.rule.hex, strokeWidth: 1.5 },
        });
      }
      els.push(shapeEl(`${slide.id}:${block.id}:frame`, block.id,
        { x: railX - chip / 2, y: cy - chip / 2, w: chip, h: chip }, "ellipse", design.palette.accent.hex, takeZ()));
      els.push({ ...textEl(`${slide.id}:${block.id}:badge`, block.id,
        { x: railX - chip / 2, y: cy - chip / 2, w: chip, h: chip },
        [{ runs: [{ text: String(i + 1), role: "subhead", bold: true, color: design.palette.onAccent.hex }], align: "center" as const }],
        takeZ(), { ...fitOf(ctx), policy: "one-line" }), valign: "middle" as const });
      // Centred on the row so the step reads level with its chip.
      const step = placePrimary(ctx, els, block, { x: textX, y: ry, w: textW, h: rowH }, takeZ);
      if (step.kind === "text") step.valign = "middle";
    });
    y += n * (rowH + rowGap);
    const restHeights = distribute(Math.max(0.4, bottom - y) - 0.1 * rest.length, rest.map(() => 1), 0.3);
    rest.forEach((block, i) => {
      const h = restHeights[i];
      placePrimary(ctx, els, block, { x: box.x, y, w: box.w, h }, takeZ);
      y += h + 0.1;
    });
  } else {
    const n = Math.max(steps.length, 1);
    const space = Math.max(0.8, Math.max(0.8, bottom - y) - (rest.length ? 1.2 : 0));
    // Steps run in one row while they fit; when the tallest step would not
    // fit its narrow column (seven agenda items in seven columns), they wrap
    // into rows of wider cards — two, or three — the first that seats every
    // step, else whichever overflows least.
    // Each arrangement is tried by fitting its steps at the readable floor
    // into a scratch sink: the first where every step seats wins, else the
    // one with the fewest steps that cannot.
    const shapeFor = (rows: number) => {
      const per = Math.ceil(n / rows);
      const cw = (box.w - gap * (per - 1)) / per;
      const demand = Math.max(...steps.map((b) => textDemand(design, b, cw - 0.4))) + 0.8 + 0.2;
      const rowH = (space - gap * (rows - 1)) / rows;
      const ch = Math.min(rowH, Math.max(1.6, demand));
      const probe: FitDiagnostic[] = [];
      for (const b of steps) placePrimary({ ...ctx, sink: probe }, [], b, { x: 0, y: 0, w: cw - 0.4, h: Math.max(0.2, ch - 0.8) }, () => 0);
      return { rows, per, cw, demand, rowH, misses: new Set(probe.map((d) => d.elementId)).size };
    };
    const rowsTried = [1, 2, 3].filter((r) => r === 1 || (n >= 2 * r - 1 && r <= Math.ceil(n / 2)));
    let shapes = rowsTried.map((r) => shapeFor(r));
    // When no arrangement seats the step bodies, the steps keep their
    // titles and the bodies go to the speaker notes — an agenda reads as
    // its titles — rather than every step overflowing its card.
    if (shapes.every((sh) => sh.misses > 0) && steps.every((b) => b.label && b.text)) {
      for (const b of steps) ctx.folded?.push(`${b.label}: ${b.text}`);
      steps.splice(0, steps.length, ...steps.map((b) => ({ ...b, text: undefined })));
      shapes = rowsTried.map((r) => shapeFor(r));
    }
    const shape = shapes.find((sh) => sh.misses === 0) ?? shapes.reduce((a, b) => (b.misses < a.misses ? b : a));
    const { per, cw, rows } = shape;
    // Every card is as tall as the step that needs the most room (badge band
    // plus measured text), never taller than its row.
    const h = Math.min(shape.rowH, Math.max(1.6, shape.demand) * 1.25);
    const blockH = rows * h + (rows - 1) * gap;
    // The steps sit in the middle of their space, not at the top.
    if (!rest.length) y += (space - blockH) / 2;
    steps.forEach((block, i) => {
      const r = Math.floor(i / per), c = i % per;
      // A short last row is centred under the full ones.
      const inRow = r === rows - 1 ? n - per * (rows - 1) : per;
      const x = box.x + (box.w - (inRow * cw + (inRow - 1) * gap)) / 2 + c * (cw + gap);
      const cy = y + r * (h + gap);
      els.push(cardEl(`${slide.id}:${block.id}:frame`, block.id,
        { x, y: cy, w: cw, h }, "roundRect", design, takeZ()));
      els.push(textEl(`${slide.id}:${block.id}:badge`, block.id,
        { x: x + 0.2, y: cy + 0.15, w: 0.4, h: 0.4 },
        [{ runs: [{ text: String(i + 1), role: "subhead", bold: true, color: design.palette.accent.hex }], align: "left" as const }],
        takeZ(), { ...fitOf(ctx), policy: "one-line" }));
      placePrimary(ctx, els, block, { x: x + 0.2, y: cy + 0.6, w: cw - 0.4, h: Math.max(0.2, h - 0.8) }, takeZ);
      if (comp.variantKey === "sequence/cause-effect" && i < steps.length - 1 && c < inRow - 1) {
        els.push({
          id: `${slide.id}:${block.id}:link`, kind: "line",
          x: x + cw, y: cy + h / 2, w: 0.01, h: 0.01, z: takeZ(),
          provenance: "compiler", semanticRef: block.id,
          line: { x2: x + cw + gap, y2: cy + h / 2, stroke: design.palette.accent.hex, strokeWidth: 2 },
        });
      }
    });
    y += blockH + gap;
    const restHeights = distribute(Math.max(0.4, bottom - y) - 0.1 * rest.length, rest.map(() => 1), 0.3);
    rest.forEach((block, i) => {
      const h = restHeights[i];
      placePrimary(ctx, els, block, { x: box.x, y, w: box.w, h }, takeZ);
      y += h + 0.1;
    });
  }
  if (comp.takeawayTreatment === "verdict" || comp.takeawayTreatment === "annotation") {
    els.push(...takeawayEls(ctx, y, box.bottom, takeZ()));
  }
  return els;
}

// The first block at the centre and the rest on a ring around it, joined by
// spokes — a concept and its parts. Returns null when the ring cannot clear
// the hub or its own cards, so the caller falls back to tiers instead of
// drawing an overlap.
function radialHierarchy(ctx: MechanismCtx, top: number, bottom: number, takeZ: () => number): SceneElement[] | null {
  const { slide, design, box } = ctx;
  const [hub, ...parts] = slide.blocks;
  const n = parts.length;
  if (n < 2 || n > 6) return null;
  if (!slide.connections?.length && box.w >= 9) return sidesHierarchy(ctx, top, bottom, takeZ);
  const areaH = bottom - top;
  const cardW = Math.min(3.0, box.w / 4.2), cardH = Math.min(1.25, areaH / 3.2);
  const hubW = Math.min(3.2, box.w * 0.26), hubH = Math.min(1.5, areaH * 0.32);
  const cx = box.x + box.w / 2, cy = top + areaH / 2;
  const radX = box.w / 2 - cardW / 2, radY = areaH / 2 - cardH / 2;
  if (radX <= 0 || radY <= 0) return null;
  const centres = parts.map((_, i) => {
    const a = (2 * Math.PI * i) / n - Math.PI / 2;
    return { x: cx + radX * Math.cos(a), y: cy + radY * Math.sin(a) };
  });
  const overlaps = (a: { x: number; y: number; w: number; h: number }, b: { x: number; y: number; w: number; h: number }, pad: number) =>
    Math.abs(a.x - b.x) < (a.w + b.w) / 2 + pad && Math.abs(a.y - b.y) < (a.h + b.h) / 2 + pad;
  const cards = centres.map((c) => ({ ...c, w: cardW, h: cardH }));
  // The hub is an ellipse, so a card clears it when the card's nearest point
  // to the centre lies outside the (padded) ellipse — corners may tuck in.
  const clearsHub = (c: { x: number; y: number; w: number; h: number }) => {
    const nx = Math.min(Math.max(cx, c.x - c.w / 2), c.x + c.w / 2) - cx;
    const ny = Math.min(Math.max(cy, c.y - c.h / 2), c.y + c.h / 2) - cy;
    return (nx / (hubW / 2 + 0.15)) ** 2 + (ny / (hubH / 2 + 0.15)) ** 2 >= 1;
  };
  if (!cards.every(clearsHub)) return null;
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) if (overlaps(cards[i], cards[j], 0.1)) return null;

  const els: SceneElement[] = [];
  // Authored connections replace the default spokes; either way the lines
  // draw first, so the hub and cards sit over their ends.
  const centreOf = new Map([[hub.id, { x: cx, y: cy }], ...parts.map((b, i) => [b.id, centres[i]] as [string, { x: number; y: number }])]);
  const nodeBoxes = [{ x: cx - hubW / 2, y: cy - hubH / 2, w: hubW, h: hubH }, ...centres.map((c) => ({ x: c.x - cardW / 2, y: c.y - cardH / 2, w: cardW, h: cardH }))];
  const authored = slide.connections?.length ? connectionEls(ctx, centreOf, { w: cardW / 2, h: cardH / 2 }, takeZ, nodeBoxes) : null;
  if (authored) els.push(...authored.lines);
  if (!authored) parts.forEach((block, i) => {
    els.push({
      id: `${slide.id}:${block.id}:link`, kind: "line",
      x: cx, y: cy, w: 0.01, h: 0.01, z: takeZ(),
      provenance: "compiler", semanticRef: block.id,
      line: { x2: centres[i].x, y2: centres[i].y, stroke: design.palette.accent.hex, strokeWidth: 1.5 },
    });
  });
  els.push(cardEl(`${slide.id}:${hub.id}:frame`, hub.id,
    { x: cx - hubW / 2, y: cy - hubH / 2, w: hubW, h: hubH }, "ellipse", design, takeZ()));
  // The ellipse's inscribed rectangle keeps the hub's text off its curve.
  const inset = { w: hubW * 0.7, h: hubH * 0.7 };
  const hubText = placePrimary(ctx, els, hub, { x: cx - inset.w / 2, y: cy - inset.h / 2, w: inset.w, h: inset.h }, takeZ);
  if (hubText.kind === "text") {
    hubText.valign = "middle";
    for (const p of hubText.paragraphs ?? []) p.align = "center";
  }
  parts.forEach((block, i) => {
    const { x, y } = centres[i];
    els.push(cardEl(`${slide.id}:${block.id}:frame`, block.id,
      { x: x - cardW / 2, y: y - cardH / 2, w: cardW, h: cardH }, "roundRect", design, takeZ()));
    const text = placePrimary(ctx, els, block, { x: x - cardW / 2 + 0.2, y: y - cardH / 2 + 0.12, w: cardW - 0.4, h: cardH - 0.24 }, takeZ);
    if (text.kind === "text") text.valign = "middle";
  });
  for (const label of authored?.labels ?? []) els.push(...label());
  return els;
}

// The same hub with its parts in a column on each side, read down the left and
// then down the right. A ring stacks three boxes in the height of the slide, which leaves
// each too short for readable type; two columns give a card most of the
// room beside the hub.
function sidesHierarchy(ctx: MechanismCtx, top: number, bottom: number, takeZ: () => number): SceneElement[] {
  const { slide, design, box } = ctx;
  const [hub, ...parts] = slide.blocks;
  const left = Math.ceil(parts.length / 2);
  const areaH = bottom - top, gap = 0.3, gutter = 0.5;
  const hubW = Math.min(3.8, box.w * 0.32), hubH = Math.min(2.6, areaH * 0.75);
  const cardW = (box.w - hubW) / 2 - gutter;
  const cardH = Math.min(1.9, (areaH - gap * (left - 1)) / left);
  const cx = box.x + box.w / 2, cy = top + areaH / 2;
  const column = (count: number, x: number) => Array.from({ length: count }, (_, i) =>
    ({ x, y: cy + (i - (count - 1) / 2) * (cardH + gap) - cardH / 2, w: cardW, h: cardH }));
  const cards = [...column(left, box.x), ...column(parts.length - left, box.x + box.w - cardW)];

  const els: SceneElement[] = parts.map((block, i) => ({
    id: `${slide.id}:${block.id}:link`, kind: "line",
    x: cx, y: cy, w: 0.01, h: 0.01, z: takeZ(),
    provenance: "compiler", semanticRef: block.id,
    line: { x2: i < left ? cards[i].x + cardW : cards[i].x, y2: cards[i].y + cardH / 2, stroke: design.palette.accent.hex, strokeWidth: 1.5 },
  }));
  els.push(cardEl(`${slide.id}:${hub.id}:frame`, hub.id,
    { x: cx - hubW / 2, y: cy - hubH / 2, w: hubW, h: hubH }, "ellipse", design, takeZ()));
  const inset = { w: hubW * 0.74, h: hubH * 0.67 };
  const hubText = placePrimary(ctx, els, hub, { x: cx - inset.w / 2, y: cy - inset.h / 2, w: inset.w, h: inset.h }, takeZ);
  if (hubText.kind === "text") {
    hubText.valign = "middle";
    for (const p of hubText.paragraphs ?? []) p.align = "center";
  }
  parts.forEach((block, i) => {
    const c = cards[i];
    els.push(cardEl(`${slide.id}:${block.id}:frame`, block.id, c, "roundRect", design, takeZ()));
    const text = placePrimary(ctx, els, block, { x: c.x + 0.2, y: c.y + 0.12, w: c.w - 0.4, h: c.h - 0.24 }, takeZ);
    if (text.kind === "text") text.valign = "middle";
  });
  return els;
}

// Connection lines, drawn before the nodes so each line appears to start
// and end at a node's edge, plus a label chip at the midpoint of the visible
// part of the line. `half` is a node's half-size, for clipping that midpoint.
function connectionEls(ctx: MechanismCtx, centres: Map<string, { x: number; y: number }>, half: { w: number; h: number }, takeZ: () => number, nodes: Box[] = []): { lines: SceneElement[]; labels: (() => SceneElement[])[] } {
  const { slide, design } = ctx;
  const lines: SceneElement[] = [], labels: (() => SceneElement[])[] = [];
  // Chips already placed are obstacles for later ones, so two labels near
  // the same gap never stack.
  const obstacles: Box[] = [...nodes];
  const clip = (p: { x: number; y: number }, q: { x: number; y: number }) => {
    const dx = q.x - p.x, dy = q.y - p.y;
    let t = 1;
    if (dx !== 0) t = Math.min(t, half.w / Math.abs(dx));
    if (dy !== 0) t = Math.min(t, half.h / Math.abs(dy));
    return { x: p.x + dx * t, y: p.y + dy * t };
  };
  (slide.connections ?? []).forEach((link, i) => {
    const a = centres.get(link.from), b = centres.get(link.to);
    if (!a || !b || link.from === link.to) return;
    lines.push({
      id: `${slide.id}:link-${i}`, kind: "line", x: a.x, y: a.y, w: 0.01, h: 0.01, z: takeZ(),
      provenance: "compiler", semanticRef: link.from,
      line: { x2: b.x, y2: b.y, stroke: design.palette.rule.hex, strokeWidth: 1.25 },
    });
    const text = link.label;
    if (text) {
      const s = clip(a, b), e = clip(b, a);
      const { fit } = resolveRunStyle(design, "caption", {});
      const w = Math.min(1.8, measure(text, fit) + 0.25), h = 0.3;
      // The midpoint first; when a node sits on it (a link across the hub),
      // the first point along the line where the chip clears every node.
      const at = (t: number) => ({ x: s.x + (e.x - s.x) * t, y: s.y + (e.y - s.y) * t });
      const covered = (p: { x: number; y: number }) => obstacles.reduce((sum, n) =>
        sum + Math.max(0, Math.min(p.x + w / 2, n.x + n.w) - Math.max(p.x - w / 2, n.x))
          * Math.max(0, Math.min(p.y + h / 2, n.y + n.h) - Math.max(p.y - h / 2, n.y)), 0);
      // When no point is wholly clear, the one a node covers least.
      const candidates = [0.5, 0.4, 0.6, 0.3, 0.7, 0.2, 0.8, 0.12, 0.88, 0.06, 0.94].map(at);
      const mid = candidates.find((p) => covered(p) === 0)
        ?? candidates.reduce((best, p) => covered(p) < covered(best) ? p : best);
      obstacles.push({ x: mid.x - w / 2, y: mid.y - h / 2, w, h });
      labels.push(() => [
        shapeEl(`${slide.id}:link-${i}:chip`, link.from, { x: mid.x - w / 2, y: mid.y - h / 2, w, h }, "rect", design.palette.bg.hex, takeZ()),
        { ...textEl(`${slide.id}:link-${i}:label`, link.from, { x: mid.x - w / 2, y: mid.y - h / 2, w, h },
          [{ runs: [{ text, role: "caption", color: design.palette.inkMuted.hex }], align: "center" as const }],
          takeZ(), { ...fitOf(ctx), policy: "one-line" }), valign: "middle" as const },
      ]);
    }
  });
  return { lines, labels };
}

// A node graph laid out along its connections, as the legacy diagram did:
// each node's depth is its longest chain of incoming links, depths become
// layers, and nodes within a layer are ordered by the mean position of their
// sources so links cross as little as possible. Layers run top to bottom
// unless the slide reads across or the layers would be too thin.
function graphHierarchy(ctx: MechanismCtx, top: number, bottom: number, takeZ: () => number): SceneElement[] {
  const { slide, design, box } = ctx;
  const els: SceneElement[] = [];
  const ids = slide.blocks.map((b) => b.id);
  const known = new Set(ids);
  const links = (slide.connections ?? []).filter((l) => known.has(l.from) && known.has(l.to) && l.from !== l.to);
  const depth = new Map(ids.map((id) => [id, 0]));
  for (let pass = 0; pass < ids.length; pass++) {
    for (const l of links) depth.set(l.to, Math.max(depth.get(l.to)!, depth.get(l.from)! + 1));
  }
  const maxDepth = Math.max(0, ...depth.values());
  const layers: string[][] = Array.from({ length: maxDepth + 1 }, () => []);
  for (const id of ids) layers[depth.get(id)!].push(id);
  const areaH = bottom - top;
  const vertical = slide.layoutHint?.flowDirection !== "across" && areaH / (maxDepth + 1) >= 0.85;
  const across = vertical ? areaH : box.w;
  const along = vertical ? box.w : areaH;
  const position = (id: string) => layers[depth.get(id)!].indexOf(id);
  const barycenter = (id: string) => {
    const sources = links.filter((l) => l.to === id).map((l) => l.from);
    return sources.length ? sources.reduce((n, s) => n + position(s), 0) / sources.length : position(id);
  };
  for (let pass = 0; pass < 3; pass++) {
    for (const layer of layers) {
      const keys = new Map(layer.map((id) => [id, barycenter(id)]));
      layer.sort((a, b) => keys.get(a)! - keys.get(b)!);
    }
  }
  const widest = Math.max(...layers.map((l) => l.length));
  const layerSpaceX = vertical ? along / widest : across / (maxDepth + 1);
  const layerSpaceY = vertical ? across / (maxDepth + 1) : along / widest;
  // Labelled links need their chip to fit in the gap between layers, so
  // nodes give up that much along the direction the layers run.
  const { fit: chipStyle } = resolveRunStyle(design, "caption", {});
  const labelled = links.filter((l) => l.label);
  const chipGapX = !vertical && labelled.length ? Math.max(...labelled.map((l) => Math.min(1.8, measure(l.label!, chipStyle) + 0.25))) + 0.1 : 0;
  const chipGapY = vertical && labelled.length ? 0.4 : 0;
  const nodeW = Math.min(2.7, Math.max(1.2, layerSpaceX - 0.3 - chipGapX));
  const nodeH = Math.max(0.6, Math.min(1.6, layerSpaceY - 0.25 - chipGapY));
  const centres = new Map<string, { x: number; y: number }>();
  // Along-the-layer positions: the first layer spreads evenly; every later
  // node sits at the mean of its sources, so a child lands under its parent,
  // then neighbours are pushed apart to a node's width and the layer is
  // pulled back inside the slide.
  const alongPos = new Map<string, number>();
  const nodeAlong = vertical ? nodeW : nodeH, spacing = nodeAlong + (vertical ? 0.3 : 0.2);
  layers.forEach((layer, li) => {
    const per = along / layer.length;
    const want = layer.map((id, ni) => {
      const sources = links.filter((l) => l.to === id && alongPos.has(l.from)).map((l) => alongPos.get(l.from)!);
      return { id, at: li && sources.length ? sources.reduce((n, v) => n + v, 0) / sources.length : per * (ni + 0.5) };
    });
    // Nodes that would touch merge into a run centred on the mean of where
    // its members want to be, so siblings spread evenly about their parent.
    const runs: { members: typeof want; centre: number }[] = [];
    const first = (r: { members: typeof want; centre: number }) => r.centre - ((r.members.length - 1) * spacing) / 2;
    for (const w of want) {
      runs.push({ members: [w], centre: w.at });
      while (runs.length > 1) {
        const last = runs[runs.length - 1], prev = runs[runs.length - 2];
        if (first(last) >= first(prev) + prev.members.length * spacing - 1e-9) break;
        const members = [...prev.members, ...last.members];
        runs.splice(runs.length - 2, 2, { members, centre: members.reduce((n, m) => n + m.at, 0) / members.length });
      }
    }
    const placed = runs.flatMap((r) => r.members.map((m, i) => ({ id: m.id, at: first(r) + i * spacing })));
    // Then the layer as a whole is pulled back inside the slide.
    const shift = placed.length
      ? Math.max(nodeAlong / 2 - placed[0].at, Math.min(0, along - nodeAlong / 2 - placed[placed.length - 1].at))
      : 0;
    for (const p of placed) alongPos.set(p.id, p.at + shift);
  });
  layers.forEach((layer, li) => {
    const c = across * (li + 0.5) / (maxDepth + 1);
    for (const id of layer) {
      const a = alongPos.get(id)!;
      centres.set(id, vertical ? { x: box.x + a, y: top + c } : { x: box.x + c, y: top + a });
    }
  });
  const frames = [...centres.values()].map((c) => ({ x: c.x - nodeW / 2, y: c.y - nodeH / 2, w: nodeW, h: nodeH }));
  const { lines, labels } = connectionEls({ ...ctx, slide: { ...slide, connections: links } }, centres, { w: nodeW / 2, h: nodeH / 2 }, takeZ, frames);
  els.push(...lines);
  // A crowded graph cannot seat every node's body at a readable size. When
  // any node's cannot, every labelled node shows its label alone — one
  // look across the diagram — and the bodies move to the speaker notes, as
  // the legacy renderer hid bodies in crowded diagrams. Never text spilling
  // out of its box over its neighbours.
  const inner = { w: nodeW - 0.2, h: nodeH - 0.12 };
  const fold = slide.blocks.some((block) => {
    if (!block.label || !block.text) return false;
    const probe: FitDiagnostic[] = [];
    placePrimary({ ...ctx, sink: probe }, [], block, { x: box.x, y: top, ...inner }, () => 0);
    return probe.length > 0;
  });
  for (const block of slide.blocks) {
    const c = centres.get(block.id)!;
    const frame = { x: c.x - nodeW / 2, y: c.y - nodeH / 2, w: nodeW, h: nodeH };
    els.push(cardEl(`${slide.id}:${block.id}:frame`, block.id, frame, "roundRect", design, takeZ()));
    let shown = block;
    if (fold && block.label && block.text) {
      shown = { ...block, text: undefined };
      ctx.folded?.push(`${block.label}: ${block.text}`);
    }
    const text = placePrimary(ctx, els, shown, { x: frame.x + 0.1, y: frame.y + 0.06, ...inner }, takeZ);
    if (text.kind === "text") {
      text.valign = "middle";
      for (const p of text.paragraphs ?? []) p.align = "center";
    }
  }
  for (const label of labels) els.push(...label());
  return els;
}

// Every block a full-width band, top block first — a stack of layers. Each
// band carries an accent edge, its label on the left, its text in the middle
// and its items as pills on the right, as the legacy layered layout drew it.
// A funnel narrows each band toward the bottom and a pyramid widens it, both
// centred, from the full width down to 40% of it.
function layeredHierarchy(ctx: MechanismCtx, top: number, bottom: number, takeZ: () => number, shape: "layers" | "funnel" | "pyramid" = "layers"): SceneElement[] {
  const { slide, design } = ctx;
  const els: SceneElement[] = [];
  const n = slide.blocks.length;
  const gap = 0.09;
  const bandH = Math.max(0.35, (bottom - top - gap * (n - 1)) / n);
  const widthAt = (i: number) => {
    if (shape === "layers" || n < 2) return ctx.box.w;
    const t = i / (n - 1);
    return ctx.box.w * (shape === "funnel" ? 1 - 0.6 * t : 0.4 + 0.6 * t);
  };
  const { fit: pillStyle } = resolveRunStyle(design, "caption", {});
  const pillW = (t: string) => Math.min(2.3, measure(t, pillStyle) + 0.4);
  const pillH = Math.min(0.32, bandH * 0.7);
  // Pills share one strip width across bands so their left edges align and
  // every body gets the same room.
  const demand = Math.max(0, ...slide.blocks.map((b) => (b.items ?? []).reduce((w, t) => w + pillW(t) + 0.1, 0)));
  slide.blocks.forEach((block, i) => {
    const ly = top + i * (bandH + gap);
    const bw = widthAt(i);
    const box = { ...ctx.box, x: ctx.box.x + (ctx.box.w - bw) / 2, w: bw };
    const labelW = Math.min(3.2, Math.max(1.9, box.w * 0.28));
    const strip = Math.min(demand, Math.max(0, box.w - labelW - 0.3 - 1.8));
    els.push(cardEl(`${slide.id}:${block.id}:frame`, block.id, { x: box.x, y: ly, w: box.w, h: bandH }, "roundRect", design, takeZ()));
    els.push(shapeEl(`${slide.id}:${block.id}:rail`, block.id, { x: box.x, y: ly, w: 0.06, h: bandH }, "rect", design.palette.accent.hex, takeZ()));
    if (block.label) {
      els.push({ ...textEl(`${slide.id}:${block.id}:label`, block.id,
        { x: box.x + 0.24, y: ly, w: labelW - 0.24, h: bandH },
        [{ runs: [{ text: block.label, role: "subhead", bold: true, color: ink(design) }], align: "left" as const }],
        takeZ(), fitOf(ctx)), valign: "middle" as const });
    }
    const bodyX = box.x + labelW + 0.3;
    const bodyW = Math.max(0.5, box.w - labelW - 0.3 - strip - 0.2);
    if (block.text) {
      const body = placePrimary(ctx, els, { ...block, label: undefined, items: undefined }, { x: bodyX, y: ly, w: bodyW, h: bandH }, takeZ);
      if (body.kind === "text") body.valign = "middle";
    }
    const scale = Math.min(1, strip / Math.max(1e-9, (block.items ?? []).reduce((w, t) => w + pillW(t) + 0.1, 0)));
    let px = box.x + box.w - 0.18;
    [...(block.items ?? [])].reverse().forEach((item, k) => {
      const index = (block.items?.length ?? 0) - 1 - k;
      const w = pillW(item) * scale;
      px -= w;
      const pill = { x: px, y: ly + (bandH - pillH) / 2, w, h: pillH };
      els.push({
        id: `${slide.id}:${block.id}:pill-${index}`, kind: "shape", ...pill, z: takeZ(),
        provenance: "compiler", semanticRef: block.id,
        shape: { form: "roundRect", fill: design.palette.surface.hex, stroke: design.palette.rule.hex, strokeWidth: 1 },
      });
      els.push({ ...textEl(`${slide.id}:${block.id}:pill-${index}-text`, block.id, pill,
        [{ runs: [{ text: item, role: "caption", color: ink(design) }], align: "center" as const }],
        takeZ(), { ...fitOf(ctx), policy: "one-line" }), valign: "middle" as const });
      px -= 0.1;
    });
  });
  return els;
}

function hierarchyScene(ctx: MechanismCtx, takeZ: () => number): SceneElement[] {
  const { slide, design, box, comp } = ctx;
  const els: SceneElement[] = [];
  const { el: title, below } = titleBox(ctx, headlineSize(ctx), takeZ());
  els.push(title);
  const hasHeadlineTakeaway = slide.takeaway !== undefined && comp.takeawayTreatment === "headline";
  let y = hasHeadlineTakeaway ? below + 0.7 : below;
  if (hasHeadlineTakeaway) els.push(...takeawayEls(ctx, below, box.bottom, takeZ()));
  const bottom = box.bottom - (comp.takeawayTreatment === "verdict" || comp.takeawayTreatment === "annotation" ? 0.6 : 0);
  const gap = 0.4;
  if (!slide.blocks.length) return els;
  if (slide.layoutHint?.arrangement === "graph") {
    els.push(...graphHierarchy(ctx, y, bottom, takeZ));
    if (comp.takeawayTreatment === "verdict" || comp.takeawayTreatment === "annotation") {
      els.push(...takeawayEls(ctx, bottom, box.bottom, takeZ()));
    }
    return els;
  }
  const banded = slide.layoutHint?.arrangement;
  if (banded === "layers" || banded === "funnel" || banded === "pyramid") {
    els.push(...layeredHierarchy(ctx, y, bottom, takeZ, banded));
    if (comp.takeawayTreatment === "verdict" || comp.takeawayTreatment === "annotation") {
      els.push(...takeawayEls(ctx, bottom, box.bottom, takeZ()));
    }
    return els;
  }
  if (slide.layoutHint?.arrangement === "radial") {
    const radial = radialHierarchy(ctx, y, bottom, takeZ);
    if (radial) {
      els.push(...radial);
      if (comp.takeawayTreatment === "verdict" || comp.takeawayTreatment === "annotation") {
        els.push(...takeawayEls(ctx, bottom, box.bottom, takeZ()));
      }
      return els;
    }
  }
  // Conservative tiers from authored order only: first block is the
  // parent tier, the rest share the child tier. No invented edges.
  // The parent tier is as tall as its text (within a third of the room,
  // never under 0.8in), so the children keep the rest.
  const parent = slide.blocks[0];
  const tierRoom = bottom - y;
  const parentH = Math.min(Math.max(0.8, textDemand(design, parent, box.w - 0.6) + 0.3), Math.max(1.0, tierRoom * 0.32));
  els.push(cardEl(`${slide.id}:${parent.id}:frame`, parent.id,
    { x: box.x, y, w: box.w, h: parentH }, "roundRect", design, takeZ()));
  placePrimary(ctx, els, parent, { x: box.x + 0.3, y: y + 0.15, w: box.w - 0.6, h: Math.max(0.2, parentH - 0.3) }, takeZ);
  y += parentH + gap;
  const children = slide.blocks.slice(1);
  if (children.length) {
    // Up to four children share one row; more go three to a row. Rows share
    // the height by what they hold.
    const cols = children.length <= 4 ? children.length : 3;
    const rows = Math.ceil(children.length / cols);
    const cw = (box.w - gap * (cols - 1)) / cols;
    const rowNeed = Array.from({ length: rows }, (_, ri) => Math.max(...children.slice(ri * cols, ri * cols + cols).map((b) => textDemand(design, b, cw - 0.5) + 0.3)));
    const heights = distribute(Math.max(0.6, bottom - y) - gap * (rows - 1), rowNeed, 0.6);
    let ri = 0;
    children.forEach((block, i) => {
      if (i % cols === 0 && i > 0) {
        y += heights[ri] + gap;
        ri++;
      }
      const ch = heights[Math.min(ri, heights.length - 1)];
      const cx = box.x + (i % cols) * (cw + gap);
      els.push(cardEl(`${slide.id}:${block.id}:frame`, block.id,
        { x: cx, y, w: cw, h: ch }, "roundRect", design, takeZ()));
      placePrimary(ctx, els, block, { x: cx + 0.25, y: y + 0.15, w: cw - 0.5, h: Math.max(0.2, ch - 0.3) }, takeZ);
    });
  }
  if (comp.takeawayTreatment === "verdict" || comp.takeawayTreatment === "annotation") {
    els.push(...takeawayEls(ctx, y, box.bottom, takeZ()));
  }
  return els;
}

const CAPTION_H = 0.35;

function placePicture(ctx: MechanismCtx, els: SceneElement[], block: ContentBlock, region: Box, caption: string | undefined, takeZ: () => number): void {
  const { design, slide } = ctx;
  const paras = (caption ?? "").split("\n").map((line) => ({ runs: [{ text: line, role: "caption", color: design.palette.inkMuted.hex }], align: "left" as const }));
  // A caption takes the lines it needs, up to a quarter of its picture.
  const textH = caption ? Math.max(CAPTION_H * paras.length, Math.min(region.h * 0.25, nominalContentHeight(design, paras as RoleParagraph[], region.w) + 0.06)) : 0;
  const imageH = caption ? Math.max(0.3, region.h - textH - 0.05) : region.h;
  placePrimary(ctx, els, block, { x: region.x, y: region.y, w: region.w, h: imageH }, takeZ);
  if (caption) {
    els.push(textEl(`${slide.id}:${block.id}:caption`, block.id,
      { x: region.x, y: region.y + imageH + 0.05, w: region.w, h: textH }, paras, takeZ(), fitOf(ctx)));
  }
}

function mediaLedScene(ctx: MechanismCtx, takeZ: () => number): SceneElement[] {
  const { slide, design, box, comp } = ctx;
  const els: SceneElement[] = [];
  const { el: title, below } = titleBox(ctx, headlineSize(ctx), takeZ());
  els.push(title);
  const hasHeadlineTakeaway = slide.takeaway !== undefined && comp.takeawayTreatment === "headline";
  let y = hasHeadlineTakeaway ? below + 0.7 : below;
  if (hasHeadlineTakeaway) els.push(...takeawayEls(ctx, below, box.bottom, takeZ()));
  const bottom = box.bottom - (comp.takeawayTreatment === "verdict" || comp.takeawayTreatment === "annotation" ? 0.6 : 0);
  const images = slide.blocks.filter((b) => b.kind === "image");
  const rest = slide.blocks.filter((b) => b.kind !== "image");
  const gap = 0.5;
  // An authored caption is content, so it is always drawn; the alt text
  // stands in only on evidence slides, where the image is the argument.
  const captionOf = (block: ContentBlock): string | undefined =>
    block.caption ?? (comp.variantKey === "media-led/evidence" ? block.alt : undefined);
  const placeImage = (block: ContentBlock, region: Box) => placePicture(ctx, els, block, region, captionOf(block), takeZ);
  // Images with nothing to sit beside take the whole box as a grid.
  if (!rest.length && images.length) {
    const h = Math.max(0.5, bottom - y);
    const cols = images.length <= 3 ? images.length : images.length === 4 ? 2 : 3;
    const rows = Math.ceil(images.length / cols);
    const cellW = (box.w - gap * (cols - 1)) / cols;
    const cellH = (h - 0.3 * (rows - 1)) / rows;
    images.forEach((block, i) => {
      placeImage(block, { x: box.x + (i % cols) * (cellW + gap), y: y + Math.floor(i / cols) * (cellH + 0.3), w: cellW, h: cellH });
    });
    if (comp.takeawayTreatment === "verdict" || comp.takeawayTreatment === "annotation") {
      els.push(...takeawayEls(ctx, y, box.bottom, takeZ()));
    }
    return els;
  }
  const share = comp.mediaTreatment === "dominant" ? 0.65
    : comp.mediaTreatment === "subordinate" ? 0.3
    : 0.45;
  const mediaW = images.length ? (box.w - gap) * share : 0;
  const textW = images.length ? box.w - mediaW - gap : box.w;
  const mediaRight = (slide.layoutHint?.mediaSide ?? slide.layoutHint?.mediaLean) === "right";
  const mediaX = mediaRight ? box.x + textW + gap : box.x;
  const textX = mediaRight ? box.x : box.x + mediaW + gap;
  const h = Math.max(0.5, bottom - y);
  const imageHeights = distribute(h - 0.2 * images.length, images.map(() => 1), 0.5);
  let my = y;
  images.forEach((block, i) => {
    const ih = imageHeights[i];
    placeImage(block, { x: mediaX, y: my, w: mediaW, h: ih });
    my += ih + 0.2;
  });
  const restHeights = distribute(h - 0.1 * rest.length, rest.map(() => 1), 0.3);
  let ry = y;
  rest.forEach((block, i) => {
    const rh = restHeights[i];
    placePrimary(ctx, els, block, { x: textX, y: ry, w: textW, h: rh }, takeZ);
    ry += rh + 0.1;
  });
  if (comp.takeawayTreatment === "verdict" || comp.takeawayTreatment === "annotation") {
    els.push(...takeawayEls(ctx, y, box.bottom, takeZ()));
  }
  return els;
}

function framedProseScene(ctx: MechanismCtx, takeZ: () => number): SceneElement[] {
  const { slide, design, box, comp } = ctx;
  const els: SceneElement[] = [];
  const { el: title, below } = titleBox(ctx, headlineSize(ctx), takeZ());
  els.push(title);
  const hasHeadlineTakeaway = slide.takeaway !== undefined && comp.takeawayTreatment === "headline";
  let y = hasHeadlineTakeaway ? below + 0.7 : below;
  if (hasHeadlineTakeaway) els.push(...takeawayEls(ctx, below, box.bottom, takeZ()));
  const bottom = box.bottom - (comp.takeawayTreatment === "verdict" || comp.takeawayTreatment === "annotation" ? 0.6 : 0);
  const carded = ["framed-prose/limitation", "framed-prose/recommendation", "framed-prose/conclusion"].includes(comp.variantKey);
  const texts = slide.blocks.every((b) => ["text", "list", "quote", "callout"].includes(b.kind)), space = Math.max(0.6, bottom - y) - 0.2 * slide.blocks.length;
  const needs = slide.blocks.map((b) => texts ? textDemand(design, b, box.w - 0.8) + statusBand(b) : Infinity);
  const heights = !texts ? distribute(space, slide.blocks.map(() => 1.2), 0.6)
    : carded ? filled(space, snug(space, needs.map((n) => n + 0.5), 0.6, 1.1), ctx.frame ? 1 : FILLS)
    : stackHeights(ctx, space, box.w);
  slide.blocks.forEach((block, i) => {
    const h = heights[i];
    const inset = cardInset(h - 0.08, needs[i], 0.2);
    if (comp.variantKey === "framed-prose/limitation") {
      // Bordered card: rule-border frame plus inset content.
      els.push(cardEl(`${slide.id}:${block.id}:frame`, block.id,
        { x: box.x, y, w: box.w, h }, "roundRect", design, takeZ()));
      placePrimary(ctx, els, block, { x: box.x + 0.4, y: y + inset, w: box.w - 0.8, h: Math.max(0.2, h - inset - cardFoot(block, inset, 0.2, 0.2)) }, takeZ);
    } else if (comp.variantKey === "framed-prose/recommendation" || comp.variantKey === "framed-prose/conclusion") {
      // Filled card with an accent top rule.
      els.push(cardEl(`${slide.id}:${block.id}:frame`, block.id,
        { x: box.x, y, w: box.w, h }, "roundRect", design, takeZ()));
      els.push(shapeEl(`${slide.id}:${block.id}:rule`, block.id,
        { x: box.x, y, w: box.w, h: 0.08 }, "rect", design.palette.accent.hex, takeZ()));
      placePrimary(ctx, els, block, { x: box.x + 0.4, y: y + 0.08 + inset, w: box.w - 0.8, h: Math.max(0.2, h - 0.08 - inset - cardFoot(block, inset, 0.2, 0.2)) }, takeZ);
    } else if (standsAlone(slide)) {
      const at = y + 0.15 + lowered(h - textDemand(design, block, box.w - 0.35), 0.4), primary = placePrimary(ctx, els, block, { x: box.x + 0.35, y: at, w: box.w - 0.35, h: h - 0.15 }, takeZ, undefined, { sparse: "top" });
      els.splice(els.indexOf(primary), 0, shapeEl(`${slide.id}:${block.id}:rule`, block.id,
        { x: box.x, y: at, w: 0.08, h: Math.min(h - 0.15, textDemand(design, block, box.w - 0.35) + 0.1) }, "rect", design.palette.accent.hex, takeZ()));
    } else {
      placePrimary(ctx, els, block, { x: box.x, y, w: box.w, h }, takeZ, undefined, { sparse: "top" });
    }
    y += h + 0.2;
  });
  if (comp.takeawayTreatment === "verdict" || comp.takeawayTreatment === "annotation") {
    els.push(...takeawayEls(ctx, y, box.bottom, takeZ()));
  }
  return els;
}

function escapeScene(ctx: MechanismCtx, takeZ: () => number): SceneElement[] {
  const { slide, box } = ctx;
  const els: SceneElement[] = [];
  const { el: title, below } = titleBox(ctx, headlineSize(ctx), takeZ());
  els.push(title);
  const hasHeadlineTakeaway = slide.takeaway !== undefined && ctx.comp.takeawayTreatment === "headline";
  let y = hasHeadlineTakeaway ? below + 0.7 : below;
  if (hasHeadlineTakeaway) els.push(...takeawayEls(ctx, below, box.bottom, takeZ()));
  const bottom = box.bottom - (ctx.comp.takeawayTreatment === "verdict" || ctx.comp.takeawayTreatment === "annotation" ? 0.6 : 0);
  const heights = distribute(Math.max(0.4, bottom - y) - 0.1 * slide.blocks.length, slide.blocks.map(() => 1), 0.3);
  slide.blocks.forEach((block, i) => {
    const h = heights[i];
    placePrimary(ctx, els, block, { x: box.x, y, w: box.w, h }, takeZ, undefined, { sparse: "top" });
    y += h + 0.1;
  });
  if (ctx.comp.takeawayTreatment === "verdict" || ctx.comp.takeawayTreatment === "annotation") {
    els.push(...takeawayEls(ctx, y, box.bottom, takeZ()));
  }
  return els;
}

// Body sizes a slide may be set in, largest first, in points. A theme's own
// body size is the smallest it reads well at; a slide with room to spare is
// set larger, as a person would, rather than leaving its lower half empty.
const ROOMY_BODY = [24, 22, 20, 18, 16.5, 15, 14, 13];
// One statement is all its slide says, and is set to be read from the back row.
const ALONE_BODY = [28, 25, 22.5];
// A short one is the slide, and leads its heading rather than leaving half the
// page empty under it.
const SHORT_BODY = [38, 34, 31], SHORT_CHARS = 150, OVER_HEADING = 1.3;
const shortAlone = (slide: SlideIntent): boolean => standsAlone(slide) && slide.blocks.filter((b) => !isContext(b)).every((b) => ("text" in b ? String(b.text ?? "") : "").length <= SHORT_CHARS);
const standsAlone = (slide: SlideIntent): boolean => {
  const own = slide.blocks.filter((b) => !isContext(b));
  return own.length === 1 && ["text", "callout"].includes(own[0].kind);
};
// Past this a slide has little to say. Running text and cards may grow into
// the room; a table, a chart or a drawing has its own use for it.
const SPACIOUS = 18;
const GROWS: ReadonlySet<string> = new Set(["prose-list", "framed-prose", "card-grid", "comparison", "metric", "sequence", "media-led"]);
// Larger than this against its heading, the text and not the heading leads;
// fewer characters to a line than this, and a card reads as a column of words.
const UNDER_HEADING = 0.8, LINE_CHARS = 20, POINT_GAP_LEAST = 0.35;
// Below the theme's size there is one step, for a slide that would otherwise
// overflow or lose text to the notes; never under this.
const COMPACT = 0.86, COMPACT_MIN = 10;

function scaledDesign(design: DesignSystem, body: number, title = 1): DesignSystem {
  const base = roleSize(design, "body", 13), k = body / base;
  const roles = { ...design.roles };
  const set = (role: string, size: number) => { if (roles[role]) roles[role] = { ...roles[role], size: Math.round(size * 10) / 10 }; };
  set("body", body);
  // Lane names and band labels keep their step above the body.
  set("subhead", Math.min(roleSize(design, "subhead", 15) * Math.max(1, k), Math.max(roleSize(design, "subhead", 15) * (SPACIOUS / base), body + 2)));
  set("heading", roleSize(design, "heading", 30) * title);
  return { ...design, roles };
}

type PicturePlace = { at: "left" | "right" | "top" | "tile" | "edge"; side: "left" | "right" };
// A grid's picture is worth its place from this height on.
const TILE_H = 1.9;
// Cut to a strip across the slide, an upright picture shows its middle and
// nothing else.
const WIDE_ENOUGH = 1.3;

// Where a picture beside this slide goes, the best place first. It follows
// what the slide is: a cover opens on one that runs off the edge, cards have
// a place among them, steps and sides of a comparison read across under a
// strip, and words alone share the slide with it.
function picturePlaces(slide: SlideIntent, comp: SlideCompositionPlan): PicturePlace[] {
  const beside = slide.blocks.find(isBeside), own = slide.blocks.filter((b) => b !== beside && !isContext(b)), n = own.length;
  const said = slide.layoutHint?.mediaSide, lean = slide.layoutHint?.mediaLean ?? "right";
  if (comp.family === "divider") return [{ at: "edge", side: said === "left" || said === "right" ? said : comp.variantKey === "divider/transition" ? "left" : "right" }];
  if (said) return [{ at: said, side: lean }];
  const side: PicturePlace = { at: lean, side: lean }, wide = (beside?.ratio ?? WIDE_ENOUGH) >= WIDE_ENOUGH;
  if (own.some((b) => b.kind === "quote")) return [{ at: "edge", side: lean }, side];
  if (comp.family === "card-grid" && (n === 3 || n === 5) && !comp.emphasisTargets.length) return [{ at: "tile", side: lean }, side];
  const across = comp.family === "comparison" || (comp.family === "sequence" && n <= 4 && comp.variantKey !== "sequence/cycle")
    || (comp.family === "metric" && own.filter((b) => b.kind === "stat").length > 1) || (comp.family === "card-grid" && n === 2);
  return across && wide ? [{ at: "top", side: lean }, side] : [side];
}

// The larger the picture, the less the slide has to say.
const PICTURE_SHARE: Record<string, number> = { sparse: 0.46, standard: 0.39, dense: 0.34 };
const PICTURE_GAP = 0.45, EDGE_SHARE = 0.42;

// A picture that runs off the side of the slide, clear of whatever the
// institution has standing there.
function edgeRegion(side: "left" | "right", chrome: SlideChromePlan | null): Box {
  const w = SCENE_W * EDGE_SHARE, x = side === "left" ? 0 : SCENE_W - w;
  let top = 0, bottom = SCENE_H;
  for (const mark of [chrome?.banner, chrome?.mark, chrome?.presenter, chrome?.slideNumber]) {
    if (!mark || mark.box.x >= x + w || mark.box.x + mark.box.w <= x) continue;
    if (mark.box.y + mark.box.h / 2 < SCENE_H / 2) top = Math.max(top, mark.box.y + mark.box.h + 0.2);
    else bottom = Math.min(bottom, mark.box.y - 0.12);
  }
  return { x, y: top, w, h: bottom - top };
}

/**
 * One slide, set in the largest body size at which all of it fits: every
 * text at its full size and nothing moved to the notes. One size serves the
 * whole slide, so cards in a row never disagree. When no size seats it all,
 * the theme's own size is used and the misfits are reported.
 */
export function compilePlannedSlide(
  slide: SlideIntent,
  comp: SlideCompositionPlan,
  design: DesignSystem,
  sink: FitDiagnostic[] = [],
  chrome: SlideChromePlan | null = null,
  backgrounds: SlideBackgrounds | null = null,
): SlideScene {
  if (!slide.blocks.some(isBeside)) {
    const { scene, diagnostics } = setInLargest(slide, comp, design, chrome, backgrounds, null);
    sink.push(...diagnostics);
    return scene;
  }
  // The first place that leaves the words whole and no smaller than the theme
  // sets them; failing that, the one that costs them least.
  let best: Setting | null = null;
  for (const place of picturePlaces(slide, comp)) {
    const set = setInLargest(slide, comp, design, chrome, backgrounds, place);
    if (!best || set.lost < best.lost || (set.lost === best.lost && set.size > best.size + 0.05)) best = set;
    if (!best.lost && best.size >= roleSize(design, "body", 13)) break;
  }
  sink.push(...best!.diagnostics);
  return best!.scene;
}

type Setting = { scene: SlideScene; diagnostics: FitDiagnostic[]; lost: number; size: number };

function setInLargest(slide: SlideIntent, comp: SlideCompositionPlan, design: DesignSystem, chrome: SlideChromePlan | null, backgrounds: SlideBackgrounds | null, place: PicturePlace | null): Setting {
  const base = roleSize(design, "body", 13);
  const headline = roleSize(design, "heading", 30);
  const compact = Math.max(COMPACT_MIN, Math.round(base * COMPACT * 10) / 10);
  const alone = standsAlone(slide), short = shortAlone(slide);
  const steps = [
    ...[...(short ? SHORT_BODY : []), ...(alone ? ALONE_BODY : []), ...ROOMY_BODY].filter((size) => size > base + 0.25 && (size <= SPACIOUS || (GROWS.has(comp.family) && size <= (short ? OVER_HEADING : alone ? 0.95 : UNDER_HEADING) * headline))).map((size) => ({ size, title: 1 })),
    { size: base, title: 1 },
    { size: base, title: 0.8 },
    ...(compact < base ? [{ size: compact, title: 0.8 }] : []),
  ];
  let fallback: Setting | null = null;
  // A smaller size never pays for the space under the subtitle.
  const framed = comp.family !== "divider" && slide.blocks.some(isContext);
  for (const step of steps.flatMap((s) => (framed && s.size > base ? [{ ...s, gap: true }, { ...s, gap: false }] : [{ ...s, gap: false }]))) {
    const diagnostics: FitDiagnostic[] = [], folded: string[] = [];
    const scene = drawPlannedSlide(slide, comp, scaledDesign(design, step.size, step.title), diagnostics, chrome, backgrounds, folded, step.gap, place);
    // A fallback to a table is a choice of form, not a misfit of size.
    const misfits = diagnostics.filter((d) => d.kind !== "chart-fallback-table");
    if (!misfits.length && !folded.length && (step.size <= base || setAt(scene, step.size)) && (step.size <= base || linesRead(scene, step.size))) {
      return { scene, diagnostics, lost: 0, size: step.size };
    }
    // Losing text to the notes is worse than a line past its box.
    const lost = folded.length * 100 + misfits.length;
    if (step.size <= base && (!fallback || lost < fallback.lost)) fallback = { scene, diagnostics, lost, size: step.size };
  }
  return fallback!;
}

// Whether every body text is drawn at `size`: a larger setting that only
// fits by shrinking some boxes would mix sizes on one slide.
function setAt(scene: SlideScene, size: number): boolean {
  return scene.elements.every((el) => el.id.endsWith(":context") || (el.paragraphs ?? []).every((p) => (p.runs ?? []).every((r) => r.role !== "body" || (r.size ?? size) >= size - 0.05)));
}

// Whether every body text has room for a line worth reading at `size`.
function linesRead(scene: SlideScene, size: number): boolean {
  // Set larger than it needs, a list keeps space between its points.
  const lists = scene.elements.filter((el) => el.paragraphs?.[1]?.bullet);
  if (lists.length === 1 && (lists[0].paragraphs![1].spaceBefore ?? 0) < size * POINT_GAP_LEAST) return false;
  return scene.elements.every((el) => {
    if (size <= SPACIOUS) return true;
    const chars = (el.w * 72) / (size * 0.5);
    // A name of two or three words reads as well in a narrow column.
    return chars >= LINE_CHARS || (el.paragraphs ?? []).every((p) => !p.runs.some((r) => r.role === "body") || p.runs.reduce((n, r) => n + r.text.length, 0) <= chars * 1.8);
  });
}

function drawPlannedSlide(
  slide: SlideIntent,
  comp: SlideCompositionPlan,
  design: DesignSystem,
  sink: FitDiagnostic[],
  chrome: SlideChromePlan | null,
  backgrounds: SlideBackgrounds | null,
  folded: string[],
  roomy: boolean,
  place: PicturePlace | null,
): SlideScene {
  slide = { ...slide, blocks: slide.blocks.map(unlabelled) as SlideIntent["blocks"] };
  const beside = slide.blocks.find(isBeside);
  if (beside) {
    const blocks = slide.blocks.filter((b) => b !== beside) as SlideIntent["blocks"];
    // Four or more steps in the narrower room read better down than squeezed across.
    slide = { ...slide, blocks, ...(place!.at !== "top" && blocks.length > 3 ? { layoutHint: { flowDirection: "down", ...slide.layoutHint } } : {}) };
  }
  const grounded = designForSurface(design, comp);
  const frame = contentBox(grounded), divider = comp.family === "divider", at = beside ? place!.at : null;
  const edge = at === "edge" ? edgeRegion(place!.side, chrome) : null;
  const pictureW = edge ? edge.w : at === "left" || at === "right" ? (frame.w - PICTURE_GAP) * PICTURE_SHARE[comp.densityClass] : 0;
  const pictureLeft = edge ? place!.side === "left" : at === "left";
  const box = edge ? (pictureLeft ? { ...frame, x: edge.w + PICTURE_GAP, w: frame.x + frame.w - edge.w - PICTURE_GAP } : { ...frame, w: edge.x - PICTURE_GAP - frame.x })
    : pictureW ? { ...frame, x: pictureLeft ? frame.x + pictureW + PICTURE_GAP : frame.x, w: frame.w - pictureW - PICTURE_GAP } : frame;
  const strip = at === "top" ? Math.min(2.3, (frame.bottom - frame.y) * 0.34) : 0;
  const context = comp.family === "divider" ? [] : slide.blocks.filter(isContext);
  const carriers = slide.blocks.filter((b) => !context.includes(b));
  const framed = context.length > 0 && carriers.length > 0;
  const contextH = framed ? contextHeights(grounded, context, edge ? box.w : frame.w).reduce((n, h) => n + h, 0) + (roomy ? CONTEXT_GAP : 0) : 0;
  const ctx: MechanismCtx = {
    slide: framed ? { ...slide, blocks: carriers as SlideIntent["blocks"] } : slide,
    comp, design: grounded, box, sink, topRightReserve: chrome?.topRightReserve ?? 0,
    ...(pictureW && !edge ? { frame } : {}),
    ...(at === "tile" ? { tile: { block: beside!, first: place!.side === "left" } } : {}),
    ...(framed || strip ? { contextH: contextH + (strip ? strip + 0.2 : 0) } : {}),
    folded,
  };
  let z = 0;
  const takeZ = (): number => (z += 10);
  let elements: SceneElement[];
  switch (comp.family) {
    case "divider": elements = dividerScene({ ...ctx }, takeZ); break;
    case "prose-list": elements = proseListScene({ ...ctx }, takeZ); break;
    case "card-grid": elements = cardGridScene({ ...ctx }, takeZ); break;
    case "comparison": elements = comparisonScene({ ...ctx }, takeZ); break;
    case "data-table": elements = dataTableScene({ ...ctx }, takeZ); break;
    case "metric": elements = metricScene({ ...ctx }, takeZ); break;
    case "chart": elements = chartScene({ ...ctx }, takeZ); break;
    case "sequence": elements = sequenceScene({ ...ctx }, takeZ); break;
    case "hierarchy": elements = hierarchyScene({ ...ctx }, takeZ); break;
    case "media-led": elements = mediaLedScene({ ...ctx }, takeZ); break;
    case "framed-prose": elements = framedProseScene({ ...ctx }, takeZ); break;
    case "escape": elements = escapeScene({ ...ctx }, takeZ); break;
    default: elements = escapeScene({ ...ctx }, takeZ); break;
  }
  if (framed) {
    const title = elements.find((e) => e.id === `${slide.id}:title:heading`);
    elements.push(...contextLines(ctx, context, title ? title.y + title.h + 0.06 : box.y, takeZ));
  }
  if (edge) placePrimary(ctx, elements, beside!, edge, takeZ);
  else if (beside && at !== "tile") {
    const title = elements.find((e) => e.id === `${slide.id}:title:heading`);
    const y = title ? title.y + title.h + 0.15 + contextH : frame.y;
    placePicture(ctx, elements, beside, strip ? { x: frame.x, y, w: frame.w, h: strip } : { x: pictureLeft ? frame.x : frame.x + frame.w - pictureW, y, w: pictureW, h: Math.max(0.5, frame.bottom - y) }, beside.caption, takeZ);
  }
  void takeZ;
  if (chrome) {
    // Chrome renders above ordinary content on the continuing z
    // sequence: deterministic for identical inputs, stable across
    // recompiles, never derived from array length.
    elements.push(...emitChromeElements(chrome, takeZ));
  }
  return {
    id: slide.id,
    width: SCENE_W,
    height: SCENE_H,
    background: sceneBackground(design, comp, backgrounds),
    elements: clampScene(elements),
    layoutState: "managed",
    recipeId: comp.family,
    ...(notesWith(slide.speakerNotes, ctx.folded ?? []) ? { notes: notesWith(slide.speakerNotes, ctx.folded ?? []) } : {}),
  };
}

// Heads the part of a scene's notes the layout moved off the slide; the
// generation fit audit (src/v2-fit.js) reads what follows it.
export const FOLDED_NOTES_HEADING = "On the slide as labels only:";

// The slide's own notes, then what the layout moved off the slide.
function notesWith(notes: string | undefined, folded: string[]): string | undefined {
  if (!folded.length) return notes;
  const moved = `${FOLDED_NOTES_HEADING}\n${folded.map((f) => `- ${f}`).join("\n")}`;
  return notes ? `${notes}\n\n${moved}` : moved;
}

// Last-resort canvas clamp: representative fixtures never trigger it
// (their geometry is honestly budgeted above); pathological density
// cannot produce off-canvas or degenerate boxes because of it.
function clampScene(elements: SceneElement[]): SceneElement[] {
  const clampBox = (x: number, y: number, w: number, h: number): [number, number, number, number] => {
    const cx = Math.min(Math.max(x, 0), SCENE_W - 0.05);
    const cy = Math.min(Math.max(y, 0), SCENE_H - 0.05);
    return [cx, cy, Math.max(0.05, Math.min(w, SCENE_W - cx)), Math.max(0.05, Math.min(h, SCENE_H - cy))];
  };
  const walk = (els: SceneElement[]): SceneElement[] => els.map((el) => {
    const [x, y, w, h] = clampBox(el.x, el.y, el.w, el.h);
    const out = { ...el, x, y, w, h };
    if (el.kind === "line" && el.line) {
      out.line = {
        ...el.line,
        x2: Math.min(Math.max(el.line.x2, 0), SCENE_W),
        y2: Math.min(Math.max(el.line.y2, 0), SCENE_H),
      };
    }
    if (el.group?.children) out.group = { children: walk(el.group.children) };
    return out;
  });
  return walk(elements);
}

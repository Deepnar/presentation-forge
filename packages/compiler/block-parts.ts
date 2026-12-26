// One block of content as elements: its words, its table, its status mark and its caveat.

import type { ContentBlock } from "../model/intent.generated.ts";
import type { DesignSystem } from "../model/design.generated.ts";
import type { SceneElement } from "../model/scene.generated.ts";
import {
  ownsMarker, centerSparseBox, POINT_GAP, POINT_GAP_WIDE, spacedPoints, nominalContentHeight, measureTableCells, type FitDiagnostic,
  type FitPolicy, type RoleParagraph, type TableCellMeasure,
} from "./text-fit.ts";
import { maxColumns, splitWidths } from "../core/table.ts";
import { cardFillOf } from "./background.ts";
import {
  chartColors, distribute, ICON_SIDE, iconAside, iconEl, ink, labelSize, primaryId, roleSize, round2, shapeEl, snug, textEl,
  type Box, type MechanismCtx, type Para,
} from "./scene-parts.ts";
import { assessChartCapacity, chartKindFor, chartLabelStyle } from "./figure-scenes.ts";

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

// Every cell is measured at the width of its column, so a row is as tall as its
// text will wrap. A short table shrinks to its content; a full one keeps the
// region. Table text is never made smaller: what does not fit is reported.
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

export function tableElement(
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
        // A pie in PowerPoint holds one series and would drop the others, so
        // several series become a table with the exact values.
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

// Inches added to every measured text, so a height that fits exactly is not
// refused by a rounding error.
export const CAPACITY_SLACK = 0.25;

// The part of it a crowded slide may take back.
export const SLACK_GIVE = 0.2;

// Minimum useful heights: a side card below this reads as a sliver
// whatever it holds; a support block below this cannot carry a line.
export const MIN_SIDE_ROW = 0.8;

export const MIN_SUPPORT = 0.4;

// One block's element and what goes with it. Every layout places blocks through
// this, so tone and caveats look the same everywhere. `render` draws another
// element in its place. A caveat has room of its own; the tone rail stands
// beside the text and never covers it.
export function placePrimary(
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
    // A caveat follows text that was centred; otherwise it stands at the bottom
    // of the region. Tables, charts and pictures always have it at the bottom,
    // since where they end is not known here.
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

// Texts one under another. A lone one has the slide to spread its points in;
// several follow each other closely instead of each floating in its share.
export function stackHeights(ctx: MechanismCtx, available: number, width: number): number[] {
  const { blocks } = ctx.slide;
  const flows = blocks.length > 1 && blocks.every((b) => ["text", "list", "quote", "callout"].includes(b.kind));
  if (!flows) return distribute(available, blocks.map(() => 1), 0.4);
  const gap = (roleSize(ctx.design, "body", 13) * (blocks.filter((b) => b.kind === "list").length === 1 ? POINT_GAP_WIDE : POINT_GAP)) / 72;
  return snug(available, blocks.map((b) => textDemand(ctx.design, b, width) + statusBand(b) + 0.15 + (b.kind === "list" ? gap * ((b.items?.length ?? 1) - 1) : 0)), 0.4);
}

// Status badge reservation the shared placement path takes for
// status-bearing blocks, mirroring the caveat band below. Demand
// models must include it wherever they promise fit, or the badge
// band silently eats the text budget it was allocated before.
export function statusBand(block: ContentBlock): number {
  return block.status === "implemented" || block.status === "planned" ? STATUS_H + STATUS_GAP : 0;
}

// Nominal vertical demand of one block's flowing text at a carrier
// width: measured paragraphs plus planning slack plus the caveat
// band the shared placement path reserves for uncertain blocks.
// Pure measurement — fitting verifies inside the chosen geometry.
export function textDemand(design: DesignSystem, block: ContentBlock, width: number): number {
  const { paras } = blockParas(block, design);
  return nominalContentHeight(design, paras, width - iconAside(block, width)) + CAPACITY_SLACK
    + (block.uncertainty !== undefined ? CAVEAT_H + 0.05 : 0);
}

// Intrinsic minimum for support blocks whose content is not flowing
// text: tables resolve their real natural height through the table
// layout contract; charts and images size by aspect the compiler
// must not probe, so they plan at the card minimum and the fitter
// keeps them honest.
export function supportDemand(ctx: MechanismCtx, block: ContentBlock, width: number): number {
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
export function sideDemand(ctx: MechanismCtx, block: ContentBlock, textW: number): number {
  const railW = toneFor(ctx.comp.outcomeTreatments, block) === "cautionary" ? 0.12 : 0;
  return Math.max(MIN_SIDE_ROW, textDemand(ctx.design, block, Math.max(0.5, textW - railW)) + 0.4 + statusBand(block));
}

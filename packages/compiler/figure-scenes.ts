// Layouts led by numbers: tables, metrics and charts.

import type { ContentBlock } from "../model/intent.generated.ts";
import type { DesignSystem } from "../model/design.generated.ts";
import type { SceneElement } from "../model/scene.generated.ts";
import { measureLegendLines, type FitDiagnostic } from "./text-fit.ts";
import { measure, wordFragments } from "../core/fit.ts";
import { resolveRunStyle } from "./typography.ts";
import { AIR, cardEl, distribute, fitOf, primaryId, round2, snug, textEl, type Box, type MechanismCtx } from "./scene-parts.ts";
import { placePrimary, supportDemand, tableElement, textDemand } from "./block-parts.ts";
import { headlineSize, takeawayEls, titleBox } from "./heading-parts.ts";

export function dataTableScene(ctx: MechanismCtx, takeZ: () => number): SceneElement[] {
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

export function metricScene(ctx: MechanismCtx, takeZ: () => number): SceneElement[] {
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

export function chartKindFor(block: ContentBlock): "bar" | "hbar" | "line" | "pie" | "doughnut" | "area" {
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

export function chartLabelStyle(design: DesignSystem, round = false): { family: string; size: number; color: string } {
  const { run } = resolveRunStyle(design, "caption", { color: design.palette.inkMuted.hex });
  return { family: run.family, size: round ? Math.max(ROUND_LABEL, run.size) : run.size, color: run.color };
}

const shortLabel = (t: string): string => (t.length > 40 ? `${t.slice(0, 40)}…` : t);

// PowerPoint places axes and legends by its own rules, so only what is certain
// is checked: a word wider than the chart or its slot, a label taller than its
// row, a legend larger than the chart.
export function assessChartCapacity(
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

export function chartScene(ctx: MechanismCtx, takeZ: () => number): SceneElement[] {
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

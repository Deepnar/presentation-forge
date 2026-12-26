// Layouts that set blocks side by side: cards, quadrants, lanes, Venn sets and comparisons.

import type { ContentBlock } from "../model/intent.generated.ts";
import type { SceneElement } from "../model/scene.generated.ts";
import { type FitPolicy } from "./text-fit.ts";
import { cardFillOf } from "./background.ts";
import {
  cardEl, cardFoot, cardInset, distribute, filled, FILLS, fitOf, iconEl, ink, shapeEl, snug, textEl, TILE_H, type Box, type MechanismCtx,
} from "./scene-parts.ts";
import { MIN_SIDE_ROW, MIN_SUPPORT, placePrimary, sideDemand, SLACK_GIVE, statusBand, supportDemand, textDemand } from "./block-parts.ts";
import { headlineSize, takeawayEls, titleBox } from "./heading-parts.ts";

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

export function cardGridScene(ctx: MechanismCtx, takeZ: () => number): SceneElement[] {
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

export function comparisonScene(ctx: MechanismCtx, takeZ: () => number): SceneElement[] {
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

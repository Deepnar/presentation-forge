// Layouts that draw how things relate: sequences, trees, layers and connections.

import type { SceneElement } from "../model/scene.generated.ts";
import { type FitDiagnostic } from "./text-fit.ts";
import { measure } from "../core/fit.ts";
import { resolveRunStyle } from "./typography.ts";
import { cardEl, distribute, fitOf, ink, shapeEl, textEl, type Box, type MechanismCtx } from "./scene-parts.ts";
import { placePrimary, textDemand } from "./block-parts.ts";
import { headlineSize, takeawayEls, titleBox } from "./heading-parts.ts";

export function sequenceScene(ctx: MechanismCtx, takeZ: () => number): SceneElement[] {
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

export function hierarchyScene(ctx: MechanismCtx, takeZ: () => number): SceneElement[] {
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

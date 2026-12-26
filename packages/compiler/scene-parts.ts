// The small pieces every layout is built from: boxes, text, cards, icons and the sizes they share.

import type { SlideIntent, ContentBlock } from "../model/intent.generated.ts";
import type { DesignSystem } from "../model/design.generated.ts";
import type { SceneElement } from "../model/scene.generated.ts";
import type { SlideCompositionPlan } from "./composition.ts";
import { SCENE_W, SCENE_H } from "../model/scene-constants.ts";
import { CONTENT_FOOTER_RESERVE } from "../core/chrome.ts";
import { fittedTextEl, type FitDiagnostic, type FitPolicy, type RoleParagraph } from "./text-fit.ts";
import { chartSeries, contrast } from "../core/chartpalette.ts";
import { iconFor } from "../core/icons.ts";
import { cardFillOf } from "./background.ts";
import { CAPACITY_SLACK } from "./block-parts.ts";

export interface Box {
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

export interface Para {
  runs: ParaRun[];
  align?: "left" | "center" | "right";
  bullet?: boolean;
  spaceBefore?: number;
}

export function contentBox(design: DesignSystem): Box & { bottom: number } {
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

export function roleSize(design: DesignSystem, role: string, fallback: number): number {
  return design.roles[role]?.size ?? fallback;
}

export function ink(design: DesignSystem): string {
  return design.palette.ink.hex;
}

interface FitCtx {
  design: DesignSystem;
  slideId: string;
  sink: FitDiagnostic[];
  policy?: FitPolicy;
}

export function fitOf(ctx: MechanismCtx): FitCtx {
  return { design: ctx.design, slideId: ctx.slide.id, sink: ctx.sink };
}

// Single choke point for compiler text: every kind:text element is
// resolved against its DesignSystem role and fitted inside its
// allocated box. Mechanisms own geometry; the fitter owns scale.
export function textEl(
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

export function shapeEl(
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
export function cardEl(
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

export const labelSize = (design: DesignSystem, body: number, over: boolean): number =>
  over && body >= NAMED_FROM ? Math.max(body, Math.min(body + 4, roleSize(design, "heading", 30) * 0.86)) : body;

// Outside a card, where it heads the text, an icon stands beside it.
export const ICON_SIDE = 0.36, ICON_ASIDE = 0.5;

export const iconAside = (block: ContentBlock, width: number): number =>
  block.icon && block.kind === "text" && width >= 2.4 ? ICON_ASIDE : 0;

export function iconEl(ctx: MechanismCtx, block: ContentBlock, x: number, y: number, side: number, z: number, ground: string): SceneElement {
  const { palette } = ctx.design;
  return {
    id: `${ctx.slide.id}:${block.id}:icon`, kind: "shape", x, y, w: side, h: side, z, provenance: "compiler", semanticRef: block.id,
    shape: { icon: iconFor(block.icon, `${block.label ?? ""} ${block.text ?? ""}`)!, stroke: contrast(palette.accent.hex, ground) >= 3 ? palette.accent.hex : ink(ctx.design) },
  };
}

export function primaryId(slideId: string, blockId: string): string {
  return `${slideId}:${blockId}:content`;
}

export const round2 = (n: number): number => Math.round(n * 100) / 100;

// The theme's own series colours, every one legible on the slide's ground.
// Deriving a ramp searches the hue circle, and one slide compiles several
// times while its size is chosen, so each palette is derived once.
const chartRamps = new Map<string, string[]>();

export function chartColors(design: DesignSystem, count: number): [string, ...string[]] {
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

// Structural tone rail: cautionary content gets a narrow rule rail at
// the region's left edge instead of accent-forward treatment. The rail
// never covers content: it occupies a 0.08in edge band outside the
// content box. No red/green semantics, no factual rewrite.
// Balanced/neutral/affirming add no rail.

// Divides a height in proportion. Every part gets some, and the slide's edge is
// checked at the end.
export function distribute(available: number, weights: number[], floor: number): number[] {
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
export const AIR = 1.18, AIR_MAX = 0.6;

export function snug(available: number, needs: number[], floor: number, least = floor): number[] {
  const own = needs.map((n) => Math.max(least, Math.min(n * AIR, n + AIR_MAX)));
  return own.reduce((a, b) => a + b, 0) <= available ? own : distribute(available, needs, floor);
}

// Parts that say little still make a whole slide: they grow together towards
// this share of the room, and none past this many times what it needs, where
// it would be an empty box with a word in it.
export const FILLS = 0.9, FILL_MOST = 2.3;

// Running text that leaves half the room is seated lower in it, by a share of
// what is spare. Less than that and it starts where every other slide does.
export const lowered = (spare: number, share: number): number => (spare > 1.2 ? (spare - 0.6) * share : 0);

export function filled(available: number, heights: number[], share = FILLS): number[] {
  const sum = heights.reduce((a, b) => a + b, 0), k = Math.min(share < 1 ? FILL_MOST : Infinity, (available * share) / Math.max(0.1, sum));
  return k > 1 ? heights.map((h) => h * k) : heights;
}

// Where a card's text starts, so what is spare stands above it as much as
// below: `need` is the measured demand, its planning slack included.
export const cardInset = (h: number, need: number, least: number): number =>
  Math.max(least, (h - need + CAPACITY_SLACK) / 2);

// What stays clear below the text's box. A text with room around it is given
// that room, or the estimate that seated it would also call it too tight.
// A caveat keeps its margin: it stands at the foot of the card.
export const cardFoot = (block: ContentBlock, inset: number, least: number, full: number): number => (inset > least && block.uncertainty === undefined ? 0.05 : full);

export interface MechanismCtx {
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

// A grid's picture is worth its place from this height on.
export const TILE_H = 1.9;

// The words around the content: the title, the lines under it and the takeaway.

import type { SlideIntent, ContentBlock } from "../model/intent.generated.ts";
import type { DesignSystem } from "../model/design.generated.ts";
import type { SceneElement } from "../model/scene.generated.ts";
import { nominalContentHeight, type RoleParagraph } from "./text-fit.ts";
import { fitOf, ink, roleSize, textEl, type MechanismCtx } from "./scene-parts.ts";

const TITLE_MIN_H = 0.55;

const TITLE_MAX_H = 1.6;

export function titleBox(ctx: MechanismCtx, rs: { role: string; size: number }, z: number): { el: SceneElement; below: number } {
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

export const isContext = (b: ContentBlock): boolean => b.kind === "callout" && b.emphasis === "context";

// Context callouts frame the slide rather than carry it, directly under the
// title and ahead of whatever the family draws. An unlabelled one is the
// slide's subtitle: a sentence, in the body face a step above the body and
// muted. A labelled one (the section, a note) is a caption line.
const SUBTITLE_MIN = 13, SUBTITLE_MAX = 16;

const CONTEXT_LINES = 3;

// Between those lines and the slide proper, where there is room for it.
export const CONTEXT_GAP = 0.16;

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

export function contextLines(ctx: MechanismCtx, blocks: ContentBlock[], top: number, takeZ: () => number): SceneElement[] {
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

// Older decks stored their subtitle with the label
// "Context", which the slide then printed.
export const unlabelled = (block: ContentBlock): ContentBlock =>
  isContext(block) && block.label === "Context" ? { ...block, label: undefined } : block;

// One title style for every content slide, however little is on it. The
// display face belongs to the covers and section slides.
export function headlineSize(ctx: MechanismCtx): { role: string; size: number } {
  return { role: "heading", size: roleSize(ctx.design, "heading", 30) };
}

export function takeawayReserve(ctx: MechanismCtx): number {
  if (!ctx.slide.takeaway || ctx.comp.takeawayTreatment === "none") return 0;
  if (ctx.comp.takeawayTreatment === "verdict") return 0.9;
  return 0.6;
}

export function takeawayEls(ctx: MechanismCtx, titleBelow: number, contentBottom: number, z: number): SceneElement[] {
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

export const saysTitle = (slide: SlideIntent, block: ContentBlock): boolean => block.kind === "text" && !block.label && bare(block.text) !== "" && bare(block.text) === bare(slide.title);

// How each layout is drawn. composition.ts chooses the layout; this turns it
// into editable elements. Every block of the content gets an element: nothing is
// dropped silently.

import type { SlideIntent } from "../model/intent.generated.ts";
import type { DesignSystem } from "../model/design.generated.ts";
import type { SlideScene, SceneElement } from "../model/scene.generated.ts";
import type { SlideCompositionPlan } from "./composition.ts";
import { SCENE_W, SCENE_H } from "../model/scene-constants.ts";
import { type FitDiagnostic } from "./text-fit.ts";
import { isBeside } from "./layout-choice.js";
import { emitChromeElements, type SlideChromePlan } from "./chrome.ts";
import { sceneBackground, designForSurface, type SlideBackgrounds } from "./background.ts";
import { contentBox, roleSize, type Box, type MechanismCtx } from "./scene-parts.ts";
import { placePrimary } from "./block-parts.ts";
import { CONTEXT_GAP, contextHeights, contextLines, isContext, unlabelled } from "./heading-parts.ts";
import { dividerScene, escapeScene, framedProseScene, mediaLedScene, placePicture, proseListScene } from "./prose-scenes.ts";
import { cardGridScene, comparisonScene } from "./card-scenes.ts";
import { chartScene, dataTableScene, metricScene } from "./figure-scenes.ts";
import { hierarchyScene, sequenceScene } from "./diagram-scenes.ts";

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

export const standsAlone = (slide: SlideIntent): boolean => {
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

export function scaledDesign(design: DesignSystem, body: number, title = 1): DesignSystem {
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
  const frame = contentBox(grounded), at = beside ? place!.at : null;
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

// The ground of a slide: a flat colour with the theme's own shapes, or a painted
// picture that arrives ready made. Nothing is drawn or read here, and the choice
// follows the layout, never a theme's name.
import { contrast, luminance } from "../core/chartpalette.ts";
import type { DesignSystem } from "../model/design.generated.ts";
import type { BackgroundDecor, SlideScene } from "../model/scene.generated.ts";
import type { SlideCompositionPlan } from "./composition.ts";

export type SlideSurface = "title" | "section" | "content";

export interface PlateAsset {
  // Opaque renderer-ready reference, resolved by the adapter (data URIs
  // embed portably; future hosted adapters may supply blob sources).
  // The compiler copies it verbatim and never interprets it.
  src: string;
  // sha256 of the asset bytes: the determinism proof and dedup key.
  hash: string;
}

export interface SlideBackgrounds {
  title?: PlateAsset;
  section?: PlateAsset;
  content?: PlateAsset;
}

// Alpha resolution rounds to four decimals at the scene boundary:
// the binary double for 1 - 70/100 prints as 0.30000000000000004,
// which is deterministic but noisy in scene JSON and downstream
// assertions. Four decimals hold transparency-derived values exactly
// and 8-digit hex well below visibility while keeping scenes stable
// to assert against.
function roundAlpha(alpha: number): number {
  return Math.round(alpha * 10000) / 10000;
}

// Divider variants carry the institutional surfaces (opening/closing
// read as title ground, transitions as section ground); every other
// family reads the content plate. Mirrors the legacy surface mapping
// without importing its slide-type catalog.
export function surfaceForPlan(
  comp: Pick<SlideCompositionPlan, "family" | "variantKey">,
): SlideSurface {
  if (comp.family === "divider") {
    if (comp.variantKey === "divider/opening" || comp.variantKey === "divider/closing") {
      return "title";
    }
    return "section";
  }
  return "content";
}

// A card takes the theme's cardFill, else the palette's surface. A table's
// header uses the same colour but always opaque: words over a painted ground are
// hard to read.
export function cardFillOf(design: DesignSystem): { hex: string; alpha?: number } {
  const fill = design.shape.cardFill;
  return fill.alpha === undefined ? { hex: fill.hex } : { hex: fill.hex, alpha: roundAlpha(fill.alpha) };
}

// Flat scene background: palette ground plus native decor when the
// theme declares any. Omits both keys when absent so themes without
// dressing compile byte-identical scenes to the pre-decor output.
export function flatSceneBackground(design: DesignSystem): SlideScene["background"] {
  const out: SlideScene["background"] = { fill: design.palette.bg.hex };
  const decor = design.background?.decor;
  if (decor?.length) {
    out.decor = decor.map((d): BackgroundDecor => ({
      shape: d.shape,
      x: d.x,
      y: d.y,
      w: d.w,
      h: d.h,
      fill: d.fill.hex,
      ...(d.fill.alpha !== undefined ? { fillAlpha: roundAlpha(d.fill.alpha) } : {}),
      ...(d.rotation !== undefined ? { rotation: d.rotation } : {}),
    }));
  }
  return out;
}

export function sceneBackground(
  design: DesignSystem,
  comp: Pick<SlideCompositionPlan, "family" | "variantKey">,
  backgrounds?: SlideBackgrounds | null,
): SlideScene["background"] {
  const out = flatSceneBackground(design);
  const surface = surfaceForPlan(comp);
  const asset = backgrounds?.[surface];
  if (surface !== "content") out.fill = design.surfaces[surface].bg.hex;
  if (asset) {
    out.image = { src: asset.src, hash: asset.hash };
  }
  return out;
}

/** One colour laid over another at a given strength. */
function tint(over: string, under: string, amount: number): string {
  const at = (hex: string, i: number): number => parseInt(hex.slice(i, i + 2), 16);
  return [0, 2, 4].map((i) => Math.round(at(over, i) * amount + at(under, i) * (1 - amount)).toString(16).padStart(2, "0")).join("").toUpperCase();
}

// Covers and dividers stand on the ground the theme draws for them, painted
// or flat, and everything on them is coloured for it: the words from the
// surface's own ink, a card and a line from its ground.
export function designForSurface(
  design: DesignSystem,
  comp: Pick<SlideCompositionPlan, "family" | "variantKey">,
): DesignSystem {
  const surface = surfaceForPlan(comp);
  if (surface === "content") return design;
  const { bg, ink, muted, accent } = design.surfaces[surface];
  // On a strong colour a card goes away from the ink, so its words gain by it;
  // on a near black or white ground it needs the ink to be seen at all.
  const away = luminance(ink.hex) > luminance(bg.hex) ? "000000" : "FFFFFF";
  const card = { hex: contrast(ink.hex, bg.hex) > 9 ? tint(ink.hex, bg.hex, 0.1) : tint(away, bg.hex, 0.16) };
  return {
    ...design,
    palette: {
      ...design.palette, bg, ink, inkMuted: muted, surface: card, rule: { hex: tint(ink.hex, bg.hex, 0.28) },
      // A divider is often the accent itself; a mark on it takes the ink.
      accent: accent ?? ink,
      onAccent: bg,
    },
    shape: { ...design.shape, cardFill: card },
  };
}

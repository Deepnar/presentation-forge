// Layouts led by words or by one picture.

import type { ContentBlock } from "../model/intent.generated.ts";
import type { SceneElement } from "../model/scene.generated.ts";
import { POINT_GAP_WIDE, nominalContentHeight, type RoleParagraph } from "./text-fit.ts";
import {
  cardEl, cardFoot, cardInset, distribute, filled, FILLS, fitOf, ink, lowered, roleSize, shapeEl, snug, textEl, type Box,
  type MechanismCtx,
} from "./scene-parts.ts";
import { placePrimary, stackHeights, statusBand, textDemand } from "./block-parts.ts";
import { headlineSize, saysTitle, takeawayEls, takeawayReserve, titleBox } from "./heading-parts.ts";
import { scaledDesign, standsAlone } from "./mechanisms.ts";

const LARGE_TITLE = [66, 60, 54, 48], UNDER_TITLE = 20;

export function dividerScene(ctx: MechanismCtx, takeZ: () => number): SceneElement[] {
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

export function proseListScene(ctx: MechanismCtx, takeZ: () => number): SceneElement[] {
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

const CAPTION_H = 0.35;

export function placePicture(ctx: MechanismCtx, els: SceneElement[], block: ContentBlock, region: Box, caption: string | undefined, takeZ: () => number): void {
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

export function mediaLedScene(ctx: MechanismCtx, takeZ: () => number): SceneElement[] {
  const { slide, box, comp } = ctx;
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

export function framedProseScene(ctx: MechanismCtx, takeZ: () => number): SceneElement[] {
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

export function escapeScene(ctx: MechanismCtx, takeZ: () => number): SceneElement[] {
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

// @forge/compiler — SlideIntent -> SlideScene. Deterministic: the same
// intent and design always produce byte-identical scenes (asserted in
// tests). Recipes own geometry; the model never sees a coordinate.
//
// Chrome (banner/crest/footer) is emitted as locked scene elements by
// the canonical planned path when explicit adapter-resolved
// ChromeInput is supplied; without input, scenes stay chrome-free and
// byte-identical to historical output.

import { SCENE_W, SCENE_H, compilerId, findElement } from "../model/scene.ts";
import { TABLE_COLOURS } from "../model/commands.ts";
import { isSystemChrome } from "../model/scene-constants.ts";
import { planDeckComposition } from "./composition.ts";
import { compilePlannedSlide } from "./mechanisms.ts";
import { fittedTextEl, ownsMarker, refitTextEl } from "./text-fit.ts";
import { CONTENT_FOOTER_RESERVE } from "../core/chrome.ts";
import { planDeckChrome, planSlideChrome, requireSlideChromeInput, chromePlanForSlide } from "./chrome.ts";
import { cardFillOf, flatSceneBackground } from "./background.ts";

function box(design) {
  const m = design.grid.margins;
  return {
    x: m.left,
    y: m.top,
    w: SCENE_W - m.left - m.right,
    bottom: SCENE_H - m.bottom - CONTENT_FOOTER_RESERVE,
  };
}

function textEl(id, semanticRef, x, y, w, h, paragraphs, size, color, align = "left", fit = null) {
  const paras = paragraphs.map((p) =>
    typeof p === "string"
      ? { runs: [{ text: p, role: "body", size, color }], align }
      : { align, ...p, runs: p.runs.map((r) => ({ role: "body", size, color, ...r })) },
  );
  if (!fit) {
    return {
      id, kind: "text", x, y, w, h, z: 10, provenance: "compiler", semanticRef,
      paragraphs: paras,
    };
  }
  return fittedTextEl(fit.design, {
    id, semanticRef, box: { x, y, w, h }, paragraphs: paras, z: 10,
    slideId: fit.slideId, sink: fit.sink,
  });
}

function cardEl(id, semanticRef, x, y, w, h, form, design, z = 1) {
  const card = cardFillOf(design);
  return {
    id, kind: "shape", x, y, w, h, z, provenance: "compiler", semanticRef,
    shape: {
      form, fill: card.hex,
      ...(card.alpha !== undefined && card.alpha < 1 ? { fillAlpha: card.alpha } : {}),
    },
  };
}

function para(text, { role = "body", bold = false, size, color, align = "left", bullet = false } = {}) {
  return { runs: [{ text, role, bold, size, color }], align, bullet };
}

function fitFor(design, slideId, sink) {
  return { design, slideId, sink };
}

function titleBlock(slide, design, content, fit) {
  const t = design.roles;
  const size = t.heading?.size ?? 30;
  return textEl(
    compilerId(slide.id, "title", "heading"), "title",
    content.x, content.y, content.w, 1.1,
    [para(slide.title ?? "", { role: "heading", bold: true, size, color: design.palette.ink.hex })],
    undefined, undefined, "left", fit,
  );
}

const RECIPES = {
  title(slide, design, sink = []) {
    const c = box(design);
    const t = design.roles;
    const fit = fitFor(design, slide.id, sink);
    const els = [
      textEl(
        compilerId(slide.id, "title", "display"), "title",
        c.x, 2.2, c.w, 1.6,
        [para(slide.title ?? "", { role: "display", bold: true, size: t.display?.size ?? 40, color: design.palette.ink.hex, align: "center" })],
        undefined, undefined, "center", fit,
      ),
    ];
    const sub = slide.blocks.find((b) => b.kind === "text");
    if (sub?.text) {
      els.push(
        textEl(
          compilerId(slide.id, sub.id, "subtitle"), sub.id,
          c.x, 4.0, c.w, 1.0,
          [para(sub.text, { role: "subhead", size: t.subhead?.size ?? 15, color: design.palette.inkMuted.hex, align: "center" })],
          undefined, undefined, "center", fit,
        ),
      );
    }
    return { recipeId: "title", background: flatSceneBackground(design), elements: els };
  },

  content(slide, design, sink = []) {
    const c = box(design);
    const t = design.roles;
    const fit = fitFor(design, slide.id, sink);
    const els = [titleBlock(slide, design, c, fit)];
    const list = slide.blocks.find((b) => b.kind === "list");
    const bodySize = t.body?.size ?? 13;
    if (list?.items?.length) {
      const items = list.items.map((it) => ({ runs: [{ text: it, role: "body", size: bodySize, color: design.palette.ink.hex }], align: "left", bullet: !ownsMarker(it) }));
      els.push(fittedTextEl(design, { id: compilerId(slide.id, list.id, "body"), semanticRef: list.id, box: { x: c.x, y: c.y + 1.4, w: c.w, h: c.bottom - c.y - 1.4 }, paragraphs: items, z: 10, slideId: slide.id, sink }));
    }
    return { recipeId: "content", background: flatSceneBackground(design), elements: els };
  },

  comparison(slide, design, sink = []) {
    const c = box(design);
    const t = design.roles;
    const fit = fitFor(design, slide.id, sink);
    const els = [titleBlock(slide, design, c, fit)];
    const gap = 0.4;
    const colW = (c.w - gap) / 2;
    const top = c.y + 1.4;
    const verdict = slide.blocks.find((b) => b.kind === "callout");
    const bottom = verdict ? c.bottom - 0.9 : c.bottom;
    const sides = slide.blocks.filter((b) => b.kind === "text").slice(0, 2);
    sides.forEach((b, i) => {
      const x = c.x + i * (colW + gap);
      els.push(cardEl(compilerId(slide.id, b.id, "card"), b.id, x, top, colW, bottom - top, "roundRect", design, 1));
      const paras = [
        ...(b.label ? [para(b.label, { role: "subhead", bold: true, size: t.subhead?.size ?? 15, color: design.palette.ink.hex })] : []),
        ...(b.text ? [para(b.text, { role: "body", size: t.body?.size ?? 13, color: design.palette.ink.hex })] : []),
      ];
      els.push(fittedTextEl(design, { id: compilerId(slide.id, b.id, "body"), semanticRef: b.id, box: { x: x + 0.3, y: top + 0.3, w: colW - 0.6, h: bottom - top - 0.6 }, paragraphs: paras, z: 10, slideId: slide.id, sink }));
    });
    if (verdict) {
      els.push(textEl(compilerId(slide.id, verdict.id, "body"), verdict.id, c.x, c.bottom - 0.8, c.w, 0.8, [para(verdict.text ?? "", { role: "body", bold: true, size: t.body?.size ?? 13, color: design.palette.accent.hex, align: "center" })], undefined, undefined, "center", fit));
    }
    return { recipeId: "comparison", background: flatSceneBackground(design), elements: els };
  },

  media(slide, design, sink = []) {
    const c = box(design);
    const t = design.roles;
    const fit = fitFor(design, slide.id, sink);
    const els = [titleBlock(slide, design, c, fit)];
    const img = slide.blocks.find((b) => b.kind === "image");
    const list = slide.blocks.find((b) => b.kind === "list" || b.kind === "text");
    const leftFirst = (slide.layoutHint?.mediaSide ?? "right") === "left";
    const gap = 0.5;
    const mediaW = c.w * 0.45;
    const textW = c.w - mediaW - gap;
    const mediaX = leftFirst ? c.x : c.x + textW + gap;
    const textX = leftFirst ? c.x + mediaW + gap : c.x;
    const top = c.y + 1.4;
    const h = c.bottom - top;
    if (img) {
      els.push({ id: compilerId(slide.id, img.id, "media"), kind: "image", x: mediaX, y: top, w: mediaW, h, z: 5, provenance: "compiler", semanticRef: img.id, image: { src: img.src ?? "", alt: img.alt ?? "" } });
    }
    if (list) {
      const bodySize = t.body?.size ?? 13;
      const paras = (list.items ?? []).map((it) => ({ runs: [{ text: it, role: "body", size: bodySize, color: design.palette.ink.hex }], align: "left", bullet: !ownsMarker(it) }));
      if (list.text) paras.unshift(para(list.text, { role: "body", size: bodySize, color: design.palette.ink.hex }));
      els.push(fittedTextEl(design, { id: compilerId(slide.id, list.id, "body"), semanticRef: list.id, box: { x: textX, y: top, w: textW, h }, paragraphs: paras, z: 10, slideId: slide.id, sink }));
    }
    return { recipeId: "media", background: flatSceneBackground(design), elements: els };
  },

  chart(slide, design, sink = []) {
    const c = box(design);
    const t = design.roles;
    const fit = fitFor(design, slide.id, sink);
    const els = [titleBlock(slide, design, c, fit)];
    const chart = slide.blocks.find((b) => b.kind === "chart");
    const top = c.y + 1.4;
    if (chart) {
      els.push({ id: compilerId(slide.id, chart.id, "chart"), kind: "chart", x: c.x, y: top, w: c.w, h: c.bottom - top - (chart.caption ? 0.5 : 0), z: 5, provenance: "compiler", semanticRef: chart.id, chart: { chartKind: chart.chartKind ?? "bar", categories: chart.categories ?? [], series: chart.series ?? [] } });
      if (chart.caption) {
        els.push(textEl(compilerId(slide.id, chart.id, "caption"), chart.id, c.x, c.bottom - 0.4, c.w, 0.4, [para(chart.caption, { role: "caption", size: t.caption?.size ?? 10, color: design.palette.inkMuted.hex, align: "center" })], undefined, undefined, "center", fit));
      }
    }
    return { recipeId: "chart", background: flatSceneBackground(design), elements: els };
  },

  process(slide, design, sink = []) {
    const c = box(design);
    const t = design.roles;
    const els = [titleBlock(slide, design, c, fitFor(design, slide.id, sink))];
    const steps = slide.blocks.filter((b) => b.kind === "text").slice(0, 6);
    const gap = 0.3;
    const cardW = (c.w - gap * (steps.length - 1)) / Math.max(1, steps.length);
    const top = c.y + 1.5;
    const h = c.bottom - top;
    steps.forEach((b, i) => {
      const x = c.x + i * (cardW + gap);
      els.push(cardEl(compilerId(slide.id, b.id, "card"), b.id, x, top, cardW, h, "roundRect", design, 1));
      const paras = [
        para(`${i + 1}. ${b.label ?? ""}`.trim(), { role: "subhead", bold: true, size: t.subhead?.size ?? 15, color: design.palette.accent.hex }),
        ...(b.text ? [para(b.text, { role: "body", size: t.body?.size ?? 13, color: design.palette.ink.hex })] : []),
      ];
      els.push(fittedTextEl(design, { id: compilerId(slide.id, b.id, "body"), semanticRef: b.id, box: { x: x + 0.25, y: top + 0.25, w: cardW - 0.5, h: h - 0.5 }, paragraphs: paras, z: 10, slideId: slide.id, sink }));
    });
    return { recipeId: "process", background: flatSceneBackground(design), elements: els };
  },
};

export function selectRecipe(slide) {
  // Compatibility-only: the six-recipe vocabulary predates composition
  // planning. Canonical compilation goes through planDeckComposition;
  // this remains for legacy callers, demos, and historical tests.
  if (slide.layoutHint?.recipe && RECIPES[slide.layoutHint.recipe]) return slide.layoutHint.recipe;
  const kinds = new Set(slide.blocks.map((b) => b.kind));
  if (kinds.has("chart")) return "chart";
  if ((slide.blocks.filter((b) => b.kind === "text").length >= 2 && !kinds.has("list")) || kinds.has("callout")) {
    if (slide.blocks.filter((b) => b.kind === "text").length >= 2) return "comparison";
  }
  if (kinds.has("image")) return "media";
  if (slide.blocks.filter((b) => b.kind === "text").length >= 3) return "process";
  if (slide.blocks.length === 1 && slide.blocks[0].kind === "text" && !slide.blocks[0].items) return "title";
  return "content";
}

export function compileSlide(slide, design, recipe = selectRecipe(slide), sink = []) {
  // Compatibility-only legacy path: independent six-recipe selection.
  // Canonical deck compilation uses compilePlannedSlide via the plan.
  // Shares the flat background/decor and cardFill contract with the
  // canonical path; plate assets ride the planned path only.
  const built = RECIPES[recipe](slide, design, sink);
  return {
    id: slide.id,
    width: SCENE_W,
    height: SCENE_H,
    background: built.background,
    elements: built.elements,
    layoutState: "managed",
    recipeId: built.recipeId,
    ...(slide.speakerNotes ? { notes: slide.speakerNotes } : {}),
  };
}

export function compileDeck(intent, design, chrome = null, backgrounds = null) {
  return compileDeckDetailed(intent, design, chrome, backgrounds).scenes;
}

export function compileDeckDetailed(intent, design, chrome = null, backgrounds = null) {
  const { plan, findings } = planDeckComposition(intent, design);
  // Chrome is planned once, from adapter input, beside composition —
  // never replanned inside QA or rendering.
  const chromePlan = planDeckChrome(intent.slides, chrome);
  const byId = new Map(plan.slides.map((s) => [s.slideId, s]));
  // One pass only: each slide compiles once, diagnostics collected in
  // emission order (slide order, then element order within a slide).
  const fitDiagnostics = [];
  const scenes = intent.slides.map((s) =>
    compilePlannedSlide(s, byId.get(s.id), design, fitDiagnostics, chromePlanForSlide(chromePlan, s.id), backgrounds));
  return { scenes, plan, chromePlan, findings, fitDiagnostics };
}

// Recompile after a semantic edit while preserving human geometry.
// - detached: scene is authoritative, returned untouched.
// - exact element IDs match first (stable across family changes);
//   otherwise a unique compatible semanticRef + kind match preserves
//   customized geometry without ambiguity.
// - human-added elements (no regenerated id) survive appended on top.
// Deck-aware callers pass the current SlideCompositionPlan so rhythm
// context survives; compatibility callers omit it and recompile through
// the legacy six-recipe path with the same preservation rules.
export function recompileSlide(intent, prev, design, planned = null, sink = [], chrome = null, backgrounds = null) {
  if (prev.layoutState === "detached") return prev;
  // Chrome reflow requires the canonical planned path (reserve +
  // emission live there). The frozen legacy path cannot honor it, so
  // supplying chrome without a plan fails loudly instead of silently
  // dropping institutional marks.
  if (chrome && !planned) {
    throw new Error("recompileSlide with chrome requires the canonical planned path (pass planned)");
  }
  // Single-slide chrome: same missing/duplicate strictness as deck
  // coverage, resolved through the one central lookup. Unknown extras
  // belong to other slides; the deck-level gate already ran at
  // compile/analyze time.
  const slideChromePlan = chrome && planned
    ? planSlideChrome(requireSlideChromeInput(chrome.slides ?? [], intent.id))
    : null;
  const fresh = planned
    ? compilePlannedSlide(intent, planned, design, sink, slideChromePlan, backgrounds)
    : compileSlide(intent, design, undefined, sink);
  return carryEdits(fresh, prev, design, intent.id ?? prev.id, sink);
}

// What a person did to `prev` carried onto `fresh`, a new compile of the
// same slide: geometry, wording, styling, data, locks, order, tombstones,
// notes and everything they added. Shared by recompileSlide and by a deck
// re-import, which compiles the whole deck first and then carries each
// slide's edits across. Detached slides never reach here — their scene is
// the person's outright.
export function carryEdits(fresh, prev, design, slideKey = prev.id, sink = []) {
  if (Object.hasOwn(prev, "citations")) fresh.citations = structuredClone(prev.citations);
  // Notes a human wrote outrank the intent's; untouched notes follow it.
  if (prev.backgroundEdited) { fresh.background = prev.background; fresh.backgroundEdited = true; }
  if (prev.hidden) fresh.hidden = true;
  if (prev.transition) fresh.transition = prev.transition;
  if (prev.held) fresh.held = structuredClone(prev.held);
  if (prev.notesEdited) {
    if (prev.notes !== undefined) fresh.notes = prev.notes;
    else delete fresh.notes;
    fresh.notesEdited = true;
  }
  const prevById = new Map(prev.elements.map((e) => [e.id, e]));
  const usedPrev = new Set();
  const findPrev = (el) => {
    const exact = prevById.get(el.id);
    if (exact && !usedPrev.has(exact.id)) {
      usedPrev.add(exact.id);
      return exact;
    }
    if (el.semanticRef !== undefined) {
      const cands = prev.elements.filter(
        (e) => !usedPrev.has(e.id) && e.semanticRef === el.semanticRef && e.kind === el.kind,
      );
      if (cands.length === 1) {
        usedPrev.add(cands[0].id);
        return cands[0];
      }
    }
    return null;
  };
  for (const el of fresh.elements) {
    const p = findPrev(el);
    // A header or an emblem a person unlocked stays theirs.
    if (isSystemChrome(el) && p?.provenance === "human") {
      if (!p.locked) delete el.locked;
      el.provenance = "human";
    }
    // Icons were letters in a box as wide as the card before they were drawings.
    const wasLetters = el.shape?.icon && p?.kind === "text";
    if (p?.customized) {
      el.x = p.x;
      el.y = p.y;
      if (!wasLetters) {
        el.w = p.w;
        el.h = p.h;
      }
      if (p.rotation !== undefined) el.rotation = p.rotation;
      el.customized = true;
      el.provenance = "human";
      // Compiler-owned fitting is re-evaluated against the PRESERVED
      // geometry, never the discarded fresh box: shrink-only from the
      // current sizes, so a larger human box keeps readable text and a
      // smaller box (or longer text) shrinks further or diagnoses.
      if (el.kind === "text") refitTextEl(design, el, slideKey, sink);
    }
    // Content ownership is orthogonal to geometry: a rewritten
    // element keeps its human paragraphs while geometry follows the
    // rule above (preserved when customized, fresh otherwise). A
    // merely moved element (provenance human, no content flag)
    // refreshes its text from the compiler. Same-kind only: a block
    // whose kind changed is a new content contract.
    if (p?.contentCustomized && el.kind === "text" && el.kind === p.kind && p.paragraphs) {
      el.paragraphs = structuredClone(p.paragraphs);
      el.contentCustomized = true;
      el.provenance = "human";
      refitTextEl(design, el, slideKey, sink);
    }
    // Appearance ownership is orthogonal to geometry and text, same
    // contract as content: a restyled shape keeps its human fill and
    // stroke while geometry follows the rule above (preserved when
    // customized, fresh otherwise). A merely resized shape (human
    // provenance, no style flag) refreshes its paint from the
    // compiler. Same-kind only, owned keys only — alphas and form
    // always follow the fresh compile.
    if (p?.styleCustomized && el.kind === "shape" && el.kind === p.kind) {
      const kept = { ...(el.shape ?? {}) };
      for (const k of ["fill", "stroke", "strokeWidth", ...(p.shape?.icon && kept.icon ? ["icon"] : [])]) {
        if (p.shape?.[k] !== undefined) kept[k] = structuredClone(p.shape[k]);
        else delete kept[k];
      }
      el.shape = kept;
      el.styleCustomized = true;
      el.provenance = "human";
    }
    // What a person set beyond the payload: see-through, shadow, and the
    // colours of a chart or a table.
    if (p?.styleCustomized && el.kind === p.kind) {
      for (const k of ["opacity", "shadow"]) if (p[k] !== undefined) el[k] = p[k];
      if (el.kind === "chart" && p.chart?.colors) el.chart = { ...el.chart, colors: [...p.chart.colors] };
      if (el.kind === "table" && p.table?.layout) {
        const own = Object.fromEntries(TABLE_COLOURS.filter((k) => p.table.layout[k]).map((k) => [k, p.table.layout[k]]));
        el.table = { ...el.table, layout: { ...el.table?.layout, ...own } };
      }
      el.styleCustomized = true;
      el.provenance = "human";
    }
    // Format ownership is orthogonal to wording and geometry: a
    // recolored element keeps its human run appearance while wording
    // follows the content rule above (human paragraphs when
    // contentCustomized, fresh compiler wording otherwise). Carried
    // per paragraph index over single-run paragraphs on both sides —
    // the documented uniform-paragraph contract. A compiler
    // restructure (different paragraph count or multi-run sides)
    // falls back to the fresh compile rather than guessing which
    // words own which paint.
    if (p?.formatCustomized && el.kind === "text" && el.kind === p.kind && p.paragraphs) {
      const prevParas = p.paragraphs;
      const freshParas = el.paragraphs ?? [];
      const uniform = (ps) => ps.length > 0 && ps.every((q) => Array.isArray(q.runs) && q.runs.length === 1);
      if (freshParas.length === prevParas.length && uniform(freshParas) && uniform(prevParas)) {
        el.paragraphs = freshParas.map((q, i) => {
          const { text: _drop, ...humanStyle } = prevParas[i].runs[0];
          return { ...q, runs: [{ ...humanStyle, text: q.runs[0].text }] };
        });
        el.formatCustomized = true;
        el.provenance = "human";
      }
    }
    // Data ownership is orthogonal to geometry: an edited chart keeps
    // its human payload (kind + categories + series) while geometry
    // follows the rule above (preserved when customized, fresh
    // otherwise). A merely moved or resized chart (human provenance,
    // no data flag) refreshes its data from the compiler. Label
    // typography always follows the fresh compile — paint, not data.
    if (p?.dataCustomized && el.kind === "chart" && el.kind === p.kind && p.chart) {
      el.chart = {
        ...(el.chart ?? {}),
        chartKind: p.chart.chartKind,
        categories: [...p.chart.categories],
        series: p.chart.series.map((s) => ({ name: s.name, values: [...s.values] })),
      };
      el.dataCustomized = true;
      el.provenance = "human";
    }
    // A picture the person put in a frame is theirs; its box follows the layout.
    if (p?.dataCustomized && el.kind === "image" && el.kind === p.kind && p.image) {
      el.image = { ...p.image };
      el.dataCustomized = true;
      el.provenance = "human";
    }
    // Layer decisions survive regeneration: draw order (below), user
    // locks and visibility (carried on any lineage match: they attach to
    // the content, not the geometry). The compiler never emits
    // hidden, so any defined value is human-made; system chrome
    // re-locks itself from the fresh compile.
    if (p) {
      if (p.locked === true && (p.provenance !== "compiler" || p.semanticRef !== undefined)) {
        el.locked = true;
        if (el.provenance === "compiler") el.provenance = "human";
      }
      if (p.hidden !== undefined) el.hidden = p.hidden;
      if (p.entrance) el.entrance = { ...p.entrance };
    }
    // Table ownership is orthogonal to geometry: an edited table
    // keeps its human matrix while geometry follows the rule above
    // (preserved when customized, fresh otherwise). A merely moved
    // table (human provenance, no table flag) refreshes its rows
    // from the compiler. The header flag, layout, and typography
    // always follow the fresh compile — presentation, not data.
    // Identity is exact-id first (findPrev above); when the
    // semantic table disappears or changes identity, there is no
    // human matrix to carry and the fresh compile stands alone.
    if (p?.tableCustomized && el.kind === "table" && el.kind === p.kind && p.table) {
      el.table = {
        ...(el.table ?? { rows: [] }),
        rows: p.table.rows.map((r) => [...r]),
      };
      el.tableCustomized = true;
      el.provenance = "human";
    }
  }
  // Draw order follows the person's, but only once they have changed it: a
  // reorder ranks every element 0, 1, 2…, while the compiler steps by ten.
  // Carrying an unchanged order onto another arrangement put a new card on
  // top of the text it holds. Under a changed one, an element that is new
  // here goes right below whatever the compiler draws after it.
  const freshIdsNow = new Set(fresh.elements.map((e) => e.id));
  const sharedPrev = prev.elements.filter((e) => freshIdsNow.has(e.id));
  if (prev.layoutState === "customized" && sharedPrev.some((e) => Number.isFinite(e.z) && e.z % 10 !== 0)) {
    const byId = new Map(fresh.elements.map((e) => [e.id, e]));
    const order = [...sharedPrev].sort((x, y) => (x.z ?? 0) - (y.z ?? 0)).map((e) => e.id);
    for (let i = fresh.elements.length - 1; i >= 0; i--) {
      const { id } = fresh.elements[i];
      if (order.includes(id)) continue;
      const above = fresh.elements[i + 1];
      order.splice(above ? order.indexOf(above.id) : order.length, 0, id);
    }
    fresh.elements = order.map((id, z) => Object.assign(byId.get(id), { z }));
  }
  const suppressed = new Set((prev.suppressed ?? []).map((t) => t.id));
  if (suppressed.size > 0) {
    fresh.elements = fresh.elements.filter((e) => !suppressed.has(e.id));
  }
  const freshIds = new Set(fresh.elements.map((e) => e.id));
  const orphans = prev.elements.filter(
    (e) => !freshIds.has(e.id) && e.provenance !== "compiler" && !e.semanticRef,
  );
  // On top, as the person put them: compiled layers rank in steps of ten,
  // so the element count would slide them under the compiled content.
  const top = fresh.elements.reduce((m, e) => Math.max(m, e.z ?? 0), -1) + 1;
  fresh.elements.push(...orphans.map((e, i) => ({ ...e, z: top + i })));
  // The tombstone list carries forward so suppression survives
  // ordinary managed/customized recompilation; detached slides
  // returned untouched above keep theirs as-is. Human orphans
  // (appended above) are exempt by construction: suppression
  // targets regenerated content only, matched by exact ID, so
  // renamed or genuinely new elements are never suppressed.
  if (prev.suppressed !== undefined) {
    fresh.suppressed = prev.suppressed.map((t) => ({ ...t }));
  }
  const anyCustom = fresh.elements.some((e) => e.customized) || orphans.length > 0;
  fresh.layoutState = prev.layoutState === "customized" || anyCustom ? "customized" : "managed";
  if (prev.recipeId !== fresh.recipeId && prev.layoutState === "customized") {
    // A recipe change under custom edits keeps the human geometry where ids
    // still match; genuinely new regions compile fresh. Nothing is dropped
    // silently: orphans above carry human-only additions forward.
  }
  return fresh;
}

export { findElement };

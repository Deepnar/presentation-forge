// Putting new things on a slide: words, shapes, icons, ready-made parts, frames and pictures.

import {
    cascadeIndex, defaultIconElement, defaultImageElement, defaultShapeElement, defaultTextElement, frameGrid,
    mintHumanId,
  } from "./scene-text.js";
import { buildInsertElement } from "./layout-templates.js";
import { SCENE_H, SCENE_W } from "../model/scene-constants.ts";
import { findIn, r3 } from "./edit-parts.js";

/** A new element is selected once it is on the slide. */
export function addEdits(ed, now) {
  const { api, busy, doc, dress, newEditId, notifyText, report, submitOps, sync, track } = ed;

  // ——— Native insertion ———
  //
  // Deterministic center placement in scene inches (never CSS px):
  // visible at fit/100%/200%, scrolled, and narrow viewports alike,
  // clear of locked chrome by construction (chrome seats at the
  // edges). Appends at top draw order, selects the new element, and
  // reuses the engine's element.add — so move/nudge/delete/undo/redo
  // and regeneration-carry all work unchanged.

  async function addTextElement(opts = {}) {
    if (now.textSession) {
      return report({ ok: false, code: "op-rejected", message: "commit or cancel the open text edit first" });
    }
    const cur = doc.snapshot();
    const slideId = opts.slideId ?? api.snapshot().slideId;
    const slide = cur.scenes.find((x) => x.id === slideId);
    if (!slide) return report({ ok: false, code: "unknown-slide", message: `unknown slide ${slideId}` });
    const element = defaultTextElement(slide, opts);
    for (let attempt = 0; attempt < 3; attempt++) {
      const result = await doc.apply({
        id: newEditId(), slideId, op: { type: "element.add", element }, baseRevision: doc.snapshot().revision, actor: "human",
      });
      if (result.ok) {
        sync();
        api.select(element.id);
        notifyText({ added: element.id });
        return track({ ...result, id: element.id });
      }
      if (result.code !== "op-rejected" || attempt === 2) return track(report(result));
      element.id = mintHumanId();
    }
    return track(report({ ok: false, code: "op-rejected", message: "could not mint a fresh element id" }));
  }

  async function addShapeElement(form = "rect", opts = {}) {
    if (now.textSession) {
      return report({ ok: false, code: "op-rejected", message: "commit or cancel the open text edit first" });
    }
    let element;
    try {
      const cur = doc.snapshot();
      const slideId = opts.slideId ?? api.snapshot().slideId;
      const slide = cur.scenes.find((x) => x.id === slideId);
      if (!slide) return report({ ok: false, code: "unknown-slide", message: `unknown slide ${slideId}` });
      element = defaultShapeElement(slide, form, opts);
      const result = await doc.apply({
        id: newEditId(), slideId, op: { type: "element.add", element }, baseRevision: doc.snapshot().revision, actor: "human",
      });
      if (result.ok) {
        sync();
        api.select(element.id);
        notifyText({ added: element.id });
        return track({ ...result, id: element.id });
      }
      return track(report(result));
    } catch (err) {
      return track(report({ ok: false, code: "bad-envelope", message: String(err?.message ?? err) }));
    }
  }

  // Chart, table or rule, styled from the slide it lands on.
  async function addPresetElement(kind, opts = {}) {
    if (now.textSession) {
      return report({ ok: false, code: "op-rejected", message: "commit or cancel the open text edit first" });
    }
    try {
      const slideId = opts.slideId ?? api.snapshot().slideId;
      const slide = doc.snapshot().scenes.find((x) => x.id === slideId);
      if (!slide) return report({ ok: false, code: "unknown-slide", message: `unknown slide ${slideId}` });
      const { z: _templateZ, ...element } = buildInsertElement(kind, slide, { ...opts, newId: mintHumanId, index: cascadeIndex(slide) });
      const result = await doc.apply({
        id: newEditId(), slideId, op: { type: "element.add", element }, baseRevision: doc.snapshot().revision, actor: "human",
      });
      if (!result.ok) return track(report(result));
      sync();
      api.select(element.id);
      return track({ ...result, id: element.id });
    } catch (err) {
      return track(report({ ok: false, code: "bad-envelope", message: String(err?.message ?? err) }));
    }
  }

  async function addIconElement(name, opts = {}) {
    if (now.textSession) {
      return report({ ok: false, code: "op-rejected", message: "commit or cancel the open text edit first" });
    }
    try {
      const slideId = opts.slideId ?? api.snapshot().slideId;
      const slide = doc.snapshot().scenes.find((x) => x.id === slideId);
      if (!slide) return report({ ok: false, code: "unknown-slide", message: `unknown slide ${slideId}` });
      const element = defaultIconElement(slide, name, { center: opts.center });
      const result = await doc.apply({
        id: newEditId(), slideId, op: { type: "element.add", element }, baseRevision: doc.snapshot().revision, actor: "human",
      });
      if (!result.ok) return track(report(result));
      sync();
      api.select(element.id);
      return track({ ...result, id: element.id });
    } catch (err) {
      return track(report({ ok: false, code: "bad-envelope", message: String(err?.message ?? err) }));
    }
  }

  /** Frames for pictures yet to come, added and undone together. */
  async function addFrames(name, opts = {}) {
    const blocked = busy();
    if (blocked) return blocked;
    const { slideId } = api.snapshot(), slide = doc.snapshot().scenes.find((x) => x.id === slideId), frames = frameGrid(slide, name, opts.center);
    const result = await submitOps(frames.map((element) => ({ slideId, op: { type: "element.add", element } })), doc.snapshot().revision);
    if (result.ok) { sync(); api.selectMany(frames.map((f) => f.id)); }
    return report(result);
  }

  /** Changes how a picture is shown. null takes a setting away. A crop brings its box along, so the kept part is not cut again. */
  async function changePicture(id, patch) {
    const blocked = busy();
    if (blocked) return blocked;
    const { slideId } = api.snapshot(), el = findIn(doc.snapshot().scenes, slideId, id);
    if (el?.kind !== "image") return report({ ok: false, code: "op-rejected", message: "choose a picture first" });
    const image = { ...el.image };
    for (const [k, v] of Object.entries(patch)) if (v === null) delete image[k]; else image[k] = v;
    const ops = [{ slideId, op: { type: "element.setImage", id, image } }];
    if (patch.crop) {
      const c = patch.crop, shape = (c.w * c.ratio) / c.h, area = el.w * el.h;
      let w = Math.min(Math.sqrt(area * shape), SCENE_W), h = w / shape;
      if (h > SCENE_H) { h = SCENE_H; w = h * shape; }
      const at = (v, hi) => r3(Math.min(Math.max(v, 0), Math.max(0, hi)));
      ops.push({ slideId, op: { type: "element.setGeometry", id, x: at(el.x + el.w / 2 - w / 2, SCENE_W - w), y: at(el.y + el.h / 2 - h / 2, SCENE_H - h), w: r3(w), h: r3(h) } });
    }
    const result = await submitOps(ops, doc.snapshot().revision);
    if (result.ok) sync();
    return report(result);
  }

  /** See-through, shadow, and the colours of a chart or a table. */
  async function setElementLook(id, look) {
    const blocked = busy();
    if (blocked) return blocked;
    const { slideId } = api.snapshot();
    const result = await doc.apply({ id: newEditId(), slideId, op: { type: "element.setLook", id, look }, baseRevision: doc.snapshot().revision, actor: "human" });
    if (result.ok) sync();
    return report(result);
  }

  /** Puts a picture into an image element where it stands, as one undoable edit. */
  async function setPicture(id, { src, alt = "" }) {
    if (now.textSession) {
      return report({ ok: false, code: "op-rejected", message: "commit or cancel the open text edit first" });
    }
    try {
      const { slideId } = api.snapshot();
      const el = findIn(doc.snapshot().scenes, slideId, id);
      if (!el) return report({ ok: false, code: "unknown-element", message: `unknown element ${id}` });
      // What the frame asked for says what the picture shows better than a file name.
      const asked = el.image?.src ? "" : String(el.image?.alt ?? "").replace(/^put\b.*?\bhere:\s*/i, "");
      const result = await doc.apply({
        id: newEditId(), slideId, op: { type: "element.setImage", id, image: { ...dress(el.image), src, alt: asked || alt, fit: el.image?.fit ?? (el.image?.src ? "cover" : "contain") } }, baseRevision: doc.snapshot().revision, actor: "human",
      });
      if (!result.ok) return track(report(result));
      sync();
      api.select(id);
      return track({ ...result, id });
    } catch (err) {
      return track(report({ ok: false, code: "bad-envelope", message: String(err?.message ?? err) }));
    }
  }

  async function addImageElement(image, opts = {}) {
    if (now.textSession) {
      return report({ ok: false, code: "op-rejected", message: "commit or cancel the open text edit first" });
    }
    try {
      const slideId = opts.slideId ?? api.snapshot().slideId;
      const slide = doc.snapshot().scenes.find((x) => x.id === slideId);
      if (!slide) return report({ ok: false, code: "unknown-slide", message: `unknown slide ${slideId}` });
      const element = defaultImageElement(slide, image);
      const result = await doc.apply({
        id: newEditId(), slideId, op: { type: "element.add", element }, baseRevision: doc.snapshot().revision, actor: "human",
      });
      if (!result.ok) return track(report(result));
      sync();
      api.select(element.id);
      return track({ ...result, id: element.id });
    } catch (err) {
      return track(report({ ok: false, code: "bad-envelope", message: String(err?.message ?? err) }));
    }
  }

  return {
    addTextElement, addShapeElement, addPresetElement, addIconElement, addFrames, changePicture, setElementLook,
    setPicture, addImageElement,
  };
}

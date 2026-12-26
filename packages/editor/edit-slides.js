// Edits to whole slides: adding, copying, moving, removing, their notes, background and transition.

import { blankSlide, mintHumanId, mintSlideId } from "./scene-text.js";
import { slideFromLayout } from "./scene-arrange.js";
import { buildLayoutScene, collectSceneIds, getLayoutTemplate } from "./layout-templates.js";
import { replaceOps } from "./scene-find.js";
import { restoreOps, settleOp } from "../model/held.ts";

/** Every one commits the words being typed first, then submits one step to undo. */
export function slideEdits(ed, now) {
  const { activeSlideId, api, busy, doc, gateTextForSlides, newEditId, noticeOverflow, report, submitOps, sync, track, withGrowToFit } = ed;

  async function insertSlide(index = null) {
    if (now.resize) {
      return report({ ok: false, code: "op-rejected", message: "finish resizing first" });
    }
    const gated = await gateTextForSlides();
    if (!gated.ok) return track(gated);
    const cur = doc.snapshot();
    const at = index ?? api.snapshot().slideIndex + 1;
    const sibling = cur.scenes[api.snapshot().slideIndex] ?? cur.scenes[0];
    for (let attempt = 0; attempt < 3; attempt++) {
      const scene = blankSlide(sibling);
      const result = await doc.apply({
        id: newEditId(), slideId: null,
        op: { type: "slide.insert", scene, index: Math.max(0, at) },
        baseRevision: doc.snapshot().revision, actor: "human",
      });
      if (result.ok) {
        sync();
        return track({ ...result, id: scene.id, index: Math.min(Math.max(0, at), doc.snapshot().scenes.length - 1) });
      }
      if (!(result.code === "op-rejected" && /already exists/.test(result.message)) || attempt === 2) {
        return track(report(result));
      }
    }
    return track(report({ ok: false, code: "op-rejected", message: "could not mint a fresh slide id" }));
  }

  // A layout from the gallery as a new slide: one command, one undo. Element ids
  // are new each time, so a layout can be used twice.
  // A layout the person saved is inserted the same way.
  async function insertSavedLayout(layout, index = null) {
    if (now.resize) return report({ ok: false, code: "op-rejected", message: "finish resizing first" });
    const gated = await gateTextForSlides();
    if (!gated.ok) return track(gated);
    const at = index ?? api.snapshot().slideIndex + 1;
    const scene = slideFromLayout(layout, { slideId: mintSlideId(), newId: () => mintHumanId() });
    const result = await doc.apply({ id: newEditId(), slideId: null, op: { type: "slide.insert", scene, index: Math.max(0, at) }, baseRevision: doc.snapshot().revision, actor: "human" });
    if (!result.ok) return track(report(result));
    sync();
    api.goTo?.(Math.min(Math.max(0, at), doc.snapshot().scenes.length - 1));
    return track({ ...result, id: scene.id });
  }

  // A compiled slide laid out another way (the server's layout options):
  // one envelope, so a single undo restores the slide exactly. `basis` is
  // the slide the options were computed from; if it changed since, the
  // options are stale and nothing is applied.
  async function replaceSlideLayout(scene, basis) {
    if (now.resize) return report({ ok: false, code: "op-rejected", message: "finish resizing first" });
    const gated = await gateTextForSlides();
    if (!gated.ok) return track(gated);
    const cur = doc.snapshot();
    const at = cur.scenes.findIndex((s) => s.id === scene?.id);
    if (at < 0) return track(report({ ok: false, code: "op-rejected", message: "that slide is gone" }));
    if (basis !== undefined && JSON.stringify(cur.scenes[at]) !== basis) {
      return track(report({ ok: false, code: "stale", message: "the slide changed — open the layouts again" }));
    }
    const result = await doc.applyBatch({ id: newEditId(), baseRevision: cur.revision, actor: "human", ops: [
      { slideId: null, op: { type: "slide.delete", id: scene.id } },
      { slideId: null, op: { type: "slide.insert", scene: structuredClone(scene), index: at } },
    ] });
    if (!result.ok) return track(report(result));
    sync();
    api.goTo?.(at);
    return track(result);
  }

  async function insertLayoutSlide(templateId, index = null) {
    if (now.resize) {
      return report({ ok: false, code: "op-rejected", message: "finish resizing first" });
    }
    const gated = await gateTextForSlides();
    if (!gated.ok) return track(gated);
    if (!getLayoutTemplate(templateId)) {
      return track(report({ ok: false, code: "op-rejected", message: `unknown layout template ${templateId}` }));
    }
    const cur = doc.snapshot();
    const at = index ?? api.snapshot().slideIndex + 1;
    const sibling = cur.scenes[api.snapshot().slideIndex] ?? cur.scenes[0];
    for (let attempt = 0; attempt < 3; attempt++) {
      const scene = buildLayoutScene(templateId, sibling, { slideId: mintSlideId(), newId: () => mintHumanId() });
      const domain = new Set();
      for (const s of doc.snapshot().scenes) {
        for (const id of collectSceneIds(s)) domain.add(id);
      }
      if (collectSceneIds(scene).some((id) => domain.has(id))) continue;
      const result = await doc.apply({
        id: newEditId(), slideId: null,
        op: { type: "slide.insert", scene, index: Math.max(0, at) },
        baseRevision: doc.snapshot().revision, actor: "human",
      });
      if (result.ok) {
        sync();
        return track({ ...result, id: scene.id, templateId, index: Math.min(Math.max(0, at), doc.snapshot().scenes.length - 1) });
      }
      if (!(result.code === "op-rejected" && /already exists/.test(result.message)) || attempt === 2) {
        return track(report(result));
      }
    }
    return track(report({ ok: false, code: "op-rejected", message: "could not mint fresh layout ids" }));
  }

  async function duplicateSlides(ids) {    if (now.resize) {
      return report({ ok: false, code: "op-rejected", message: "finish resizing first" });
    }
    const gated = await gateTextForSlides();
    if (!gated.ok) return track(gated);
    // Duplication copies committed content only — drafts live
    // outside the scene and never leak into the copy.
    const before = new Set(doc.snapshot().scenes.map((s) => s.id));
    let result;
    if (ids.length === 1) {
      result = await doc.apply({
        id: newEditId(), slideId: null,
        op: { type: "slide.duplicate", id: ids[0] },
        baseRevision: doc.snapshot().revision, actor: "human",
      });
    } else if (ids.length === 0) {
      return track({ ok: true, revision: doc.snapshot().revision, noop: true });
    } else {
      result = await doc.applyBatch({
        id: newEditId(),
        baseRevision: doc.snapshot().revision, actor: "human",
        ops: ids.map((id) => ({ slideId: null, op: { type: "slide.duplicate", id } })),
      });
    }
    if (!result.ok) return track(report(result));
    sync();
    const added = doc.snapshot().scenes.map((s) => s.id).filter((id) => !before.has(id));
    return track({ ...result, ids: added });
  }

  async function duplicateSlide(id = null) {
    const target = id ?? activeSlideId();
    if (!target) return report({ ok: false, code: "op-rejected", message: "no active slide to duplicate" });
    const result = await duplicateSlides([target]);
    if (!result.ok) return result;
    return { ...result, id: result.ids[0] ?? null };
  }

  async function deleteSlides(ids) {
    if (now.resize) {
      return report({ ok: false, code: "op-rejected", message: "finish resizing first" });
    }
    const gated = await gateTextForSlides(ids);
    if (!gated.ok) return track(gated);
    if (ids.length === 0) return track({ ok: true, revision: doc.snapshot().revision, noop: true });
    let result;
    if (ids.length === 1) {
      result = await doc.apply({
        id: newEditId(), slideId: null,
        op: { type: "slide.delete", id: ids[0] },
        baseRevision: doc.snapshot().revision, actor: "human",
      });
    } else {
      result = await doc.applyBatch({
        id: newEditId(),
        baseRevision: doc.snapshot().revision, actor: "human",
        ops: ids.map((id) => ({ slideId: null, op: { type: "slide.delete", id } })),
      });
    }
    if (!result.ok) return track(report(result));
    sync();
    return track({ ...result, deletedIds: [...ids] });
  }

  async function reorderSlide(id, toIndex) {
    if (now.resize) {
      return report({ ok: false, code: "op-rejected", message: "finish resizing first" });
    }
    const gated = await gateTextForSlides();
    if (!gated.ok) return track(gated);
    if (!Number.isInteger(toIndex) || toIndex < 0) {
      return report({ ok: false, code: "bad-envelope", message: "reorder needs a non-negative index" });
    }
    const result = await doc.apply({
      id: newEditId(), slideId: null,
      op: { type: "slide.reorder", id, toIndex },
      baseRevision: doc.snapshot().revision, actor: "human",
    });
    if (!result.ok) return track(report(result));
    if (result.noop) return track(result);
    sync();
    return track(result);
  }

  async function detachSlide(id = null) {
    if (now.resize) {
      return report({ ok: false, code: "op-rejected", message: "finish resizing first" });
    }
    const gated = await gateTextForSlides();
    if (!gated.ok) return track(gated);
    const target = id ?? activeSlideId();
    if (!target) return report({ ok: false, code: "op-rejected", message: "no active slide to detach" });
    const result = await doc.apply({
      id: newEditId(), slideId: null,
      op: { type: "slide.setLayoutState", id: target, layoutState: "detached" },
      baseRevision: doc.snapshot().revision, actor: "human",
    });
    if (!result.ok) return track(report(result));
    if (result.noop) return track(result);
    sync();
    return track(result);
  }

  async function setNotes(id, notes) {
    const target = id ?? activeSlideId();
    if (!target) return report({ ok: false, code: "op-rejected", message: "no active slide" });
    const scene = doc.snapshot().scenes.find((s) => s.id === target);
    if (!scene) return report({ ok: false, code: "unknown-slide", message: `unknown slide ${target}` });
    if ((scene.notes ?? "") === notes) return { ok: true, noop: true };
    const result = await doc.apply({
      id: newEditId(), slideId: null,
      op: { type: "slide.setNotes", id: target, notes },
      baseRevision: doc.snapshot().revision, actor: "human",
    });
    if (!result.ok) return report(result);
    if (result.noop) return result;
    sync();
    return result;
  }

  // One colour behind some slides, or (`fill: null`) the theme's own again,
  // which only a slide that still wears it can say.
  async function setSlideBackground(ids, fill) {
    const gated = await gateTextForSlides();
    if (!gated.ok) return gated;
    const { scenes, revision } = doc.snapshot();
    const own = scenes.filter((s) => !s.backgroundEdited);
    const themed = (scene) => (own.find((s) => s.recipeId === scene.recipeId) ?? own[0])?.background;
    const ops = scenes.filter((s) => ids.includes(s.id)).flatMap((s) => {
      if (fill !== null) return !s.background.image && !s.background.decor?.length && s.background.fill === fill ? [] : [{ type: "slide.setBackground", id: s.id, background: { fill } }];
      const background = s.backgroundEdited && themed(s);
      return background ? [{ type: "slide.setBackground", id: s.id, background: structuredClone(background), edited: false }] : [];
    }).map((op) => ({ slideId: null, op }));
    if (!ops.length) return { ok: true, noop: true };
    const result = await doc.applyBatch({ id: newEditId(), baseRevision: revision, actor: "human", ops });
    if (!result.ok) return report(result);
    sync();
    return result;
  }

  async function setSlideHidden(ids, hidden) {
    const gated = await gateTextForSlides();
    if (!gated.ok) return gated;
    const ops = [ids].flat().map((id) => ({ slideId: null, op: { type: "slide.setHidden", id, hidden } }));
    const result = await doc.applyBatch({ id: newEditId(), baseRevision: doc.snapshot().revision, actor: "human", ops });
    if (!result.ok) return report(result);
    sync();
    return result;
  }

  /** How these slides take over from the one before; null is at once. */
  async function setTransition(ids, transition) {
    const gated = await gateTextForSlides();
    if (!gated.ok) return gated;
    const ops = [ids].flat().map((id) => ({ slideId: null, op: { type: "slide.setTransition", id, transition } }));
    const result = await doc.applyBatch({ id: newEditId(), baseRevision: doc.snapshot().revision, actor: "human", ops });
    if (!result.ok) return report(result);
    sync();
    return result;
  }

  /** Several looks on this slide as one edit, `[[id, look], …]`: a new order of entrances touches each. */
  async function setElementLooks(pairs) {
    const blocked = busy();
    if (blocked) return blocked;
    const { slideId } = api.snapshot();
    const ops = pairs.map(([id, look]) => ({ slideId, op: { type: "element.setLook", id, look } }));
    const result = await doc.applyBatch({ id: newEditId(), baseRevision: doc.snapshot().revision, actor: "human", ops });
    if (result.ok) sync();
    return report(result);
  }

  // A written script into many slides' notes at once — one envelope, so a
  // single undo takes the whole script back. Written notes are not the
  // person's own (edited: false): a later regeneration may replace them.
  async function setScriptNotes(entries) {
    const known = new Set(doc.snapshot().scenes.map((sc) => sc.id));
    const ops = (entries ?? []).filter((e) => known.has(e.slideId) && typeof e.words === "string" && e.words.trim())
      .map((e) => ({ slideId: null, op: { type: "slide.setNotes", id: e.slideId, notes: e.words.slice(0, 20000), edited: false } }));
    if (!ops.length) return { ok: true, noop: true };
    const result = await doc.applyBatch({ id: newEditId(), baseRevision: doc.snapshot().revision, actor: "human", ops });
    if (!result.ok) return report(result);
    sync();
    return result;
  }

  // Other words in place of the ones found, across every slide: one envelope,
  // so one undo brings them all back.
  async function replaceText(matches, words) {
    const gated = await gateTextForSlides();
    if (!gated.ok) return gated;
    const locked = matches.filter((m) => m.locked).length, scenes = doc.snapshot().scenes;
    const ops = replaceOps(scenes, matches, String(words ?? "")).flatMap(({ slideId, op, el }) => (op.type === "element.updateText" ? withGrowToFit(slideId, el, op.paragraphs, op) : [{ slideId, op }]));
    if (!ops.length) return { ok: true, noop: true, replaced: 0, locked, scenes };
    const result = await submitOps(ops, doc.snapshot().revision);
    if (!result.ok) return report(result);
    sync();
    return { ...result, replaced: matches.length - locked, locked, scenes: doc.snapshot().scenes };
  }

  // What the slide's words said before they were shortened to fit: put back
  // where the shorter ones stand, or settled as it is. One undo either way.
  async function restoreHeld(slideId, id) {
    const gated = await gateTextForSlides();
    if (!gated.ok) return gated;
    const snap = doc.snapshot(), scene = snap.scenes.find((s) => s.id === slideId), ops = scene && restoreOps(scene, id);
    if (!ops) return { ok: true, noop: true };
    const target = scene.elements.find((e) => e.id === ops[0].op.id);
    const result = await submitOps([...(ops[0].op.type === "element.updateText" ? withGrowToFit(slideId, target, ops[0].op.paragraphs, ops[0].op) : [ops[0]]), ops[1]], snap.revision);
    if (!result.ok) return report(result);
    sync();
    noticeOverflow(slideId, target.id);
    return result;
  }

  async function settleHeld(slideId, ids, extra = []) {
    const gated = await gateTextForSlides();
    if (!gated.ok) return gated;
    const snap = doc.snapshot(), scene = snap.scenes.find((s) => s.id === slideId), op = scene && settleOp(scene, ids);
    if (!op) return { ok: true, noop: true };
    const result = await submitOps([op, ...extra], snap.revision);
    if (!result.ok) return report(result);
    sync();
    return result;
  }

  return {
    insertSlide, insertSavedLayout, replaceSlideLayout, insertLayoutSlide, duplicateSlides, duplicateSlide, deleteSlides,
    reorderSlide, detachSlide, setNotes, setSlideBackground, setSlideHidden, setTransition, setElementLooks,
    setScriptNotes, replaceText, restoreHeld, settleHeld,
  };
}

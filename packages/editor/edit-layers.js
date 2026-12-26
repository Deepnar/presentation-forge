// The Layers panel's edits: the order of elements, and locking or hiding one.

import { findIn } from "./edit-parts.js";

/** The panel names an element directly, so these do not need it selected. */
export function layerEdits(ed, now) {
  const { api, doc, newEditId, report, sync, track } = ed;

  // ——— Layer operations ———
  //
  // Draw order, user locks, and visibility over authoritative
  // element ids. Reorder rewrites the top-level array and the z
  // ranks together (z is the rank both projections sort by);
  // nested children refuse with the group unit named. Lock and
  // visibility toggles are explicit booleans, revisioned and
  // undoable like every other command.

  function layerTarget(id, kinds = null) {
    const snap = api.snapshot();
    const el = findIn(doc.snapshot().scenes, snap.slideId, id);
    if (!el) return { ok: false, code: "unknown-element", message: `unknown element ${id}` };
    if (kinds && !kinds.has(el.kind)) {
      return { ok: false, code: "op-rejected", message: `element ${id} (${el.kind}) is out of scope here` };
    }
    return { ok: true, snap, el };
  }

  // Top-down ancestor chain for a nested id, outermost first.
  // Locks inherit downward: an element under a locked group is
  // treated as locked for every modifying panel action, even
  // when the element itself carries no lock.
  function lockedAncestor(id) {
    const snap = api.snapshot();
    const slide = doc.snapshot().scenes.find((s) => s.id === snap.slideId);
    if (!slide) return null;
    const walk = (els, chain) => {
      for (const el of els ?? []) {
        if (el.id === id) return chain;
        const found = walk(el.group?.children, [...chain, el]);
        if (found) return found;
      }
      return null;
    };
    const chain = walk(slide.elements, []);
    if (!chain) return null;
    return chain.find((a) => a.locked === true) ?? null;
  }

  async function reorderElement(id, toIndex) {
    if (now.textSession) {
      return report({ ok: false, code: "op-rejected", message: "commit or cancel the open text edit first" });
    }
    if (now.resize) {
      return report({ ok: false, code: "op-rejected", message: "finish resizing first" });
    }
    if (!Number.isInteger(toIndex) || toIndex < 0) {
      return report({ ok: false, code: "bad-envelope", message: "reorder needs a non-negative index" });
    }
    const target = layerTarget(id);
    if (!target.ok) return report(target);
    const result = await doc.apply({
      id: newEditId(), slideId: target.snap.slideId,
      op: { type: "element.reorder", id, toIndex },
      baseRevision: doc.snapshot().revision, actor: "human",
    });
    if (!result.ok) return track(report(result));
    if (result.noop) return track(result);
    sync();
    return track(result);
  }

  async function setElementLocked(id, locked) {
    if (typeof locked !== "boolean") {
      return report({ ok: false, code: "bad-envelope", message: "locked must be a boolean" });
    }
    if (now.textSession) {
      return report({ ok: false, code: "op-rejected", message: "commit or cancel the open text edit first" });
    }
    if (now.resize) {
      return report({ ok: false, code: "op-rejected", message: "finish resizing first" });
    }
    const target = layerTarget(id);
    if (!target.ok) return report(target);
    if ((target.el.locked === true) === locked) {
      return track(Promise.resolve({ ok: true, revision: doc.snapshot().revision, noop: true }));
    }
    const result = await doc.apply({
      id: newEditId(), slideId: target.snap.slideId,
      op: { type: "element.setLocked", id, locked },
      baseRevision: doc.snapshot().revision, actor: "human",
    });
    if (!result.ok) return track(report(result));
    if (result.noop) return track(result);
    sync();
    return track(result);
  }

  async function setElementHidden(id, hidden) {
    if (typeof hidden !== "boolean") {
      return report({ ok: false, code: "bad-envelope", message: "hidden must be a boolean" });
    }
    if (now.textSession) {
      return report({ ok: false, code: "op-rejected", message: "commit or cancel the open text edit first" });
    }
    if (now.resize) {
      return report({ ok: false, code: "op-rejected", message: "finish resizing first" });
    }
    const target = layerTarget(id);
    if (!target.ok) return report(target);
    if (target.el.locked === true) {
      return report({ ok: false, code: "locked", message: `element ${id} is locked` });
    }
    const ancestor = lockedAncestor(id);
    if (ancestor) {
      return report({ ok: false, code: "locked", message: `element ${id} sits in locked group ${ancestor.id}` });
    }
    if ((target.el.hidden === true) === hidden) {
      return track(Promise.resolve({ ok: true, revision: doc.snapshot().revision, noop: true }));
    }
    const result = await doc.apply({
      id: newEditId(), slideId: target.snap.slideId,
      op: { type: "element.setVisibility", id, hidden },
      baseRevision: doc.snapshot().revision, actor: "human",
    });
    if (!result.ok) return track(report(result));
    if (result.noop) return track(result);
    sync();
    return track(result);
  }

  return { reorderElement, setElementLocked, setElementHidden };
}

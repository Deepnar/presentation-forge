// What a person chose about a slide that its layout does not hold: which
// arrangement, which wording of it, who presents it. Kept on the scene, so
// undo and History take it back, and applied again by every recompile.

import { FOLDED_NOTES_HEADING } from "../../packages/compiler/mechanisms.ts";

/** The chrome a slide is compiled with, naming who presents it. */
export function withPresenter(chrome, presenter) {
  return presenter && chrome && !chrome.suppressPresenter ? { ...chrome, presenterText: presenter } : chrome;
}

/** A recompiled slide with the choices of the one it replaces. */
export function keepChoices(scene, prev) {
  for (const key of ["layoutChoice", "contentVersion", "presenter"]) if (prev?.[key]) scene[key] = structuredClone(prev[key]);
  return scene;
}

// A layout with no room for some words lists them after the notes.
const FOLDED = new RegExp(`(?:^|\\n\\n)${FOLDED_NOTES_HEADING}\\n[\\s\\S]*?(?=\\n\\n|$)`);

/** The notes a slide has, whoever wrote them: another look or layout only
 * changes which of its words are listed after them. */
export function keepNotes(scene, prev) {
  if (prev.notesEdited) return scene;
  const notes = [prev.notes?.replace(FOLDED, "").trim(), scene.notes?.match(FOLDED)?.[0].trim()].filter(Boolean).join("\n\n");
  if (notes) scene.notes = notes;
  else delete scene.notes;
  return scene;
}

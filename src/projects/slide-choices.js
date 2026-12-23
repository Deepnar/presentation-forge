// What a person chose about a slide that its layout does not hold: which
// arrangement, which wording of it, who presents it. Kept on the scene, so
// undo and History take it back, and applied again by every recompile.

/** The chrome a slide is compiled with, naming who presents it. */
export function withPresenter(chrome, presenter) {
  return presenter && chrome && !chrome.suppressPresenter ? { ...chrome, presenterText: presenter } : chrome;
}

/** A recompiled slide with the choices of the one it replaces. */
export function keepChoices(scene, prev) {
  for (const key of ["layoutChoice", "contentVersion", "presenter"]) if (prev?.[key]) scene[key] = structuredClone(prev[key]);
  return scene;
}

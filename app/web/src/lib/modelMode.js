const listeners = new Set();
const changes = new Set();
let mode = "auto"; // auto | cloud

export function getModelMode() {
  return mode;
}

export function setModelMode(next) {
  if (next !== "auto" && next !== "cloud") {
    if (next === "local") next = "auto"; // legacy
    else return;
  }
  if (next === mode) return;
  mode = next;
  listeners.forEach((fn) => fn(mode));
}

/** A key was connected, changed or removed: the lists of models are out of date. */
export function modelsChanged() {
  changes.forEach((fn) => fn());
}

export function onModelsChanged(fn) {
  changes.add(fn);
  return () => changes.delete(fn);
}

export function subscribeModelMode(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

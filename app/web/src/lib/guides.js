// The lines a person lays a slide out against. They help the hand and are not
// part of the presentation, so the browser keeps them, one set per project.
export const CM = 2.54;
const KEY = "forge.guides.";
const NONE = { x: [], y: [] };
const clean = (list, most) => (Array.isArray(list) ? list : []).filter((n) => Number.isFinite(n) && n >= 0 && n <= most).slice(0, 24);

export function readGuides(id, width, height) {
  if (!id) return NONE;
  try { const kept = JSON.parse(localStorage.getItem(KEY + id)); return { x: clean(kept?.x, width), y: clean(kept?.y, height) }; } catch { return NONE; }
}
export function keepGuides(id, guides) {
  if (!id) return;
  try { if (guides.x.length + guides.y.length) localStorage.setItem(KEY + id, JSON.stringify(guides)); else localStorage.removeItem(KEY + id); } catch { /* they last until the page is closed */ }
}

/** A guide let go of at `at` inches: on the middle when near it, else on a whole millimetre. */
export function settle(at, length, reach) {
  if (Math.abs(at - length / 2) <= reach) return length / 2;
  return Math.round(at * CM * 10) / 10 / CM;
}

/** Centimetres between numbered marks, and between the small ones, at `px` pixels a centimetre. */
export function rulerSteps(px) {
  const major = [1, 2, 5, 10].find((n) => n * px >= 26) ?? 20;
  return { major, minor: major * px >= 60 ? major / 10 : major / 2 };
}

/** The room this presentation leaves at its edges, read off where its text starts. */
export function marginsOf(scenes, width, height) {
  const seen = new Map();
  for (const s of scenes) for (const e of s.elements) {
    if (e.kind !== "text" || !(e.x >= 0.3 && e.x <= 1.6)) continue;
    const at = Math.round(e.x * 20) / 20;
    seen.set(at, (seen.get(at) ?? 0) + 1);
  }
  const side = [...seen].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 0.7;
  return { x: [side, width - side], y: [Math.min(side, 0.62), height - Math.min(side, 0.62)] };
}

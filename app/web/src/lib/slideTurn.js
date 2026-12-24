// A wheel or two fingers over the slide turns to the next one, one slide for
// each push however hard the push was, the way the slides are laid out:
// sideways when they run along the bottom, up and down otherwise.

const PUSH = 36, QUIET = 160;

/** Says when a stream of wheel movements asks for another slide. */
export function pushes({ now = () => performance.now() } = {}) {
  let gathered = 0, last = 0, size = 0, until = 0, spent = false;
  return {
    /** -1 or 1 when this movement turns the slide, 0 when it does not. */
    take(delta) {
      const at = now(), big = Math.abs(delta), fresh = at - last > QUIET;
      // What a trackpad sends after the fingers have left only ever shrinks.
      const again = big >= 60 && big >= size * 0.98;
      last = at; size = big;
      if (at < until) return 0;
      if (spent && !fresh && !again) return 0;
      if (fresh || spent || Math.sign(gathered) !== Math.sign(delta)) gathered = 0;
      spent = false;
      gathered += delta;
      if (Math.abs(gathered) < PUSH) return 0;
      spent = true; gathered = 0;
      return delta > 0 ? 1 : -1;
    },
    hold(ms) { until = now() + ms; },
  };
}

const TURN = 460, EASE = "cubic-bezier(0.32, 0.72, 0, 1)";
const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Moves to another slide with the one being left still in sight beside it. */
export function turnSlide({ box, live, dir, sideways, go }) {
  const frame = live.querySelector(".stage-frame");
  if (still() || !live.animate || !frame) { go(); return 0; }
  const left = frame.cloneNode(true), axis = sideways ? "X" : "Y";
  const size = sideways ? (box.clientWidth + live.offsetWidth) / 2 : (box.clientHeight + live.offsetHeight) / 2, far = dir * (size + 24);
  // Two of the same slide must not both answer to its names.
  for (const n of left.querySelectorAll("[id], [data-el]")) n.removeAttribute("data-el");
  for (const n of left.querySelectorAll("[tabindex]")) n.removeAttribute("tabindex");
  Object.assign(left.style, { position: "absolute", inset: 0, pointerEvents: "none", transform: `translate${axis}(${-far}px)` });
  left.setAttribute("aria-hidden", "true"); left.inert = true; left.dataset.leaving = "";
  live.getAnimations().forEach((a) => a.cancel());
  live.querySelectorAll(":scope > [data-leaving]").forEach((n) => n.remove());
  go();
  live.append(left);
  box.dataset.turning = "";
  const run = live.animate([{ transform: `translate${axis}(${far}px)` }, { transform: "none" }], { duration: TURN, easing: EASE });
  const end = () => { left.remove(); if (!live.getAnimations().length) delete box.dataset.turning; };
  run.finished.then(end, end);
  return TURN;
}

/** The first or last slide: a small give instead of nothing at all. */
export function nudge({ live, dir, sideways }) {
  if (still() || !live.animate) return 0;
  const by = `translate${sideways ? "X" : "Y"}(${-dir * 18}px)`;
  live.animate([{ transform: "none" }, { transform: by, offset: 0.35 }, { transform: "none" }], { duration: 320, easing: "ease-out" });
  return 320;
}

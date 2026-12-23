// Which slide of a rewritten deck is which slide of the project made from it.
// The converter numbers slides by place, so one slide added near the front
// would hand every later slide's edits to its neighbour.

const plain = (slide) => JSON.stringify(slide).replaceAll(`"${slide.id}`, '"');
const titled = (slide) => String(slide.title ?? "").trim().toLowerCase();

/**
 * For each slide of `after`, `{ id, same }`: the id of the slide of `before`
 * it continues, or a new one, and whether nothing in it changed. The same
 * slide first, wherever it moved to; then the same title; then, when as many
 * are left on both sides, the ones left in order.
 */
export function pairSlides(before, after) {
  const free = new Set(before), out = new Array(after.length).fill(null);
  const pass = (key) => {
    const at = new Map();
    for (const slide of before) if (free.has(slide) && key(slide)) at.set(key(slide), [...(at.get(key(slide)) ?? []), slide]);
    after.forEach((slide, i) => {
      const match = out[i] ? null : at.get(key(slide))?.shift();
      if (match) { free.delete(match); out[i] = { id: match.id, same: plain(match) === plain(slide) }; }
    });
  };
  pass(plain);
  pass(titled);
  const left = before.filter((s) => free.has(s)), open = out.flatMap((o, i) => (o ? [] : [i]));
  if (left.length === open.length) open.forEach((i, k) => { out[i] = { id: left[k].id, same: false }; });
  let last = Math.max(0, ...[...before, ...after].map((s) => Number(/^legacy-s(\d+)$/.exec(s.id)?.[1] ?? 0)));
  return out.map((o) => o ?? { id: `legacy-s${++last}`, same: false });
}

/** The slide under another id, its blocks and the links between them with it. */
export function withSlideId(slide, id) {
  if (slide.id === id) return slide;
  const own = new RegExp(`"${slide.id}(-b\\d+)?"`, "g");
  return JSON.parse(JSON.stringify(slide).replace(own, (_m, block = "") => `"${id}${block}"`));
}

/**
 * The order of the project after its deck was rewritten. The deck's, unless
 * the person moved slides: then theirs, a new slide following the one it
 * follows in the deck. A slide they deleted stays deleted.
 */
export function mergedOrder({ before, after, current }) {
  const known = new Set(before), have = new Set(current);
  const wanted = after.filter((id) => have.has(id) || !known.has(id));
  const shared = current.filter((id) => known.has(id));
  if (shared.join("\n") === before.filter((id) => have.has(id)).join("\n")) return wanted;
  const order = current.filter((id) => wanted.includes(id));
  wanted.forEach((id, i) => {
    if (order.includes(id)) return;
    const previous = wanted.slice(0, i).findLast((p) => order.includes(p));
    order.splice(previous ? order.indexOf(previous) + 1 : 0, 0, id);
  });
  return order;
}

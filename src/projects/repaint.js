// What a person wrote or added, in a new theme's paint. Editing a heading
// keeps its words, and with them went the colour and font the old theme gave
// it: dark words stayed dark on a dark slide. Whatever still looks as the old
// theme drew it follows the new one; what the person set themselves stays.
const LOOK = ["color", "size", "family", "weight", "tracking", "line", "transform", "bold", "italic"];
const runsOf = (el) => (el?.paragraphs ?? []).flatMap((p, i) => p.runs.map((run, j) => ({ run, i, j })));

// The run the compiler would have put where this one stands.
function standsFor(all, run, i, j) {
  const same = all.filter((x) => x.run.role === run.role);
  return same.find((x) => x.i === i && x.j === j) ?? same.find((x) => x.i === i) ?? same.find((x) => x.run.color === run.color) ?? same[0] ?? all[0];
}

function repaintWords(el, was, fresh) {
  const before = runsOf(was), after = runsOf(fresh);
  if (!before.length || !after.length) return;
  for (const { run, i, j } of runsOf(el)) {
    const old = standsFor(before, run, i, j), now = after.find((x) => x.i === old.i && x.j === old.j) ?? standsFor(after, old.run, old.i, old.j);
    for (const k of LOOK) {
      if ((run[k] ?? null) !== (old.run[k] ?? null)) continue;
      if (now.run[k] === undefined) delete run[k]; else run[k] = now.run[k];
    }
  }
}

// One colour of the old theme to the same one of the new. Two names can share
// a value (white cards, white words on the accent), so words and fills each
// ask first for the names they are likely to mean.
const WORDS = ["ink", "inkMuted", "onAccent", "accent", "accentAlt", "rule", "surface", "bg"];
const FILLS = ["surface", "bg", "accent", "accentAlt", "rule", "inkMuted", "ink", "onAccent"];
function colours(from, to, names, recipeId) {
  const map = new Map(), put = (a, b) => { if (a?.hex && b?.hex && !map.has(a.hex)) map.set(a.hex, b.hex); };
  const place = { title: "title", divider: "section" }[recipeId];
  if (place) for (const k of ["ink", "muted", "accent", "bg"]) put(from.surfaces?.[place]?.[k], to.surfaces?.[place]?.[k]);
  for (const k of names) put(from.palette[k], to.palette[k]);
  return map;
}

function repaintOwn(el, words, fills, fonts) {
  for (const { run } of runsOf(el)) {
    if (words.has(run.color)) run.color = words.get(run.color);
    if (fonts.has(run.family)) run.family = fonts.get(run.family);
  }
  for (const [holder, keys] of [[el.shape, ["fill", "stroke"]], [el.line, ["stroke"]]]) for (const k of keys) if (fills.has(holder?.[k])) holder[k] = fills.get(holder[k]);
  for (const child of el.children ?? []) repaintOwn(child, words, fills, fonts);
}

/** `prev` ready to be carried onto `fresh`. `was` is the same slide as the old
 *  theme drew it; neither is there for a slide the person made themselves. */
export function repaint(prev, { was = null, fresh = null, from, to }) {
  const drawn = new Map((was?.elements ?? []).map((e) => [e.id, e])), next = new Map((fresh?.elements ?? []).map((e) => [e.id, e]));
  const words = colours(from, to, WORDS, prev.recipeId), fills = colours(from, to, FILLS, prev.recipeId);
  const fonts = new Map(["body", "heading"].map((r) => [from.roles[r]?.family, to.roles[r]?.family]).filter(([a, b]) => a && b));
  for (const el of prev.elements) {
    const old = drawn.get(el.id);
    if (!old) repaintOwn(el, words, fills, fonts);
    else if ((el.contentCustomized || el.formatCustomized) && next.has(el.id)) repaintWords(el, old, next.get(el.id));
  }
  return prev;
}

/** Whether anything on these slides is the person's own to repaint. */
export const hasOwn = (scenes) => scenes.some((s) => s.layoutState !== "managed" || s.elements.some((e) => e.provenance === "human"));

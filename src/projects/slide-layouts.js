// Other ways to lay out one compiled slide: its stored intent compiled
// again under each layout choice (packages/compiler/layout-choice.js), in
// the project's theme and chrome, with what the person did carried
// across. Read-only — the editor applies the one picked as an ordinary,
// undoable slide replacement, and the choice travels on the scene.
import { projectStore } from "./backend.js";
import { compileSceneDeck } from "../v2-compile.js";
import { chromeFromRecipe } from "./import-source.js";
import { carryEdits } from "../../packages/compiler/compile.js";
import { keepChoices, keepNotes, withPresenter } from "./slide-choices.js";
import { LAYOUT_CHOICES, PICTURE_CHOICES, SPREAD, pictureSide, withLayoutChoice, choiceKey, sameChoice } from "../../packages/compiler/layout-choice.js";

// The theme of a presentation begun blank: black on white, as its slides are.
export const UNTHEMED = "swiss-international";

const refuse = (code, message) => Object.assign(new Error(message), { code });

// Families whose shape is their content — a chart is a chart — or that are
// not content slides at all; re-arranging them offers nothing honest.
const FIXED = new Set(["divider", "title", "chart", "data-table", "media-led"]);

// The intent and chrome a slide was compiled from: the rewrite its scene
// names, else what the Assistant added it with, else the deck's own.
export function storedSlide(stored, slideId, version = null) {
  const at = stored?.deck?.slides?.findIndex((s) => s.id === slideId) ?? -1;
  const content = { surface: "content", suppressPresenter: false, presenterText: stored?.chrome?.fallback };
  const added = (version && stored?.rewrites?.[slideId]?.[version]) || stored?.added?.[slideId];
  if (added) return { slide: added, chrome: at >= 0 ? stored.chrome?.slides?.[at] ?? content : content };
  if (at < 0) return null;
  return { slide: stored.deck.slides[at], chrome: stored.chrome?.slides?.[at] ?? content };
}

// One slide compiled where it sits in the project, numbered in place.
export async function compileInPlace({ doc, stored, slide, chrome, index, total }) {
  const intent = { id: stored?.deck?.id ?? doc.id, title: stored?.deck?.title ?? doc.title, slides: [slide] };
  const recipe = stored?.chrome ? { ...stored.chrome, slides: [chrome] } : null;
  const chromeForDeck = recipe ? (i, design, ctx) => {
    const built = chromeFromRecipe(recipe)(i, design, ctx);
    return { slides: built.slides.map((s) => ({ ...s, index: index + 1, total })) };
  } : null;
  return compileSceneDeck({
    intent, theme: doc.theme?.name ?? UNTHEMED, style: stored?.style ?? null,
    mode: doc.theme?.variant === "dark" ? "dark" : "light", chromeForDeck, look: doc.theme?.look ?? stored?.look ?? null,
  });
}

const signature = (scene) => `${scene.recipeId}|${scene.elements
  .filter((e) => e.provenance === "compiler" || e.semanticRef !== undefined)
  .map((e) => `${e.kind}:${e.x.toFixed(2)},${e.y.toFixed(2)},${e.w.toFixed(2)},${e.h.toFixed(2)}`).join(";")}`;

export const VARIANTS = [{ key: "auto", label: "Suggested", choice: null }, ...LAYOUT_CHOICES];

// Where the slide sits, what it was compiled from and what the compiler
// owns on it now, or why it has no other layouts. `live` is the slide as
// the editor has it (unsaved edits included); without it the stored one.
async function prepare({ owner, admin, id, slideId, live, liveIndex, liveTotal }) {
  const store = await projectStore();
  const { doc } = await store.getProject({ owner, admin, id });
  if (!doc) throw refuse("not-found", "no such project");
  const stored = doc.scenes.findIndex((s) => s.id === slideId);
  if (stored < 0 && !live) throw refuse("not-found", "no such slide");
  if (live && live.id !== slideId) throw refuse("invalid-document", "the slide does not match its id");
  const prev = live ?? doc.scenes[stored];
  const index = Number.isInteger(liveIndex) && liveIndex >= 0 ? liveIndex : Math.max(0, stored);
  const total = Number.isInteger(liveTotal) && liveTotal > index ? liveTotal : doc.scenes.length;
  if (prev.layoutState === "detached") return { prev, reason: "detached" };
  const { intent } = await store.getProjectIntent({ owner, admin, id });
  const source = storedSlide(intent, slideId, prev.contentVersion);
  if (!source) return { prev, reason: "no-intent" };
  const place = { doc, stored: intent, chrome: withPresenter(source.chrome, prev.presenter), index, total };
  // What the compiler owns on this slide now: those elements follow the new
  // arrangement (a move made in the old one means nothing in the new),
  // while wording, styling, locks and the person's own additions carry.
  const now = await compileInPlace({ ...place, slide: withLayoutChoice(source.slide, prev.layoutChoice) });
  return { prev, place, source, fixed: FIXED.has(prev.recipeId), owned: new Set(now.scenes[0].elements.map((e) => e.id)) };
}

// A point somebody rewrote is a paragraph of the list in one layout and a
// card in the next: its words go with it either way. False when the list no
// longer has the points the cards stand for, so no layout may take it over.
function moveWords(fresh, prev) {
  const textOf = (scene, ref) => scene.elements.find((e) => e.kind === "text" && e.semanticRef === ref && e.id.endsWith(":content"));
  const put = (paragraph, from, el) => {
    const [base] = paragraph.runs;
    paragraph.runs = from.runs.map((r) => ({ ...base, text: r.text, ...(r.bold ? { bold: true } : {}), ...(r.italic ? { italic: true } : {}) }));
    el.contentCustomized = true; el.provenance = "human";
  };
  const refs = (scene) => [...new Set(scene.elements.filter((e) => e.kind === "text").map((e) => e.semanticRef).filter(Boolean))];
  for (const ref of refs(fresh)) {
    const [, list, n] = SPREAD.exec(ref) ?? [], was = list && textOf(prev, list), to = textOf(fresh, ref);
    if (!was?.contentCustomized || !to) continue;
    if (was.paragraphs.length !== refs(fresh).filter((r) => SPREAD.exec(r)?.[1] === list).length) return false;
    put(to.paragraphs[0], was.paragraphs[n - 1], to);
  }
  for (const ref of refs(prev)) {
    const [, list, n] = SPREAD.exec(ref) ?? [], was = textOf(prev, ref), to = list && textOf(fresh, list);
    if (was?.contentCustomized && to?.paragraphs[n - 1]) put(to.paragraphs[n - 1], { runs: was.paragraphs.flatMap((p, i) => (i ? [{ text: " " }, ...p.runs] : p.runs)) }, to);
  }
  return true;
}

// The slide laid out under one variant, or null when it will not compile.
async function variantScene({ prev, place, source, owned }, v) {
  let compiled;
  try {
    compiled = await compileInPlace({ ...place, slide: withLayoutChoice(source.slide, v.choice) });
  } catch { return null; }
  const [fresh] = compiled.scenes;
  if (!moveWords(fresh, prev)) return null;
  const freshIds = new Set(fresh.elements.map((e) => e.id));
  const base = structuredClone(prev);
  base.elements = base.elements
    .filter((e) => !owned.has(e.id) || freshIds.has(e.id) || e.semanticRef !== undefined)
    .map((e) => { if (owned.has(e.id)) delete e.customized; return e; });
  const sink = [...compiled.fitDiagnostics];
  const scene = carryEdits(fresh, base, compiled.design, prev.id, sink);
  scene.background = structuredClone(prev.background);
  keepNotes(keepChoices(scene, prev), prev);
  if (v.choice && Object.keys(v.choice).length) scene.layoutChoice = structuredClone(v.choice);
  else delete scene.layoutChoice;
  return { scene, fits: sink.length === 0 };
}

// The ways a slide's picture can stand, or that it has none; the slide keeps
// the layout it has. A slide with no room for one has nothing to choose.
const withPicture = (choice, picture) => ({ ...(choice ?? {}), ...(picture ? { picture } : {}) });
const arrangementOf = ({ picture, ...choice } = {}) => choice;

const showsPicture = (scene) => scene.elements.some((e) => e.kind === "image" && e.semanticRef !== undefined);

async function drawn(ready, variants, isNow, keeps = false) {
  const options = [];
  for (const v of variants) {
    const out = await variantScene(ready, v);
    if (!out) continue;
    const current = isNow(v);
    // A layout with no room for the picture the slide has would take it away unsaid.
    if (!current && (!out.fits || (keeps && !showsPicture(out.scene)))) continue;
    options.push({ key: v.key, label: v.label, current, fits: out.fits, family: out.scene.recipeId, scene: out.scene, sig: signature(out.scene) });
  }
  // Choices the compiler draws the same way are one option; the slide as it
  // stands wins its group, else the first listed.
  const winner = new Map();
  for (const o of options) if (!winner.has(o.sig) || o.current) winner.set(o.sig, o);
  return options.filter((o) => winner.get(o.sig) === o).map(({ sig, ...o }) => o);
}

export async function slideLayoutOptions({ owner = null, admin = false, id, slideId, scene: live = null, index: liveIndex = null, total: liveTotal = null }) {
  const ready = await prepare({ owner, admin, id, slideId, live, liveIndex, liveTotal });
  if (ready.reason) return { current: null, options: [], pictures: [], reason: ready.reason };
  const now = ready.prev.layoutChoice, current = choiceKey(now), side = pictureSide(withLayoutChoice(ready.source.slide, now));
  const options = ready.fixed ? [] : await drawn(ready, VARIANTS.map((v) => ({ ...v, choice: withPicture(v.choice, now?.picture) })),
    (v) => v.key === current || (current === null && sameChoice(v.choice, now)), side !== "none");
  const pictures = await drawn(ready, PICTURE_CHOICES.map((p) => ({ ...p, choice: withPicture(arrangementOf(now), p.key) })), (p) => p.key === side);
  return { current, options, pictures: pictures.length > 1 ? pictures : [], ...(ready.fixed ? { reason: "fixed" } : {}) };
}

// One named layout, or place for its picture, for a stored slide — the
// Assistant's change_layout. { scene } or { reason }: the slide has no other
// layouts, the name is unknown, or its content does not fit it.
export async function slideInLayout({ owner = null, admin = false, id, slideId, layout = null, picture = null, index = null, total = null }) {
  const v = layout === null ? null : VARIANTS.find((x) => x.key === layout);
  if ((layout !== null && !v) || (picture !== null && !PICTURE_CHOICES.some((p) => p.key === picture)) || (layout === null && picture === null)) return { reason: "unknown-layout" };
  const ready = await prepare({ owner, admin, id, slideId, live: null, liveIndex: index, liveTotal: total });
  if (ready.reason) return { reason: ready.reason };
  if (v && ready.fixed) return { reason: "fixed" };
  const now = ready.prev.layoutChoice, side = picture ?? now?.picture;
  const choice = withPicture(v ? v.choice : arrangementOf(now), side);
  const out = await variantScene(ready, { choice });
  if (!out) return { reason: "does-not-compile" };
  if (!out.fits) return { reason: "does-not-fit" };
  // A name the compiler draws as its own suggestion (quadrants of three
  // parts) would label the slide with a layout it does not have, and a
  // picture a slide has no room for would be promised and not there.
  const plain = v?.choice ? { choice: withPicture(null, side) } : picture && picture !== pictureSide(withLayoutChoice(ready.source.slide, now)) ? { choice: now ?? null } : null;
  if (plain) {
    const same = await variantScene(ready, plain);
    if (same && signature(same.scene) === signature(out.scene)) return { reason: "same-as-suggested" };
  }
  return { scene: out.scene };
}

// Slides written by somebody else's model and laid out by ours: checked
// against the deck schema, compiled in the presentation's own theme, and saved
// as a revision like any edit, so History can take it back.
import { randomBytes } from "node:crypto";
import { validateDeck } from "../validate.js";
import { compileSceneDeck } from "../v2-compile.js";
import { resolveTheme } from "../my-themes.js";
import { convertGeneratedDeck } from "../projects/legacy-conversion.js";
import { storePlates } from "../projects/import-generated.js";
import { compileInPlace } from "../projects/slide-layouts.js";
import { projectStore } from "../projects/backend.js";
import { DIVIDER_TYPES, REFERENCE_TYPES } from "../ai/team.js";

export const MOST_SLIDES = 60;
export const refuse = (code, message) => Object.assign(new Error(message), { code });

export const noTheme = (theme) => refuse("bad-theme", `There is no theme "${theme}". list_themes names them.`);
const FILES = new Set(["src", "image", "logo", "photo", "avatar", "background"]);
const FRAME = "[image] ";

// A picture is described, never named: a path or an address in somebody
// else's request must not make this server read or fetch anything.
function described(value, key = "") {
  if (Array.isArray(value)) return value.map((v) => described(v, key));
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, described(v, k)]));
  if (typeof value !== "string" || !FILES.has(key)) return value;
  return FRAME + value.replace(/^\[image\]\s*/i, "").replace(/^(?:data:|https?:|file:|[./~])\S*$/i, "a picture").slice(0, 280);
}

function plain(slide) {
  if (!slide || typeof slide !== "object" || Array.isArray(slide)) throw refuse("bad-slides", "Each slide is an object with a `type`.");
  if (slide.type === "freeform") throw refuse("bad-slides", "Slides are described by their content. There is no freeform or HTML slide here.");
  const { picture, html: _html, css: _css, cites: _cites, ...rest } = slide;
  // What nearly every other tool calls a cover's two lines.
  if (rest.type === "title") {
    const { title, subtitle, ...cover } = rest;
    Object.assign(rest, { headline: cover.headline ?? title, standfirst: cover.standfirst ?? subtitle });
    for (const k of ["title", "subtitle", "headline", "standfirst"]) if (["title", "subtitle"].includes(k) || rest[k] === undefined) delete rest[k];
  }
  const shows = typeof picture === "string" ? picture : picture?.shows;
  return { ...described(rest), ...(shows ? { picture: { shows: String(shows).slice(0, 300) } } : {}) };
}

async function intended(title, slides) {
  if (!Array.isArray(slides) || !slides.length) throw refuse("bad-slides", "`slides` must be a list with at least one slide.");
  if (slides.length > MOST_SLIDES) throw refuse("bad-slides", `At most ${MOST_SLIDES} slides at a time.`);
  const deck = { title, slides: slides.map(plain) };
  const { ok, errors } = await validateDeck(deck);
  if (!ok) throw refuse("bad-slides", `These slides were not saved. Put this right and send them again:\n- ${errors.slice(0, 20).join("\n- ")}\nslide_types with a \`type\` lists what a kind of slide takes.`);
  const { intent } = await convertGeneratedDeck(deck);
  // The converter names by place, and arrows name blocks: renamed whole.
  return intent.slides.map((slide) => JSON.parse(JSON.stringify(slide).replaceAll(`"${slide.id}`, `"a-${randomBytes(6).toString("hex")}`)));
}

export async function createPresentation({ owner, title, theme = "warm-humanist", mode = "light", slides }) {
  const name = String(title ?? "").trim().slice(0, 200);
  if (!name) throw refuse("bad-title", "The presentation needs a `title`.");
  const chosen = await resolveTheme(theme).catch(() => { throw noTheme(theme); });
  const intent = { id: "started", title: name, slides: await intended(name, slides) };
  const compiled = await compileSceneDeck({ intent, theme: chosen.theme, mode, look: chosen.look }).catch((e) => { throw /unsupported theme/.test(e.message) ? noTheme(theme) : e; });
  const assets = await storePlates(compiled.scenes), store = await projectStore();
  const { doc } = await store.createProject({
    owner, title: name, scenes: compiled.scenes, assets,
    theme: { name: chosen.theme, variant: mode, ...(chosen.look ? { look: chosen.look } : {}) }, origin: { kind: "connected-app" },
  });
  await store.putProjectIntent({ owner, id: doc.id, intent: { deck: compiled.intent, chrome: null, style: null } });
  return doc;
}

export async function openPresentation({ owner, id }) {
  const store = await projectStore();
  const { doc } = await store.getProject({ owner, id }).catch((e) => { throw e.code === "invalid-id" ? refuse("not-found", "There is no presentation with that id. list_presentations names them.") : e; });
  if (!doc) throw refuse("not-found", "There is no presentation with that id. list_presentations names them.");
  return { store, doc };
}

/** Which slide is meant: its id, or its place counted from 1. */
export function placeOf(doc, slide) {
  const at = Number.isInteger(slide) ? slide - 1 : doc.scenes.findIndex((s) => s.id === slide);
  if (!doc.scenes[at]) throw refuse("not-found", `There is no slide ${slide}. The presentation has ${doc.scenes.length}.`);
  return at;
}

async function save(store, { owner, doc, scenes, summary }) {
  const out = await store.saveProject({
    owner, id: doc.id, baseRevision: doc.revision, title: doc.title, scenes, theme: doc.theme, origin: doc.origin,
    provenance: { actor: "human", summary, saveOrigin: "manual" },
  });
  if (out.status === "stale") throw refuse("stale", "The presentation was changed by somebody else just now. Read it again, then repeat the change.");
  return out.doc;
}

/** New slides put after a place, or in the place of one slide. */
export async function putSlides({ owner, id, slides, after = null, replaces = null }) {
  const { store, doc } = await openPresentation({ owner, id });
  const at = replaces !== null ? placeOf(doc, replaces) : after === null ? doc.scenes.length : after === 0 ? 0 : placeOf(doc, after) + 1;
  if (replaces !== null && doc.scenes[at].elements.length && doc.scenes[at].elements.every((e) => e.locked)) throw refuse("locked", "That slide is locked in the editor.");
  const fresh = await intended(doc.title, slides), { intent: stored } = await store.getProjectIntent({ owner, id });
  const total = doc.scenes.length + fresh.length - (replaces !== null ? 1 : 0), scenes = [], added = {};
  for (const [i, slide] of fresh.entries()) {
    const type = slides[i].type;
    const chrome = { surface: type === "title" ? "title" : "content", suppressPresenter: DIVIDER_TYPES.has(type) || REFERENCE_TYPES.has(type), presenterText: stored?.chrome?.fallback };
    const compiled = await compileInPlace({ doc, stored, slide, chrome, index: at + i, total });
    scenes.push(compiled.scenes[0]); added[slide.id] = compiled.intent.slides[0];
  }
  const kept = stored?.deck ? stored : { chrome: null, style: null, ...stored, deck: { id: doc.id, title: doc.title, slides: [] } };
  await store.putProjectIntent({ owner, id, intent: { ...kept, added: { ...(kept.added ?? {}), ...added } } });
  for (const asset of await storePlates(scenes)) await store.putProjectAsset({ owner, id, asset });
  const next = [...doc.scenes]; next.splice(at, replaces !== null ? 1 : 0, ...scenes);
  const saved = await save(store, { owner, doc, scenes: next, summary: replaces !== null ? `Rewrote slide ${at + 1} from a connected app` : `Added ${scenes.length === 1 ? "a slide" : `${scenes.length} slides`} from a connected app` });
  return { doc: saved, first: at + 1, count: scenes.length };
}

export async function removeSlide({ owner, id, slide }) {
  const { store, doc } = await openPresentation({ owner, id }), at = placeOf(doc, slide);
  if (doc.scenes.length === 1) throw refuse("last-slide", "A presentation keeps at least one slide. Replace this one instead.");
  return save(store, { owner, doc, scenes: doc.scenes.filter((_, i) => i !== at), summary: `Removed slide ${at + 1} from a connected app` });
}

// Every kind of slide, ready to add: the placeholder slides of
// slide-starters.js compiled in a project's own theme, and one of them made
// into a slide of it. The same converter and compiler a generated deck goes
// through, so an added slide restyles and re-lays out like any other.
import { randomBytes } from "node:crypto";
import { STARTERS, STARTER_GROUPS } from "../slide-starters.js";
import { typeDescriptions } from "../ai/catalog.js";
import { DIVIDER_TYPES, REFERENCE_TYPES } from "../ai/team.js";
import { compileSceneDeck } from "../v2-compile.js";
import { isMyTheme, resolveTheme } from "../my-themes.js";
import { convertGeneratedDeck } from "./legacy-conversion.js";
import { compileInPlace, UNTHEMED } from "./slide-layouts.js";
import { compileSlide } from "./slide-compile.js";
import { storePlates } from "./import-generated.js";
import { projectStore } from "./backend.js";

const refuse = (code, message) => Object.assign(new Error(message), { code });
const KEPT = 6;
const made = new Map(); // look of the deck -> the previews in it
let read = null; // every starter as intent, once

async function starters() {
  read ??= Promise.all(STARTERS.map(async (s) => {
    const { intent } = await convertGeneratedDeck({ title: s.slide.headline ?? "Slide", slides: [s.slide] });
    return { ...s, intent: intent.slides[0] };
  }));
  return read;
}

// The converter's ids are by place, and block ids are named by the arrows
// between them, so the slide is renamed whole.
const renamed = (slide, id) => JSON.parse(JSON.stringify(slide).replaceAll(`"${slide.id}`, `"${id}`));

/**
 * Every kind drawn in one look: { groups, types: [{ type, group, name, about, scene }], grounds }.
 * A plate behind the slides is the same few pictures 73 times over, so scenes
 * name it `ground:<n>` and it is sent once.
 */
export async function slideTypes({ theme = UNTHEMED, mode = "light", style = null, look = null } = {}) {
  const key = JSON.stringify([theme, mode, style, look]);
  const known = made.get(key);
  if (known) return known;
  const names = await typeDescriptions(), grounds = [];
  const types = [];
  for (const { type, group, intent } of await starters()) {
    const { scenes: [scene] } = await compileSceneDeck({ intent: { id: "types", title: "Slide", slides: [renamed(intent, `t-${type}`)] }, theme, mode, style, look });
    const src = scene.background?.image?.src;
    if (src) {
      if (!grounds.includes(src)) grounds.push(src);
      scene.background.image.src = `ground:${grounds.indexOf(src)}`;
    }
    types.push({ type, group, name: names[type].label, about: names[type].description, scene });
  }
  const out = { groups: STARTER_GROUPS, types, grounds };
  made.set(key, out);
  if (made.size > KEPT) made.delete(made.keys().next().value);
  return out;
}

export async function projectSlideTypes({ owner = null, admin = false, id }) {
  const store = await projectStore();
  const { doc } = await store.getProject({ owner, admin, id });
  if (!doc) throw refuse("not-found", "no such project");
  const { intent: stored } = await store.getProjectIntent({ owner, admin, id });
  return slideTypes({ theme: doc.theme?.name ?? UNTHEMED, mode: doc.theme?.variant === "dark" ? "dark" : "light", style: stored?.style ?? null, look: doc.theme?.look ?? stored?.look ?? null });
}

const starter = async (type) => (await starters()).find((s) => s.type === type) ?? (() => { throw refuse("bad-type", "there is no such kind of slide"); })();

/** One kind of slide as a new slide of the project. The editor inserts it. */
export async function slideOfType({ owner = null, admin = false, id, type, index, total }) {
  const { intent } = await starter(type);
  const store = await projectStore();
  const { doc } = await store.getProject({ owner, admin, id });
  if (!doc) throw refuse("not-found", "no such project");
  const { intent: stored } = await store.getProjectIntent({ owner, admin, id });
  const slideId = `a-${randomBytes(6).toString("hex")}`;
  const chrome = { surface: type === "title" ? "title" : "content", suppressPresenter: DIVIDER_TYPES.has(type) || REFERENCE_TYPES.has(type), presenterText: stored?.chrome?.fallback };
  const compiled = await compileInPlace({ doc, stored, slide: renamed(intent, slideId), chrome, index, total });
  const [scene] = compiled.scenes;
  // A presentation begun blank keeps no content of its own until now.
  const kept = stored?.deck ? stored : { chrome: null, style: null, ...stored, deck: { id: doc.id, title: doc.title, slides: [] } };
  await store.putProjectIntent({ owner, admin, id, intent: { ...kept, added: { ...(kept.added ?? {}), [slideId]: compiled.intent.slides[0] } } });
  for (const asset of await storePlates([scene])) await store.putProjectAsset({ owner, admin, id, asset });
  return scene;
}

/** Words that found no room on their slide, as a slide of their own after it. */
export async function slideOfWords({ owner = null, admin = false, id, title, text, index, total }) {
  const words = String(text ?? "").replace(/\s+/g, " ").trim().slice(0, 2000);
  if (!words) throw refuse("bad-type", "there is nothing to put on a slide");
  const store = await projectStore();
  const { doc } = await store.getProject({ owner, admin, id });
  if (!doc) throw refuse("not-found", "no such project");
  const heading = String(title ?? "").replace(/\s+/g, " ").trim().slice(0, 120) || "More on this";
  const points = words.split(/(?<=[\p{L}\p{N}%)]{2}[.!?])\s+(?=[\p{Lu}\p{N}"\u201c])/u);
  const block = points.length > 1 && points.length <= 16 && points.every((p) => p.length <= 300) ? { kind: "list", items: points } : { kind: "text", text: words };
  return compileSlide({ owner: doc.owner ?? owner, id }, { slide: { title: heading, purpose: heading, blocks: [block] }, index, total });
}

/** A new presentation whose first slide is of this kind, in a theme. */
export async function projectFromType({ owner = null, title, type, theme = UNTHEMED, mode = "light" }) {
  const { intent } = await starter(type);
  const chosen = await resolveTheme(theme);
  const compiled = await compileSceneDeck({ intent: { id: "started", title, slides: [renamed(intent, `a-${randomBytes(6).toString("hex")}`)] }, theme: chosen.theme, mode, look: chosen.look });
  const assets = await storePlates(compiled.scenes);
  const store = await projectStore();
  const { doc } = await store.createProject({ owner, title, scenes: compiled.scenes, assets, theme: { name: chosen.theme, variant: mode, ...(chosen.look ? { look: chosen.look } : {}) }, origin: { kind: "layout-gallery" } });
  await store.putProjectIntent({ owner, id: doc.id, intent: { deck: compiled.intent, chrome: null, style: null } });
  return doc;
}

/** The kinds in a theme that is not on any project yet, the person's own included. */
export async function themedSlideTypes({ theme, mode }) {
  if (!isMyTheme(theme)) return slideTypes({ theme, mode });
  const chosen = await resolveTheme(theme);
  return slideTypes({ theme: chosen.theme, look: chosen.look, mode });
}

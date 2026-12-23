// Who presents which slide of a project: named in the slide's footer, kept on
// the slide (`presenter`), and applied again by every recompile. One change is
// one revision, however many slides it names.
import { projectStore } from "./backend.js";
import { loadIdentity } from "../ai/identity.js";
import { compileInPlace, storedSlide } from "./slide-layouts.js";
import { withPresenter } from "./slide-choices.js";

const refuse = (code, message) => Object.assign(new Error(message), { code });
const footer = (scene) => scene.elements.find((e) => e.id === `${scene.id}:chrome:presenter`);
const said = (el) => (el?.paragraphs ?? []).map((p) => p.runs.map((r) => r.text).join("")).join(" ").trim();

// A slide names a presenter when its footer already does, or would once it is
// given a name: not a title, a divider or a reference list, nor a project
// whose footers are turned off.
function namesOne(stored, scene) {
  if (footer(scene)) return true;
  const { profile } = stored?.chrome ?? {};
  if (scene.layoutState === "detached" || !profile || profile.branding === "none" || profile.presenterOnSlides === false) return false;
  const chrome = storedSlide(stored, scene.id, scene.contentVersion)?.chrome;
  return Boolean(chrome) && chrome.surface === "content" && !chrome.suppressPresenter;
}

async function load({ owner, admin, id }) {
  const store = await projectStore();
  const { doc } = await store.getProject({ owner, admin, id });
  if (!doc) throw refuse("not-found", "no such project");
  return { store, doc, stored: (await store.getProjectIntent({ owner, admin, id })).intent };
}

const clean = (name) => String(name ?? "").replace(/\s+/g, " ").trim().slice(0, 120);

export async function projectPresenters({ owner = null, admin = false, id }) {
  const { doc, stored } = await load({ owner, admin, id });
  const { fallback = "", people = [], slides = [] } = stored?.chrome ?? {};
  const team = people.length ? people : ((await loadIdentity(null, { owner })).team?.members ?? []).map((m) => m?.name);
  const given = [...slides.map((s) => s.presenterText).filter((t) => t !== fallback), ...doc.scenes.map((s) => s.presenter)];
  return {
    people: [...new Set([...team, ...given].map(clean).filter(Boolean))],
    slides: doc.scenes.map((scene) => ({ id: scene.id, can: namesOne(stored, scene), name: scene.presenter ?? said(footer(scene)), chosen: Boolean(scene.presenter) })),
  };
}

/** Neighbouring slides to each person in turn, as even as they come. */
export function shareOut(slideIds, people) {
  return Object.fromEntries(slideIds.map((id, i) => [id, people[Math.floor((i * people.length) / slideIds.length)]]));
}

/**
 * Name presenters: `slides` maps a slide to a name, or to null for the deck's
 * own; `share` hands every slide that names one to these people in turn.
 */
export async function setPresenters({ owner = null, admin = false, id, baseRevision, slides = {}, share = null }) {
  const { store, doc, stored } = await load({ owner, admin, id });
  if (doc.revision !== baseRevision) return { status: "stale", expected: doc.revision, actual: baseRevision };
  const people = [...new Set((share ?? []).map(clean).filter(Boolean))];
  if (share && !people.length) throw refuse("bad-presenters", "name at least one person");
  const wanted = share ? shareOut(doc.scenes.filter((s) => namesOne(stored, s)).map((s) => s.id), people) : slides;
  for (const slideId of Object.keys(wanted)) {
    const scene = doc.scenes.find((s) => s.id === slideId);
    if (!scene) throw refuse("bad-presenters", "no such slide");
    if (!namesOne(stored, scene)) throw refuse("bad-presenters", "this slide has no presenter line");
  }
  const scenes = structuredClone(doc.scenes);
  for (const [index, scene] of scenes.entries()) {
    if (!Object.hasOwn(wanted, scene.id)) continue;
    const name = clean(wanted[scene.id]);
    if (name) scene.presenter = name; else delete scene.presenter;
    const source = storedSlide(stored, scene.id, scene.contentVersion);
    const text = name || clean(source?.chrome?.presenterText ?? stored?.chrome?.fallback);
    const line = footer(scene);
    if (line && text) line.paragraphs = [{ ...line.paragraphs[0], runs: [{ ...line.paragraphs[0].runs[0], text }] }];
    else if (line) scene.elements = scene.elements.filter((e) => e !== line);
    else if (text && source) {
      const compiled = await compileInPlace({ doc, stored, slide: source.slide, chrome: withPresenter(source.chrome, name), index, total: scenes.length });
      const drawn = footer(compiled.scenes[0]);
      if (drawn) scene.elements.push({ ...drawn, z: Math.max(0, ...scene.elements.map((e) => e.z ?? 0)) + 1 });
    }
  }
  return store.saveProject({
    owner, admin, id, baseRevision, title: doc.title, scenes, theme: doc.theme ?? null, origin: doc.origin ?? null,
    provenance: { actor: "human", summary: share ? "Shared the slides out between the presenters" : "Changed who presents", saveOrigin: "manual" },
  });
}

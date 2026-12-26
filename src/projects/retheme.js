// Change a project's theme or appearance, keeping what the person did.
// The project's stored DeckIntent compiles in the new theme — reordered to
// the slides the project has now, so numbering follows their order and a
// slide they deleted stays deleted — and each slide's edits are carried
// across (carryEdits), as any recompile does. Detached slides are theirs
// outright and keep their scenes; slides they made themselves keep their
// content and take the new theme's ground. One new revision, so History
// can take it back.
import { projectStore } from "./backend.js";
import { compileSceneDeck } from "../v2-compile.js";
import { carryEdits } from "../../packages/compiler/compile.js";
import { chromeFromRecipe } from "./import-source.js";
import { storePlates } from "./import-generated.js";
import { storedSlide } from "./slide-layouts.js";
import { hasOwn, repaint } from "./repaint.js";
import { keepChoices, keepNotes, withPresenter } from "./slide-choices.js";
import { isMyTheme, resolveTheme } from "../my-themes.js";
import { withLayoutChoice } from "../../packages/compiler/layout-choice.js";

const refuse = (code, message) => Object.assign(new Error(message), { code });

// The theme picker's choice. One of the person's saved themes brings its look;
// a built-in theme chosen in place of one leaves that look behind, while a
// look taken once from a PowerPoint stays over whichever theme is chosen.
export async function chooseProjectTheme({ theme, ...rest }) {
  const { doc } = await (await projectStore()).getProject({ owner: rest.owner, admin: rest.admin, id: rest.id });
  if (!doc) throw refuse("not-found", "no such project");
  const current = doc.theme?.look;
  if (!isMyTheme(theme)) return changeProjectTheme({ ...rest, theme, look: current?.id ? null : undefined });
  try {
    return await changeProjectTheme({ ...rest, ...await resolveTheme(theme) });
  } catch (err) {
    // Deleted since: the project keeps its copy, so light or dark still works.
    if (err.code !== "no-my-theme" || current?.id !== theme) throw err;
    return changeProjectTheme({ ...rest, theme: doc.theme.name });
  }
}

// `look`: undefined keeps the project's PowerPoint look (if any), null drops
// it, an extracted look (src/projects/pptx-look.js) replaces it.
export async function changeProjectTheme({ owner = null, admin = false, id, theme, mode = "light", baseRevision, look }) {
  const store = await projectStore();
  const { doc } = await store.getProject({ owner, admin, id });
  if (!doc) throw refuse("not-found", "no such project");
  if (doc.revision !== baseRevision) return { status: "stale", expected: doc.revision, actual: baseRevision };
  const { intent: stored } = await store.getProjectIntent({ owner, admin, id });
  if (!stored?.deck) throw refuse("no-intent", "This project was saved before projects kept their structure, so it can't be restyled. Open it again from its deck to add it.");
  const byId = new Map(doc.scenes.flatMap((s) => {
    const source = storedSlide(stored, s.id, s.contentVersion);
    return source ? [[s.id, source]] : [];
  }));
  const kept = doc.scenes.filter((s) => byId.has(s.id));
  if (!kept.length) throw refuse("no-intent", "None of this project's slides came from its deck, so there is nothing to restyle.");
  // A layout the person picked in the editor is part of the slide.
  const intent = { ...stored.deck, slides: kept.map((s) => withLayoutChoice(byId.get(s.id).slide, s.layoutChoice)) };
  const recipe = stored.chrome ? { ...stored.chrome, slides: kept.map((s) => withPresenter(byId.get(s.id).chrome, s.presenter)) } : null;
  // The look lives in the project's theme record, so a revision carries
  // it and History restores it; projects that took one before keep it in
  // their stored intent.
  const nextLook = look === undefined ? doc.theme?.look ?? stored.look ?? null : look;
  const compile = (as) => compileSceneDeck({ intent, style: stored.style ?? null, chromeForDeck: recipe ? chromeFromRecipe(recipe) : null, ...as });
  const compiled = await compile({ theme, mode, look: nextLook });
  // The slides as the theme they are leaving drew them, to tell its paint
  // from the person's. A saved theme deleted since cannot be asked.
  const before = hasOwn(doc.scenes) && doc.theme?.name ? await compile({ theme: doc.theme.name, mode: doc.theme.variant === "dark" ? "dark" : "light", look: doc.theme.look ?? stored.look ?? null }).catch(() => null) : null;
  const wasById = new Map((before?.scenes ?? []).map((s) => [s.id, s]));
  const inNewPaint = (prev, fresh) => (before ? repaint(structuredClone(prev), { was: wasById.get(prev.id), fresh, from: before.design, to: compiled.design }) : structuredClone(prev));
  const freshById = new Map(compiled.scenes.map((s) => [s.id, s]));
  const ground = compiled.scenes.find((s) => s.recipeId !== "divider")?.background ?? compiled.scenes[0].background;
  const scenes = doc.scenes.map((prev) => {
    const fresh = freshById.get(prev.id);
    if (prev.layoutState === "detached") return prev;
    if (!fresh && prev.backgroundEdited) return prev;
    if (!fresh) return { ...inNewPaint(prev, null), background: structuredClone(ground) };
    return keepNotes(keepChoices(carryEdits(fresh, inNewPaint(prev, fresh), compiled.design, prev.id, []), prev), prev);
  });
  for (const asset of await storePlates(scenes)) await store.putProjectAsset({ owner, admin, id, asset });
  const label = look ? (look.id ? look.source : `the look of ${look.source}`) : look === null && !doc.theme?.look?.id ? `${theme} without the PowerPoint look` : `${theme}${mode === "dark" ? " (dark)" : ""}`;
  const saved = await store.saveProject({
    owner, admin, id, baseRevision, title: doc.title, scenes,
    theme: { name: theme, variant: mode, ...(nextLook ? { look: nextLook } : {}) }, origin: doc.origin,
    provenance: { actor: "human", summary: look && !look.id ? `Took ${label}` : `Changed the theme to ${label}`, saveOrigin: "manual" },
  });
  // An older look kept in the intent is retired once the theme record
  // holds the current one.
  if (saved.status === "saved" && stored.look) {
    const { look: _old, ...rest } = stored;
    await store.putProjectIntent({ owner, admin, id, intent: rest });
  }
  return saved;
}

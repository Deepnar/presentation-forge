// Lay out a slide the Assistant proposes (add_slide) in the project's own
// theme, appearance and chrome — deterministic compile of semantic content,
// so the plan carries the compiler's layout and never a model's. A plate
// theme's ground is stored as a project asset, so the scene stays small.
import { randomBytes } from "node:crypto";
import { projectStore } from "./backend.js";
import { compileInPlace, slideInLayout } from "./slide-layouts.js";
import { storePlates } from "./import-generated.js";
import { keepNotes, withPresenter } from "./slide-choices.js";
import { carryEdits } from "../../packages/compiler/compile.js";

const MAX_REWRITES = 40;

// `replaces` names an existing slide to regenerate: same id and place, and
// what the person moved, locked or added carried across — but not their old
// wording, which the rewrite they asked for replaces. Their own (detached)
// slides are never regenerated.
export async function compileSlide(binding, { slide, index, total, replaces = null, layout = null, picture = null }) {
  // change_layout: the slide's own content, laid out another way.
  if (layout !== null || picture !== null) {
    if (!replaces) return null;
    const out = await slideInLayout({ owner: binding.owner ?? null, id: binding.id, slideId: replaces, layout, picture, index, total });
    return out.scene ?? null;
  }
  const store = await projectStore();
  const { doc } = await store.getProject({ owner: binding.owner ?? null, id: binding.id });
  if (!doc) return null;
  const prev = replaces ? doc.scenes.find((s) => s.id === replaces) : null;
  if (replaces && (!prev || prev.layoutState === "detached")) return null;
  const { intent: stored } = await store.getProjectIntent({ owner: binding.owner ?? null, id: binding.id });
  const id = replaces ?? `a-${randomBytes(6).toString("hex")}`;
  // A block with nothing in it would draw as an empty card.
  const said = slide.blocks.filter((b) => ["table", "chart", "image"].includes(b.kind)
    || [b.text, b.value, ...(b.items ?? [])].some((v) => String(v ?? "").trim()));
  if (!said.length) return null;
  const intentSlide = {
    id, purpose: slide.purpose ?? slide.title, title: slide.title,
    blocks: said.map((b, i) => ({ id: `${id}-b${i + 1}`, ...b })),
  };
  // The chrome a content slide of this deck carries, numbered where the
  // slide will land.
  const chrome = withPresenter({ surface: "content", suppressPresenter: false, presenterText: stored?.chrome?.fallback }, prev?.presenter);
  const compiled = await compileInPlace({ doc, stored, slide: intentSlide, chrome, index, total });
  let [scene] = compiled.scenes;
  if (prev) {
    const kept = structuredClone(prev);
    for (const el of kept.elements) for (const k of ["contentCustomized", "formatCustomized", "dataCustomized", "tableCustomized"]) delete el[k];
    scene = keepNotes(carryEdits(scene, kept, compiled.design, id, []), prev);
    if (prev.presenter) scene.presenter = prev.presenter;
  }
  // Kept so a later theme change recompiles it like any imported slide. This
  // is still only a proposal: a new slide is kept under its own new id, and a
  // rewrite under a version the scene names, so one that is rejected, or
  // undone from History, is never the content any slide is compiled from.
  const content = compiled.intent.slides[0];
  if (stored?.deck) {
    let kept;
    if (prev) {
      const version = scene.contentVersion = randomBytes(6).toString("hex");
      const earlier = Object.entries(stored.rewrites?.[id] ?? {}).slice(1 - MAX_REWRITES);
      kept = { rewrites: { ...(stored.rewrites ?? {}), [id]: Object.fromEntries([...earlier, [version, content]]) } };
    } else kept = { added: { ...(stored.added ?? {}), [id]: content } };
    await store.putProjectIntent({ owner: binding.owner ?? null, id: binding.id, intent: { ...stored, ...kept } });
  }
  for (const asset of await storePlates([scene])) await store.putProjectAsset({ owner: binding.owner ?? null, id: binding.id, asset });
  return scene;
}

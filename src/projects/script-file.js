import { projectStore } from "./backend.js";
import { slideText } from "./slide-words.js";
import { renderScriptDocx } from "../../packages/renderer-docx/script.ts";

const refuse = (code, message) => Object.assign(new Error(message), { code });

// The script as a .docx, from the notes on the slides: what the model wrote
// and what the person changed since. `scenes` is the deck as the editor has
// it; hidden presenter marks name nobody.
export async function renderProjectScript({ owner = null, admin = false, id, scenes = null } = {}) {
  const { doc } = await (await projectStore()).getProject({ owner, admin, id });
  if (!doc) throw refuse("not-found", "no such project");
  const deck = Array.isArray(scenes) && scenes.length ? scenes : doc.scenes;
  const slides = deck.map((scene) => {
    const mark = scene.elements.find((e) => String(e.id).endsWith(":chrome:presenter") && e.kind === "text" && !e.hidden);
    const presenter = (mark?.paragraphs ?? []).flatMap((p) => p.runs ?? []).map((r) => r.text).join("").trim();
    return { title: slideText(scene).title, notes: String(scene.notes ?? ""), ...(presenter ? { presenter } : {}) };
  });
  if (!slides.some((s) => s.notes.trim())) throw refuse("empty", "there are no speaker notes to download yet");
  return { title: doc.title, bytes: await renderScriptDocx({ title: doc.title, slides }) };
}

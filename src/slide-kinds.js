// Every kind of slide as content ready to compile: its placeholder words
// (slide-starters.js) through the converter a generated deck goes through,
// its name and what it is for. Read once.
import { STARTERS } from "./slide-starters.js";
import { typeDescriptions } from "./ai/catalog.js";
import { convertGeneratedDeck } from "./projects/legacy-conversion.js";

let read = null;

export function slideKinds() {
  read ??= typeDescriptions().then((names) => Promise.all(STARTERS.map(async ({ type, group, slide }) => {
    const { intent } = await convertGeneratedDeck({ title: slide.headline ?? "Slide", slides: [slide] });
    return { type, group, name: names[type].label, about: names[type].description, intent: intent.slides[0] };
  })));
  return read;
}

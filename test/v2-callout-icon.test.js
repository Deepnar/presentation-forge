// Two things a model's content must not put on a slide: the slide type's
// own name as a label, and a word cut to four characters as an icon.
import { test } from "node:test";
import assert from "node:assert/strict";
import { convertGeneratedDeck } from "../src/projects/legacy-conversion.js";

const deck = (slides) => ({ title: "T", theme: "warm-humanist", slides: [{ type: "title", headline: "T" }, ...slides] });
const blocksOf = (intent) => JSON.stringify(intent);

test("a callout with no label of its own gets a readable one, not its type", async () => {
  const { intent } = await convertGeneratedDeck(deck([
    { type: "warning", headline: "Scale-up is the bottleneck", body: "Processes are still maturing." },
    { type: "takeaway", headline: "Remember this", body: "Safety is intrinsic." },
  ]));
  const json = blocksOf(intent);
  assert.match(json, /"label":"Caution"/);
  assert.match(json, /"label":"Key takeaway"/);
  assert.doesNotMatch(json, /"label":"warning"/);
  assert.doesNotMatch(json, /"label":"takeaway"/);
});

test("a callout keeps the label the content gave it", async () => {
  const { intent } = await convertGeneratedDeck(deck([
    { type: "warning", headline: "Mind the gap", label: "Risk", body: "Supply is thin." },
  ]));
  assert.match(blocksOf(intent), /"label":"Risk"/);
});

test("only a pictograph is an icon; letters are dropped", async () => {
  const { intent } = await convertGeneratedDeck(deck([
    { type: "feature-grid", headline: "Three advances", items: [
      { title: "Energy density", icon: "Ene" },
      { title: "Cell safety", icon: "⚡" },
    ] },
  ]));
  const json = blocksOf(intent);
  assert.doesNotMatch(json, /"icon":"Ene"/);
  assert.match(json, /"icon":"⚡"/);
});

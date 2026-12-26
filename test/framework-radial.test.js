// A framework keeps its concept at the centre of its parts; an icon list
// keeps every icon.
import { test } from "node:test";
import assert from "node:assert/strict";
import { compileDeck } from "../packages/compiler/compile.js";
import { planDeckComposition } from "../packages/compiler/composition.ts";
import { validateScene } from "../packages/model/scene.ts";
import { convertGeneratedDeck } from "../src/projects/legacy-conversion.js";
import { auditDeckFit } from "../src/v2-fit.js";
import { warmDesign } from "./scene-fixture.js";

const parts = ["Stack pressure", "Coatings", "Temperature", "Current density", "Cathode mix", "Electrolyte"];
const framework = n => ({
  type: "framework", headline: "What decides cell lifetime",
  concept: { title: "Interface stability", body: "Where lithium meets the solid electrolyte" },
  elements: parts.slice(0, n).map(title => ({ title, body: "Short reason" })),
});
const inside = (a, b) => a.x >= b.x - 1e-9 && a.y >= b.y - 1e-9 && a.x + a.w <= b.x + b.w + 1e-9 && a.y + a.h <= b.y + b.h + 1e-9;
const overlap = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

test("a framework converts to a radial hierarchy led by its concept", async () => {
  const { intent } = await convertGeneratedDeck({ title: "F", slides: [framework(4)] });
  const slide = intent.slides[0];
  assert.equal(slide.relationship, "hierarchy");
  assert.deepEqual(slide.layoutHint, { arrangement: "radial" });
  assert.deepEqual(slide.blocks.map(b => b.label), ["Interface stability", ...parts.slice(0, 4)]);
  assert.equal(slide.blocks[0].emphasis, "primary");
});

for (const n of [2, 3, 4, 5, 6]) test(`${n} parts ring the concept without touching it or each other`, async () => {
  const { intent } = await convertGeneratedDeck({ title: "F", slides: [framework(n)] });
  const [scene] = compileDeck(intent, await warmDesign());
  assert.ok((await validateScene(scene)).ok);
  const [hubBlock, ...partBlocks] = intent.slides[0].blocks;
  const frame = id => scene.elements.find(e => e.id === `${scene.id}:${id}:frame`);
  const hub = frame(hubBlock.id);
  assert.equal(hub.shape.form, "ellipse", "the concept is the hub");
  const cards = partBlocks.map(b => frame(b.id));
  assert.ok(cards.every(c => c.shape.form === "roundRect"));
  for (let i = 0; i < cards.length; i++) for (let j = i + 1; j < cards.length; j++) assert.ok(!overlap(cards[i], cards[j]), `cards ${i} and ${j}`);
  const hubCentre = { x: hub.x + hub.w / 2, y: hub.y + hub.h / 2 };
  for (const card of cards) {
    const nx = Math.min(Math.max(hubCentre.x, card.x), card.x + card.w) - hubCentre.x;
    const ny = Math.min(Math.max(hubCentre.y, card.y), card.y + card.h) - hubCentre.y;
    assert.ok((nx / (hub.w / 2)) ** 2 + (ny / (hub.h / 2)) ** 2 >= 1, "a card never cuts into the hub");
  }
  const spokes = scene.elements.filter(e => e.id.endsWith(":link"));
  assert.equal(spokes.length, n);
  assert.ok(spokes.every(s => Math.abs(s.x - hubCentre.x) < 1e-9 && Math.abs(s.y - hubCentre.y) < 1e-9), "spokes start at the hub");
  for (const block of partBlocks) {
    const text = scene.elements.find(e => e.kind === "text" && e.semanticRef === block.id);
    assert.ok(inside(text, frame(block.id)), "each part's text stays in its card");
  }
  assert.ok(scene.elements.every(e => e.x >= 0 && e.y >= 0 && e.x + e.w <= scene.width + 1e-9 && e.y + e.h <= scene.height + 1e-9));
  const { findings } = planDeckComposition(intent, await warmDesign());
  assert.ok(!findings.some(f => f.code === "hierarchy-topology-unspecified"), "a radial framework states its topology");
});

test("the parts read down the left, then down the right, in type the slide's floor allows", async () => {
  const long = { ...framework(6), elements: parts.map(title => ({ title, body: "Skin sensors report texture and light back to it" })) };
  const audit = await auditDeckFit({ title: "F", sections: ["A"], slides: [{ type: "title" }, { ...long, section: 0 }] });
  assert.deepEqual(audit.slides[1].findings, []);
  assert.deepEqual(audit.slides[1].folded, []);
  const { intent } = await convertGeneratedDeck({ title: "F", slides: [framework(4)] });
  const [scene] = compileDeck(intent, await warmDesign());
  const at = intent.slides[0].blocks.slice(1).map(b => scene.elements.find(e => e.id === `${scene.id}:${b.id}:frame`));
  assert.ok(at[0].x === at[1].x && at[0].y < at[1].y && at[2].x > at[0].x && at[2].y < at[3].y);
});

test("a numbered or ticked item keeps its own marker and takes no dot", async () => {
  const of = async slide => { const { intent } = await convertGeneratedDeck({ title: "L", slides: [slide] }); return compileDeck(intent, await warmDesign())[0].elements.flatMap(e => e.paragraphs ?? []); };
  const has = (paras, text) => paras.find(p => p.runs.map(r => r.text).join("") === text);
  assert.ok(!has(await of({ type: "numbered-list", headline: "Steps", items: ["Name it", "Fix it", "Check it", "Close it"] }), "1. Name it").bullet);
  assert.ok(!has(await of({ type: "checklist", headline: "Checks", items: [{ text: "Done", checked: true }, { text: "Not yet" }, { text: "Later" }, { text: "Never" }] }), "\u2713 Done").bullet);
  assert.equal(has(await of({ type: "bullets", headline: "Points", bullets: ["3.5 million homes", "Two", "Three", "Four"] }), "3.5 million homes").bullet, true);
});

test("an icon list becomes icon-headed cards, one per item", async () => {
  const items = [["👀", "Eye contact"], ["🤝", "Handshake"], ["", "Smile"], ["🗣️", "Say their name"]];
  const { intent } = await convertGeneratedDeck({ title: "I", slides: [{ type: "icon-list", headline: "First impressions", items: items.map(([icon, text]) => ({ icon, text })) }] });
  assert.deepEqual(intent.slides[0].blocks.map(b => [b.icon, b.text]), items.map(([icon, text]) => [icon || undefined, text]));
  const [scene] = compileDeck(intent, await warmDesign());
  assert.deepEqual(scene.elements.filter(e => e.id.endsWith(":icon")).map(e => e.shape.icon), ["eye", "handshake", "messages-square"]);
});

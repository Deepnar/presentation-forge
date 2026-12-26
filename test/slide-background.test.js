// A slide's own background and whether it is shown: chosen by a person,
// undoable, kept by every recompile, and in the PowerPoint file.
import { test } from "node:test";
import assert from "node:assert/strict";
import JSZip from "jszip";
import { deckColours, fromHsv, hexFrom, mainColours, named, toHsv } from "../app/web/src/lib/colours.js";
import { compileDeck, recompileSlide } from "../packages/compiler/compile.js";
import { planDeckComposition } from "../packages/compiler/composition.ts";
import { createDocument } from "../packages/model/engine.ts";
import { validateScene } from "../packages/model/scene.ts";
import { renderPptx } from "../packages/renderer-pptx/render.ts";
import { sampleDeckIntent, warmDesign } from "./scene-fixture.js";

let seq = 0;
const env = (op, baseRevision) => ({ id: `bg-${++seq}`, slideId: null, op, baseRevision, actor: "human" });

test("a background is validated, applied and undone exactly", async () => {
  const doc = await createDocument(compileDeck(sampleDeckIntent(), await warmDesign()));
  const before = doc.snapshot().scenes[0], id = before.id;
  for (const op of [{ id, background: "FFF" }, { id, background: { fill: "blue" } }, { id, background: { fill: "112233" }, extra: 1 }, { background: { fill: "112233" } }])
    assert.equal((await doc.apply(env({ type: "slide.setBackground", ...op }, 0))).ok, false);
  assert.ok((await doc.apply(env({ type: "slide.setBackground", id, background: { fill: "112233" } }, 0))).ok);
  const now = doc.snapshot().scenes[0];
  assert.deepEqual([now.background, now.backgroundEdited], [{ fill: "112233" }, true]);
  assert.ok((await validateScene(now)).ok);
  assert.ok((await doc.undo()).ok);
  assert.deepEqual(doc.snapshot().scenes[0], before);
});

test("a recompile keeps a chosen background and a hidden slide", async () => {
  const intent = sampleDeckIntent(), design = await warmDesign();
  const [first] = compileDeck(intent, design), { plan } = planDeckComposition(intent, design);
  const kept = recompileSlide(intent.slides[0], { ...first, background: { fill: "112233" }, backgroundEdited: true, hidden: true }, design, plan.slides[0]);
  assert.deepEqual([kept.background, kept.backgroundEdited, kept.hidden], [{ fill: "112233" }, true, true]);
  const plain = recompileSlide(intent.slides[0], first, design, plan.slides[0]);
  assert.deepEqual([plain.background, plain.backgroundEdited, plain.hidden], [first.background, undefined, undefined]);
});

test("a hidden slide stays in the deck and is marked in the PowerPoint file", async () => {
  const doc = await createDocument(compileDeck(sampleDeckIntent(), await warmDesign()));
  const id = doc.snapshot().scenes[1].id;
  assert.ok((await doc.apply(env({ type: "slide.setHidden", id, hidden: true }, 0))).ok);
  const zip = await JSZip.loadAsync(await renderPptx(doc.snapshot().scenes));
  assert.match(await zip.file("ppt/slides/slide2.xml").async("string"), /<p:sld[^>]* show="0"/);
  assert.doesNotMatch(await zip.file("ppt/slides/slide1.xml").async("string"), /show="0"/);
  assert.ok((await doc.apply(env({ type: "slide.setHidden", id, hidden: false }, doc.snapshot().revision))).ok);
  assert.equal("hidden" in doc.snapshot().scenes[1], false);
});

test("colours are read from names, codes, a deck and a picture", () => {
  assert.deepEqual(["#0af", "1E88E5", " #1e88e5 ", "blue", "12345"].map(hexFrom), ["00AAFF", "1E88E5", "1E88E5", null, null]);
  assert.equal(named("Blue")[0].hex, "0000FF");
  assert.ok(named("light grey").some((c) => c.hex === "D3D3D3"));
  assert.deepEqual(named("#12"), []);
  for (const hex of ["000000", "FFFFFF", "1E88E5", "C62828", "7CB342", "808080", "FF00FF"]) assert.equal(fromHsv(toHsv(hex)), hex);
  assert.deepEqual(deckColours([{ background: { fill: "FFFFFF" }, elements: [{ paragraphs: [{ runs: [{ color: "112233", text: "abcdef" }, { color: "112233" }] }] }] }]), ["112233", "FFFFFF"]);
  assert.deepEqual(mainColours([255, 0, 0, 255, 255, 0, 0, 255, 0, 0, 255, 255, 0, 255, 0, 0]), ["FF0000", "0000FF"]);
});

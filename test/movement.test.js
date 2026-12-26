// Slides that follow with a movement and things that come in on a click: one
// edit each, undone in one, kept by a recompile, and real in PowerPoint.
import test from "node:test";
import assert from "node:assert/strict";
import JSZip from "jszip";
import { createDocument } from "../packages/model/engine.ts";
import { buildSteps } from "../packages/model/motion.ts";
import { validateScene } from "../packages/model/scene.ts";
import { carryEdits } from "../packages/compiler/compile.js";
import { renderPptx } from "../packages/renderer-pptx/render.ts";
import { pptxToScenes } from "../src/projects/pptx-import.js";

const text = (id, y, z) => ({ id, kind: "text", x: 1, y, w: 6, h: 1, z, provenance: "human", paragraphs: [{ runs: [{ text: `Words of ${id}`, size: 24, color: "222222" }] }] });
const scene = (id = "s1") => ({
  id, width: 13.333, height: 7.5, background: { fill: "FFFFFF" }, layoutState: "customized",
  elements: [text("a", 1, 0), { id: "b", kind: "shape", x: 1, y: 3, w: 2, h: 1, z: 10, provenance: "human", shape: { form: "rect", fill: "FF5B1F" } }, text("c", 5, 20),
    { id: "t", kind: "table", x: 8, y: 1, w: 4, h: 2, z: 30, provenance: "human", table: { rows: [["x", "y"], ["1", "2"]], header: true } }],
});
const edit = async (doc, op, slideId = null) => doc.apply({ id: `e${Math.random()}`, slideId, op, baseRevision: doc.snapshot().revision, actor: "human" });

test("steps: clicks part them, 'after' waits its turn, 'with' does not", () => {
  const e = (id, order, start) => ({ id, z: order, entrance: { effect: "fade", start, order } });
  const { arrival, clicks } = buildSteps([e("d", 4, "with"), e("a", 0, "after"), e("b", 1, "after"), e("c", 3, "click"), { id: "still", z: 9 }, { ...e("gone", 2, "click"), hidden: true }]);
  assert.deepEqual(arrival.map((c) => [c.id, c.delay]), [["a", 0], ["b", 500]]);
  assert.deepEqual(clicks.map((s) => s.map((c) => [c.id, c.delay])), [[["c", 0], ["d", 0]]]);
});

test("a transition and an entrance are one edit each and one undo each", async () => {
  const doc = await createDocument([scene()]);
  assert.equal((await edit(doc, { type: "slide.setTransition", id: "s1", transition: "push" })).ok, true);
  assert.equal((await edit(doc, { type: "element.setLook", id: "a", look: { entrance: { effect: "rise", start: "click", order: 0 } } }, "s1")).ok, true);
  const now = doc.snapshot().scenes[0];
  assert.equal(now.transition, "push"); assert.equal(now.elements[0].entrance.effect, "rise");
  assert.ok(!now.elements[0].styleCustomized, "how it comes in is no style of its own");
  assert.equal(validateScene(now).ok ?? validateScene(now).valid ?? true, true);
  await doc.undo(); assert.equal(doc.snapshot().scenes[0].elements[0].entrance, undefined);
  await doc.undo(); assert.equal(doc.snapshot().scenes[0].transition, undefined);
});

test("nonsense is refused", async () => {
  const doc = await createDocument([scene()]);
  assert.equal((await edit(doc, { type: "slide.setTransition", id: "s1", transition: "explode" })).ok, false);
  assert.equal((await edit(doc, { type: "element.setLook", id: "a", look: { entrance: { effect: "fade", start: "click", order: -1 } } }, "s1")).ok, false);
  assert.equal((await edit(doc, { type: "element.setLook", id: "a", look: { entrance: { effect: "fade", start: "click", order: 0, speed: 9 } } }, "s1")).ok, false);
});

test("a new compile keeps both", () => {
  const prev = scene(); prev.transition = "fade"; prev.elements[0].entrance = { effect: "wipe", start: "click", order: 0 };
  const fresh = scene(); fresh.elements.forEach((e) => { e.provenance = "compiler"; });
  const out = carryEdits(fresh, prev, {});
  assert.equal((out ?? fresh).transition, "fade");
  assert.deepEqual((out ?? fresh).elements.find((e) => e.id === "a").entrance, { effect: "wipe", start: "click", order: 0 });
});

test("PowerPoint gets real transitions and animations, and gives them back", async () => {
  const s = scene(); s.transition = "wipe";
  const comes = { a: ["rise", "click", 0], b: ["fade", "with", 1], c: ["wipe", "after", 2], t: ["fade", "click", 3] };
  for (const e of s.elements) { const [effect, start, order] = comes[e.id]; e.entrance = { effect, start, order }; }
  const plain = scene("s2");
  const bytes = await renderPptx([s, plain]);
  const zip = await JSZip.loadAsync(bytes), xml = await zip.file("ppt/slides/slide1.xml").async("string");
  assert.match(xml, /<\/p:clrMapOvr><p:transition spd="med"><p:wipe dir="r"\/><\/p:transition><p:timing>/);
  const ids = new Set([...xml.matchAll(/<p:cNvPr\b[^>]*\bid="(\d+)"/g)].map((m) => m[1]));
  const targets = [...xml.matchAll(/spid="(\d+)"/g)].map((m) => m[1]);
  assert.ok(targets.length && targets.every((t) => ids.has(t)));
  const times = [...xml.matchAll(/<p:cTn id="(\d+)"/g)].map((m) => m[1]);
  assert.equal(new Set(times).size, times.length, "every time node has its own number");
  assert.equal((xml.match(/nodeType="clickEffect"/g) ?? []).length, 2);
  assert.doesNotMatch(await zip.file("ppt/slides/slide2.xml").async("string"), /p:timing|p:transition/);
  const back = (await pptxToScenes(bytes, { filename: "x.pptx" })).scenes;
  assert.equal(back[0].transition, "wipe");
  assert.deepEqual(back[0].elements.filter((e) => e.entrance).map((e) => [e.kind, e.entrance.effect, e.entrance.start]),
    [["text", "rise", "click"], ["shape", "fade", "with"], ["text", "wipe", "after"], ["table", "fade", "click"]]);
  assert.equal(back[1].transition, undefined);
});

test("a text can come in one line at a time, in the browser's steps and in PowerPoint", async () => {
  const s = scene(), list = s.elements[0];
  list.paragraphs = ["One", "", "Two", "Three"].map((t) => ({ runs: [{ text: t, size: 20, color: "222222" }] }));
  list.entrance = { effect: "fade", start: "click", order: 0, lines: true };
  assert.equal(validateScene(s).ok ?? true, true);
  assert.deepEqual(buildSteps(s.elements).clicks.map((c) => c.map((x) => x.line)), [[0], [2], [3]]);
  const bytes = await renderPptx([s]), xml = await (await JSZip.loadAsync(bytes)).file("ppt/slides/slide1.xml").async("string");
  assert.deepEqual([...xml.matchAll(/<p:pRg st="(\d)" end="\1"\/>/g)].map((m) => m[1]).filter((v, i, all) => v !== all[i - 1]), ["0", "2", "3"]);
  assert.match(xml, /build="p"/);
  const back = (await pptxToScenes(bytes, { filename: "x.pptx" })).scenes[0].elements.filter((e) => e.entrance);
  assert.deepEqual(back.map((e) => e.entrance), [{ effect: "fade", start: "click", order: 0, lines: true }]);
});

import test from "node:test";
import assert from "node:assert/strict";
import { findText, replaceOps } from "../packages/editor/scene-find.js";
import { createDocument } from "../packages/model/engine.ts";

const run = (text, more = {}) => ({ text, size: 18, color: "111111", ...more });
const box = (id, runs, more = {}) => ({ id, kind: "text", x: 1, y: 1, w: 6, h: 1, provenance: "human", paragraphs: [{ runs }], ...more });
const slide = (id, elements, more = {}) => ({ id, width: 13.333, height: 7.5, background: { fill: "FFFFFF" }, layoutState: "customized", elements: elements.map((e, i) => ({ z: i * 10, ...e })), ...more });
const scenes = () => [
  slide("s1", [
    box("t1", [run("The tide "), run("turns the tide", { bold: true }), run(" again")]),
    box("held", [run("Tide office")], { locked: true }),
    { id: "tab", kind: "table", x: 1, y: 3, w: 6, h: 2, provenance: "human", table: { rows: [["Place", "Tide"], ["Harbour", "4 m"]] } },
  ], { notes: "Say why the tide matters." }),
  slide("s2", [
    { id: "ch", kind: "chart", x: 1, y: 1, w: 6, h: 4, provenance: "human", chart: { chartKind: "bar", categories: ["Low tide", "High tide"], series: [{ name: "Tide", values: [1, 2] }] } },
    { id: "g", kind: "group", x: 1, y: 5, w: 6, h: 1, provenance: "human", group: { children: [box("in", [run("Tidemark")], { z: 0 })] } },
  ]),
];
const texts = (scene, id) => scene.elements.find((e) => e.id === id).paragraphs[0].runs.map((r) => r.text);

test("words are found wherever a slide can hold them, in reading order", () => {
  const found = findText(scenes(), "tide");
  assert.deepEqual(found.map((m) => [m.id, m.where]), [["t1", "text"], ["t1", "text"], ["held", "text"], ["tab", "table"], [null, "notes"], ["ch", "chart"], ["ch", "chart"], ["ch", "chart"], ["in", "text"]]);
  assert.deepEqual(found.filter((m) => m.locked).map((m) => m.id), ["held"]);
  assert.equal(findText(scenes(), "tide", { wholeWord: true }).some((m) => m.id === "in"), false);
  assert.equal(findText(scenes(), "Tide", { matchCase: true }).length, 4);
  assert.deepEqual(findText(scenes(), "  "), []);
  assert.equal(findText([slide("s", [box("a", [run("It’s 5 – 6 (net)")])])], "it's 5 - 6 (net)").length, 1);
});

test("replacing keeps each word's look, leaves the locked ones, and is one undo", async () => {
  const start = scenes(), doc = await createDocument(start);
  const ops = replaceOps(start, findText(start, "tide"), "$& wave").map(({ slideId, op }) => ({ slideId, op }));
  const done = await doc.applyBatch({ id: "env-1", baseRevision: 0, actor: "human", ops });
  assert.equal(done.ok, true, done.message);
  const [one, two] = doc.snapshot().scenes;
  assert.deepEqual(texts(one, "t1"), ["The $& wave ", "turns the $& wave", " again"]);
  assert.equal(one.elements[0].paragraphs[0].runs[1].bold, true);
  assert.deepEqual(texts(one, "held"), ["Tide office"]);
  assert.deepEqual(one.elements[2].table.rows[0], ["Place", "$& wave"]);
  assert.equal(one.notes, "Say why the $& wave matters.");
  assert.deepEqual(two.elements[0].chart.categories, ["Low $& wave", "High $& wave"]);
  assert.deepEqual(two.elements[0].chart.series, [{ name: "$& wave", values: [1, 2] }]);
  assert.equal(two.elements[1].group.children[0].paragraphs[0].runs[0].text, "$& wavemark");
  await doc.undo();
  assert.deepEqual(doc.snapshot().scenes.map((s) => s.elements), start.map((s) => s.elements));
  assert.equal(doc.snapshot().scenes[0].notes, start[0].notes);
});

test("words that run across two looks become one, and a box can be emptied", () => {
  const start = [slide("s", [box("a", [run("big "), run("red", { bold: true }), run(" bus")]), box("b", [run("bus")])])];
  const [first] = replaceOps(start, findText(start, "big red"), "small");
  assert.deepEqual(first.op.paragraphs[0].runs.map((r) => [r.text, r.bold]), [["small", undefined], [" bus", undefined]]);
  const last = replaceOps(start, findText(start, "bus"), "").at(-1);
  assert.deepEqual(last.op.paragraphs[0].runs, [run("")]);
});

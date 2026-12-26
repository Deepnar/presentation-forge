// No words are lost when a slide is too small: what the making of a deck
// shortens or leaves out stays with the slide until the person decides.
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { keepWords, keptBySlide, readKept, saveKept, wordsOf } from "../src/ai/kept.js";
import { createDocument } from "../packages/model/engine.ts";
import { heldNow, missesWords, restoreOps, settleOp } from "../packages/model/held.ts";
import { carryEdits } from "../packages/compiler/compile.js";

const FULL = "Trees shade the street all summer, but face funding gaps every year.";

test("a line shortened twice is one entry holding what it first said", () => {
  let kept = keepWords([], [{ index: 1, type: "bullets", path: "bullets[0]", before: FULL, after: "Trees shade the street all summer, but face\u2026" }]);
  assert.equal(kept[0].cut, true);
  kept = keepWords(kept, [{ index: 1, path: "bullets", before: "Trees shade the street all summer, but face\u2026", after: "Trees shade streets but lack funds", how: "rewritten" }]);
  assert.deepEqual(kept.map(({ shown, whole, cut }) => ({ shown, whole, cut })), [{ shown: "Trees shade streets but lack funds", whole: FULL, cut: false }]);
  kept = keepWords(kept, [{ index: 1, path: "bullets[0]", action: "shortened", before: "Trees shade streets but lack funds", after: "Trees shade streets" }]);
  assert.deepEqual([kept.length, kept[0].whole, kept[0].cut], [1, FULL, true]);
});

test("a point left out is kept in the words it had before it was shortened", () => {
  const item = { label: "Funding", body: "Money is short\u2026", icon: "coins", id: "x" };
  assert.equal(wordsOf(item), "Funding: Money is short\u2026");
  const kept = keepWords([{ index: 0, type: "cards", path: "items[2].body", shown: "Money is short\u2026", whole: "Money is short every year", cut: true }],
    [{ index: 0, type: "cards", path: "items[2]", action: "dropped", before: item }]);
  assert.deepEqual(kept.map((k) => [k.shown, k.whole]), [[undefined, "Funding: Money is short every year"]]);
});

test("against the finished slides: moved slides are found, rewritten lines are let go", () => {
  const slides = [{ type: "title", headline: "T" }, { type: "references" }, { type: "bullets", bullets: ["Short one", "Other"] }];
  const rows = keptBySlide([
    { index: 1, type: "bullets", path: "bullets[0]", shown: "Short one", whole: "Short one that said more", cut: true },
    { index: 1, type: "bullets", path: "bullets[1]", shown: "Written anew since", whole: "An older and longer line", cut: true },
    { index: 1, type: "bullets", path: "bullets[2]", whole: "A third point", cut: true },
  ], slides);
  assert.deepEqual([...rows], [[2, [{ shown: "Short one", text: "Short one that said more", cut: true }, { text: "A third point", cut: true }]]]);
});

test("a deck keeps its record on disk, and one stopped midway has it with the run", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "kept-"));
  try {
    assert.deepEqual(await readKept(dir, ".run.json"), []);
    await saveKept(dir, [{ index: 0, path: "a", whole: "w" }, { whole: 4 }]);
    assert.equal((await readKept(dir, ".run.json")).length, 1);
  } finally { await rm(dir, { recursive: true }); }
});

const run = (text, more = {}) => ({ text, size: 16, color: "111111", family: "Inter", weight: 400, ...more });
const scene = () => ({
  id: "s1", width: 13.333, height: 7.5, background: { fill: "FFFFFF" }, layoutState: "managed",
  elements: [
    { id: "a", kind: "text", x: 1, y: 1, w: 5, h: 1, z: 0, provenance: "compiler", paragraphs: [{ runs: [run("First")] }, { runs: [run("1. ", { weight: 700 }), run("Trees shade streets")] }] },
    { id: "t", kind: "table", x: 1, y: 3, w: 5, h: 2, z: 1, provenance: "compiler", table: { header: true, rows: [["City", "Cost"], ["Pune", "Low in summer"]] } },
  ],
  held: [
    { id: "h1", shown: "Trees shade streets", text: FULL, cut: true },
    { id: "h2", shown: "Low in summer", text: "Low in summer and high in the rains" },
    { id: "h3", text: "A point that is not here", cut: true },
    { id: "h4", shown: "Nobody says this any more", text: "Nobody says this any more at all", cut: true },
  ],
});

test("the slide says what waits, where; and putting it back settles it in one undo", async () => {
  const s = scene();
  assert.deepEqual(heldNow(s).map((h) => [h.id, h.elementId]), [["h1", "a"], ["h2", "t"], ["h3", null]]);
  assert.equal(missesWords(s), true);
  const doc = await createDocument([s]);
  const now = () => doc.snapshot().scenes[0];
  const send = (id, ops) => doc.applyBatch({ id, ops, baseRevision: doc.snapshot().revision, actor: "human" });
  let out = await send("1", restoreOps(now(), "h1")); assert.equal(out.ok, true, out.message);
  assert.deepEqual(now().elements[0].paragraphs[1].runs.map((r) => [r.text, r.weight]), [["1. ", 700], [FULL, 400]]);
  assert.deepEqual(now().held.map((h) => h.id), ["h2", "h3", "h4"]);
  out = await send("2", restoreOps(now(), "h2")); assert.equal(out.ok, true, out.message);
  assert.equal(now().elements[1].table.rows[1][1], "Low in summer and high in the rains");
  out = await send("3", [settleOp(now(), ["h3", "h4"])]); assert.equal(out.ok, true, out.message);
  assert.equal("held" in now(), false); assert.equal(missesWords(now()), false);
  await doc.undo(); await doc.undo(); await doc.undo();
  assert.deepEqual(now().held, s.held); assert.equal(now().elements[0].paragraphs[1].runs[1].text, "Trees shade streets");
});

test("a recompile and a change of theme keep what waits", () => {
  const fresh = scene(); delete fresh.held;
  assert.deepEqual(carryEdits(fresh, scene(), {}, "s1", []).held, scene().held);
});

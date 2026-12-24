// Lists, strikethrough, capitals, spacing and links: one command each,
// drawn the same on screen and written into the PowerPoint file.
import { test } from "node:test";
import assert from "node:assert/strict";
import JSZip from "jszip";
import { sceneToSvg } from "../packages/editor/scene-svg.js";
import { buildUpdatedParagraphs } from "../packages/editor/scene-text.js";
import { listMark, textStyleError } from "../packages/model/commands.ts";
import { createDocument } from "../packages/model/engine.ts";
import { renderPptx } from "../packages/renderer-pptx/render.ts";

const run = (text) => ({ text, size: 18, color: "111111", family: "Inter" });
const scene = (paragraphs) => ({ id: "s", width: 13.333, height: 7.5, background: { fill: "FFFFFF" }, layoutState: "managed", elements: [{ id: "t", kind: "text", x: 1, y: 1, w: 8, h: 4, z: 1, provenance: "human", paragraphs }] });
const three = () => scene([{ runs: [run("One")] }, { runs: [run("Two")] }, { runs: [run("Three")] }]);
let seq = 0;
async function style(doc, patch, more = {}) {
  return doc.apply({ id: `t-${++seq}`, slideId: "s", op: { type: "element.setTextStyle", id: "t", style: patch, ...more }, baseRevision: doc.snapshot().revision, actor: "human" });
}
const text = (doc) => doc.snapshot().scenes[0].elements[0].paragraphs;
const xml = async (s) => (await JSZip.loadAsync(await renderPptx([s]))).file("ppt/slides/slide1.xml").async("string");

test("a list is numbered or dotted, never both, and undone exactly", async () => {
  const doc = await createDocument([three()]), before = structuredClone(text(doc));
  assert.ok((await style(doc, { list: "number" })).ok);
  assert.deepEqual(text(doc).map((_, i) => listMark(text(doc), i)), ["1. ", "2. ", "3. "]);
  assert.ok((await style(doc, { list: "bullet" }, { paragraphIndex: 1 })).ok);
  assert.deepEqual(text(doc).map((_, i) => listMark(text(doc), i)), ["1. ", "• ", "1. "], "counting starts again after a break");
  const drawn = sceneToSvg(doc.snapshot().scenes[0]), file = await xml(doc.snapshot().scenes[0]);
  assert.match(drawn, />1\. One</); assert.match(drawn, />• Two</);
  assert.match(file, /buAutoNum/); assert.match(file, /buChar/);
  assert.equal(buildUpdatedParagraphs(text(doc), "One\nTwo\nThree\nFour")[3].numbered, true, "a new line carries the list on");
  await doc.undo(); await doc.undo();
  assert.deepEqual(text(doc), before);
});

test("struck, capital, spaced and linked words reach the slide and the file", async () => {
  const doc = await createDocument([three()]);
  assert.ok((await style(doc, { strike: true, underline: true, transform: "upper", tracking: 2, line: 1.6, link: "https://example.org/a?b=1&c=2" }, { paragraphIndex: 0 })).ok);
  const s = doc.snapshot().scenes[0], drawn = sceneToSvg(s), file = await xml(s);
  assert.match(drawn, /text-decoration="underline line-through"/); assert.match(drawn, />ONE</);
  assert.doesNotMatch(drawn, /<a /, "not while editing");
  assert.match(sceneToSvg(s, { links: true }), /<a href="https:\/\/example\.org\/a\?b=1&amp;c=2" target="_blank" rel="noopener noreferrer">/);
  assert.match(file, /strike="sngStrike"/); assert.match(file, /spc="200"/); assert.match(file, /hlinkClick/);
  assert.ok((await style(doc, { link: null, strike: null }, { paragraphIndex: 0 })).ok);
  assert.equal("link" in text(doc)[0].runs[0], false);
});

test("a style that means nothing is refused", async () => {
  const doc = await createDocument([three()]);
  for (const bad of [{ link: "javascript:alert(1)" }, { link: "https://a b" }, { list: "roman" }, { tracking: 99 }, { line: 0 }, { strike: "yes" }, { glow: true }, {}]) {
    assert.ok(textStyleError(bad), JSON.stringify(bad));
    assert.equal((await style(doc, bad)).ok, false, JSON.stringify(bad));
  }
  assert.equal((await style(doc, { list: "bullet" }, { paragraphIndex: 0, range: { start: 0, end: 1 } })).ok, false);
});

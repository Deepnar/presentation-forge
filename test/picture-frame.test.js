import { test } from "node:test";
import assert from "node:assert/strict";
import { parseHTML } from "linkedom";
import JSZip from "jszip";
import { createDocument } from "../packages/model/engine.ts";
import { createViewer } from "../packages/editor/scene-dom.js";
import { attachEditor } from "../packages/editor/scene-edit.js";
import { sceneToSvg } from "../packages/editor/scene-svg.js";
import { carryEdits } from "../packages/compiler/compile.js";
import { renderPptx } from "../packages/renderer-pptx/render.ts";

const LABEL = "Put Figure 3.1 from your document here: System architecture of the greenhouse controller with its four layers";
const PICTURE = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
const scenes = () => [{
  id: "s", width: 13.333, height: 7.5, background: { fill: "FFFFFF" }, layoutState: "managed",
  elements: [
    { id: "s:frame", kind: "image", x: 1, y: 1, w: 4, h: 3, z: 0, provenance: "compiler", semanticRef: "b", image: { src: "", alt: LABEL } },
    { id: "s:refs", kind: "text", x: 1, y: 5, w: 10, h: 1, z: 10, provenance: "compiler", semanticRef: "t",
      paragraphs: [{ align: "left", runs: [{ text: "[1] Street trees. https://trees.example/shade", size: 13, color: "111111" }] }] },
  ],
}];
const rig = async (opts, made = scenes()) => {
  const { document } = parseHTML("<!doctype html><html><body><div id=r></div></body></html>");
  const root = document.getElementById("r"), doc = await createDocument(made);
  return { doc, editor: attachEditor(createViewer(root, made), doc, { root, ...opts }), frame: () => doc.snapshot().scenes[0].elements.find((e) => e.id === "s:frame") };
};

test("an empty frame shows the whole request, wrapped, on screen and in PowerPoint", async () => {
  const svg = sceneToSvg(scenes()[0], { wrapText: true });
  const words = [...svg.matchAll(/<tspan[^>]*>([^<]*)<\/tspan>/g)].map((m) => m[1]).join(" ");
  assert.ok(words.includes(LABEL), words);
  assert.match(svg, /data-empty-frame/);
  const zip = await JSZip.loadAsync(await renderPptx(scenes(), {}));
  const xml = await zip.file("ppt/slides/slide1.xml").async("string");
  assert.ok(xml.includes(LABEL));
  assert.match(xml, /prstDash val="dash"/);
});

test("a web address on a slide opens from the PowerPoint file", async () => {
  const zip = await JSZip.loadAsync(await renderPptx(scenes(), {}));
  assert.match(await zip.file("ppt/slides/_rels/slide1.xml.rels").async("string"), /Target="https:\/\/trees\.example\/shade"/);
  const xml = await zip.file("ppt/slides/slide1.xml").async("string");
  assert.match(xml, /<a:t>\[1\] Street trees\. <\/a:t>/);
  assert.equal((xml.match(/<a:t>https:\/\/trees\.example\/shade<\/a:t>/g) ?? []).length, 1);
});

test("one picture put in place of another fills the same space", async () => {
  const made = scenes(); made[0].elements.find((e) => e.id === "s:frame").image = { src: PICTURE, alt: "Buses" };
  const { editor, frame } = await rig({}, made);
  assert.equal((await editor.setPicture("s:frame", { src: PICTURE, alt: "avenue" })).ok, true);
  assert.deepEqual(frame().image, { src: PICTURE, alt: "avenue", fit: "cover" });
});

test("a picture fills the frame where it stands, undoes, and stays through a new layout", async () => {
  const { doc, editor, frame } = await rig();
  assert.equal(editor.emptyFrame("s:frame"), "s:frame");
  const result = await editor.setPicture("s:frame", { src: PICTURE, alt: "IMG_2041" });
  assert.equal(result.ok, true);
  assert.deepEqual(frame().image, { src: PICTURE, alt: "System architecture of the greenhouse controller with its four layers", fit: "contain" });
  assert.deepEqual([frame().x, frame().w], [1, 4]);
  assert.equal(editor.emptyFrame("s:frame"), null);

  const fresh = scenes()[0];
  fresh.elements[0].x = 7;
  const moved = carryEdits(fresh, structuredClone(doc.snapshot().scenes[0]), {}, "s", []).elements.find((e) => e.id === "s:frame");
  assert.equal(moved.image.src, PICTURE);
  assert.equal(moved.x, 7);

  await editor.undo();
  assert.deepEqual(frame().image, { src: "", alt: LABEL });
});

test("only an image takes a picture, and an empty one is refused", async () => {
  const { doc } = await rig();
  const apply = (id, image) => doc.apply({ id: `c-${Math.random()}`, slideId: "s", op: { type: "element.setImage", id, image }, baseRevision: doc.snapshot().revision, actor: "human" });
  assert.equal((await apply("s:refs", { src: PICTURE, alt: "" })).ok, false);
  assert.equal((await apply("s:frame", { src: "", alt: "" })).ok, false);
});

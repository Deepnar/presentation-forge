// Pictures cropped, turned, rounded and outlined; more shapes, arrows and
// chart kinds; see-through, shadow and own colours. Each one is a command
// that undoes exactly, draws in the browser and reaches the PowerPoint file.
import { test } from "node:test";
import assert from "node:assert/strict";
import JSZip from "jszip";
import sharp from "sharp";
import { cropWindow, pictureError } from "../packages/model/picture.ts";
import { SHAPE_FORMS } from "../packages/core/shapes.ts";
import { scatterX } from "../packages/core/chartpalette.ts";
import { sceneToSvg } from "../packages/editor/scene-svg.js";
import { defaultShapeElement, frameGrid } from "../packages/editor/scene-text.js";
import { buildInsertElement } from "../packages/editor/layout-templates.js";
import { createDocument } from "../packages/model/engine.ts";
import { validateScene } from "../packages/model/scene.ts";
import { renderPptx } from "../packages/renderer-pptx/render.ts";

const png = `data:image/png;base64,${(await sharp({ create: { width: 400, height: 200, channels: 3, background: "#3377aa" } }).png().toBuffer()).toString("base64")}`;
const sceneOf = (...elements) => ({ id: "s", width: 13.333, height: 7.5, background: { fill: "FFFFFF" }, layoutState: "managed", elements: elements.map((el, i) => ({ id: `e${i}`, z: i, provenance: "human", ...el })) });
const picture = (more = {}, el = {}) => ({ kind: "image", x: 1, y: 1, w: 4, h: 3, image: { src: png, alt: "A bridge", ...more }, ...el });
const xml = async (s) => (await JSZip.loadAsync(await renderPptx([s]))).file("ppt/slides/slide1.xml").async("string");
let seq = 0;
const apply = (doc, op) => doc.apply({ id: `p-${++seq}`, slideId: "s", op, baseRevision: doc.snapshot().revision, actor: "human" });

test("a crop fills any box without bending the picture", () => {
  const crop = { x: 0.25, y: 0, w: 0.5, h: 1, ratio: 2 };
  for (const [w, h] of [[4, 4], [6, 2], [2, 6]]) {
    const win = cropWindow(crop, w, h);
    assert.ok(Math.abs((win.w * crop.ratio) / win.h - w / h) < 1e-9, "shown part has the box's proportions");
    assert.ok(win.x >= crop.x - 1e-9 && win.x + win.w <= crop.x + crop.w + 1e-9 && win.y >= -1e-9 && win.y + win.h <= 1 + 1e-9);
  }
  assert.equal(pictureError({ src: "x", crop }), null);
  for (const bad of [{ crop: { ...crop, x: 0.8 } }, { crop: null }, { radius: 3 }, { flipH: "yes" }, { stroke: "red" }]) assert.ok(pictureError(bad), JSON.stringify(bad));
});

test("a dressed picture is drawn, exported and undone", async () => {
  const doc = await createDocument([sceneOf(picture())]), before = structuredClone(doc.snapshot().scenes[0].elements[0]);
  const image = { ...before.image, crop: { x: 0.25, y: 0, w: 0.5, h: 1, ratio: 2 }, flipH: true, radius: 0.4, stroke: "FF0000", strokeWidth: 3 };
  assert.ok((await apply(doc, { type: "element.setImage", id: "e0", image })).ok);
  assert.ok((await apply(doc, { type: "element.setLook", id: "e0", look: { opacity: 0.5, shadow: true } })).ok);
  const s = doc.snapshot().scenes[0], drawn = sceneToSvg(s), file = await xml(s);
  assert.match(drawn, /<clipPath/); assert.match(drawn, /scale\(-1 1\)/); assert.match(drawn, /drop-shadow/); assert.match(drawn, /opacity="0.5"/);
  assert.match(file, /<a:srcRect l="\d+" r="\d+"/); assert.match(file, /flipH="1"/); assert.match(file, /prst="roundRect"><a:avLst><a:gd name="adj" fmla="val 20000"/);
  assert.match(file, /<a:ln w="38100"><a:solidFill><a:srgbClr val="FF0000"/); assert.match(file, /alphaModFix amt="50000"/); assert.match(file, /outerShdw/); assert.match(file, /descr="A bridge"/);
  assert.doesNotMatch(file, /forge-picture/);
  await doc.undo(); await doc.undo();
  assert.deepEqual({ ...doc.snapshot().scenes[0].elements[0] }, before);
});

test("every shape is valid, drawn and exported under PowerPoint's own name", async () => {
  for (const [form, known] of Object.entries(SHAPE_FORMS)) {
    const { id, ...el } = defaultShapeElement({ elements: [], background: { fill: "FFFFFF" } }, form), s = sceneOf(el);
    assert.equal((await validateScene(s)).ok, true, form);
    assert.doesNotMatch(sceneToSvg(s), /NaN|undefined/, form);
    const file = await xml(s);
    assert.ok(file.includes(`prst="${known.preset}"`), form);
    assert.equal((file.match(/type="triangle"/g) ?? []).length, known.heads ?? 0, form);
  }
});

test("stacked and scatter charts keep their numbers", async () => {
  assert.deepEqual(scatterX(["1", "2.5", "1,000"]), [1, 2.5, 1000]);
  assert.deepEqual(scatterX(["Mon", "Tue"]), [1, 2]);
  for (const [chartKind, tag] of [["stacked", 'c:grouping val="stacked"'], ["scatter", "c:scatterChart"]]) {
    const el = buildInsertElement("chart", sceneOf(), { newId: () => "c", chartKind }), s = sceneOf(el);
    assert.equal((await validateScene(s)).ok, true);
    assert.doesNotMatch(sceneToSvg(s), /NaN|undefined/);
    const zip = await JSZip.loadAsync(await renderPptx([s])), part = zip.file(/charts\/chart\d+\.xml/)[0];
    assert.ok((await part.async("string")).includes(tag), chartKind);
  }
});

test("a chart's and a table's colours can be a person's own", async () => {
  const chart = buildInsertElement("chart", sceneOf(), { newId: () => "c" }), table = buildInsertElement("table", sceneOf(), { newId: () => "t" });
  const doc = await createDocument([sceneOf(chart, table)]), was = structuredClone(doc.snapshot().scenes[0]);
  const [a, b] = was.elements.map((e) => e.id);
  assert.ok((await apply(doc, { type: "element.setLook", id: a, look: { colors: ["112233"] } })).ok);
  assert.ok((await apply(doc, { type: "element.setLook", id: b, look: { headerFill: "445566" } })).ok);
  const drawn = sceneToSvg(doc.snapshot().scenes[0]);
  assert.match(drawn, /#112233/); assert.match(drawn, /#445566/);
  for (const [id, look] of [[a, { headerFill: "445566" }], [b, { colors: ["112233"] }], [a, { opacity: 0 }], [a, { glow: 1 }], [a, {}]]) assert.equal((await apply(doc, { type: "element.setLook", id, look })).ok, false);
  await doc.undo(); await doc.undo();
  assert.deepEqual(JSON.parse(JSON.stringify(doc.snapshot().scenes[0].elements)), JSON.parse(JSON.stringify(was.elements)));
});

test("frames stand in even rows inside the slide", async () => {
  for (const [name, n] of [["one", 1], ["two", 2], ["three", 3], ["four", 4], ["six", 6]]) {
    const frames = frameGrid({ elements: [] }, name);
    assert.equal(frames.length, n);
    assert.equal((await validateScene(sceneOf(...frames.map(({ id, ...f }) => f)))).ok, true, name);
  }
});

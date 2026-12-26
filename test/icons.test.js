// Line icons: one drawing in the editor, the compiler and the PowerPoint file.
import { test } from "node:test";
import assert from "node:assert/strict";
import JSZip from "jszip";
import { ICON_DATA } from "../packages/core/icons.generated.ts";
import { ICON_NAMES, iconFor, iconSteps, iconWeight } from "../packages/core/icons.ts";
import { applyCommand } from "../packages/model/commands.ts";
import { validateScene } from "../packages/model/scene.ts";
import { sceneToSvg } from "../packages/editor/scene-svg.js";
import { renderPptx } from "../packages/renderer-pptx/render.ts";
import { carryEdits, compileDeck } from "../packages/compiler/compile.js";
import { pptxToScenes } from "../src/projects/pptx-import.js";
import { warmDesign } from "./scene-fixture.js";

const scene = (elements) => ({ id: "s", width: 13.333, height: 7.5, background: { fill: "FFFFFF" }, layoutState: "detached", elements });
const icon = (more = {}) => ({ id: "i", kind: "shape", x: 2, y: 1, w: 1, h: 1, z: 1, provenance: "human", shape: { icon: "rocket", stroke: "D9480F" }, ...more });

test("every outline is moves, lines, curves and closes, inside its square", () => {
  for (const name of ICON_NAMES) {
    const steps = iconSteps(name, 24);
    assert.ok(steps.length > 1 && steps[0][0] === "M", name);
    for (const [step, ...n] of steps) {
      assert.equal(n.length, { M: 2, L: 2, C: 6, Z: 0 }[step], `${name}: ${step}`);
      for (const v of n) assert.ok(Number.isFinite(v) && v >= -2 && v <= 26, `${name}: ${v}`);
    }
  }
});

test("an icon is found by name, by the emoji it replaces, then by what it heads", () => {
  assert.equal(iconFor("rocket"), "rocket");
  assert.equal(iconFor("🛡️"), "shield");
  assert.equal(iconFor("👍🏽"), "thumbs-up");
  assert.equal(iconFor("🫠", "Battery safety"), iconFor("🔋"));
  assert.ok(ICON_DATA[iconFor("🫠", "zzz")]);
  assert.equal(iconFor(""), null);
});

test("lines grow with the icon until a person chooses their thickness", () => {
  assert.equal(iconWeight(2, 2), iconWeight(1, 1) * 2);
  assert.equal(iconWeight(2, 2, 3), 3);
});

test("drawn in the editor and written to PowerPoint as lines that recolour, and read back", async () => {
  const s = scene([icon()]);
  assert.ok((await validateScene(s)).ok);
  assert.match(sceneToSvg(s), /stroke="#D9480F"[^>]*stroke-linecap="round"/);
  const bytes = await renderPptx([s]);
  const xml = await (await JSZip.loadAsync(bytes)).file("ppt/slides/slide1.xml").async("string");
  const sp = /<p:sp>(?:(?!<\/p:sp>)[\s\S])*name="Icon rocket"[\s\S]*?<\/p:sp>/.exec(xml)[0];
  assert.match(sp, /<a:custGeom>[\s\S]*<a:cubicBezTo>/);
  assert.match(sp, /<a:noFill\/>/);
  assert.match(sp, /<a:ln w="\d+" cap="rnd"><a:solidFill><a:srgbClr val="D9480F"\/>[\s\S]*<a:round\/>/);
  const back = (await pptxToScenes(Buffer.from(bytes))).scenes[0].elements.find((e) => e.shape?.icon);
  assert.deepEqual({ icon: back.shape.icon, stroke: back.shape.stroke, x: Math.round(back.x), w: Math.round(back.w) }, { icon: "rocket", stroke: "D9480F", x: 2, w: 1 });
});

test("another icon can be chosen, and undone; a plain shape has none to change", () => {
  const s = scene([icon(), { id: "r", kind: "shape", x: 0, y: 0, w: 1, h: 1, z: 0, provenance: "human", shape: { form: "rect", fill: "000000" } }]);
  const inverse = applyCommand(s, { type: "element.setStyle", id: "i", style: { icon: "shield" } });
  assert.equal(s.elements.find((e) => e.id === "i").shape.icon, "shield");
  applyCommand(s, inverse);
  assert.equal(s.elements.find((e) => e.id === "i").shape.icon, "rocket");
  assert.throws(() => applyCommand(s, { type: "element.setStyle", id: "r", style: { icon: "shield" } }));
});

test("the engine takes another icon and nothing that is not a name", async () => {
  const { createDocument } = await import("../packages/model/engine.ts");
  const engine = await createDocument([scene([icon()])]), slideId = engine.snapshot().scenes[0].id;
  const set = (id, value) => engine.apply({ id, slideId, op: { type: "element.setStyle", id: "i", style: { icon: value } }, baseRevision: engine.snapshot().revision, actor: "human" });
  const done = await set("a", "shield"); assert.equal(done.ok, true, done.message);
  assert.equal(engine.snapshot().scenes[0].elements.find((e) => e.id === "i").shape.icon, "shield");
  for (const [n, wrong] of ["", "Not a name", 7, null].entries()) assert.equal((await set(`w${n}`, wrong)).ok, false);
});

const deck = (hint) => ({ id: "d", title: "T", slides: [{ id: "s", purpose: "explain", title: "Three gains", ...(hint ? { layoutHint: hint } : {}), blocks: [
  { id: "a", kind: "text", label: "Fast", text: "Ten minutes", icon: "⚡" }, { id: "b", kind: "text", label: "Safe", text: "No solvent", icon: "shield" }, { id: "c", kind: "text", label: "Light", text: "Less metal" },
] }] });

test("a restyled icon keeps its look, and one that was letters takes its place without the wide box", async () => {
  const design = await warmDesign(), [first] = compileDeck(deck(), design);
  const id = first.elements.find((e) => e.shape?.icon === "zap").id;
  applyCommand(first, { type: "element.setStyle", id, style: { icon: "rocket", stroke: "123456" } });
  const [next] = compileDeck(deck(), design);
  carryEdits(next, first, design);
  const again = next.elements.find((e) => e.id === id);
  assert.deepEqual([again.shape.icon, again.shape.stroke], ["rocket", "123456"]);

  const card = next.elements.find((e) => e.id.endsWith("b:icon")), before = structuredClone(first);
  Object.assign(before.elements.find((e) => e.id === card.id), { kind: "text", x: 5, y: 3, w: 4, h: 0.5, customized: true, shape: undefined, paragraphs: [{ runs: [{ text: "🛡️" }] }] });
  const [fresh] = compileDeck(deck(), design), side = fresh.elements.find((e) => e.id === card.id).w;
  carryEdits(fresh, before, design);
  const moved = fresh.elements.find((e) => e.id === card.id);
  assert.deepEqual([moved.x, moved.y, moved.w, moved.shape.icon], [5, 3, side, "shield"]);
});

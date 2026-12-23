import { test } from "node:test";
import assert from "node:assert/strict";
import { convertGeneratedDeck } from "../src/projects/legacy-conversion.js";
import { compileDeckDetailed } from "../packages/compiler/compile.js";
import { compileSceneDeck } from "../src/v2-compile.js";
import { sceneToSvg } from "../packages/editor/scene-svg.js";
import { renderPptx } from "../packages/renderer-pptx/render.ts";
import { cleanText, cleanStrings } from "../src/text-clean.js";
import { loadThemeDocument } from "../src/theme-loader.js";
import { warmDesign } from "./v2-fixture.js";
import { buildRichParagraphs, buildUpdatedParagraphs } from "../packages/editor/scene-text.js";
import JSZip from "jszip";

const compile = async (slides, extra = {}) => {
  const { intent } = await convertGeneratedDeck({ title: "Type", ...extra, slides });
  return { intent, ...compileDeckDetailed(intent, await warmDesign()) };
};
const bodySizes = (scene) => [...new Set(scene.elements.filter((e) => !e.id.endsWith(":context")).flatMap((e) => (e.paragraphs ?? []).flatMap((p) => p.runs.filter((r) => r.role === "body").map((r) => r.size))))];
const card = (words) => ({ title: "A card", body: "Every word here counts ".repeat(words).trim() });
const cards = (n, words) => ({ type: "cards", headline: "Cards", cards: Array.from({ length: n }, () => card(words)) });

test("a slide is set in the largest size that seats it, one size throughout", async () => {
  const design = await warmDesign(), base = design.roles.body.size;
  const { scenes, fitDiagnostics } = await compile([cards(4, 1), cards(4, 9), cards(4, 15)]);
  const [sparse, fuller, crowded] = scenes.map(bodySizes);
  assert.deepEqual(sparse, [20]);
  assert.equal(fuller.length, 1);
  assert.equal(crowded.length, 1);
  assert.ok(sparse[0] > fuller[0] && fuller[0] > crowded[0], `${sparse} > ${fuller} > ${crowded}`);
  assert.ok(crowded[0] < base && crowded[0] >= 10, "a crowded slide takes the one compact step");
  assert.deepEqual(fitDiagnostics, []);
});

test("only text and cards take the largest size, and never beside a heading it rivals", async () => {
  const table = { type: "table", headline: "Costs", columns: ["Part", "Cost"], rows: [["Node", "900"], ["Relay", "300"]] };
  const { intent, scenes } = await compile([{ type: "bullets", headline: "Points", bullets: ["One short point", "Another short point", "A third"] }, table]);
  assert.deepEqual(bodySizes(scenes[0]), [20]);
  assert.ok(Math.max(0, ...bodySizes(scenes[1])) <= 18);
  const design = await warmDesign();
  design.roles.heading = { ...design.roles.heading, size: 24 };
  assert.deepEqual(bodySizes(compileDeckDetailed(intent, design).scenes[0]), [18]);
});

test("figures alone on a slide take its room and stand in the middle of their cards", async () => {
  const { scenes, fitDiagnostics } = await compile([{ type: "stats", headline: "Results", stats: [{ value: "31%", label: "Less water" }, { value: "11 of 45", label: "Days past 38 degrees" }] }]);
  const [scene] = scenes, frames = scene.elements.filter((e) => e.id.endsWith(":frame"));
  assert.equal(frames.length, 2);
  for (const f of frames) {
    assert.ok(f.y + f.h > scene.height * 0.8, `${f.y + f.h} of ${scene.height}`);
    const text = scene.elements.find((e) => e.semanticRef === f.semanticRef && e.paragraphs);
    assert.ok(Math.abs((text.y + text.h / 2) - (f.y + f.h / 2)) < 0.02);
  }
  assert.deepEqual(fitDiagnostics, []);
});

test("a crowded diagram keeps its node details on the slide", async () => {
  const nodes = ["Cells", "Packs", "Pilot line", "Vehicles", "Grid"].map((label, i) => ({ id: `n${i}`, label, body: "What this part does for the rest" }));
  const { scenes, intent } = await compile([{ type: "diagram", headline: "How it connects", nodes, edges: nodes.slice(1).map((n, i) => ({ from: `n${i}`, to: n.id })) }]);
  assert.equal(scenes[0].notes, intent.slides[0].speakerNotes);
  assert.equal(JSON.stringify(scenes[0].elements).match(/What this part does/g).length, 5);
});

test("a title takes the lines it needs and the content follows it", async () => {
  const long = "Solid electrolytes move the hard problem from the liquid inside the cell to the surfaces between its layers";
  const { scenes, fitDiagnostics } = await compile([{ ...cards(3, 2), headline: "Short" }, { ...cards(3, 2), headline: long }]);
  const box = scenes.map((s) => s.elements.find((e) => e.id === `${s.id}:title:heading`));
  assert.ok(box[1].h > box[0].h * 1.5, `${box[0].h} then ${box[1].h}`);
  scenes.forEach((s, i) => assert.ok(s.elements.filter((e) => e.id.endsWith(":frame")).every((f) => f.y >= box[i].y + box[i].h)));
  assert.deepEqual(fitDiagnostics, []);
});

test("a standfirst is a subtitle, not a line labelled Context", async () => {
  const slide = { ...cards(3, 2), section: 0, standfirst: "Why the cards matter to the rest of the talk." };
  const { intent, scenes } = await compile([slide], { sections: ["Method"] });
  assert.ok(!JSON.stringify(scenes).includes("Context"));
  const [section, subtitle] = scenes[0].elements.filter((e) => e.id.endsWith(":context"));
  assert.ok(subtitle.paragraphs[0].runs[0].size > section.paragraphs[0].runs[0].size);
  // A project converted earlier kept the label in its stored intent.
  const old = structuredClone(intent);
  old.slides[0].blocks.find((b) => b.text === slide.standfirst).label = "Context";
  assert.ok(!JSON.stringify(compileDeckDetailed(old, await warmDesign()).scenes).includes('"Context'));
});

test("a chart wears its theme's colours in the editor and in PowerPoint", async () => {
  const chart = { type: "chart", headline: "Range", chart: { kind: "bar", categories: ["A", "B"], series: [{ name: "Now", values: [1, 2] }, { name: "Next", values: [2, 3] }] } };
  const { intent } = await convertGeneratedDeck({ title: "Chart", slides: [chart] });
  const { scenes } = await compileSceneDeck({ intent, theme: "sci-fi-hud" });
  const el = scenes[0].elements.find((e) => e.kind === "chart");
  const accent = (await loadThemeDocument("sci-fi-hud")).tokens.palette.accent.replace("#", "").toUpperCase();
  assert.equal(el.chart.colors.length, 2);
  assert.equal(el.chart.colors[0], accent);
  const svg = sceneToSvg(scenes[0]);
  for (const c of el.chart.colors) assert.ok(svg.includes(`fill="#${c}"`), c);
  const zip = await JSZip.loadAsync(await renderPptx(scenes, {}));
  const xml = await zip.file(/ppt\/charts\/chart\d*\.xml$/)[0].async("string");
  for (const c of el.chart.colors) assert.ok(xml.includes(c), `${c} in the exported chart`);
});

test("a garbled dash becomes a dash and no control character survives", async () => {
  assert.equal(cleanText("Not a Power Plant \u000442 Controls Do"), "Not a Power Plant \u2014 Controls Do");
  assert.equal(cleanText("clean \u2014 text\nwith lines"), "clean \u2014 text\nwith lines");
  assert.equal(cleanText("a\u0000b"), "ab");
  assert.deepEqual(cleanStrings({ a: ["x\u0001"], n: 3, b: null }), { a: ["x"], n: 3, b: null });
  const { scenes } = await compile([{ ...cards(3, 2), headline: "Plant \u000442 Controls" }]);
  assert.doesNotMatch(sceneToSvg(scenes[0]), /[\u0000-\u0008]/);
});

test("a card has the same corner radius in the editor and in PowerPoint", async () => {
  const { scenes } = await compile([cards(4, 2)]);
  const frame = scenes[0].elements.find((e) => e.id.endsWith(":frame"));
  const rx = Number(/<rect data-el="[^"]*:frame"[^>]* rx="([\d.]+)"/.exec(sceneToSvg(scenes[0]))[1]) / 96;
  const zip = await JSZip.loadAsync(await renderPptx(scenes, {}));
  const xml = await zip.file("ppt/slides/slide1.xml").async("string");
  const adj = Number(/prst="roundRect"><a:avLst><a:gd name="adj" fmla="val (\d+)"/.exec(xml)[1]);
  assert.ok(Math.abs((adj / 100000) * Math.min(frame.w, frame.h) - rx) < 0.005, `${adj} of ${Math.min(frame.w, frame.h)} against ${rx}`);
});

test("points stand apart where there is room, in the editor, in PowerPoint and back", async () => {
  const points = ["Checks happen at 7 am and 5 pm", "The hottest hours are noon to 3 pm", "The gauge passed 38 degrees on 11 days"];
  const { scenes, fitDiagnostics } = await compile([{ type: "bullets", headline: "Points", bullets: points }, { type: "bullets", headline: "Points", bullets: Array(6).fill("Every word here counts for the reader ".repeat(6).trim()) }]);
  const listOf = (scene) => scene.elements.find((e) => (e.paragraphs ?? []).some((p) => p.bullet));
  const list = listOf(scenes[0]), gap = list.paragraphs[1].spaceBefore, size = list.paragraphs[0].runs[0].size;
  assert.ok(gap > size * 0.5, `${gap} between ${size}pt lines`);
  assert.ok((listOf(scenes[1]).paragraphs[1].spaceBefore ?? 0) < gap, "a full slide keeps its room for words");
  assert.deepEqual(fitDiagnostics, []);

  const ys = [...sceneToSvg(scenes[0]).matchAll(/<text x="[\d.]+" y="([\d.]+)"[^>]*>• /g)].map((m) => Number(m[1]));
  const line = size * (96 / 72) * list.paragraphs[0].runs[0].line;
  assert.equal(ys.length, 3);
  assert.ok(Math.abs(ys[1] - ys[0] - line - gap * (96 / 72)) < 0.3, "the gap is drawn");

  const file = Buffer.from(await renderPptx(scenes, {}));
  const xml = await (await JSZip.loadAsync(file)).file("ppt/slides/slide1.xml").async("string");
  assert.equal(xml.match(new RegExp(`<a:spcBef><a:spcPts val="${Math.round(gap * 100)}"/></a:spcBef>`, "g"))?.length, 2, "above every point but the first");

  const edited = buildUpdatedParagraphs(list.paragraphs, `${points.join("\n")}\nA fourth`);
  assert.equal(edited[3].spaceBefore, gap);
  const split = buildRichParagraphs(list.paragraphs, `${points[0]}\nBetween\n${points.slice(1).join("\n")}`);
  assert.ok(split.every((p) => p.spaceBefore === gap));
});

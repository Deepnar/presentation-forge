import { test } from "node:test";
import assert from "node:assert/strict";
import { figureRefusal, unsourcedInText, withoutUnsourced } from "../src/ai/chartfacts.js";
import { generateDeck } from "../src/ai/generate.js";

const notes = "Lithium-ion cells reach 250 Wh/kg today and 300 Wh/kg at best; pilot solid cells exceed 400 Wh/kg. Sales passed 20 million in 2025, up 17%.";
const chart = (values, unit = "Wh/kg", name = "Energy density") => ({ type: "chart", headline: "Density", chart: { kind: "bar", categories: values.map((_, i) => `C${i}`), series: [{ name, values }], unit } });

test("a chart of the notes' own figures stands", () => {
  assert.equal(figureRefusal(chart([250, 300, 400]), notes), null);
  assert.equal(figureRefusal(chart([0, 400]), notes), null);
  assert.equal(figureRefusal(chart([1250], "units"), "They shipped 1,250 units."), null);
});

test("a made-up scale or made-up values are refused, with the reason", () => {
  assert.match(figureRefusal(chart([90, 5], "Score (0-100)"), notes), /scale \("Score \(0-100\)"\) is not in the RESEARCH NOTES/);
  assert.match(figureRefusal(chart([1, 0], "Risk level (1=high, 0=none)"), notes), /scale/);
  assert.match(figureRefusal(chart([1, 0], "Risk level (1=high, 0=none)"), `${notes} Safety at cell level holds.`), /scale/, "whatever else the notes call a level");
  assert.match(figureRefusal(chart([250, 410, 500]), notes), /values 410, 500 are not/);
  assert.equal(figureRefusal(chart([7.4, 8.1], "score"), "The safety score rose from 7.4 to 8.1."), null, "a score the notes report is a figure");
});

test("one chart measures one thing", () => {
  const mixed = { type: "chart", chart: { kind: "bar", categories: ["A"], series: [{ name: "Range (km)", values: [400] }, { name: "Charge time (min)", values: [17] }] } };
  assert.match(figureRefusal(mixed, notes), /different units \(km, min\)/);
  mixed.chart.series[1].name = "Range next year (km)";
  assert.equal(figureRefusal(mixed, notes), null);
});

test("every slide that states figures is held to the notes, in words as well as bars", () => {
  const bars = (v) => ({ type: "progress-bars", bars: v.map(([value, target]) => ({ label: "L", value, target })) });
  assert.match(figureRefusal(bars([[60, 65], [60, 70], [99, 98]]), notes), /figures 60, 65, 70, 99, 98 are not in the RESEARCH NOTES/);
  assert.equal(figureRefusal(bars([[17, undefined]]), notes), null);
  assert.match(figureRefusal({ type: "stats", stats: [{ value: "85%" }, { value: "12x" }] }, notes), /85%, 12x/);
  assert.equal(figureRefusal({ type: "stats", stats: [{ value: "20M" }, { value: "17%" }, { value: "On track" }] }, notes), null);
  assert.match(figureRefusal({ type: "metric-comparison", left: { value: "250" }, right: { value: "900" } }, notes), /900/);
  assert.equal(figureRefusal({ type: "scorecard", options: [{ scores: [4, 5] }] }, notes), null, "an author's own scores are a judgement");
});

test("other slides, and a deck with no notes, are not judged", () => {
  assert.equal(figureRefusal({ type: "bullets", bullets: ["90"] }, notes), null);
  assert.equal(figureRefusal(chart([1, 2, 3], "score"), ""), null);
});

test("a deck gets bullets where a model can only invent a chart", async () => {
  const plan = { title: "D", sections: ["S"], slides: [{ type: "title", purpose: "Open.", section: 0 }, { type: "chart", purpose: "Compare safety.", section: 0 }] };
  const asked = [];
  const r = await generateDeck({ brief: "", plan, research: notes, chat: async ({ schema, messages }) => {
    const type = schema.properties.ops.items.properties.slide.properties.type.enum[0];
    if (type === "chart") asked.push(messages[1].content);
    const slide = { title: { type, headline: "D" }, chart: chart([90, 5], "Score (0-100)"), bullets: { type, headline: "Safer", bullets: ["No liquid.", "No fire.", "No leak.", "No gas."] } }[type];
    return { data: { ops: [{ op: "append_slide", slide }] } };
  } });
  assert.deepEqual(r.deck.slides.map((s) => s.type), ["title", "bullets"]);
  assert.equal(asked.length, 2);
  assert.match(asked[1], /REFUSED[\s\S]*not in the RESEARCH NOTES/);
});

test("a figure in a sentence has to be the notes' own, in the sense the notes give it", () => {
  const found = (text, research = notes) => unsourcedInText({ type: "bullets", bullets: [text] }, research);
  assert.deepEqual(found("Sales rose 17% to 20 million"), []);
  assert.deepEqual(found("Sales rose 78%, or 3.5x"), ["78%", "3.5"]);
  assert.deepEqual(found("It cost $900"), ["$900"]);
  assert.deepEqual(found("A 250% gain"), ["250%"], "250 Wh/kg does not vouch for 250%");
  assert.deepEqual(found("Down 40-46%, or 23.8 percent of bars, about 40%", "Downtime fell 40.3 to 46.3% at a 0.238 ratio."), []);
  assert.deepEqual(found("In 1994, 12 bridges in 3 cities; half, 50%, or all 100%"), [], "years, counts and halves are not measurements");
  assert.deepEqual(unsourcedInText({ type: "bullets", notes: "78%", cites: ["99%"], bullets: ["Fine"] }, notes), []);
  assert.deepEqual(unsourcedInText({ type: "references", items: ["Up 78%"] }, notes), []);
  assert.deepEqual(found("Up 78%", ""), [], "with no notes there is nothing to hold it to");
});

test("a point with an invented figure goes whole, when the list can spare it", () => {
  const slide = { type: "bullets", headline: "H", bullets: ["Up 17%", "Up 78%", "Steady"] };
  assert.deepEqual(withoutUnsourced(slide, notes).bullets, ["Up 17%", "Steady"]);
  assert.equal(slide.bullets.length, 3, "the slide given is not changed");
  assert.deepEqual(withoutUnsourced({ ...slide, bullets: ["Up 78%", "Up 17%"] }, notes).bullets, ["Up 78%", "Up 17%"]);
});

async function twoSlides(answers, brief = "") {
  const plan = { title: "D", sections: ["S"], slides: [{ type: "title", purpose: "Open.", section: 0 }, { type: "bullets", purpose: "Sales.", section: 0 }] };
  const asked = [];
  const r = await generateDeck({ brief, plan, research: notes, chat: async ({ schema, messages }) => {
    const type = schema.properties.ops.items.properties.slide.properties.type.enum[0];
    if (type === "bullets") asked.push(messages[1].content);
    const bullets = answers[Math.min(asked.length, answers.length) - 1];
    return { data: { ops: [{ op: "append_slide", slide: type === "title" ? { type, headline: "D" } : { type, headline: "Sales", bullets } }] } };
  } });
  return { asked, r, bullets: r.deck.slides[1].bullets };
}

test("a deck asks again about an invented figure, and never loses the slide to it", async () => {
  const sound = ["Up 17%.", "Steady.", "Strong.", "Wide."], invented = ["Up 17%.", "Steady.", "Strong.", "Reach of 92%."];
  const mended = await twoSlides([invented, sound]);
  assert.equal(mended.asked.length, 2);
  assert.match(mended.asked[1], /REFUSED[\s\S]*92%/);
  assert.deepEqual(mended.bullets, sound);

  const stubborn = await twoSlides([invented]);
  assert.equal(stubborn.asked.length, 2, "asked twice, not forever");
  assert.deepEqual(stubborn.bullets, ["Up 17%.", "Steady.", "Strong."]);
  assert.deepEqual(stubborn.r.skipped, []);

  assert.equal((await twoSlides([invented], "Say that we reach 92% of homes")).asked.length, 1, "the person's own figure is given");
});

test("a temperature has to be in the notes, in the notes' own scale", async () => {
  const { unsourcedInText } = await import("../src/ai/chartfacts.js");
  const notes = "Nights stay 2\u20135\u00b0F warmer, and cool roofs keep rooms 3 to 4 \u00b0C cooler. In 2 cities it reached 46 degrees Celsius.";
  const said = (text) => unsourcedInText({ type: "bullets", bullets: [text] }, notes);
  assert.deepEqual(said("Waste heat adds 1\u20132\u00b0C."), ["2\u00b0C"]);
  for (const ok of ["Nights are 2\u20135\u00b0F warmer.", "Rooms are 4\u00b0C cooler.", "It reached 46\u00b0C.", "Up to 5\u00b0 warmer."]) assert.deepEqual(said(ok), [], ok);
});

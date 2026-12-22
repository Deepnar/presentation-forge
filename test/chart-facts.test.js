import { test } from "node:test";
import assert from "node:assert/strict";
import { figureRefusal } from "../src/ai/chartfacts.js";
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

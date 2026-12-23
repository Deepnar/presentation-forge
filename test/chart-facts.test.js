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
  assert.deepEqual(found("Downtime fell 40-46%, a ratio of 23.8 percent, about 40%", "Downtime fell 40.3 to 46.3% at a 0.238 ratio."), []);
  assert.deepEqual(found("In 1994, 12 bridges in 3 cities; half, 50%, or all 100%"), [], "years, counts and halves are not measurements");
  assert.deepEqual(unsourcedInText({ type: "bullets", notes: "78%", cites: ["99%"], bullets: ["Fine"] }, notes), []);
  assert.deepEqual(unsourcedInText({ type: "references", items: ["Up 78%"] }, notes), []);
  assert.deepEqual(found("Up 78%", ""), [], "with no notes there is nothing to hold it to");
});

test("a figure has to be given for what the sentence is about", () => {
  const long = `The regression gave 0.15 for albedo in Annaba. ${"Filler words go here. ".repeat(20)} Hospital mortality was studied in Iran. ${"Filler words go here. ".repeat(20)} Street trees cooled Bangalore by 5\u00b0C.`;
  const found = (text, subject) => unsourcedInText({ type: "bullets", bullets: [text] }, long, subject);
  assert.deepEqual(found("Mortality jumps 15%"), ["15%"], "0.15 of something else does not vouch for it");
  assert.deepEqual(found("Albedo explains 15%"), []);
  assert.deepEqual(found("Trees cool streets by 5\u00b0C"), []);
  assert.deepEqual(found("Roofs cool Bangalore by 5\u00b0C", "Bangalore"), ["5\u00b0C"], "the deck's own subject vouches for nothing");
  assert.deepEqual(unsourcedInText({ type: "data-cards", cards: [{ value: "5\u00b0C", label: "Trees" }, { value: "5\u00b0C", label: "Mortality" }] }, long), ["5\u00b0C"], "a card's value is judged by its label");
});

test("a bar's figure has to stand near what the bar is called", () => {
  const far = "Filler words go here. ".repeat(20);
  const long = `Delhi reached 45 that day. ${far} Mumbai reached 38. ${far} Page 60, 58 and 55.`;
  const bars = (values) => ({ type: "chart", chart: { kind: "bar", categories: ["Delhi", "Mumbai"], series: [{ name: "Roof", values }] } });
  assert.equal(figureRefusal(bars([45, 38]), long), null);
  assert.match(figureRefusal(bars([60, 58]), long), /do not give 60 for "Delhi", 58 for "Mumbai"/);
});

test("a chart over years needs each value given for its year", () => {
  const bars = (values) => ({ type: "chart", chart: { kind: "bar", categories: ["2016", "2017", "2018", "2019"], series: [{ name: "Solar", values }] } });
  const far = "Filler words go here. ".repeat(20);
  const rows = `2016 26.8 6.8 2017 32.3 12.3 2018 34.1 20.6 2019 35.6 26.4 ${far} Page 10, 15 and 22 of 2020.`;
  assert.equal(figureRefusal(bars([6.8, 12.3, 20.6, 26.4]), rows), null, "a row a year");
  assert.match(figureRefusal(bars([6.8, 10, 15, 22]), rows), /10 for "2017"/, "a line drawn between two known years");
  assert.equal(figureRefusal(bars([6.8, 12.3, 20.6, 26.4]), `2016 2017 2018 2019 ${far} Solar | 6.8 | 12.3 | 20.6 | 26.4`), null, "a year a column");
  assert.equal(figureRefusal(bars([5, 9, 14, 21]), "It was 5 GW in 2016 and 9 GW in 2017, then 14 GW in 2018 and 21 GW in 2019."), null);
});

test("a figure deep in a table answers to the table's head", () => {
  const rows = Array.from({ length: 12 }, (_, i) => `${2014 + i} ${20 + i}.4 8.${i} 0.1 0.3 5.${i} 40.${i} 100.${i}`).join(" ");
  const found = (text) => unsourcedInText({ type: "bullets", bullets: [text] }, `Year Wind Hydro Biomass Total ${rows}`);
  assert.deepEqual(found("Wind stood at 31.4 GW"), []);
  assert.deepEqual(found("Mosquitoes fell 31.4%"), ["31.4%"]);
  assert.deepEqual(found("Wind stood at 99.9 GW"), ["99.9"]);
});

test("a footnote mark vouches for nothing, and plain amounts are held to the notes too", () => {
  const found = (text, research) => unsourcedInText({ type: "bullets", bullets: [text] }, research);
  assert.deepEqual(found("Solar reached 114 GW", "Solar has grown fast.\\[114\\]\\[115\\] Solar [114] leads."), ["114"]);
  assert.deepEqual(found("Solar reached 114 GW", "Solar capacity was 114,430 MW."), []);
  assert.deepEqual(found("Solar reached 114.43 GW", "Solar capacity was 114,430 MW."), []);
  assert.deepEqual(found("Solar serves 12,000 villages", "Solar serves many villages."), ["12,000"]);
  assert.deepEqual(found("Solar serves 12 villages", "Solar serves many villages."), [], "a small count is not a measurement");
});

test("a headline whose figure cannot go gives way to the line under it", () => {
  const out = withoutUnsourced({ type: "bullets", headline: "$18.6B was invested", standfirst: "Solar took over half of it." }, notes);
  assert.deepEqual([out.headline, out.standfirst], ["Solar took over half of it", undefined]);
  assert.equal(withoutUnsourced({ type: "bullets", headline: "Renewable investment hit $18.6B in 2023" }, notes).headline, "Renewable investment in 2023");
});

test("a quotation has to be the notes' own words", () => {
  const said = (quote) => figureRefusal({ type: "quote", quote }, "The review says: trees are the cheapest way to cool a street, by far.");
  assert.equal(said("\u201cTrees are the cheapest way to cool a street.\u201d"), null);
  assert.match(said("Trees will save every city in the country."), /quotation is not in/);
});

test("text and cards lose an invented figure without losing the slide", () => {
  const out = withoutUnsourced({ type: "cards", headline: "Sales rose by 78%", standfirst: "Sales grew. They grew 78% in a year.", cards: [{ title: "A", body: "Up 17%" }, { title: "B", body: "Up 78% overall" }, { title: "C", body: "Steady" }] }, notes);
  assert.equal(out.headline, "Sales rose by 78%", "two words are not a headline");
  assert.equal(out.standfirst, "Sales grew.");
  assert.deepEqual(out.cards.map((c) => c.title), ["A", "B", "C"]);
  assert.equal(out.cards[1].body, undefined);
  assert.equal(withoutUnsourced({ type: "bullets", headline: "Yearly sales kept growing by 78%" }, notes).headline, "Yearly sales kept growing");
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

test("a figure is vouched for only by one of its own kind", () => {
  const notes = "Wind generation is up 8.5% from November 2025. Battery storage tenders now use debt at 8.5\u20139.75%. Solar reached 38 GW and stores 12.5 GWh in batteries.";
  const said = (body) => unsourcedInText({ type: "takeaway", headline: "x", body }, notes, "renewable energy India");
  assert.deepEqual(said("Battery storage reached 8.5 GW by mid-2026."), ["8.5"]);
  assert.deepEqual(said("Batteries store 12.5 GW of solar."), ["12.5"], "power is not energy");
  assert.deepEqual(said("Batteries store 12.5 GWh of solar."), []);
  assert.deepEqual(said("Batteries store 12,500 MWh of solar."), []);
  assert.deepEqual(said("Wind generation rose 8.5%."), []);
});

test("a rounded figure from a table, or the sentence before, does not vouch for another", () => {
  const rows = "Gujarat 15,197.19 27.56% Tamil Nadu 12,102.76 21.95% Karnataka 8,500.54 15.42% Maharashtra 5,873.01 10.65% Rajasthan 5,229.15 9.49%";
  const notes = `Installed wind capacity by state, total capacity (MW), share. ${rows}`;
  const slide = { type: "takeaway", headline: "x", body: "Wind capacity keeps growing across every state. Battery storage reached 8.5 GW by mid-2026." };
  assert.deepEqual(unsourcedInText(slide, notes, "renewable energy India"), ["8.5"]);
  assert.deepEqual(unsourcedInText({ ...slide, body: "Karnataka holds 8.5 GW of wind capacity." }, notes, "renewable energy India"), []);
});

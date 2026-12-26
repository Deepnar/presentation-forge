import { test } from "node:test";
import assert from "node:assert/strict";
import { unitSaid, withUnits } from "../src/ai/units.js";

const talk = { parts: [{ points: [
  { id: "p1", says: "Snow reflects 90% of sunlight.", facts: [{ text: "White roofs stay about 30°C cooler." }, { text: "A tank costs ₹500 and holds 500 litres." }] },
  { id: "p2", says: "Canals cool up to 50 metres away.", facts: [{ text: "They cool 20–50 metres from the banks, by 4.7°C." }] },
] }] };
const deck = (type, slide) => ({ slides: [{ type, headline: "A claim", ...slide }] });
const values = (d, point = "p1") => withUnits(d, { talk, plan: { slides: [{ type: d.slides[0].type, point }] } }).slides[0].stats.map((s) => s.value);

test("a number shown alone takes the unit its facts give it", () => {
  assert.deepEqual(values(deck("stats", { stats: [{ value: "90", label: "Snow" }, { value: "30", label: "Roofs" }] })), ["90%", "30°C"]);
  assert.deepEqual(values(deck("stats", { stats: [{ value: "20-50", label: "Reach" }, { value: "2+", label: "Cooling", sub: "exceeding 2°C in a heatwave" }] }), "p2"), ["20-50 m", "2°C+"]);
  assert.equal(withUnits(deck("big-number", { value: "90", label: "of sunlight reflected" }), { talk }).slides[0].value, "90%");
});

test("a number keeps standing alone when its unit is unknown, disputed, already there or another number's", () => {
  assert.equal(unitSaid("4", ["cooler by 4.7°C", "14% more", "4 [5]"]), null);
  assert.equal(unitSaid("5", ["5% here", "5 km there"]), null);
  assert.deepEqual(values(deck("stats", { stats: [{ value: "90%", label: "Snow" }, { value: "7", label: "Cities" }, { value: "30", label: "Cooler roofs (°C)" }] })), ["90%", "7", "30"]);
});

test("a unit left at the head of the words under a number goes up to it, and a long number gets its commas", () => {
  const stats = [{ value: "100", label: "million dollars saved yearly" }, { value: "3", label: "°C cooler roofs" }, { value: "865000", label: "sq ft of white roof" }, { value: "2024", label: "the year it began" }];
  const out = withUnits(deck("stats", { stats })).slides[0].stats;
  assert.deepEqual(out.map((s) => s.value), ["$100M", "3°C", "865,000", "2024"]);
  assert.deepEqual(out.map((s) => s.label), ["Saved yearly", "Cooler roofs", "sq ft of white roof", "the year it began"]);
});

import { test } from "node:test";
import assert from "node:assert/strict";
import { cutToWords, parseFloorProblems, shortenTo, trimDeckToFit, trimSlide } from "../src/ai/trim.js";

test("parseFloorProblems extracts slide indexes and roles from render problems", () => {
  const problems = [
    "slide 6 (feature-grid): body would need 8.1pt — floor 14pt (cut text, don't shrink)",
    "slide 2 (agenda): subhead would need 9.3pt — floor 14pt (cut text, don't shrink)",
    "slide 6 (feature-grid): caption would need 7.2pt — floor 12pt (cut text, don't shrink)",
    "slide 14 (compare): no renderer for type \"nope\"",
  ];
  const map = parseFloorProblems(problems);
  assert.deepEqual([...map.keys()], [5, 1]);
  assert.deepEqual([...map.get(5)].sort(), ["body", "caption"]);
  assert.deepEqual([...map.get(1)], ["subhead"]);
});

test("parseFloorProblems ignores non-floor problems and empty input", () => {
  assert.equal(parseFloorProblems([]).size, 0);
  assert.equal(parseFloorProblems(["slide 3 (cards): no renderer for type"]).size, 0);
});

const target = (length, target, { kind = "floor-hit", themes = ["own"] } = {}) => ({ length, target, kinds: new Set([kind]), themes: new Set(themes) });

test("shortenTo keeps whole sentences, with no ellipsis", () => {
  const s = "First impressions form within four seconds. Posture, gaze and tone arrive together. The listener reads all three.";
  assert.equal(shortenTo(s, 90), "First impressions form within four seconds. Posture, gaze and tone arrive together.");
  assert.equal(shortenTo(s, 50), "First impressions form within four seconds.");
  // Not even the first sentence fits: it is still the shortest honest cut.
  assert.equal(shortenTo(s, 20), "First impressions form within four seconds.");
});

test("shortenTo never cuts inside a sentence", () => {
  assert.equal(shortenTo("MPI ranks own NUMA domains and OpenMP threads share the same rank memory", 30), null);
  assert.equal(shortenTo("Solid vs. Liquid cells compared on 3.5 V and cost across the whole pack", 30), null);
  assert.equal(shortenTo("short", 30), null);
});

test("cutToWords ends on a whole word, inside the limit", () => {
  const out = cutToWords("Removing the flammable liquid eliminates the primary fuel, and so on", 58);
  assert.equal(out, "Removing the flammable liquid eliminates the primary fuel\u2026");
  assert.ok(out.length <= 58);
  assert.equal(cutToWords("fits", 58), null);
});

const SIX = [1, 2, 3, 4, 5, 6].map((n) => `Point ${n} is a single sentence with no stop to cut it at`);

test("trimSlide shortens the named field and leaves the rest of the slide", async () => {
  const body = "Cells store more energy per kilogram. The lithium anode replaces graphite and saves weight.";
  const slide = { type: "cards", headline: "Two gains", cards: [{ title: "A", body }, { title: "B", body }, { title: "C", body: "Short." }] };
  const t = await trimSlide(slide, new Map([["cards[1].body", target(body.length, 60)]]), { themeName: "own" });
  assert.equal(t.slide.cards[0].body, body);
  assert.equal(t.slide.cards[1].body, "Cells store more energy per kilogram.");
  assert.equal(t.slide.cards.length, 3);
  assert.deepEqual(t.cuts, [{ path: "cards[1].body", action: "shortened", before: body, after: "Cells store more energy per kilogram." }]);
});

test("trimSlide drops the last item only when the deck's own theme overflows", async () => {
  const slide = { type: "bullets", headline: "Points", bullets: SIX };
  const over = (themes) => new Map([["bullets[0]", target(SIX[0].length, 40, { themes })]]);
  assert.equal(await trimSlide(slide, over(["another"]), { themeName: "own" }), null);
  const t = await trimSlide(slide, over(["own"]), { themeName: "own" });
  assert.deepEqual(t.slide.bullets, SIX.slice(0, 5));
  assert.deepEqual(t.cuts, [{ path: "bullets[5]", action: "dropped", before: SIX[5] }]);
  // Three bullets is the type's minimum.
  assert.equal(await trimSlide({ ...slide, bullets: SIX.slice(0, 3) }, over(["own"]), { themeName: "own" }), null);
});

test("trimSlide never drops for a headline, a long word or a node others link to", async () => {
  const slide = { type: "bullets", headline: "A headline with no stop in it that runs on", bullets: SIX };
  assert.equal(await trimSlide(slide, new Map([["headline", target(42, 30)]]), { themeName: "own" }), null);
  assert.equal(await trimSlide(slide, new Map([["bullets[0]", target(50, 30, { kind: "word-floor-hit" })]]), { themeName: "own" }), null);
  const nodes = [1, 2, 3, 4, 5].map((n) => ({ id: `n${n}`, label: `Node number ${n} with a label` }));
  assert.equal(await trimSlide({ type: "diagram", headline: "Links", nodes }, new Map([["nodes[0].label", target(27, 15)]]), { themeName: "own" }), null);
});

test("a citation is left whole, but text past the editor's cap is always cut", async () => {
  const cite = "Author, A. A long title of a paper. Journal of Things, 2024.";
  const slide = { type: "references", headline: "References", items: [cite] };
  assert.equal(await trimSlide(slide, new Map([["items[0]", target(cite.length, 40)]]), { themeName: "own" }), null);
  const long = "word ".repeat(70).trim();
  const t = await trimSlide({ ...slide, items: [long] }, new Map([["items[0]", target(long.length, 300, { kind: "intent-cap", themes: [] })]]), { themeName: "own" });
  assert.ok(t.slide.items[0].length <= 300 && t.slide.items[0].endsWith("word\u2026"));
});

test("trimDeckToFit brings an overfull deck to fit in the real compiler", async () => {
  const two = (n) => `Solid electrolytes resist damage and never evaporate, which keeps cell ${n} safe. They also block the dendrites that pierce liquid separators, and they hold their shape through years of charging and heat, unlike the liquids they replace in every pack sold today.`;
  const deck = { title: "Fit", theme: "high-contrast-mono", slides: [
    { type: "bullets", headline: "Why solid cells last through years of charging, heat and puncture where the liquid ones they replace do not", standfirst: "The evidence behind each claim comes from pilot lines. ".repeat(7).trim(), bullets: [1, 2, 3, 4, 5, 6].map(two) },
    { type: "bullets", headline: "Already fine", bullets: ["One point.", "Two points.", "Three points.", "Four points."] },
  ] };
  const r = await trimDeckToFit({ deck, themeName: deck.theme });
  assert.equal(r.converged, true, JSON.stringify(r.problems));
  assert.ok(r.trimmed.length > 0 && r.trimmed.every((t) => t.index === 0 && t.before));
  assert.equal(r.deck.slides[0].bullets.length, 6, "shortening was enough; nothing was dropped");
  assert.ok(r.deck.slides[0].bullets.every((b) => /[.]$/.test(b)), "every bullet is still whole sentences");
  assert.deepEqual(r.deck.slides[1], deck.slides[1]);
  assert.deepEqual((await trimDeckToFit({ deck, themeName: deck.theme, onlySlides: [1] })).deck, deck);
});

test("trimDeckToFit names what it could not cut, and survives a failed audit", async () => {
  const deck = { title: "Fit", slides: [{ type: "bullets", headline: "Points", bullets: SIX.slice(0, 4) }] };
  const finding = { theme: "own", kind: "floor-hit", message: "body would need 10pt — floor 14pt", fields: [{ path: "slides[0].bullets[0]", length: SIX[0].length }] };
  const r = await trimDeckToFit({ deck, themeName: "own", audit: async () => ({ slides: [{ index: 0, findings: [finding], folded: [] }] }) });
  assert.equal(r.converged, false);
  assert.match(r.problems[0], /^slide 1 \(bullets\): bullets\[0\] is \d+ characters, about \d+ fit \(own\)$/);
  const failed = await trimDeckToFit({ deck, audit: async () => { throw new Error("no compiler"); } });
  assert.deepEqual(failed.deck, deck);
  assert.match(failed.problems[0], /audit failed \(no compiler\)/);
});

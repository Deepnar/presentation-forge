import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import YAML from "yaml";
import { auditDeckFit, blockFields, deckIndexOf, fitTargets, foldedLines, levelFor, setValueAt, textFields, valueAt } from "../src/v2-fit.js";
import { FOLDED_NOTES_HEADING } from "../packages/compiler/mechanisms.ts";

const THEMES = ["high-contrast-mono", "mono-terminal-light"];
const specimen = async () => YAML.parse(await readFile(new URL("../decks/_public/specimen/deck.yaml", import.meta.url), "utf8"));
const long = (n) => {
  const words = "Solid electrolytes resist damage, never evaporate and block the dendrites that pierce liquid separators".split(" ");
  let s = "";
  for (let i = 0; s.length < n; i++) s += (s ? " " : "") + words[i % words.length];
  return s.slice(0, n).replace(/\s+\S*$/, "");
};

test("scene slide ids map back to the deck's slide index", () => {
  assert.equal(deckIndexOf("legacy-s1"), 0);
  assert.equal(deckIndexOf("legacy-s12"), 11);
  assert.equal(deckIndexOf("s3"), null);
});

test("folded lines are read after the slide's own notes", () => {
  const moved = `${FOLDED_NOTES_HEADING}\n- Step one: its body\n- Step two: its body`;
  assert.deepEqual(foldedLines(moved, undefined), ["Step one: its body", "Step two: its body"]);
  assert.deepEqual(foldedLines(`Say this.\n\n${moved}`, "Say this."), ["Step one: its body", "Step two: its body"]);
  assert.deepEqual(foldedLines("Say this.", "Say this."), []);
  assert.deepEqual(foldedLines(undefined, undefined), []);
});

test("an ordinary deck fits in every covering theme", async () => {
  const report = await auditDeckFit(await specimen());
  assert.equal(report.compiled, true);
  assert.equal(report.themes.length, 8);
  assert.equal(report.clean, true, JSON.stringify(report.slides.filter((s) => s.findings.length || s.folded.length)));
});

test("overlong bullets are reported on their own slide, per theme, with the block", async () => {
  const deck = await specimen();
  deck.slides[1].bullets = [1, 2, 3, 4, 5, 6].map(() => long(299));
  deck.slides[1].headline = long(118);
  deck.slides[1].standfirst = long(200);
  const report = await auditDeckFit(deck, { themes: THEMES });
  assert.equal(report.clean, false);
  const [bullets] = report.slides.filter((s) => s.findings.length);
  assert.equal(bullets.index, 1);
  assert.equal(bullets.type, "bullets");
  assert.deepEqual([...new Set(bullets.findings.map((f) => f.theme))].sort(), [...THEMES].sort());
  for (const f of bullets.findings) {
    assert.equal(f.kind, "floor-hit");
    assert.equal(f.role, "body");
    assert.match(f.blockId, /^legacy-s2-b\d+$/);
    assert.match(f.message, /floor/);
  }
  assert.ok(report.slides.filter((s) => s.index !== 1).every((s) => !s.findings.length));
  // Six identical bullets are six fields, each named once.
  for (const f of bullets.findings) {
    assert.deepEqual(f.fields.map((x) => x.path), [0, 1, 2, 3, 4, 5].map((i) => `slides[1].bullets[${i}]`));
    assert.ok(f.fields.every((x) => x.length > 280));
  }
});

test("an agenda whose bodies cannot be seated reports them as moved to the notes", async () => {
  const deck = await specimen();
  deck.slides.splice(1, 0, {
    type: "agenda",
    headline: "Where the talk goes",
    section: 0,
    standfirst: "A roadmap through the theory, the advantages and the production strategy.",
    items: ["Fundamentals", "Benefits", "Production", "Costs", "Safety", "Charging", "Range", "Outlook"].map((title) => ({ title, desc: long(290) })),
  });
  const report = await auditDeckFit(deck, { themes: ["high-contrast-mono"] });
  const agenda = report.slides[1];
  assert.equal(agenda.type, "agenda");
  assert.equal(agenda.folded.length, 8);
  assert.match(agenda.folded[0].text, /^Fundamentals: Solid electrolytes/);
  assert.equal(agenda.folded[0].theme, "high-contrast-mono");
  // Only the description left the slide; the title is still drawn.
  assert.deepEqual(agenda.folded.map((f) => f.fields.map((x) => x.path)), [0, 1, 2, 3, 4, 5, 6, 7].map((i) => [`slides[1].items[${i}].desc`]));
  assert.equal(report.clean, false);
});

test("text longer than the editor accepts is a finding, not a crash", async () => {
  const deck = await specimen();
  deck.slides[2].headline = long(160);
  // Also over 120, but not the field the editor refused.
  deck.slides[2].standfirst = long(140);
  const report = await auditDeckFit(deck, { themes: THEMES });
  assert.equal(report.compiled, false);
  assert.equal(report.clean, false);
  assert.deepEqual(report.skipped.map((x) => x.index), [2]);
  const [finding] = report.slides[2].findings;
  assert.equal(finding.kind, "intent-cap");
  assert.equal(finding.theme, null);
  assert.match(finding.message, /title must NOT have more than 120 characters/);
  assert.deepEqual(finding.fields.map((f) => f.path), ["slides[2].headline"]);
});

test("a slide's text fields carry their deck paths, with the deck-level text it draws", () => {
  const deck = {
    title: "Deck", subtitle: "Sub", sections: ["Part one"],
    slides: [{ type: "diagram", headline: "Links", section: 0, nodes: [{ id: "n1", label: "Node", body: "Its body", icon: "⚡" }], links: [{ from: "n1", to: "n1" }] }],
  };
  assert.deepEqual(textFields(deck, 0).map((f) => f.path), [
    "slides[0].headline", "slides[0].nodes[0].label", "slides[0].nodes[0].body", "title", "subtitle", "sections[0]",
  ]);
});

test("a block keeps its own fields: equal text goes in order, a mention is not a claim", () => {
  const fields = [
    { path: "slides[0].layers[0].body", value: "Device control through vendor standards" },
    { path: "slides[0].layers[0].items[0]", value: "CUDA" },
    { path: "slides[0].layers[1].body", value: "CUDA graphs cut launch costs" },
    { path: "slides[0].layers[1].items[0]", value: "CUDA graphs" },
    { path: "slides[0].cards[0].body", value: "Same words" },
    { path: "slides[0].cards[1].body", value: "Same words" },
  ];
  const map = blockFields({ blocks: [
    { id: "b1", kind: "text", text: "Device control through vendor standards", items: ["CUDA"] },
    { id: "b2", kind: "text", text: "CUDA graphs cut launch costs", items: ["CUDA graphs"] },
    { id: "b3", kind: "text", text: "Same words", label: "One" },
    { id: "b4", kind: "text", text: "Same words", label: "Two" },
  ] }, fields);
  assert.deepEqual(map.get("b1"), ["slides[0].layers[0].body", "slides[0].layers[0].items[0]"]);
  assert.deepEqual(map.get("b2"), ["slides[0].layers[1].body", "slides[0].layers[1].items[0]"]);
  assert.deepEqual(map.get("b3"), ["slides[0].cards[0].body"]);
  assert.deepEqual(map.get("b4"), ["slides[0].cards[1].body"]);
});

test("identical card bodies are traced to their own cards, title and body", async () => {
  const deck = await specimen();
  const body = long(420);
  deck.slides.splice(1, 0, {
    type: "feature-grid", headline: "Three advances", section: 0, standfirst: "Each one with what it changes.",
    items: ["Energy density over 400 Wh/kg", "Cell safety passes key tests", "Cost falls by a third at scale", "Charging in ten minutes", "Range past 1,000 km", "Life past 2,000 cycles"].map((title) => ({ title, body })),
  });
  const report = await auditDeckFit(deck, { themes: ["high-contrast-mono"] });
  const cards = report.slides[1].findings;
  assert.equal(cards.length, 6, JSON.stringify(cards));
  assert.deepEqual(cards.map((f) => f.fields.map((x) => x.path)), [0, 1, 2, 3, 4, 5].map((i) => [`slides[1].items[${i}].title`, `slides[1].items[${i}].body`]));
});

test("a table finding names the one cell that overflows", async () => {
  const deck = await specimen();
  deck.slides.splice(1, 0, {
    type: "table", headline: "Greetings by region",
    standfirst: "A gesture that reads as confidence in one culture can signal disrespect in another.",
    columns: ["Region", "Greeting", "Body language", "Cue"],
    rows: Array.from({ length: 6 }, (_, i) => [`Region ${i + 1}`, "Short", "Short", `Mirror the depth of the bow in region ${i + 1} and never force eye contact`]),
  });
  const report = await auditDeckFit(deck, { themes: ["high-contrast-mono"] });
  const overflow = report.slides[1].findings.filter((f) => f.kind === "table-cell-overflow");
  assert.ok(overflow.length, JSON.stringify(report.slides[1]));
  // "r2c4" is the first body row under the header: rows[0][3].
  for (const f of overflow) {
    const [, r, c] = /cell r(\d+)c(\d+)/.exec(f.message).map(Number);
    assert.deepEqual(f.fields.map((x) => x.path), [`slides[1].rows[${r - 2}][${c - 1}]`]);
  }
});

test("the longest fields pay for an element that overflows", () => {
  assert.equal(levelFor([29, 240], 0.9), 213);
  assert.equal(levelFor([100, 100, 100], 0.6), 60);
  assert.equal(levelFor([10, 20, 300], 1), 300);
  const lengths = [53, 160, 36, 49];
  const level = levelFor(lengths, 0.8);
  const total = (xs) => xs.reduce((a, b) => a + b, 0);
  assert.ok(total(lengths.map((l) => Math.min(l, level))) <= total(lengths) * 0.8);
});

test("targets keep the tightest theme and leave out text that is not the slide's", () => {
  const finding = (theme, message, fields, kind = "floor-hit") => ({ theme, kind, role: "body", elementId: "e", blockId: "b", message, fields });
  const body = { path: "slides[0].items[0].body", length: 200 };
  const targets = fitTargets({ slides: [{ index: 0, type: "x", folded: [{ theme: "a", text: "t", fields: [{ path: "slides[0].items[1].body", length: 90 }] }], findings: [
    finding("a", "body would need 13pt — floor 14pt", [body]),
    finding("b", "body would need 10pt — floor 14pt", [body]),
    finding("a", "caption would need 9pt — floor 10pt", [{ path: "sections[0]", length: 80 }]),
    finding("a", "fell back to a table", [{ path: "slides[0].unit", length: 60 }], "chart-fallback-table"),
    finding(null, "/slides/0/title must NOT have more than 120 characters", [{ path: "slides[0].headline", length: 150 }], "intent-cap"),
  ] }] });
  const slide = targets.get(0);
  assert.deepEqual([...slide.keys()], ["items[0].body", "headline"]);
  assert.equal(slide.get("items[0].body").target, Math.floor(200 * (10 / 14) ** 2 * 0.95));
  assert.deepEqual([...slide.get("items[0].body").themes], ["a", "b"]);
  assert.equal(slide.get("headline").target, 120);
});

test("a slide-relative path reads and writes one value", () => {
  const slide = { rows: [["a", "b"]], items: [{ body: "c" }], left: { title: "d" } };
  assert.equal(valueAt(slide, "rows[0][1]"), "b");
  assert.equal(valueAt(slide, "left.title"), "d");
  assert.equal(valueAt(slide, "items[4].body"), undefined);
  assert.equal(setValueAt(slide, "items[0].body", "e"), true);
  assert.equal(slide.items[0].body, "e");
  assert.equal(setValueAt(slide, "items[4].body", "e"), false);
});

test("a slide the editor refuses does not hide the others", async () => {
  const deck = await specimen();
  deck.slides[1].bullets = [1, 2, 3, 4, 5, 6].map(() => long(299));
  deck.slides[1].headline = long(118);
  deck.slides[1].standfirst = long(200);
  deck.slides[2].headline = long(160);
  deck.slides[3] = { type: "compare", headline: "Two options" };
  const report = await auditDeckFit(deck, { themes: ["high-contrast-mono"] });
  assert.equal(report.compiled, false);
  assert.deepEqual(report.skipped.map((x) => x.index).sort(), [2, 3]);
  assert.equal(report.slides[1].findings[0].kind, "floor-hit");
  assert.equal(report.slides[1].findings[0].fields.length, 6);
  assert.deepEqual(report.slides[2].findings.map((f) => f.kind), ["intent-cap"]);
});

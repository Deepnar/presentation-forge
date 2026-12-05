import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import YAML from "yaml";
import { auditDeckFit, deckIndexOf, foldedLines } from "../src/v2-fit.js";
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
  deck.slides[1].bullets = [1, 2, 3, 4, 5, 6].map(() => long(290));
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
});

test("an agenda whose bodies cannot be seated reports them as moved to the notes", async () => {
  const deck = await specimen();
  deck.slides.splice(1, 0, {
    type: "agenda",
    headline: "Where the talk goes",
    section: 0,
    standfirst: "A roadmap through the theory, the advantages and the production strategy.",
    items: ["Fundamentals", "Benefits", "Production"].map((title) => ({ title, desc: long(290) })),
  });
  const report = await auditDeckFit(deck, { themes: ["high-contrast-mono"] });
  const agenda = report.slides[1];
  assert.equal(agenda.type, "agenda");
  assert.equal(agenda.folded.length, 3);
  assert.match(agenda.folded[0].text, /^Fundamentals: Solid electrolytes/);
  assert.equal(agenda.folded[0].theme, "high-contrast-mono");
  assert.equal(report.clean, false);
});

test("text longer than the editor accepts is a finding, not a crash", async () => {
  const deck = await specimen();
  deck.slides[2].headline = long(160);
  const report = await auditDeckFit(deck, { themes: THEMES });
  assert.equal(report.compiled, false);
  assert.equal(report.clean, false);
  const [finding] = report.slides[2].findings;
  assert.equal(finding.kind, "intent-cap");
  assert.equal(finding.theme, null);
  assert.match(finding.message, /title must NOT have more than 120 characters/);
});

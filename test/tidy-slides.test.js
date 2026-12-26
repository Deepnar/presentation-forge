// The small things that made a finished slide look unfinished.
import { test } from "node:test";
import assert from "node:assert/strict";
import { withoutFiller } from "../src/ai/chartfacts.js";
import { unfinishedLines } from "../src/ai/coherence.js";
import { referenceLine } from "../src/ai/provenance.js";
import { articleFrom } from "../src/search.js";
import { tooHard } from "../packages/brief/levels.js";

test("words every slide could carry are left off, and real ones stay", () => {
  for (const cta of ["Keep the conversation going", "Keep asking questions about nature!", "Questions?", "Stay tuned for the road ahead", "Open the floor for questions and discussion", "Let's continue the discussion"]) assert.equal(withoutFiller({ type: "closing", cta }).cta, undefined, cta);
  for (const cta of ["Adopt a local Heat Action Plan", "Proceed with phased migration under strong governance", "Keep records on site until 2027", "Plant trees. Cool streets."]) assert.equal(withoutFiller({ type: "closing", cta }).cta, cta);
  assert.equal(withoutFiller({ type: "emphasis", label: "Key point", body: "x" }).label, undefined);
  assert.equal(withoutFiller({ type: "emphasis", label: "Deposit types", body: "x" }).label, "Deposit types");
});

test("a card keeps the small line over its text only when it tells it from the others", () => {
  const kickers = (...ks) => withoutFiller({ type: "cards", cards: ks.map((kicker) => ({ title: "T", kicker })) }).cards.map((c) => c.kicker);
  assert.deepEqual(kickers("Raft safety invariant", "Raft safety invariant"), [undefined, undefined]);
  assert.deepEqual(kickers("from conduit structures", "Intense fragmentation"), [undefined, "Intense fragmentation"]);
  assert.deepEqual(kickers("seL4", "2024"), ["seL4", "2024"]);
});

test("a sentence cut at \"such\" or left at its condition is not whole", () => {
  const open = (body) => unfinishedLines({ type: "cards", cards: [{ title: "T", body }] }).length;
  assert.equal(open("Pyroclasts reveal features consistent with phreatomagmatism, such"), 1);
  assert.equal(open("If a majority of matchIndex[i] >= N and log[N].term == currentTerm"), 1);
  assert.equal(open("If a majority holds it, the entry is committed."), 0);
});

test("one line a child cannot follow is enough to ask again", () => {
  const easy = "Hot rock melts deep down. It is light, so it goes up.";
  assert.equal(tooHard([easy], "curious"), null);
  assert.match(tooHard([easy, easy, "Seismic data shows shear waves slow down in the upper mantle, indicating rock can flow like a viscous fluid while remaining solid."], "curious"), /too hard/);
});

test("a long address is told by its site, and a title that asks keeps its own mark", () => {
  assert.equal(referenceLine({ title: "Why do volcanoes erupt?", url: "https://a.org/x" }, 1), "[1] Why do volcanoes erupt? https://a.org/x");
  assert.equal(referenceLine({ title: "Molten magma", url: `https://www.geolsoc.org.uk/${"long/".repeat(20)}x.pdf` }, 2), "[2] Molten magma. geolsoc.org.uk");
});

test("a page the article reader makes nothing of is read by its sentences", () => {
  const html = `<html><head><title>Bores</title></head><body><nav><p>Home, about, contact and everything else that is here.</p></nav><main><div><span><p>A tidal bore runs up the river against its flow, twice a day.</p></span></div><ul><li>It needs a wide mouth, a shallow bed and a large tide to form.</li></ul></main></body></html>`;
  const page = articleFrom(html, "https://a.org");
  assert.match(page.text, /runs up the river/);
  assert.doesNotMatch(page.text, /Home, about/);
});

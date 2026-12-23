import test from "node:test";
import assert from "node:assert/strict";
import { creditedSources, documentReferences, originalsOf, pointedAt } from "../src/ai/document-refs.js";
import { withoutCopiedMarks } from "../src/ai/grounding.js";
import { citeTalk } from "../src/ai/provenance.js";
import { citeReport } from "../src/ai/report.js";
import { withSources } from "../src/ai/talk.js";

const REPORT = `1. Introduction
Contents: References

2. Literature survey
Drip irrigation cuts the water a greenhouse uses by a third compared with hose watering [2]. Cloud controllers stop watering plants whenever the internet connection is lost [1, 3].
Our own trial greenhouse saved 31 percent of its daily water over 45 days.

References
[1] A. Kumar and R. Shah, "Cloud control of small greenhouses," Journal of Farm Systems, vol. 4, 2021.
[2] M. Lopez, "Drip irrigation and water use," Irrigation Review, 2019. Available: https://example.org/drip
[3] S. Rao, "Offline irrigation," 2020.
doi:10.1000/xyz123

Appendix A
[9] is not a source.`;

test("a report's own reference list is read whole", () => {
  const { body, entries } = documentReferences(REPORT);
  assert.deepEqual(entries.map((e) => e.number), [1, 2, 3]);
  assert.equal(entries[1].url, "https://example.org/drip");
  assert.equal(entries[2].url, "https://doi.org/10.1000/xyz123");
  assert.equal(entries[0].author, "kumar");
  assert.doesNotMatch(body, /Irrigation Review/);
});

test("a list Word numbered itself, cited by author and year", () => {
  const text = `Trees cool a street by several degrees at noon (Lopez, 2019). Kumar et al. (2021) measured white roofs in Pune.\n\nReferences\nKumar, A., Shah, R. (2021). White roofs in Pune. City Climate.\nLopez, M. (2019). Street trees and heat. Urban Forestry.`;
  const { entries } = documentReferences(text);
  assert.equal(entries.length, 2);
  assert.deepEqual(pointedAt("Kumar et al. (2021) measured white roofs", entries).map((e) => e.author), ["kumar"]);
  assert.deepEqual(originalsOf(text)("Trees cool a street by several degrees").map((e) => e.author), ["lopez"]);
});

test("a range of references is every one in it", () => {
  const { entries } = documentReferences(REPORT);
  assert.deepEqual(pointedAt("As shown before [1-3].", entries).map((e) => e.number), [1, 2, 3]);
  assert.deepEqual(pointedAt("As shown before [8].", entries), []);
});

test("copied numbers go, code stays", () => {
  assert.equal(withoutCopiedMarks("Water use fell by a third [2, 4–6]."), "Water use fell by a third.");
  assert.equal(withoutCopiedMarks("Read rows[0] first"), "Read rows[0] first");
});

const PAGES = [{ url: null, title: "report.docx", kind: "user-provided", text: REPORT }];
const DECK = {
  title: "Greenhouse", theme: "bauhaus", sections: ["Work"],
  slides: [
    { type: "bullets", section: 0, headline: "Others tried", bullets: ["Drip irrigation cuts the water a greenhouse uses by a third [2]", "Cloud controllers stop watering plants whenever the connection is lost", "Both leave the grower guessing"] },
    { type: "bullets", section: 0, headline: "Our trial", bullets: ["Our own trial greenhouse saved 31 percent of its daily water", "It ran for 45 days", "One sensor failed"] },
    { type: "closing", headline: "Thanks" },
  ],
};

test("a slide credits the source the report cites, and says where it was found", async () => {
  const out = await citeTalk(DECK, { talk: { parts: [] }, pages: PAGES });
  const [first, own] = out.slides;
  assert.match(first.bullets[0], /third \[1\]$/);
  assert.match(first.bullets[1], /lost \[2, 3\]$/);
  assert.doesNotMatch(own.bullets.join(" "), /\[\d/, "the report's own result is the presenters' to say");
  const refs = out.slides.find((s) => s.type === "references");
  assert.match(refs.items[0], /^\[1\] M\. Lopez.*https:\/\/example\.org\/drip \(ref\. 2 in report\.docx\)$/);
  assert.match(refs.items[1], /Kumar.*\(ref\. 1 in report\.docx\)$/);
  assert.deepEqual(first.cites.map((c) => c.url), ["https://example.org/drip", "https://doi.org/10.1000/xyz123"]);
});

test("a report that cites nothing puts no references on the slides", async () => {
  const out = await citeTalk(DECK, { talk: { parts: [] }, pages: [{ ...PAGES[0], text: documentReferences(REPORT).body }] });
  assert.equal(out.slides.some((s) => s.type === "references"), false);
});

test("a source searched for and cited by the report is one source", () => {
  const pages = [...PAGES, { url: "https://example.org/drip", title: "Drip", kind: "web", text: "Drip" }];
  assert.deepEqual(creditedSources(pages).of("Drip irrigation cuts the water a greenhouse uses by a third", 0), [1]);
});

test("the written report carries the same originals", () => {
  const report = { order: ["Introduction", "References"], content: {
    Introduction: { paragraphs: ["Drip irrigation cuts the water a greenhouse uses by a third compared with hose watering [7]. Our own trial greenhouse saved 31 percent of its daily water over 45 days.",
      "The choice depends on the crop.", "Every greenhouse differs.", "Planning matters."] },
    References: { entries: ["1. Something else. x"] } } };
  const out = citeReport(report, PAGES, { depth: "brief" });
  assert.match(out.content.Introduction.paragraphs[0], /watering \[1\]\. Our own.*45 days\.$/);
  assert.equal(out.content.References.entries.length, 1);
  assert.match(out.content.References.entries[0], /^1\. M\. Lopez/);
});

import { test } from "node:test";
import assert from "node:assert/strict";
import { deckToMarkdown } from "../src/export.js";

test("deckToMarkdown extracts content, never geometry", () => {
  const deck = {
    title: "Green Hydrogen",
    subtitle: "A review",
    sections: ["Intro", "Data"],
    slides: [
      { type: "title" },
      { type: "bullets", headline: "Key facts", bullets: ["180 GW by 2030", "electrolysis"] },
      { type: "big-number", value: "180 GW", label: "committed", body: "across roadmaps" },
      { type: "quote", quote: "Clarity is a feature.", attribution: "principle" },
    ],
  };
  const md = deckToMarkdown(deck);
  assert.ok(md.startsWith("# Green Hydrogen"));
  assert.ok(md.includes("## 2. bullets — Key facts"));
  assert.ok(md.includes("- 180 GW by 2030"));
  assert.ok(md.includes("- committed"));
  // No coordinate/colour/geometry vocabulary leaks into a text artefact.
  assert.ok(!md.includes("C05D4E"));
  assert.ok(!md.includes("0.7"));
});

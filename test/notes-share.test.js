import { test } from "node:test";
import assert from "node:assert/strict";
import { shareOfNotes } from "../src/ai/retrieve.js";

const para = (words) => `${words} `.repeat(30).trim();

test("one long source gives way so that every source is in the notes", () => {
  const long = Array.from({ length: 60 }, (_, i) => `## Part ${i}\n\n${para(i === 41 ? "solid state battery electrolyte" : "unrelated appendix material")}`).join("\n\n");
  const pages = [{ text: long }, { text: para("A battery page.") }, { text: para("Another battery page.") }];
  const shared = shareOfNotes(pages, "solid state battery", 6000);
  assert.equal(shared[1], pages[1].text, "a short page is whole");
  assert.equal(shared[2], pages[2].text);
  assert.ok(shared[0].length < 6500 && shared[0].includes("electrolyte"), "the long one keeps what is about the topic");
});

test("notes that fit are left alone", () => {
  const pages = [{ text: "a" }, { text: "b" }];
  assert.deepEqual(shareOfNotes(pages, "x", 100), ["a", "b"]);
});

// What a search engine may hand a deck made for children.
import { test } from "node:test";
import assert from "node:assert/strict";
import { isAdult, isDecoy, search } from "../src/search.js";

const RESULTS = [
  { title: "Paxos Made Simple", url: "https://a.org/paxos", content: "Lamport's paper on consensus" },
  { title: "Shopping mall - 371 videos", url: "https://newpornsearch.test/videos/mall", content: "Paxos made simple lamport" },
  { title: "Why won't the browser cache clear", url: "https://b.org/q/1", content: "Adding a header did not help" },
];

test("safe search is always asked for, and adult and unrelated pages are left out", async () => {
  const real = globalThis.fetch; let asked = "";
  globalThis.fetch = async (url) => { asked = String(url); return Response.json({ results: RESULTS }); };
  try {
    const { results } = await search("Paxos Made Simple Lamport");
    assert.match(asked, /safesearch=2/);
    assert.deepEqual(results.map((r) => r.url), ["https://a.org/paxos"]);
  } finally { globalThis.fetch = real; }
});

test("subjects a school teaches are not mistaken for adult pages", () => {
  for (const title of ["Sex determination in reptiles", "The nude in Renaissance art", "Sexual selection explained", "Essex and Middlesex history", "Naked mole-rat colonies", "Naked eye astronomy"]) assert.equal(isAdult({ title, url: "https://a.org/x" }), false, title);
  for (const r of [{ title: "x", url: "https://xhamster.test/a" }, { title: "Free sex videos", url: "https://a.org" }, { title: "a", url: "https://thing.xxx/a" }]) assert.equal(isAdult(r), true);
});

test("a page is about the question when it holds its words, in any form or script", () => {
  const asked = ["volcano", "eruptions", "children"];
  assert.equal(isDecoy({ title: "How a volcano erupts", url: "https://a.org" }, asked), false);
  assert.equal(isDecoy({ title: "Football forum", url: "https://a.org" }, asked), true);
  assert.equal(isDecoy({ title: "Anything", url: "https://a.org" }, []), false);
  assert.equal(isDecoy({ title: "Вулкан", url: "https://a.org/%D0%B2%D1%83%D0%BB%D0%BA%D0%B0%D0%BD" }, ["вулкан"]), false);
});

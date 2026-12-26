import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

const scratch = await mkdtemp(path.join(tmpdir(), "forge-search-fallback-"));
process.env.FORGE_DECKS_DIR = path.join(scratch, "decks");
process.env.FORGE_CONFIG_DIR = path.join(scratch, "config");
process.env.FORGE_DB_PATH = path.join(scratch, "forge.db");
await mkdir(process.env.FORGE_CONFIG_DIR, { recursive: true });
await writeFile(path.join(process.env.FORGE_CONFIG_DIR, "models.yaml"), "host: http://127.0.0.1:1\nroles:\n  author:\n    model: none\n  research:\n    model: none\ndefaults:\n  max_retries: 0\n");
const { researchQuery } = await import("../src/search.js");
const { rankResults, subjectTerms } = await import("../src/ai/research.js");
const realFetch = global.fetch;
test.after(() => { global.fetch = realFetch; return rm(scratch, { recursive: true, force: true }); });

const terms = subjectTerms("How cities can reduce the urban heat island effect: causes, and what to do first");
const pick = (results) => rankResults(results, terms);
const abstract = "Heat action plans in eight Indian cities were read for how they name the people most at risk from urban heat. ".repeat(4);
const json = (body) => new Response(JSON.stringify(body), { status: 200, headers: { "Content-Type": "application/json" } });

function engines({ general = [], science = [], spare = [] }) {
  const asked = [];
  global.fetch = async (address) => {
    const url = new URL(String(address));
    if (url.pathname === "/search") {
      const kind = url.searchParams.get("categories") ?? "spare";
      asked.push(kind);
      return json({ results: { science, spare }[kind] ?? general });
    }
    if (url.pathname === "/w/api.php") { asked.push("wikipedia"); return json({ query: { search: [] } }); }
    return new Response("closed", { status: 403 });
  };
  return asked;
}

test("junk from the one engine still answering is passed over for the scholarly ones", async () => {
  const asked = engines({
    general: [{ url: "https://forum.example/colts", title: "Colts Football Fan Forum", content: "NFL talk" }],
    science: [{ url: "https://doi.org/10.1/a", title: "Heat action plans in Indian cities", content: abstract }, { url: "https://doi.org/10.1/b", title: "Urban heat, title only", content: "" }],
  });
  const r = await researchQuery("Indian city heat plans", { limit: 8, read: 4, pick });
  assert.deepEqual(asked.sort(), ["general", "science", "spare", "wikipedia"]);
  assert.deepEqual(r.pages.map((p) => [p.url, p.title]), [["https://doi.org/10.1/a", "Heat action plans in Indian cities"]], "a closed page is read by its abstract, one without is not read");
  assert.match(r.pages[0].text, /eight Indian cities/);
  assert.equal(r.failed.length, 1);
});

test("engines that mind a robot less are asked when the usual ones answer with nonsense", async () => {
  const asked = engines({
    general: Array.from({ length: 10 }, (_, i) => ({ url: `https://s${i}.example/x`, title: "Women's boots", content: "Shoes" })),
    spare: Array.from({ length: 5 }, (_, i) => ({ url: `https://good${i}.example/x`, title: "Urban heat island causes", content: "Cities" })),
  });
  const r = await researchQuery("urban heat island causes", { limit: 8, read: 4, pick });
  assert.deepEqual(asked, ["general", "spare"]);
  assert.ok(r.results.length >= 4 && r.results.every((x) => /good/.test(x.url)));
});

test("a search that answers is not asked twice", async () => {
  const asked = engines({ general: Array.from({ length: 4 }, (_, i) => ({ url: `https://s${i}.example/x`, title: "Urban heat island causes", content: "Cities" })) });
  await researchQuery("urban heat island causes", { limit: 8, read: 4, pick });
  assert.deepEqual(asked, ["general"]);
});

test("a deck asked to be researched is not planned from nothing", async () => {
  engines({});
  const { createDeck, NOTHING_FOUND } = await import("../src/ai/pipeline.js");
  await assert.rejects(createDeck({ brief: "How cities can reduce urban heat", research: true }), { message: NOTHING_FOUND });
});

test("a team's parts are researched on the subject, each page once, and the guess in a part's focus stays out of the notes", async () => {
  const { runSubtopicResearch } = await import("../src/ai/pipeline.js");
  const queries = [];
  global.fetch = async (address) => {
    const url = new URL(String(address));
    if (url.pathname === "/search") {
      queries.push(url.searchParams.get("q"));
      return json({ results: [
        { url: "https://cars.example/loans", title: "Financing models for your next car", content: "Car loans and financing." },
        { url: "https://heat.example/plans", title: "Urban heat plans in cities", content: abstract },
      ] });
    }
    if (url.pathname === "/w/api.php") return json({ query: { search: [] } });
    return new Response("closed", { status: 403 });
  };
  const r = await runSubtopicResearch({ brief: "Urban heat in Indian cities", subtopics: [
    { title: "Financing models", focus: "Green bonds cut costs by 80%." }, { title: "Shade trees", focus: "Where they help." },
  ] });
  assert.ok(queries.length && queries.every((q) => /urban|heat/i.test(q)), queries.join(" | "));
  assert.ok(!queries.some((q) => q.includes("80")));
  assert.deepEqual(r.pages.map((p) => p.url), ["https://heat.example/plans"]);
  assert.doesNotMatch(r.text, /80%/);
});

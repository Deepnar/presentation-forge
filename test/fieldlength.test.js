import { test } from "node:test";
import assert from "node:assert/strict";
import { fieldLengthPass, fieldInventory, looksCutAtCap } from "../src/ai/fieldlength.js";
import { levelFor } from "../src/v2-fit.js";
import { slideCatalog, catalogForType } from "../src/ai/catalog.js";
import { readFile } from "node:fs/promises";

/** The schema's own cap for a field, so a corrected cap does not fail a test
 *  that is about the inventory rather than about the number. */
async function schemaCap(type, path) {
  const schema = JSON.parse(await readFile(new URL("../schema/deck.schema.json", import.meta.url), "utf8"));
  const rule = schema.definitions.slide.allOf.find((r) => r.if?.properties?.type?.const === type);
  let node = rule.then.properties;
  for (const seg of path) node = seg === "[]" ? node.items : (node.properties ?? node)[seg];
  return node.maxLength;
}

const DECK = {
  title: "Field length",
  theme: "warm-humanist",
  slides: [
    {
      type: "framework",
      headline: "One Node, Four Parallel Levels",
      concept: { title: "Hybrid Node Layout", body: "MPI ranks own NUMA domains, OpenMP…" },
      elements: [
        { title: "MPI Ranks", body: "One rank per NUMA domain, not per core…" },
        { title: "OpenMP Threads", body: "Threads inside a rank share its memory…" },
        { title: "CUDA", body: "GPUs attached per rank" },
      ],
    },
    {
      type: "flow",
      headline: "Decompose",
      direction: "ltr",
      steps: [
        { title: "Decompose", body: "Split the application into fine-grained tasks that carry their own data use." },
        { title: "Express", body: "Task inputs and outputs form a directed acyclic graph (DAG) the…" },
      ],
    },
  ],
};

/** The numbered texts a rewrite call asks to have shortened. */
const asked = (messages) => [...messages[1].content.matchAll(/^(\d+)\. .*?: "([\s\S]*?)"$/gm)].map((m) => ({ n: Number(m[1]), text: m[2] }));

/** Shortens by looking the text up, as a model would by reading it. */
const answering = (table) => async ({ messages }) => ({ data: { texts: asked(messages).map(({ n, text }) => ({ n, text: table[text] })).filter((t) => t.text !== undefined) } });

const fakeChat = () => answering({
  "MPI ranks own NUMA domains, OpenMP\u2026": "MPI ranks own NUMA domains, OpenMP threads share rank memory.",
  "One rank per NUMA domain, not per core\u2026": "One rank per NUMA domain, not per core.",
  "Threads inside a rank share its memory\u2026": "Threads inside a rank share its memory.",
  "Task inputs and outputs form a directed acyclic graph (DAG) the\u2026": "Task inputs and outputs form a graph the scheduler orders.",
});

test("fieldInventory states the schema cap per field — the writer's budget", async () => {
  const slide = DECK.slides[0];
  const inv = await fieldInventory(slide);
  const concept = inv.find((f) => f.path === "concept.body");
  assert.ok(concept, "concept.body is inventoried");
  assert.equal(concept.cap, await schemaCap("framework", ["concept", "body"]));
  const elem = inv.find((f) => f.path === "elements[].body");
  const elemCap = await schemaCap("framework", ["elements", "[]", "body"]);
  assert.equal(elem.cap, elemCap, "nested element bodies carry their own cap");
  assert.notEqual(elem.cap, concept.cap, "and not the parent's");
});

test("the catalog spells out the per-field caps, not just per-type", async () => {
  const catalog = await slideCatalog();
  assert.ok(catalog.includes("concept"), "framework concept field named");
  assert.ok(catalog.includes("≤120"), "a char cap is in the catalog");
  const flow = await catalogForType("flow");
  assert.ok(flow.includes("body ≤120") || flow.includes("≤120"), "flow step body cap reaches the writer");
});

test("fieldLengthPass rewrites mid-sentence ellipses into complete sentences", async () => {
  const r = await fieldLengthPass({ deck: DECK, model: "mock", chat: fakeChat() });
  const s6 = r.deck.slides[0];
  assert.ok(!s6.concept.body.includes("…"), "no ellipsis left in the concept body");
  assert.ok(s6.concept.body.length <= 120, "within the cap");
  assert.equal(s6.concept.body, "MPI ranks own NUMA domains, OpenMP threads share rank memory.");
  const rep = r.repaired.filter((x) => x.index === 0);
  assert.ok(rep.length >= 1, "the repair is recorded");
  assert.ok(r.problems.length === 0);
  // The flow slide's mid-sentence ellipsis is repaired too.
  assert.ok(!r.deck.slides[1].steps[1].body.includes("…"), "no ellipsis left in the flow step");
  assert.ok(r.deck.slides[1].steps[1].body.length <= 120);
});

test("fieldLengthPass leaves a deck with nothing overlong alone", async () => {
  const clean = {
    title: "t",
    theme: "warm-humanist",
    slides: [{ type: "bullets", headline: "Points", bullets: ["one", "two", "three", "four"] }],
  };
  const r = await fieldLengthPass({ deck: clean, model: "mock", chat: () => { throw new Error("no model call expected"); } });
  assert.deepEqual(r.repaired, []);
  assert.deepEqual(r.deck, clean);
});

/* ------------------------------------------------- what a grammar cut looks like */

/**
 * `looksCutAtCap` used to be "at cap and no terminal punctuation", which is
 * true of every headline ever written — a headline is a noun phrase and ends
 * without a full stop by design. Each false positive is a rewrite call that was
 * not needed, and since tokens stopped being free that is money.
 */
test("a headline at its cap is not a cut", () => {
  for (const h of [
    "Weighing V2G Economics Against Grid Impact",
    "Bidirectional Charging Cuts Depot Costs",
  ]) {
    assert.equal(looksCutAtCap(h, h.length), false, h);
  }
});

test("a single-token value at its cap is not a cut", () => {
  // Its cap is small so it sits at cap constantly, and it is complete.
  for (const v of ["$10.9M", "27.6%", "RTX-4090", "1000h"]) {
    assert.equal(looksCutAtCap(v, v.length), false, v);
  }
});

test("a phrase ending where no writer would end is a cut", () => {
  // Both observed on a real feature-grid.
  for (const c of [
    "Depot charging improves stability and P",
    "cheaper to run than spiro-OM",
    "Grid revenue averaged EUR 41 per bus per",
    "Costs fall as fleets scale, and utilisation",
  ]) {
    assert.equal(looksCutAtCap(c, c.length), true, c);
  }
});

test("a field under its cap is never a cut, however it ends", () => {
  assert.equal(looksCutAtCap("Ends on and", 200), false);
});

test("a finished sentence at its cap is not a cut", () => {
  const s = "Depot charging improves operational stability.";
  assert.equal(looksCutAtCap(s, s.length), false);
});

test("the V2 audit names the field to rewrite and how short it must get", async () => {
  const bullets = [
    "Solid electrolytes resist damage and never evaporate.",
    "The solid layer blocks the lithium dendrites that pierce liquid separators, which is why the cells survive puncture, crush and heat tests.",
    "No leakage or gas means no swelling.",
    "Removing the liquid removes the fuel for runaway.",
  ];
  const deck = { title: "Fit", theme: "warm-humanist", slides: [{ type: "bullets", headline: "Why solid cells are safer", bullets }] };
  // One theme reports the list needing 13pt against a 14pt floor.
  const audit = async () => ({
    themes: ["t"], compiled: true, clean: false,
    slides: [{ index: 0, type: "bullets", folded: [], findings: [{
      theme: "t", kind: "floor-hit", role: "body", elementId: "e", blockId: "b", message: "body would need 13pt — floor 14pt (cut text, don't shrink)",
      fields: bullets.map((b, i) => ({ path: `slides[0].bullets[${i}]`, length: b.length })),
    }] }],
  });
  const target = levelFor(bullets.map((b) => b.length), (13 / 14) ** 2 * 0.95);
  assert.ok(bullets[1].length <= 160, "under its cap: only the audit asks for this rewrite");
  const short = "The solid layer blocks dendrites, so cells survive puncture and heat tests.";
  const prompts = [];
  const chat = async ({ messages }) => { prompts.push(messages[1].content); return { data: { texts: [{ n: 1, text: short }] } }; };
  const r = await fieldLengthPass({ deck, model: "mock", chat, audit });
  assert.equal(prompts.length, 1);
  // Only the long bullet pays; the short ones around it are left alone.
  assert.deepEqual(asked([null, { content: prompts[0] }]).map((a) => a.text), [bullets[1]]);
  assert.ok(prompts[0].includes(`at most ${target} characters (now ${bullets[1].length})`));
  assert.deepEqual(r.repaired.map((x) => x.path), ["bullets"]);
  assert.deepEqual(r.deck.slides[0].bullets, [bullets[0], short, bullets[2], bullets[3]]);
});

test("a table cell the editor cannot seat is rewritten, though no cap covers it", async () => {
  const rows = [
    ["Japan", "Bow; depth and duration signal status", "Minimal eye contact; silence is respect", "Mirror the bow's depth; don't force eye contact"],
    ["Latin America", "Warm handshake, often with a smile", "Close personal space; touch is normal", "Let them set the distance; match their warmth"],
    ["Middle East", "Right-hand handshake only", "Prolonged eye contact shows sincerity", "Offer your right hand and hold the gaze"],
    ["Northern Europe", "Firm, brief handshake with one pump", "Reserved posture; personal space matters", "Keep it short; let them open the small talk"],
    ["China", "Slight bow paired with a soft handshake", "Avoiding direct eye contact shows deference", "Accept the softer gaze; don't read it as evasion"],
    ["India", "Namaste with palms together, or a light handshake", "A head wobble can mean yes, no, or maybe", "Watch the context and confirm verbally"],
    ["West Africa", "Handshake that lingers, sometimes ending in a snap", "Greetings include real inquiry about family", "Give the greeting time; ask about their well-being"],
  ].map(([region, ...cells]) => [region, ...cells.map((c) => `${c}, and wait to see what they do before you follow with anything of your own`)]);
  const deck = {
    title: "First impressions", theme: "warm-humanist", sections: ["Culture & Networking"],
    slides: [{
      type: "table", section: 0, headline: "The Hello Changes Meaning at Every Border",
      standfirst: "A gesture that reads as confidence in one culture can signal disrespect in another. Learn the local script before you offer your hand.",
      columns: ["Region", "Greeting Ritual", "Body Language Norm", "Adaptation Cue"], rows,
    }],
  };
  const shorten = (c) => c.split(/[;,]/)[0].split(" ").slice(0, 3).join(" ");
  const chat = async ({ messages }) => ({ data: { texts: asked(messages).map(({ n, text }) => ({ n, text: shorten(text) })) } });
  const r = await fieldLengthPass({ deck, model: "mock", chat });
  assert.equal(r.deck.slides[0].rows[0][1], shorten(rows[0][1]));
  assert.ok(r.repaired.some((x) => x.before === rows[0][1] && x.after === shorten(rows[0][1])), JSON.stringify(r.repaired));
  assert.equal(r.deck.slides[0].rows[0][0], "Japan", "a cell that fits is untouched");
});

test("an audit that cannot run leaves the cap checks working", async () => {
  const r = await fieldLengthPass({
    deck: DECK, model: "mock", chat: fakeChat(),
    audit: async () => { throw new Error("compiler unavailable"); },
  });
  assert.ok(r.problems.some((p) => /V2 fit audit failed \(compiler unavailable\)/.test(p)));
  assert.ok(r.repaired.length > 0);
});

test("a text refused once is asked for again, alone and with the reason", async () => {
  const calls = [];
  const chat = async ({ messages }) => {
    calls.push(messages[1].content);
    const list = asked(messages);
    if (calls.length === 1) return { data: { texts: [{ n: 1, text: "MPI ranks own NUMA domains." }, { n: 2, text: "One rank per\u2026" }, { n: 9, text: "stray" }] } };
    return { data: { texts: list.map(({ n }) => ({ n, text: "One rank per NUMA domain." })) } };
  };
  const r = await fieldLengthPass({ deck: { ...DECK, slides: [DECK.slides[0]] }, model: "mock", chat });
  assert.equal(calls.length, 2);
  assert.doesNotMatch(calls[1], /MPI ranks own NUMA domains, OpenMP/, "what was accepted is not asked for twice");
  assert.match(calls[1], /Your last text was refused: it ends in an ellipsis/);
  assert.match(calls[1], /Your last text was refused: no text came back for it/);
  assert.equal(r.deck.slides[0].concept.body, "MPI ranks own NUMA domains.");
  assert.deepEqual(r.problems, []);
});

test("a cut text is closed where it last made sense, or left marked", async () => {
  const { closeCut } = await import("../src/ai/fieldlength.js");
  assert.equal(closeCut("Disinvestment left low-income communities of color with\u2026"), "Disinvestment left low-income communities of color");
  assert.equal(closeCut("Agencies conduct community outreach to improve heat awareness and reduce\u2026"), "Agencies conduct community outreach to improve heat awareness");
  assert.equal(closeCut("Public health agencies are responsible for implementing heat warning\u2026"), null);
});

test("a rewrite that only stops copying is refused", async () => {
  const { fieldLengthPass } = await import("../src/ai/fieldlength.js");
  const long = "Disinvestment left low-income communities of color with fewer trees and far more pavement than others";
  const deck = { title: "D", slides: [{ type: "cards", headline: "Who bears the heat", cards: [{ title: "Trees", body: long }, { title: "Roofs", body: "Dark roofs hold the heat." }] }] };
  const asked = [];
  const chat = async ({ messages }) => {
    asked.push(messages.at(-1).content);
    return { data: { texts: [{ n: 1, text: asked.length > 1 ? "Poorer areas have fewer trees." : "Disinvestment left low-income communities of color with" }] } };
  };
  const { deck: out } = await fieldLengthPass({ deck, chat, audit: async () => ({ diagnostics: [], findings: [] }) });
  assert.match(asked[1], /the old text cut off/);
  assert.equal(out.slides[0].cards[0].body, "Poorer areas have fewer trees.");
});

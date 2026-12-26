import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile, mkdir, mkdtemp, writeFile, rm } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";
import { convertGeneratedDeck, importCoverage } from "../src/projects/legacy-conversion.js";
import { validateDeckIntent } from "../packages/model/intent.ts";
import { validateDeck } from "../src/validate.js";
import { validateScene } from "../packages/model/scene.ts";
import { blankSlide } from "../packages/editor/scene-text.js";
import { browserSceneValidatorSource } from "../app/web/scene-validator-plugin.js";
import { specimenDeck } from "../src/specimens.js";

const deck = (slides, extra = {}) => ({ title: "Cell choice", slides, ...extra });
const bullets = { type: "bullets", headline: "Evidence", bullets: ["First claim", "Second claim", "Third claim", "Fourth claim"] };

test("concurrent cold source validation accepts every caller without duplicate schema registration", async () => {
  const results = await Promise.all(Array.from({ length: 12 }, () => validateDeck(deck([bullets]))));
  assert.ok(results.every(result => result.ok));
});

test("static browser scene validation matches Node for nested, malformed and Unicode scenes without runtime generation", async t => {
  const output = fileURLToPath(new URL("../out/", import.meta.url));
  await mkdir(output, { recursive: true }); const scratch = await mkdtemp(path.join(output, "validator-parity-"));
  t.after(() => rm(scratch, { recursive: true, force: true }));
  const file = path.join(scratch, "validator.mjs"); const code = browserSceneValidatorSource();
  assert.doesNotMatch(code, /\brequire\s*\(|\beval\s*\(|\bnew Function\b/);
  await writeFile(file, code); const validate = (await import(pathToFileURL(file).href)).sceneValidator();
  const good = blankSlide(); good.id = "scene-🌸";
  const shape = { id: "shape-a", kind: "shape", x: 1, y: 1, w: 2, h: 1, z: 1, provenance: "human", shape: { form: "rect", fill: "FFFFFF" } };
  const nested = { ...good, elements: [{ id: "group-a", kind: "group", x: 0.5, y: 0.5, w: 5, h: 4, z: 1, provenance: "human", group: { children: [shape] } }] };
  const cases = [good, nested, { ...good, id: "" }, { ...good, width: 12 }, { ...good, unexpected: true },
    { ...good, elements: [{ ...shape, extra: true }] }, { ...good, elements: [{ ...shape, w: -1 }] },
    { ...nested, elements: [{ ...nested.elements[0], group: { children: [{ ...shape, shape: { form: "rect", fill: "#FFFFFF" } }] } }] }];
  for (const scene of cases) {
    const ok = validate(scene); const actual = { ok, errors: ok ? [] : validate.errors.map(error => `${error.instancePath || "(root)"} ${error.message}`) };
    assert.deepEqual(actual, await validateScene(scene));
  }
});

test("coverage accounts for every current legacy type and its field gates", async () => {
  const schema = JSON.parse(await readFile(new URL("../schema/deck.schema.json", import.meta.url)));
  const coverage = await importCoverage();
  assert.deepEqual(Object.keys(coverage).sort(), [...schema.definitions.slide.properties.type.enum].sort());
  assert.equal(Object.keys(coverage).length, 74);
  for (const entry of Object.values(coverage)) {
    assert.ok(["supported-with-field-gates", "refused"].includes(entry.status));
    assert.ok(Array.isArray(entry.fields) && entry.reason);
  }
});

test("the same words in both note fields are said once, without naming the speaker", async () => {
  const { intent } = await convertGeneratedDeck(deck([
    { ...bullets, speaker_note: "Shade cools.", notes: "Shade cools." },
    { ...bullets, speaker_note: "Speaker: Start here.", notes: "Then the figures." },
  ]));
  assert.deepEqual(intent.slides.map((s) => s.speakerNotes), ["Shade cools.", "Start here.\n\nThen the figures."]);
});

test("conversion preserves slide order, section context, presenter notes and both comparison bodies and points", async () => {
  const source = deck([
    { type: "title", headline: "Cell choice" },
    { ...bullets, section: 0, speaker_note: "Explain the caveat", presenter: "Presenter A" },
    { type: "compare", headline: "Trade-off", left: { title: "Liquid", kicker: "Mature", body: "Easy to make", points: ["Flammable"] }, right: { title: "Solid", body: "Safer", points: ["Costly"] }, verdict: "Trial solid" },
  ], { subtitle: "A grounded decision", sections: ["Evidence"] });
  const { intent } = await convertGeneratedDeck(source);
  assert.equal(intent.slides.length, source.slides.length);
  assert.equal((await validateDeckIntent(intent)).ok, true);
  assert.deepEqual(intent.slides.map(s => s.id), ["legacy-s1", "legacy-s2", "legacy-s3"]);
  const content = JSON.stringify(intent);
  assert.ok(!content.includes("Presenter A"), "the presenter is chrome, not content");
  for (const text of ["First claim", "Explain the caveat", "A grounded decision", "Mature", "Easy to make", "Flammable", "Costly", "Trial solid"]) assert.ok(content.includes(text), text);
  assert.equal(intent.slides[1].speakerNotes, "Explain the caveat");
});

test("native chart series, units and table cells survive semantic conversion exactly", async () => {
  const chart = { kind: "line", categories: ["A", "B"], series: [{ name: "Score", values: [-1.25, 0] }], unit: "mS/cm" };
  const { intent } = await convertGeneratedDeck(deck([
    { type: "chart", headline: "Results", chart },
    { type: "table", headline: "Values", columns: ["Sample", "Score"], rows: [["A", "-1.25"], ["B", "0"]] },
  ]));
  const actual = intent.slides[0].blocks.find(b => b.kind === "chart");
  assert.deepEqual(actual.series, chart.series);
  assert.deepEqual(actual.categories, chart.categories);
  assert.equal(actual.unit, chart.unit);
  assert.deepEqual(intent.slides[1].blocks.find(b => b.kind === "table").rows, [["Sample", "Score"], ["A", "-1.25"], ["B", "0"]]);
});

test("a divider headed by its section's name does not say it again underneath", async () => {
  const { intent } = await convertGeneratedDeck(deck([{ type: "section", headline: "Roofs", section: 0 }, { ...bullets, section: 0 }], { sections: ["Roofs"] }));
  const lines = (i) => intent.slides[i].blocks.filter((b) => b.kind === "callout").map((b) => [b.label, b.text].filter(Boolean).join(" "));
  assert.deepEqual([lines(0), lines(1)], [["Section 01"], ["Section 01 Roofs"]]);
});

test("repeated section labels retain their distinct authored ordinal", async () => {
  const { intent } = await convertGeneratedDeck(deck([{ ...bullets, section: 0 }, { ...bullets, section: 1 }], { sections: ["Results", "Results"] }));
  assert.deepEqual(intent.slides.map(slide => slide.blocks[0]), [
    { id: "legacy-s1-b1", kind: "callout", emphasis: "context", label: "Section 01", text: "Results" },
    { id: "legacy-s2-b1", kind: "callout", emphasis: "context", label: "Section 02", text: "Results" },
  ]);
});

test("each statistic retains its own qualifier in the same semantic carrier", async () => {
  const { intent } = await convertGeneratedDeck(deck([{ type: "stats", headline: "Groups", stats: [{ value: "10", label: "Treatment", sub: "Only adults" }, { value: "20", label: "Control", sub: "Only children" }] }]));
  assert.deepEqual(intent.slides[0].blocks.map(({ value, label }) => ({ value, label })), [
    { value: "10", label: "Treatment\nOnly adults" }, { value: "20", label: "Control\nOnly children" },
  ]);
});

test("sequence and comparison context never becomes an extra step or peer", async () => {
  for (const slide of [
    { type: "flow", headline: "Method", steps: [{ title: "Start" }, { title: "Finish" }] },
    { type: "compare", headline: "Options", left: { title: "A", body: "First" }, right: { title: "B", body: "Second" } },
  ]) {
    const { intent } = await convertGeneratedDeck(deck([{ ...slide, section: 0, standfirst: "Caveat" }], { sections: ["Method"], subtitle: "Deck context" }));
    const members = intent.slides[0].blocks.filter(block => block.kind === "text");
    assert.equal(members.length, 2);
    for (const value of ["Method", "Caveat", "Deck context"]) {
      const block = intent.slides[0].blocks.find(block => block.text === value);
      assert.equal(block.kind, "callout"); assert.equal(block.emphasis, "context");
    }
  }
});

test("before and after retain temporal roles when their authored titles repeat", async () => {
  const { intent } = await convertGeneratedDeck(deck([{ type: "before-after", headline: "Change", before: { title: "Enrollment", body: "10" }, after: { title: "Enrollment", body: "20" } }]));
  assert.deepEqual(intent.slides[0].blocks.map(({ label, text }) => ({ label, text })), [
    { label: "Before: Enrollment", text: "10" }, { label: "After: Enrollment", text: "20" },
  ]);
});

for (const [label, slide, pointer] of [
  ["raster-only freeform", { type: "freeform", html: "<h1>Opaque</h1>" }, "freeform"],
]) test(`${label} refuse the whole deck with a field-specific diagnosis`, async () => {
  await assert.rejects(convertGeneratedDeck(deck([bullets, slide])), error => error.code === "unsupported-content" && error.details.some(d => d.path.includes(pointer) || d.reason.includes(pointer)));
});

for (const [label, slide, pointer, hidden] of [
  ["unknown populated fields", { ...bullets, invented: "Do not lose me" }, "slides[1].invented", "Do not lose me"],
  ["nested unknown fields", { type: "compare", headline: "Options", left: { title: "A", body: "One", surprise: "Keep me" }, right: { title: "B", body: "Two" } }, "slides[1].left.surprise", "Keep me"],
  ["untyped vs body", { type: "vs", headline: "Options", left: { title: "A", body: { detail: "Authored fact" } }, right: { title: "B" } }, "slides[1].left.body", "Authored fact"],
  ["untyped before-after kicker", { type: "before-after", headline: "Change", before: { title: "A", body: "Old", kicker: { detail: "Authored fact" } }, after: { title: "B", body: "New" } }, "slides[1].before.kicker", "Authored fact"],
  ["untyped quote source", { type: "quote", quote: "Evidence", attribution: "A", source: { detail: "Authored fact" } }, "slides[1].source", "Authored fact"],
  ["untyped callout points", { type: "callout", headline: "Finding", body: "Evidence", points: [{ detail: "Authored fact" }] }, "slides[1].points", "Authored fact"],
]) test(`${label} the renderer never drew are dropped and reported`, async () => {
  const { intent, dropped } = await convertGeneratedDeck(deck([bullets, slide]));
  assert.ok(dropped.some(d => d.path === pointer), JSON.stringify(dropped));
  assert.ok(!JSON.stringify(intent).includes(hidden));
});

test("a chart kind the editor lacks keeps its values instead of refusing the deck", async () => {
  const chart = kind => ({ type: "chart", headline: "Correlation", chart: { kind, categories: ["A", "B"], series: [{ name: "X", values: [1, 2] }] } });
  const { intent, dropped } = await convertGeneratedDeck(deck([bullets, chart("scatter"), chart("radar"), chart("stacked-bar")]));
  assert.deepEqual(intent.slides[1].blocks.find(b => b.kind === "table").rows, [["", "A", "B"], ["X", "1", "2"]]);
  for (const slide of intent.slides.slice(2)) assert.equal(slide.blocks.find(b => b.kind === "chart").chartKind, "bar");
  assert.equal(dropped.filter(d => /the editor has no (scatter|radar|stacked-bar) chart/.test(d.reason)).length, 3);
});

test("claim citations convert to cite records for the importer to retain", async () => {
  const { cites } = await convertGeneratedDeck(deck([bullets, { ...bullets, cites: [{ url: " https://example.test/source ", title: " Evidence ", accessed: "2026-08-01" }] }]));
  assert.deepEqual(cites, [{ slide: 1, url: "https://example.test/source", title: "Evidence", accessed: "2026-08-01" }]);
  await assert.rejects(convertGeneratedDeck(deck([{ ...bullets, cites: [{ title: "No address" }] }])), error => error.code === "invalid-source" || error.code === "unsupported-content");
});

test("a cite without a URL keeps its title in the notes, and an empty one is dropped", async () => {
  const { intent, cites, dropped } = await convertGeneratedDeck(deck([{ ...bullets, notes: "Open strong.", cites: [
    { url: "", title: "Early information shapes judgments", accessed: "" }, { url: "", title: "", accessed: "" },
  ] }]));
  assert.deepEqual(cites, []);
  assert.equal(intent.slides[0].speakerNotes, "Open strong.\n\nSource: Early information shapes judgments");
  assert.deepEqual(dropped.map(d => d.path), ["slides[0].cites[1]"]);
});

test("long lists and long block labels stay within the intent's caps", async () => {
  const { intent } = await convertGeneratedDeck(deck([{ type: "references", headline: "Reading", items: Array.from({ length: 12 }, (_, i) => `Reference ${i + 1}`) }]));
  assert.equal((await validateDeckIntent(intent)).ok, true);
});

test("a chart whose values do not line up with its categories keeps every value as a table", async () => {
  const { intent, dropped } = await convertGeneratedDeck(deck([{ type: "chart", headline: "Mismatch", chart: { kind: "bar", categories: ["0", "500"], series: [{ name: "Loss", values: [1, 2, 3] }], unit: "%" } }]));
  const blocks = intent.slides[0].blocks;
  assert.ok(!blocks.some(b => b.kind === "chart"));
  assert.deepEqual(blocks.find(b => b.kind === "table").rows, [["", "0", "500", ""], ["Loss", "1", "2", "3"]]);
  assert.ok(blocks.some(b => b.text === "Unit: %"));
  assert.deepEqual(dropped.map(d => d.path), ["slides[0].chart"]);
});

test("a slide without a headline converts untitled, and before/after images the layout never drew are dropped", async () => {
  const { intent, dropped } = await convertGeneratedDeck(deck([{ type: "before-after", before: { title: "Old", body: "A" }, after: { title: "New", body: "B" }, before_image: "old.png", after_image: "new.png" }]));
  assert.equal(intent.slides[0].title, undefined);
  assert.deepEqual(dropped.map(d => d.path), ["slides[0].before_image", "slides[0].after_image"]);
});

test("a comparison whose picture was left blank still opens", async () => {
  const side = (title) => ({ title, body: `What ${title} gives`, image: "" });
  const { intent, dropped } = await convertGeneratedDeck(deck([{ type: "compare", headline: "Two ways", left: side("Trees"), right: side("Roofs") }]));
  assert.deepEqual(dropped, []);
  assert.match(JSON.stringify(intent.slides[0]), /What Trees gives/);
});

test("drawn fields a type never declared still convert when they are text", async () => {
  const { intent, dropped } = await convertGeneratedDeck(deck([
    { type: "quote", quote: "Evidence", attribution: "A", source: "Journal of Cells" },
    { type: "callout", headline: "Finding", body: "Evidence", points: ["First point", "Second point"] },
  ]));
  assert.deepEqual(dropped, []);
  const text = JSON.stringify(intent);
  for (const value of ["Journal of Cells", "First point", "Second point"]) assert.ok(text.includes(value), value);
});

test("the title slide carries team, guide and course as editable text", async () => {
  const identity = {
    team: { label: "Group 2", members: [{ name: " Asha Rao ", roll: "21" }, { name: "Ben Ito" }, { name: "  " }] },
    guide: { name: "Dr. K. Menon", designation: "Assistant Professor" },
    academic: { subject: "Microprocessors", year: "2026-27", semester: "V" },
  };
  const { intent } = await convertGeneratedDeck(deck([{ type: "title", headline: "Cell choice" }, bullets]), { identity });
  const credits = intent.slides[0].blocks.find(b => b.text?.startsWith("Group 2"));
  assert.equal(credits.text, "Group 2 — Asha Rao (21) · Ben Ito\nGuide: Dr. K. Menon · Assistant Professor\nMicroprocessors  ·  2026-27");
  assert.ok(!JSON.stringify(intent.slides[1]).includes("Group 2"), "only the title slide carries credits");
  const bare = await convertGeneratedDeck(deck([{ type: "title", headline: "Cell choice" }]), { identity: {} });
  assert.ok(!bare.intent.slides[0].blocks.some(b => b.emphasis === "context" && b.text?.includes("Guide")));
});

test("strict validation refuses invalid lengths, empty decks and excessive slide counts", async () => {
  for (const source of [deck([{ ...bullets, headline: "x".repeat(151) }]), deck([]), deck(Array.from({ length: 61 }, () => bullets))]) {
    await assert.rejects(convertGeneratedDeck(source), error => ["invalid-source", "unsupported-content"].includes(error.code));
  }
});

test("inconsistent table rows refuse; a section the deck never names is dropped and reported", async () => {
  await assert.rejects(convertGeneratedDeck(deck([{ type: "table", headline: "Data", columns: ["A", "B"], rows: [["Missing"]] }])), error => ["invalid-source", "unsupported-content"].includes(error.code));
  const { intent, dropped } = await convertGeneratedDeck(deck([{ ...bullets, section: 1 }], { sections: ["Only section"] }));
  assert.deepEqual(dropped.map(d => d.path), ["slides[0].section"]);
  assert.ok(!JSON.stringify(intent).includes("Only section"));
});

test("a note for the presenter goes to the speaker notes, not onto the slide", async () => {
  const { intent } = await convertGeneratedDeck(deck([{ ...bullets, speaker_note: "Walk through each challenge.", notes: "Then take questions." }]));
  assert.equal(intent.slides[0].speakerNotes, "Walk through each challenge.\n\nThen take questions.");
  assert.ok(!JSON.stringify(intent.slides[0].blocks).includes("Walk through"));
});

const specimenTypes = ["agenda", "cards", "stats", "kpi-dashboard", "data-cards", "ranking-list", "metric-comparison", "scorecard", "decision-matrix", "pipeline", "timeline", "milestone", "chronology", "definition", "glossary", "faq", "team-grid", "attribution", "contact", "equation", "bibliography", "data-source"];
for (const type of specimenTypes) test(`${type} preserves every authored text fact using typed semantic carriers`, async () => {
  const source = (await specimenDeck()).slides.find(slide => slide.type === type);
  const { intent } = await convertGeneratedDeck(deck([source], source.section === undefined ? {} : { sections: ["Specimens"] }));
  const facts = [];
  const walk = (value, key) => {
    if (typeof value === "string" && key !== "type") facts.push(value);
    else if (Array.isArray(value)) value.forEach(item => walk(item));
    else if (value && typeof value === "object") Object.entries(value).forEach(([key, item]) => walk(item, key));
  };
  walk(source); const authored = JSON.stringify(intent);
  for (const fact of facts) assert.ok(authored.includes(JSON.stringify(fact).slice(1, -1)), `lost ${type} fact: ${fact}`);
});

test("a slide the generator failed to write opens as an unwritten slide and keeps the rest editable", async () => {
  const { placeholderFor } = await import("../src/ai/generate.js");
  const { UNWRITTEN_SLIDE } = await import("../src/projects/legacy-conversion.js");
  const { purpose, ...slide } = placeholderFor({ type: "chart", purpose: "Compare the three kinds of bearing." });
  const { intent, dropped } = await convertGeneratedDeck(deck([{ ...slide, purpose }, bullets]));
  const text = JSON.stringify(intent.slides.at(-2));
  assert.ok(text.includes(UNWRITTEN_SLIDE)); assert.ok(!text.includes("Details in the full briefing"));
  assert.match(intent.slides.at(-2).speakerNotes, /Compare the three kinds of bearing/);
  assert.ok(JSON.stringify(intent.slides.at(-1)).includes("Second claim"));
  assert.ok(dropped.some(({ reason }) => /never written/.test(reason)));
});

test("a comparison's verdict starts clear of the rule above it", async () => {
  const { compileSceneDeck } = await import("../src/v2-compile.js");
  const { intent } = await convertGeneratedDeck(deck([{ type: "compare", headline: "Options", left: { title: "A", body: "First" }, right: { title: "B", body: "Second" }, verdict: "Choose A." }]));
  const { scenes } = await compileSceneDeck({ intent, theme: "warm-humanist" });
  const els = scenes.at(-1).elements, rule = els.find(el => el.id.endsWith(":rule"));
  const verdict = els.find(el => el.id === rule.id.replace(/:rule$/, ":content"));
  assert.ok(verdict.y >= rule.y + rule.h + 0.05, `${verdict.y} under ${rule.y}`);
});

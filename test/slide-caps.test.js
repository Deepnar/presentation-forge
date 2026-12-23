import { test } from "node:test";
import assert from "node:assert/strict";
import { generateDeck, nameSections } from "../src/ai/generate.js";
import { convertGeneratedDeck } from "../src/projects/legacy-conversion.js";
import { cutToCaps, shortFigure } from "../src/ai/trim.js";
import { fieldLengthPass } from "../src/ai/fieldlength.js";
import { straighten, titled, withoutEcho } from "../src/ai/slideshape.js";
import { catalogForType, deckSchema } from "../src/ai/catalog.js";
import { validateDeck } from "../src/validate.js";
import { v2CapFit } from "../src/v2-capfit.js";
import { placeholderSlides } from "../src/placeholders.js";

const plan = { title: "Cells", sections: ["Why"], slides: [{ type: "title", purpose: "Open.", section: 0 }, { type: "takeaway", purpose: "Land the claim.", section: 0 }] };
const title = { type: "title", headline: "Solid cells" };
const two = "Solid cells pass every abuse test the liquid ones fail, on pilot lines as well as in the lab. ";
const reply = (slide, extra = {}) => ({ data: { ops: [{ op: "append_slide", slide, ...extra }] } });

test("a slide that runs over a length is trimmed at a sentence, never thrown away", async () => {
  const body = two.repeat(4).trim();
  const r = await generateDeck({ brief: "", plan, chat: async ({ schema }) => reply(schema.properties.ops.items.properties.slide.properties.type.enum[0] === "title" ? title : { type: "takeaway", headline: "Safer", body }) });
  assert.deepEqual(r.skipped, []);
  assert.equal(placeholderSlides(r.deck).length, 0);
  assert.equal((await validateDeck(r.deck)).ok, true);
  assert.equal(r.deck.slides[1].body, two.repeat(2).trim());
});

test("a slide whose type sits beside it, under another op, is still the slide", async () => {
  const r = await generateDeck({ brief: "", plan, chat: async ({ schema }) => schema.properties.ops.items.properties.slide.properties.type.enum[0] === "title" ? reply(title)
    : { data: { ops: [{ op: "insert_slide", type: "takeaway", slide: { headline: "Safer", body: "They do not burn." } }] } } });
  assert.deepEqual(r.skipped, []);
  assert.equal(r.deck.slides[1].type, "takeaway");
});

test("a refused reply is retried with the reason it was refused", async () => {
  const asked = [];
  const r = await generateDeck({ brief: "", plan, chat: async ({ schema, messages }) => {
    if (schema.properties.ops.items.properties.slide.properties.type.enum[0] === "title") return reply(title);
    asked.push(messages[1].content);
    return reply(asked.length === 1 ? { type: "takeaway", headline: "Safer" } : { type: "takeaway", headline: "Safer", body: "They do not burn." });
  } });
  assert.deepEqual(r.skipped, []);
  assert.doesNotMatch(asked[0], /REFUSED/);
  assert.match(asked[1], /YOUR LAST REPLY WAS REFUSED[\s\S]*missing required field "body"/);
});

test("text with no sentence to stop at is cut at a word inside its cap", async () => {
  const label = "Reliability of the separator under repeated fast charging and discharging";
  const { slide, cuts } = await cutToCaps({ type: "progress-bars", headline: "Bars", bars: [{ label, value: 40 }] });
  const cap = 38;
  assert.ok(slide.bars[0].label.length <= cap && slide.bars[0].label.endsWith("\u2026"));
  assert.ok(label.startsWith(slide.bars[0].label.slice(0, -1)) && /\s/.test(label[slide.bars[0].label.length - 1]), "at a word");
  assert.deepEqual(cuts.map((c) => c.path), ["bars[0].label"]);
});

test("a figure too long for its box is written shorter, never cut", async () => {
  const label = { label: "Green hydrogen investment", labelCap: 40 };
  const said = (v) => shortFigure(v, 6, label);
  assert.deepEqual(said("~US$1.4 billion"), { value: "~$1.4B" });
  assert.deepEqual(said("\u20b990,000 crore"), { value: "90,000", label: "Green hydrogen investment (\u20b9 crore)" });
  assert.deepEqual(said("over 100 million"), { value: "100M+" });
  // One figure in two numbers, or a number too long by itself, has no short form.
  for (const v of ["1.2 to 1.5 million", "1,20,000 households", "190-215 billion"]) assert.equal(said(v), null, v);
  const { slide } = await cutToCaps({ type: "data-cards", headline: "Money", cards: [{ value: "\u20b990,000 crore", label: "Hydrogen", body: "By 2030" }, { value: "1,20,000 households", label: "Reached", body: "So far" }] });
  assert.deepEqual(slide.cards.map((c) => c.value), ["90,000", "1,20,000 households"]);
  assert.equal(slide.cards[0].label, "Hydrogen (\u20b9 crore)");
});

test("a text cut to its cap is rewritten from what it said before", async () => {
  const whole = "India recorded its highest yearly wind addition since records began because eleven states sped up their land permits";
  let asked = "";
  const generated = await generateDeck({ brief: "", plan: { ...plan, slides: [plan.slides[0], { type: "cards", purpose: "Wind", section: 0 }] }, chat: async ({ schema }) => schema.properties.ops.items.properties.slide.properties.type.enum[0] === "title" ? reply(title) : reply({ type: "cards", headline: "Wind", cards: [{ title: "Record", body: `${whole} and grid links` .repeat(2) }, { title: "Rank", body: "Fourth in the world" }] }) });
  const [cut] = Object.keys(generated.uncut);
  assert.match(cut, /\u2026$/);
  await fieldLengthPass({ deck: generated.deck, uncut: generated.uncut, audit: async () => ({ findings: [], problems: [] }), chat: async ({ messages }) => { asked = messages[1].content; return { data: { texts: [{ n: 1, text: "Eleven states sped up land permits, a record year" }] } }; } });
  assert.ok(asked.includes("eleven states sped up their land permits and grid links"), asked);
});

test("the model is told the length to aim for, apart from the most a layout holds", async () => {
  const text = await catalogForType("bullets");
  assert.match(text, /\u2264160 chars, 240 at the very most/);
  const slide = (await deckSchema()).definitions.slide;
  const walk = (n) => { if (!n || typeof n !== "object") return; if (n.aim) assert.ok(n.aim < n.maxLength, JSON.stringify(n)); Object.values(n).forEach(walk); };
  walk(slide);
});

test("the V2 layouts hold every cap of the common slide types", async () => {
  const types = ["bullets", "cards", "feature-grid", "compare", "stats", "takeaway", "agenda", "milestone"];
  const rows = await v2CapFit({ types, scales: [1] });
  assert.ok(rows.length > types.length);
  assert.deepEqual(rows.filter((r) => r.at < 1).map((r) => `${r.type}.${r.path}`), []);
});

test("a slide the model cannot fill becomes bullets, and never disappears", async () => {
  const p = { title: "Cells", sections: ["Why"], slides: [plan.slides[0], { type: "progress-bars", purpose: "How far along each line is.", section: 0 }] };
  const typeOf = (schema) => schema.properties.ops.items.properties.slide.properties.type.enum[0];
  const bullets = { type: "bullets", headline: "How far along", bullets: ["Pilot cells run.", "Packs are in test.", "Lines are ordered.", "Cars come next."] };
  const saved = await generateDeck({ brief: "", plan: p, chat: async ({ schema }) => reply({ title, "progress-bars": { type: "progress-bars", headline: "Bars" }, bullets }[typeOf(schema)]) });
  assert.deepEqual(saved.deck.slides.map((s) => s.type), ["title", "bullets"]);
  assert.deepEqual(saved.skipped, []);
  const lost = await generateDeck({ brief: "", plan: p, chat: async ({ schema }) => reply(typeOf(schema) === "title" ? title : { headline: "Nothing" }) });
  assert.equal(lost.deck.slides.length, 2);
  assert.equal(placeholderSlides(lost.deck).length, 1);
  assert.equal(lost.skipped.length, 1);
});

test("sections an outline numbers but never names take their opener's headline", async () => {
  const deck = nameSections({ title: "D", sections: ["One"], slides: [
    { type: "title", headline: "D", section: 0 }, { type: "section", headline: "Where the energy density gains come from in practice", section: 1 },
    { type: "bullets", headline: "Gains", section: 1, bullets: ["A.", "B.", "C.", "D."] }, { type: "closing", headline: "End", section: -2 },
  ] });
  assert.equal(deck.sections.length, 2);
  assert.ok(deck.sections[1].length <= 40 && deck.sections[1].startsWith("Where the energy density") && !/\u2026/.test(deck.sections[1]), deck.sections[1]);
  assert.equal(deck.slides[3].section, undefined);
  // An older deck with the same fault opens, without the label.
  const { dropped } = await convertGeneratedDeck({ title: "D", sections: ["One"], slides: [{ type: "bullets", headline: "Gains", section: 4, bullets: ["A.", "B.", "C.", "D."] }] });
  assert.ok(dropped.some((d) => d.path === "slides[0].section"));
});

test("small mistakes of shape are read the one way they can be meant", async () => {
  const s = await straighten({ type: "bullets", headline: 2025, standfirst: null, bullets: [{ bullet: "No leakage." }, { title: "No fire", body: "It cannot burn." }, "- A dash.", ": A colon.", "Five.", "Six.", "Seven."] }, "bullets");
  assert.deepEqual(s, { type: "bullets", headline: "2025", bullets: ["No leakage.", "No fire: It cannot burn.", "A dash.", "A colon.", "Five.", "Six."] });
  const vague = { a: "x", b: "y", c: "z" };
  const grid = await straighten({ type: "feature-grid", items: [{ icon: "0757", title: "A" }, { icon: "\u26a1", title: "B" }] }, "feature-grid");
  assert.deepEqual(grid.items, [{ title: "A" }, { icon: "\u26a1", title: "B" }], "a number is not a symbol");
  const vs = await straighten({ type: "vs", headline: "H", left: { title: "Trees", left_body: "Shade." }, right: { title: "Roofs", right_body: "Reflect." } }, "vs");
  assert.deepEqual([vs.left, vs.left_body, vs.right_body], [{ title: "Trees" }, "Shade.", "Reflect."], "a side's text written inside it is put beside it");
  assert.deepEqual((await straighten({ type: "bullets", bullets: [vague] }, "bullets")).bullets, [vague], "three texts have no single reading");
  const cards = await straighten({ type: "cards", cards: [{ title: "A", body: { text: "B" } }] }, "cards");
  assert.deepEqual(cards.cards, [{ title: "A", body: "B" }]);
});

test("the first slide carries the talk's title, and a line said twice is said once", () => {
  const deck = { title: "Renewable energy in India: solar, wind and hydro", subtitle: "A group presentation", slides: [{ type: "title", headline: "India's Solar Surge: 175 GW", standfirst: "Solar passed 175 GW." }, { type: "bullets", headline: "Next" }] };
  assert.deepEqual(titled(deck).slides[0], { type: "title", headline: deck.title, standfirst: deck.subtitle });
  const near = { ...deck, slides: [{ type: "title", headline: "Renewable energy in India, by wind and solar" }] };
  assert.equal(titled(near), near);
  const line = "India's renewable journey is accelerating while storage enables the shift to evening";
  assert.equal(withoutEcho({ type: "closing", headline: "Thanks", standfirst: line, body: `${line}. Questions?` }).standfirst, undefined);
  assert.equal(withoutEcho({ type: "bullets", headline: "H", standfirst: line, bullets: ["Hydro holds steady"] }).standfirst, line);
});

import { test } from "node:test";
import assert from "node:assert/strict";
import { askedShape, earnDividers, fillTo, partShares, shareSlides, slidesPerPart, talkLength, withoutShape } from "../src/ai/share.js";
import { DIVIDER_TYPES, assignPresenters, presentingNames } from "../src/ai/team.js";
import { ownersFor, subtopicCountFor } from "../src/ai/subtopics.js";
import { planDeck } from "../src/ai/generate.js";

/**
 * Any team, any length. The model is asked for an even split and is not
 * trusted with it: what each person ends up with is counted here.
 */

test("a brief says in passing how many people there are and how long the talk is", () => {
  const cases = {
    "Renewable energy. We are a group of 11, one slide each": { people: 11, slidesPerMember: 1 },
    "11 people group, each person has to explain a single slide on renewable energy": { people: 11, slidesPerMember: 1 },
    "Our project report as a presentation for 3 people, 2 slides per person": { people: 3, slidesPerMember: 2 },
    "Cyber security ppt, there are 3 people and I want 10 slides": { people: 3, maxSlides: 10 },
    "A 10 slide ppt on tea, I am presenting alone": { maxSlides: 10, solo: true },
    "I am a single person and I want a 10-slide presentation on tea": { maxSlides: 10, solo: true },
    "Tea farming, team of four, 1 to 2 slides each": { people: 4, slidesPerMember: 1 },
    "Tea farming in Assam. 3 people, 10 slides.": { people: 3, maxSlides: 10 },
    "Tea farming in Assam, 10 slides, 3 people": { people: 3, maxSlides: 10 },
    "Tea farming in Assam (4 students 12 slides)": { people: 4, maxSlides: 12 },
    "Tea farming. Three people and 9 slides": { people: 3, maxSlides: 9 },
    "Tea farming in Assam presentation": {},
  };
  for (const [brief, shape] of Object.entries(cases)) assert.deepEqual(askedShape(brief), shape, brief);
});

test("people in the subject are not the people presenting", () => {
  for (const brief of ["How 12 people survived a crash", "A presentation on why one person in five sleeps badly", "Presentation on solo travel in India", "Slides on how 3 million people moved"]) {
    assert.deepEqual(askedShape(brief), {}, brief);
  }
  assert.deepEqual(askedShape("A study of 12 students, presented in 10 slides"), { maxSlides: 10 });
});

test("a sentence that only sets the shape is not researched", () => {
  assert.equal(withoutShape("How tea is farmed in Assam. We are 11 people, one slide each."), "How tea is farmed in Assam.");
  assert.equal(withoutShape("Tea farming for 3 people, 2 slides each"), "Tea farming for 3 people, 2 slides each", "never the subject with it");
  assert.equal(withoutShape("We are 3 people, one slide each."), "We are 3 people, one slide each.", "never nothing");
});

test("a length is slides per person times people, and nobody is left without a slide", () => {
  assert.deepEqual(talkLength({ slidesPerMember: 2, people: 20 }), { total: 40, exact: true });
  assert.deepEqual(talkLength({ maxSlides: 10, slidesPerMember: 2, people: 11 }), { total: 11, exact: true });
  assert.deepEqual(talkLength({ maxSlides: 10, people: 3 }), { total: 10, exact: true });
  assert.deepEqual(talkLength({}), { total: 24, exact: false });
});

test("people who own parts get the same number each; a lone speaker's parts keep their weight", () => {
  assert.deepEqual(partShares([9, 1, 1], { total: 10, owners: ["A", "B", "C"] }), [4, 3, 3]);
  assert.deepEqual(partShares([5, 1, 1, 1, 1], { total: 10, owners: ["A", "A", "B", "B", "C"] }).reduce((a, b) => a + b), 10);
  assert.deepEqual(partShares([4, 3, 2, 1], { total: 10 }), [4, 3, 2, 1]);
  assert.ok(Math.max(...partShares([9, 1, 1, 1], { total: 10 })) <= 5);
});

test("a full part gives up plain lists first, and an empty one is filled from its focus", () => {
  const slides = [
    { type: "title", section: 0 }, { type: "chart", section: 0, purpose: "a" }, { type: "bullets", section: 0, purpose: "b" }, { type: "cards", section: 0, purpose: "c" },
    { type: "closing", section: 0 },
  ];
  const out = shareSlides(slides, { sections: ["One", "Two"], focuses: ["", "Why it matters."], shares: [2, 2] });
  assert.deepEqual(out.map((s) => s.type), ["title", "chart", "cards", "bullets", "cards", "closing"]);
  assert.match(out[3].purpose, /"Two" part: Why it matters/);
  assert.match(shareSlides([], { sections: ["Architecture"], shares: [2], subject: "How Forge is built" })[1].purpose, /RESEARCH NOTES give on the "Architecture" part of "How Forge is built"/);
  assert.deepEqual(slidesPerPart(out, 2), [2, 2]);
});

test("a figure in a part's focus is a guess and is not passed on", () => {
  const [slide] = shareSlides([], { sections: ["Storage"], focuses: ["Battery costs fell 80%."], shares: [1] });
  assert.doesNotMatch(slide.purpose, /80/);
});

test("short parts get no opening slide of their own", () => {
  assert.equal(earnDividers(11, 11), false);
  assert.equal(earnDividers(10, 3), true);
  assert.equal(earnDividers(5, 1), false);
});

test("a short solo talk has few parts, and a saved team stays out of it", () => {
  const identity = { mode: "solo", team: { members: [{ name: "A", presenting: true }, { name: "B", presenting: true }] } };
  assert.deepEqual(presentingNames(identity), []);
  assert.equal(subtopicCountFor({ mode: "solo", identity, maxSlides: 10 }), 4);
  assert.equal(subtopicCountFor({ mode: "solo", identity, maxSlides: 3 }), 1);
});

test("a head count without names numbers the presenters", () => {
  assert.deepEqual(presentingNames({ team: { size: 3, members: [{ name: "Asha", presenting: true }] } }), ["Asha", "Presenter 2", "Presenter 3"]);
  assert.deepEqual(presentingNames({ team: { size: 2, members: ["A", "B", "C"].map((name) => ({ name, presenting: true })) } }), ["Presenter 1", "Presenter 2"]);
});

const TYPES = ["bullets", "cards", "timeline", "definition", "process", "takeaway"];
// An outline that is even, all on its first part, far too short or far too long.
const outline = (kind, parts) => async ({ schema }) => {
  const cap = schema.properties.slides.maxItems;
  const want = { short: 3, over: cap + 6 }[kind] ?? Math.max(parts, 10);
  const slides = Array.from({ length: want }, (_, i) => ({
    type: TYPES[i % 6], purpose: `Point ${i} about topic ${i}.`,
    section: kind === "even" ? Math.floor((i * parts) / want) : Math.max(0, i - (want - parts)),
  }));
  return { data: { title: "D", sections: [], slides: [{ type: "title", purpose: "Open.", section: 0 }, ...slides, { type: "closing", purpose: "End.", section: parts - 1 }] } };
};

test("every team and length comes out even, whatever the outline was", async () => {
  const cases = [
    { people: 11, slidesPerMember: 1, each: Array(11).fill(1) },
    { people: 11, slidesPerMember: 2, each: Array(11).fill(2) },
    { people: 20, slidesPerMember: 2, each: Array(20).fill(2) },
    { people: 11, maxSlides: 10, each: Array(11).fill(1) },
    { people: 3, maxSlides: 10, each: [4, 3, 3] },
    { people: 3, slidesPerMember: 1, each: [1, 1, 1] },
    { people: 3, slidesPerMember: 3, each: [3, 3, 3] },
    { people: 3, maxSlides: 10, parts: 5, each: [4, 3, 3] },
    { people: 4, maxSlides: 8, parts: 2, each: [2, 2, 2, 2] },
    { people: 0, maxSlides: 10, each: [10] },
    { people: 0, maxSlides: 3, each: [3] },
  ];
  for (const { people, slidesPerMember = null, maxSlides = 24, parts, each } of cases) {
    const mode = people ? "team" : "solo";
    const identity = { mode, team: { size: people } };
    const names = presentingNames(identity);
    const count = subtopicCountFor({ mode, identity, subtopicCount: parts, maxSlides });
    const sections = Array.from({ length: count }, (_, i) => `Part ${i + 1}`);
    const owners = names.length && names.length <= count ? ownersFor(sections, names) : null;
    for (const kind of ["even", "lopsided", "short", "over"]) {
      const { plan } = await planDeck({ brief: "Tea", identity, maxSlides, slidesPerMember, sections, owners, chat: outline(kind, count) });
      const { slides } = assignPresenters({ slides: plan.slides }, identity, slidesPerMember, plan.owners ?? null);
      const spoken = slides.filter((s) => !DIVIDER_TYPES.has(s.type)).map((s) => s.presenter ?? "one");
      const got = [...new Set(spoken)].map((name) => spoken.filter((x) => x === name).length);
      assert.deepEqual(got, each, `${people} people, ${maxSlides} slides, ${slidesPerMember} each, ${kind}`);
      assert.equal(spoken.filter((x, i) => x !== spoken[i - 1]).length, each.length, "each person speaks once");
    }
  }
});

test("a length somebody chose is reached, in the parts that have least", () => {
  const slide = (section, type = "cards") => ({ type, section, purpose: "p" });
  const plan = [slide(0, "title"), slide(0, "section"), slide(0), slide(0), slide(1, "section"), slide(1), slide(1, "closing")];
  const out = fillTo(plan, { sections: ["One", "Two"], total: 6 });
  assert.deepEqual(slidesPerPart(out, 2), [3, 3]);
  assert.equal(out.at(-1).type, "closing");
  assert.deepEqual(out.map((s) => s.section), [0, 0, 0, 0, 0, 1, 1, 1, 1, 1]);
  assert.equal(fillTo(plan, { sections: ["One", "Two"], total: 3 }), plan);
});

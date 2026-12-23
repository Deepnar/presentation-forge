import { test } from "node:test";
import assert from "node:assert/strict";
import { ensureStructuralSlides, normalisePlanSections, trimContentToBudget, mintContentSlides, placeholderFor, planTypeMaxLength } from "../src/ai/generate.js";
import { deckSchema } from "../src/ai/catalog.js";
import { distributePresenters, DIVIDER_TYPES } from "../src/ai/team.js";
import { validateDeck } from "../src/validate.js";

const content = (section) => ({ type: "bullets", section, purpose: "a point" });

/** planDeck's post-processing, replayed here without a model. */
function finalize(slides, sections, contentCap, mint = {}) {
  let out = normalisePlanSections(slides);
  if (out.length && out[0].type !== "title") out.unshift({ type: "title", purpose: "Open the deck.", section: 0 });
  out = trimContentToBudget(out, contentCap);
  out = mintContentSlides(out, sections, contentCap, mint);
  return ensureStructuralSlides(out, sections);
}

test("ensureStructuralSlides opens the deck with a title", () => {
  const out = ensureStructuralSlides([content(0), content(0)], ["Intro"]);
  assert.equal(out[0].type, "title");
  assert.equal(out[0].section, 0);
});

test("ensureStructuralSlides adds one divider per content-bearing section, placed before its first content slide", () => {
  const out = ensureStructuralSlides([
    content(0), content(0),
    content(1), content(1), content(1),
  ], ["A", "B"]);
  assert.deepEqual(out.map((s) => s.type), ["title", "section", "bullets", "bullets", "section", "bullets", "bullets", "bullets", "closing"]);
  assert.deepEqual(out.map((s) => s.section), [0, 0, 0, 0, 1, 1, 1, 1, 1]);
});

test("ensureStructuralSlides ends with a closing slide", () => {
  const out = ensureStructuralSlides([content(0)], ["A"]);
  assert.equal(out[out.length - 1].type, "closing");
});

test("ensureStructuralSlides does not duplicate an existing section opener", () => {
  const given = [
    { type: "title", section: 0 },
    { type: "section", section: 0, purpose: "open" },
    content(0),
    { type: "closing", section: 0 },
  ];
  const out = ensureStructuralSlides(given, ["A"]);
  assert.equal(out.filter((s) => s.type === "section").length, 1, "one opener, not two");
  assert.equal(out.filter((s) => s.type === "closing").length, 1);
});

test("ensureStructuralSlides skips a named-but-empty section — no blank page", () => {
  const out = ensureStructuralSlides([content(0), content(1)], ["A", "B", "C"]);
  const secTypes = out.filter((s) => s.type === "section").length;
  assert.equal(secTypes, 2, "dividers only for sections 0 and 1, never the empty section 2");
});

test("normalisePlanSections gives an unindexed divider the section it opens", () => {
  const out = normalisePlanSections([
    { type: "title", section: 0, purpose: "open" },
    { type: "section", purpose: "Announce Part One." },
    content(0),
    { type: "section", purpose: "Announce Part Two." },
    content(1),
  ]);
  assert.deepEqual(out.map((s) => s.section), [0, 0, 0, 1, 1]);
});

test("an unindexed divider does not earn the part a second, generic opener", () => {
  // The model states what the part argues and omits the index; the structure
  // pass matches openers BY index, so without normalisation it saw no opener
  // for section 0 and inserted its own — two dividers, back to back.
  const given = [
    { type: "title", section: 0, purpose: "open" },
    { type: "section", purpose: "Announce Part One: buses as grid assets." },
    content(0), content(0),
    { type: "section", purpose: "Announce Part Two: equity first." },
    content(1), content(1),
  ];
  const out = finalize(given, ["Grid Opportunity", "Equity"], 8);
  assert.equal(out.filter((s) => s.type === "section").length, 2, "one opener per part");
  assert.deepEqual(
    out.filter((s) => s.type === "section").map((s) => s.purpose),
    ["Announce Part One: buses as grid assets.", "Announce Part Two: equity first."],
    "the model's own opener survives, not a generic replacement",
  );
});

test("normalisePlanSections carries the previous section onto unindexed content", () => {
  const out = normalisePlanSections([
    { type: "title", section: 0, purpose: "open" },
    content(1),
    { type: "bullets", purpose: "a point with no index" },
  ]);
  assert.deepEqual(out.map((s) => s.section), [0, 1, 1]);
});

test("normalisePlanSections defaults to section 0 when nothing states one", () => {
  const out = normalisePlanSections([
    { type: "bullets", purpose: "a point" },
    { type: "closing", purpose: "close" },
  ]);
  assert.deepEqual(out.map((s) => s.section), [0, 0]);
});

test("every slide type is spellable in a plan — the grammar caps `type` by length", async () => {
  // Constrained decoding masks the token that would exceed a maxLength, so a
  // type name longer than the cap cannot be emitted at all: decoding stops
  // mid-name, the truncated string matches no known type, and planDeck's
  // coercion turns it into `bullets`. Silently, and for the life of the type.
  //
  // At a flat 16 that was true of THREE: `metric-comparison` (17),
  // `layered-architecture` (20) and `illustrated-points` (18). The first two
  // had never once been plannable and nothing said so — a planner that never
  // chooses a type looks like taste.
  const types = (await deckSchema()).definitions.slide.properties.type.enum;
  const longest = types.reduce((a, b) => (b.length > a.length ? b : a));
  assert.ok(
    planTypeMaxLength(types) >= longest.length,
    `the cap must fit "${longest}" (${longest.length} chars)`,
  );
});

test("trimContentToBudget drops trailing content slides, never dividers", () => {
  const given = [
    { type: "title", section: 0 },
    content(0), content(0), content(0),
    { type: "closing", section: 0 },
  ];
  const out = trimContentToBudget(given, 2);
  assert.equal(out.filter((s) => !DIVIDER_TYPES.has(s.type)).length, 2, "content cut to budget");
  assert.equal(out[0].type, "title", "structure survives");
  assert.equal(out[out.length - 1].type, "closing", "structure survives");
  assert.deepEqual(out.map((s) => s.type), ["title", "bullets", "bullets", "closing"]);
});

test("trimContentToBudget leaves a deck already within budget untouched", () => {
  const given = [content(0), content(1)];
  assert.deepEqual(trimContentToBudget(given, 5), given);
});

test("finalize on an over-produced team deck: 11 members × 1-per-member, 11 max → exactly 11 content slides + structure", () => {
  // The model overshoots: 16 content slides across 8 sections. After the cap
  // trims to 11 and structure is enforced, the plan must be title + 8 section
  // dividers + 11 content + closing — and every one of the 11 members gets
  // exactly one content slide at generation.
  const overshot = Array.from({ length: 16 }, (_, i) => content(i % 8));
  const sections = Array.from({ length: 8 }, (_, i) => `Part ${i + 1}`);
  const plan = finalize(overshot, sections, 11);

  const contentSlides = plan.filter((s) => !DIVIDER_TYPES.has(s.type));
  const names = Array.from({ length: 11 }, (_, i) => `M${i + 1}`);
  const assignment = distributePresenters(plan, names, { slidesPerMember: 1 });

  assert.equal(contentSlides.length, 11, "content capped at the 11-slide budget");
  assert.equal(plan[0].type, "title");
  assert.equal(plan.filter((s) => s.type === "section").length, 8, "every part opens with a divider");
  assert.equal(plan[plan.length - 1].type, "closing");
  const counts = names.map((name) => assignment.filter((p) => p === name).length);
  assert.deepEqual(counts, names.map(() => 1), "every member exactly one content slide");
});

test("finalize on an under-produced team deck: 9 content slides for 11 members mint up to exactly 11, one per member, closing last", () => {
  const under = Array.from({ length: 9 }, (_, i) => content(i % 3));
  const plan = finalize(under, ["A", "B", "C"], 11, { members: 11, slidesPerMember: 1 });
  const names = Array.from({ length: 11 }, (_, i) => `M${i + 1}`);
  const assignment = distributePresenters(plan, names, { slidesPerMember: 1 });

  const contentSlides = plan.filter((s) => !DIVIDER_TYPES.has(s.type));
  assert.equal(contentSlides.length, 11, "9 under-produced slides mint up to the 11-slide budget");
  assert.equal(plan[plan.length - 1].type, "closing", "closing still ends the deck");
  const counts = names.map((name) => assignment.filter((p) => p === name).length);
  assert.deepEqual(counts, names.map(() => 1), "every member exactly one content slide");
});

test("finalize on the reported failure: 10 content slides across 8 sections, 11 members × 1 → the missing 11th content slide is minted so the LAST member is never stranded", () => {
  // The observed defect: 8 sections, 10 content slides, 11 presenting members —
  // the deck jumped from member 10's slide straight to the closing, and member
  // 11 (Dhwani) presented nothing.
  const natural = Array.from({ length: 10 }, (_, i) => content(i % 8));
  const sections = Array.from({ length: 8 }, (_, i) => `Part ${i + 1}`);
  const plan = finalize(natural, sections, 11, { members: 11, slidesPerMember: 1 });
  const names = Array.from({ length: 11 }, (_, i) => `M${i + 1}`);
  const assignment = distributePresenters(plan, names, { slidesPerMember: 1 });

  const contentSlides = plan.filter((s) => !DIVIDER_TYPES.has(s.type));
  assert.equal(contentSlides.length, 11, "one content slide per presenting member");
  const counts = names.map((name) => assignment.filter((p) => p === name).length);
  assert.deepEqual(counts, names.map(() => 1), "every member including the last presents exactly one slide");
  assert.equal(plan[plan.length - 1].type, "closing", "closing is last, after the final member's slide");
});

test("mintContentSlides without a briefing target still gives every member at least one when members exceed content", () => {
  const under = Array.from({ length: 3 }, (_, i) => content(i));
  const plan = finalize(under, ["A", "B", "C"], 24, { members: 5, slidesPerMember: null });
  const names = Array.from({ length: 5 }, (_, i) => `M${i + 1}`);
  const assignment = distributePresenters(plan, names);

  const contentSlides = plan.filter((s) => !DIVIDER_TYPES.has(s.type));
  assert.equal(contentSlides.length, 5, "3 natural content slides mint up to one per member");
  const counts = names.map((name) => assignment.filter((p) => p === name).length);
  for (const c of counts) assert.ok(c >= 1, `every member gets at least one (got ${counts.join(",")})`);
});

test("mintContentSlides never exceeds the budget when the team is bigger than the cap", () => {
  const under = Array.from({ length: 4 }, (_, i) => content(i));
  const plan = finalize(under, ["A", "B", "C"], 6, { members: 11, slidesPerMember: 1 });
  const contentSlides = plan.filter((s) => !DIVIDER_TYPES.has(s.type));
  assert.equal(contentSlides.length, 6, "a mint is bounded by the content cap, not the team");
});

test("placeholderFor keeps a failed content slide as a validating bullets slide", async () => {
  const spec = { type: "roadmap", section: 2, purpose: "Show the phased path to cost parity: scale manufacturing, raise efficiency, extend stack life." };
  const p = placeholderFor(spec);
  assert.equal(p.type, "bullets");
  assert.equal(p.section, 2);
  const { ok } = await validateDeck({ title: "T", slides: [p] });
  assert.ok(ok, "placeholder must validate — a dropped slide would break the promised member count");
});

test("placeholderFor keeps a failed DIVIDER spec a divider, never a content slide", async () => {
  for (const type of ["title", "section", "closing", "epigraph"]) {
    const p = placeholderFor({ type, section: 0, purpose: "Open the deck." });
    assert.ok(DIVIDER_TYPES.has(p.type), `${type} placeholder stays a divider`);
    assert.notEqual(p.type, "bullets");
    const { ok } = await validateDeck({ title: "T", slides: [p] });
    assert.ok(ok, `${type} placeholder must validate`);
  }
});

test("an agenda is front matter: the first divider follows it, never precedes it", () => {
  // The plan a model actually produced: title, agenda, then content, with no
  // section divider of its own. Counting the agenda as section 0's first
  // content slide put the divider in front of it, so the deck announced a part
  // before saying what the parts were.
  const out = ensureStructuralSlides([
    { type: "title", section: 0 },
    { type: "agenda", section: 0 },
    content(0),
    content(1),
  ], ["Intro", "Next"]);
  const types = out.map((s) => s.type);
  assert.equal(types[0], "title");
  assert.equal(types[1], "agenda");
  assert.equal(types[2], "section", `divider must follow the agenda, got ${types.join(" -> ")}`);
  assert.ok(types.indexOf("agenda") < types.indexOf("section"));
});

test("a section carrying only front matter gets no divider of its own", () => {
  // A divider for a part whose only slide is the agenda is a page announcing
  // nothing — the same reason a named-but-empty section gets none.
  const out = ensureStructuralSlides([
    { type: "title", section: 0 },
    { type: "agenda", section: 0 },
    content(1),
  ], ["Front", "Real"]);
  const sec0Dividers = out.filter((s) => s.type === "section" && s.section === 0);
  assert.equal(sec0Dividers.length, 0, out.map((s) => `${s.type}:${s.section}`).join(" -> "));
  assert.ok(out.some((s) => s.type === "section" && s.section === 1));
});

/* --------------------------------------------------- illustrated seating */

import { seatIllustratedBeats } from "../src/ai/generate.js";

/**
 * Asked rather than assigned, this does not happen. Across seven planning
 * samples and three promptings, a local qwen3.6 chose `illustrated-points`
 * ZERO times when the type was merely described — it reaches for chart,
 * compare and stats because that is what the research supports. Told to
 * "include two or three" it complied and the deck's variety collapsed from 17
 * distinct types to 10, with up to seven charts.
 */

const beat = (type, section, purpose) => ({ type, section, purpose });

test("a showable list beat gets a seat for a picture", () => {
  const out = seatIllustratedBeats([
    beat("title", 0, "open"),
    beat("bullets", 0, "Show how the charging depot handles a fleet overnight."),
  ]);
  assert.equal(out[1].type, "illustrated-points");
});

test("an abstract beat is left alone — a narrower column for nothing is a loss", () => {
  const out = seatIllustratedBeats([
    beat("bullets", 0, "Explain why the tariff structure decides financial viability."),
  ]);
  assert.equal(out[0].type, "bullets", "no showable subject, no seat");
});

test("types that are not list-shaped are never converted", () => {
  const given = [
    beat("chart", 0, "Plot charger deployment across the depot fleet."),
    beat("compare", 1, "Contrast two vehicle charging strategies."),
    beat("section", 2, "Open the part on equipment."),
  ];
  assert.deepEqual(seatIllustratedBeats(given).map((s) => s.type), ["chart", "compare", "section"]);
});

test("seats spread across sections and stay bounded", () => {
  const given = [
    beat("bullets", 0, "The bus depot at night."),
    beat("bullets", 0, "Another vehicle in the same depot."),
    beat("bullets", 1, "The charger hardware on site."),
    beat("bullets", 2, "The battery module itself."),
    beat("bullets", 3, "The grid substation equipment."),
  ];
  const out = seatIllustratedBeats(given, { max: 3 });
  const seated = out.filter((s) => s.type === "illustrated-points");
  assert.equal(seated.length, 3, "capped");
  assert.equal(new Set(seated.map((s) => s.section)).size, 3, "one per section");
  assert.equal(out[1].type, "bullets", "the second beat in section 0 is left alone");
});

test("a deck with nothing showable gets no seats at all", () => {
  const given = [
    beat("bullets", 0, "Define the policy framework and its scope."),
    beat("numbered-list", 1, "Sequence the tariff reforms required."),
  ];
  assert.deepEqual(seatIllustratedBeats(given).map((s) => s.type), ["bullets", "numbered-list"]);
});

test("fixed sections survive planning: labels kept, indexes clamped, every part covered", async () => {
  const { planDeck } = await import("../src/ai/generate.js");
  const chat = async () => ({
    model: "stub",
    data: {
      title: "T",
      sections: ["X", "Y"],
      slides: [
        { type: "bullets", section: 0, purpose: "First point about cells." },
        { type: "bullets", section: 5, purpose: "Way out of range." },
        { type: "cards", section: 1, purpose: "Second part point." },
      ],
    },
  });
  const identity = { team: { members: [{ name: "A", presenting: true }, { name: "B", presenting: true }] } };
  const { plan } = await planDeck({
    brief: "Cells", identity, research: "", maxSlides: 24,
    sections: ["Intro", "Cells", "Grid", "Close"],
    owners: ["A", "A", "B", "B"],
    chat,
  });
  assert.deepEqual(plan.sections, ["Intro", "Cells", "Grid", "Close"]);
  assert.deepEqual(plan.owners, ["A", "A", "B", "B"]);
  for (const s of plan.slides) assert.ok(s.section >= 0 && s.section <= 3, JSON.stringify(s));
  const contentSecs = new Set(plan.slides.filter((s) => !DIVIDER_TYPES.has(s.type)).map((s) => s.section));
  assert.deepEqual([...contentSecs].sort(), [0, 1, 2, 3]);
  assert.equal(plan.slides[0].type, "title");
  assert.equal(plan.slides[plan.slides.length - 1].type, "closing");
});

test("an outline answers every part of the brief", async () => {
  const { planDeck } = await import("../src/ai/generate.js");
  const how = Array.from({ length: 8 }, (_, i) => ({ type: "bullets", section: 0, purpose: `Mechanism ${i}.`, ...(i < 6 ? { answers: "A" } : { answers: "none" }) }));
  const run = async (second, maxSlides = 24) => {
    const seen = [];
    const chat = async ({ messages }) => {
      seen.push(messages.at(-1).content);
      return { model: "stub", data: { title: "T", sections: ["Design"], slides: seen.length > 1 ? second : how } };
    };
    const { plan } = await planDeck({ brief: "How bridges survive earthquakes, and which designs have worked", maxSlides, chat });
    assert.equal(plan.slides.some((s) => "answers" in s), false, "the bookkeeping stays out of the plan");
    return { seen, content: plan.slides.filter((s) => /Mechanism|Rion|Answer this/.test(s.purpose)) };
  };
  const better = await run([...how, { type: "cards", section: 0, purpose: "Rion-Antirion slid and stood.", answers: "B" }]);
  assert.equal(better.seen.length, 2);
  assert.match(better.seen[0], /THE BRIEF ASKS\nA\. How bridges survive earthquakes\nB\. which designs have worked/);
  assert.match(better.seen[1], /all but skipped this part of the brief[^]*: which designs have worked/);
  assert.match(better.content.at(-1).purpose, /Rion/);
  const stubborn = await run(how);
  assert.equal(stubborn.content.length, 9);
  assert.match(stubborn.content.at(-1).purpose, /Answer this part of the brief[^]*which designs have worked/);
  const full = await run(how, 8);
  assert.equal(full.content.length, 8, "at the limit it takes the place of a slide that answers nothing");
  assert.match(full.content.at(-1).purpose, /which designs have worked/);
});

test("an outline comes near the length asked for, on charts it can fill, with no empty part", async () => {
  const { planDeck, spareCharts, withoutEmptySections } = await import("../src/ai/generate.js");
  const beats = (n, type = "bullets") => Array.from({ length: n }, (_, i) => ({ type, section: 0, purpose: `Point ${i} of it.` }));
  const seen = [];
  const chat = async ({ messages }) => {
    seen.push(messages.at(-1).content);
    return { model: "stub", data: { title: "T", sections: ["One", "Never used"], slides: beats(seen.length > 1 ? 12 : 5) } };
  };
  const { plan } = await planDeck({ brief: "It", maxSlides: 16, chat });
  assert.match(seen[1], /It had 5 content slides\. Plan about 16, and no fewer than 10/);
  assert.equal(seen.length, 2);
  assert.equal(plan.slides.filter((s) => /^Point/.test(s.purpose)).length, 12);
  assert.deepEqual(plan.sections, ["One"]);

  const charts = beats(8, "chart").map((s, i) => (i === 6 ? { ...s, purpose: "Downtime falls 40.3%." } : { ...s, purpose: "Shows how effective it is." }));
  assert.deepEqual(spareCharts(charts).map((s) => s.type).filter((t) => t === "chart").length, 2);
  assert.equal(spareCharts(charts)[6].type, "chart", "the one with a figure stays");

  const out = withoutEmptySections([{ type: "title", section: 0 }, { type: "cards", section: 0 }, { type: "section", section: 1 }, { type: "cards", section: 2 }, { type: "closing", section: 3 }], ["A", "B", "C", "D"]);
  assert.deepEqual(out.sections, ["A", "C"]);
  assert.deepEqual(out.slides.map((s) => [s.type, s.section]), [["title", 0], ["cards", 0], ["cards", 1], ["closing", 1]]);
});

test("the parts of a brief are read from its own words", async () => {
  const { briefAsks } = await import("../src/ai/generate.js");
  assert.deepEqual(briefAsks("How bridges are designed to survive earthquakes, and which designs have worked"), ["How bridges are designed to survive earthquakes", "which designs have worked"]);
  assert.deepEqual(briefAsks("How solid-state batteries work and why they matter for electric vehicles?"), ["How solid-state batteries work", "why they matter for electric vehicles"]);
  assert.deepEqual(briefAsks("Urban heat: measuring heat, cooling streets, and who pays"), ["measuring heat", "cooling streets", "who pays"]);
  assert.deepEqual(briefAsks("How cities can cool: causes, health impact, and what to do first"), ["causes", "health impact", "what to do first"]);
  assert.deepEqual(briefAsks("Cover these:\n- the causes of it\n- the cost of it"), ["the causes of it", "the cost of it"]);
  for (const one of ["Perovskite solar cell stability challenges", "Supply and demand", "Search and rescue: a history", "", "Long. ".repeat(80)]) assert.deepEqual(briefAsks(one), [], one);
});

test("an agenda or a closing in the wrong place is put right, and nothing follows the closing", async () => {
  const { planDeck } = await import("../src/ai/generate.js");
  const point = (i, answers) => ({ type: "bullets", section: 1, purpose: `Point ${i}.`, answers });
  const chat = async () => ({ model: "stub", data: { title: "T", sections: ["Empty", "Full"], slides: [
    { type: "title", purpose: "Open.", section: 0 }, { type: "section", purpose: "Opens nothing.", section: 0 },
    ...Array.from({ length: 8 }, (_, i) => point(i, "A")), { type: "closing", purpose: "Close.", section: 1 }, { type: "agenda", purpose: "The way.", section: 0, answers: "none" },
  ] } });
  const { plan } = await planDeck({ brief: "How it works, and which ones worked", maxSlides: 12, chat });
  assert.deepEqual(plan.sections, ["Full"]);
  assert.deepEqual(plan.slides.slice(0, 3).map((s) => s.type), ["title", "agenda", "section"]);
  assert.ok(plan.slides.some((s) => /which ones worked/.test(s.purpose)));
  assert.equal(plan.slides.filter((s) => !["title", "section", "closing"].includes(s.type)).length, 12, "twelve were asked for");
  assert.equal(plan.slides.at(-1).type, "closing");
});

test("a second asking that fails leaves the first outline standing", async () => {
  const { planDeck } = await import("../src/ai/generate.js");
  let calls = 0;
  const chat = async () => {
    if (++calls > 1) throw new Error("host went away");
    return { model: "stub", data: { title: "T", sections: ["One"], slides: [{ type: "bullets", section: 0, purpose: "The point." }] } };
  };
  const { plan } = await planDeck({ brief: "It", maxSlides: 16, chat });
  assert.equal(calls, 2);
  assert.ok(plan.slides.some((s) => s.purpose === "The point."));
});

test("a part of the brief the outline skipped opens its own section, where the brief has it", async () => {
  const { coverAsks } = await import("../src/ai/generate.js");
  const slides = [{ type: "title", section: 0 }, { type: "section", section: 0 }, { type: "cards", section: 0, answers: 1 }, { type: "cards", section: 1, answers: 2 }, { type: "closing", section: 1 }];
  const out = coverAsks(slides, ["causes", "health impact", "what to do first"], 9, ["Health", "Action"]);
  assert.deepEqual(out.sections, ["Causes", "Health", "Action"]);
  assert.deepEqual(out.slides.map((s) => [s.type, s.section]), [["title", 0], ["cards", 0], ["section", 1], ["cards", 1], ["cards", 2], ["closing", 2]]);
  assert.match(out.slides[1].purpose, /: causes$/);
  const last = coverAsks([slides[0], { type: "cards", section: 0, answers: 0 }, { type: "closing", section: 0 }], ["causes", "health impact"], 9, ["Causes"]);
  assert.deepEqual(last.sections, ["Causes", "Health impact"]);
  assert.deepEqual(last.slides.map((s) => [s.type, s.section]), [["title", 0], ["cards", 0], ["cards", 1], ["closing", 1]]);
  const first = coverAsks([{ type: "title", section: 0 }, { type: "cards", section: 0, answers: 1 }], ["how it works", "which ones worked"], 16, ["One"]);
  assert.deepEqual(first.sections, ["One"], "a question names no section");
  assert.match(first.slides[1].purpose, /how it works/, "and still goes where the brief has it");
  assert.equal(coverAsks(slides, ["causes", "health impact", "what to do first"], 16, ["Health", "Action"]).slides.filter((s) => /: causes$/.test(s.purpose)).length, 2, "two slides where there is room");
});

test("a section's slides stay together, and a divider inside its own part becomes a slide or goes", async () => {
  const { inSectionOrder } = await import("../src/ai/generate.js");
  const s = (type, section, purpose = "A claim.") => ({ type, section, purpose });
  const out = inSectionOrder([s("title", 0), s("bullets", 0), s("section", 0, "Explain that nights are warmer."), s("section", 1, "Open the part."), s("cards", 1),
    s("section", 2, "Open."), s("cards", 2), s("section", 2, "Introduce the last part."), s("chart", 1), s("takeaway", 0), s("closing", 2)]);
  assert.deepEqual(out.map((x) => `${x.type}${x.section}`), ["title0", "bullets0", "cards0", "section1", "cards1", "chart1", "section2", "cards2", "takeaway0", "closing2"]);
});

test("plain lists are one slide in four at most, and never two running", async () => {
  const { spareLists } = await import("../src/ai/generate.js");
  const out = spareLists(Array.from({ length: 12 }, () => content(0))).map((s) => s.type);
  assert.equal(out.filter((t) => t === "bullets").length, 3);
  assert.equal(out.some((t, i) => t === out[i - 1]), false, out.join(" "));
});

test("notes full of figures get a slide that shows them", async () => {
  const { withFigures } = await import("../src/ai/generate.js");
  const notes = "Cool roofs cut heat by 2.5 C and 31%, trees by 4.1 C and 12%, 900 people, 45 km.";
  const deck = [{ type: "title", purpose: "Open." }, content(0), { type: "cards", section: 1, purpose: "Cool roofs reduce indoor temperatures." }];
  assert.deepEqual(withFigures(deck, notes).map((s) => s.type), ["title", "bullets", "stats"]);
  assert.equal(withFigures(deck, "No figures here."), deck);
  const charted = [...deck, { type: "chart", section: 1, purpose: "Shows it." }];
  assert.equal(withFigures(charted, notes), charted, "one that has them is left alone");
});

test("a slide's purpose does not carry the letters of the brief's parts", async () => {
  const { withoutLetters } = await import("../src/ai/generate.js");
  assert.equal(withoutLetters("Introduce the root causes of UHI as asked in part A of the brief."), "Introduce the root causes of UHI.");
  assert.equal(withoutLetters("Quantify the temperature gap asked about in part B."), "Quantify the temperature gap.");
  assert.equal(withoutLetters("Introduce the cooling methods question from part C of the brief."), "Introduce the cooling methods.");
  assert.equal(withoutLetters("Highlight the health threat framed in the brief's part B."), "Highlight the health threat.");
  assert.equal(withoutLetters("Address part D of the brief \u2014 the single best first step."), "The single best first step.");
  for (const kept of ["Show the part a city plays in cooling.", "Vitamin B matters in part because of heat."]) assert.equal(withoutLetters(kept), kept);
});

test("a subtitle over its cap costs a clause, never the deck", async () => {
  const { generateDeck, endsWithin } = await import("../src/ai/generate.js");
  const long = "A comprehensive analysis of renewable energy growth from 2016 to 2023, covering capacity trends, policy frameworks, and the future outlook across all major technologies.";
  assert.equal(endsWithin(long, 140), "A comprehensive analysis of renewable energy growth from 2016 to 2023, covering capacity trends, policy frameworks");
  assert.equal(endsWithin("Short.", 140), "Short.");
  const plan = { title: "D", subtitle: long, sections: ["S"], slides: [{ type: "title", purpose: "Open.", section: 0 }, { type: "bullets", purpose: "Sales.", section: 0 }] };
  const r = await generateDeck({ brief: "", plan, research: "", chat: async ({ schema }) => {
    const type = schema.properties.ops.items.properties.slide.properties.type.enum[0];
    return { data: { ops: [{ op: "append_slide", slide: type === "title" ? { type, headline: "D" } : { type, headline: "Sales", bullets: ["One.", "Two.", "Three.", "Four."] } }] } };
  } });
  assert.deepEqual(r.deck.slides.map((s) => s.type), ["title", "bullets"]);
  assert.ok(r.deck.subtitle.length <= 140);
});

test("a planned source list is dropped, and a purpose's guessed figure is called off", async () => {
  const { planDeck } = await import("../src/ai/generate.js");
  const { plan } = await planDeck({ brief: "Tea farming", identity: {}, research: "Tea farms in Assam employ many people and sold 40% more in 2021.", maxSlides: 3, sections: ["Trade"], chat: async () => ({ data: { title: "Tea", slides: [
    { type: "title", section: 0, purpose: "Open." }, { type: "cards", section: 0, purpose: "Sales in Assam rose 40%." }, { type: "timeline", section: 0, purpose: "Exports hit $18.6B." },
    { type: "references", section: 0, purpose: "List the papers." }, { type: "closing", section: 0, purpose: "End." },
  ] } }) });
  assert.ok(!plan.slides.some((s) => s.type === "references"));
  assert.equal(plan.slides.filter((s) => !DIVIDER_TYPES.has(s.type)).length, 3);
  assert.equal(plan.slides[1].purpose, "Sales in Assam rose 40%.");
  assert.match(plan.slides[2].purpose, /Do not state \$18\.6: the research does not give it/);
});

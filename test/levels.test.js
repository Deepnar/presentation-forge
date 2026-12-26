import { test } from "node:test";
import assert from "node:assert/strict";
import { cutSentences, lostDoubt, strayLines, unfinishedLines, wholeSentences, withSigns } from "../src/ai/coherence.js";
import { LEVELS, LEVEL_KEYS, WRITTEN_FOR, amountNote, factsWanted, isLevel, levelNote, levelSaid, pagesForLevel, readingGrade, seekWords, shapeNote, tooHard, wantsPapers } from "../packages/brief/levels.js";
import { pipelineArgs, setField, withDefaults } from "../packages/brief/brief.js";
import { leansOn, thinkTalk, unsaid } from "../src/ai/talk.js";
import { readPages } from "../src/ai/standing.js";
import { coverLine, endsWithin } from "../src/ai/generate.js";
import { straighten } from "../src/ai/slideshape.js";
import { validateDeck } from "../src/validate.js";
import { writeSlideScript } from "../src/ai/script.js";
import { diversityFollowups, expandQueries, pagesOnTopic } from "../src/ai/research.js";

test("a level is named by what people know, never by a school year", () => {
  for (const { label, hint } of Object.values(LEVELS)) assert.doesNotMatch(`${label} ${hint}`, /\b(?:grade|class|school|college|university|year|degree)\b/i);
  assert.equal(isLevel("deep"), true);
  assert.equal(isLevel("toString"), false);
  assert.equal(levelNote("nonsense"), "");
});

test("who will hear it is read from plain words, and not guessed from none", () => {
  const said = { "slides on volcanoes for class 3": "curious", "for my 6 year old": "curious", "introduction to tides for parents": "new", "for 9th standard": "new",
    "my final year project viva": "deep", "an M.Tech seminar": "deep", "a pitch for our investors": "decide", "for the board": "decide" };
  for (const [words, level] of Object.entries(said)) assert.equal(levelSaid(words), level, words);
  for (const words of ["slides on tides", "for my class", "a deck on asset classes"]) assert.equal(levelSaid(words), null, words);
});

test("hard words are measured for the two plain levels only, and the subject's own are let pass", () => {
  const hard = ["Evapotranspiration from vegetated surfaces reduces ambient temperature through latent heat flux.", "Municipal implementation necessitates intersectoral coordination."];
  const easy = ["Trees are like big umbrellas for the street.", "They drink water and breathe it out, and that cools the air."];
  assert.ok(readingGrade(hard) > 15 && readingGrade(easy) < 5);
  assert.match(tooHard(hard, "curious"), /evapotranspiration/);
  assert.equal(tooHard(easy, "curious"), null);
  assert.equal(tooHard(hard, "deep"), null);
  assert.equal(tooHard(["Photosynthesis is how a leaf makes food.", "Photosynthesis needs sun, air and water."], "curious", "photosynthesis"), null);
  assert.equal(readingGrade(["Too short"]), null);
});

test("the level goes with the brief to the deck and to the report", () => {
  const u = setField(withDefaults({ words: "", documents: [], fields: { topic: { value: "Tides", from: "said" } } }), "level", "decide");
  const { deck, report } = pipelineArgs(u);
  assert.equal(deck.level, "decide");
  assert.equal(report.level, "decide");
  assert.equal(setField(u, "level", "grade 3").fields.level, undefined);
});

const calls = [];
const chat = async (call) => {
  calls.push(call.messages.map((m) => m.content).join("\n"));
  const props = call.schema.properties;
  if (props.parts) return { data: { title: "Tides", question: "Why do tides rise?", answer: "The moon pulls tides up.", parts: [{ title: "The pull", answers: "Why tides rise", leads: "", points: [{ says: "The moon pulls the tides up towards itself" }] }] } };
  if (props.words) return { data: { words: "The moon pulls the sea. That is why the water climbs up the beach, and then goes away again." } };
  return { data: {} };
};

test("the talk is thought through for its level, keeps it, and the script is told", async () => {
  const { talk } = await thinkTalk({ brief: "Tides", pages: [], total: 1, level: "curious", chat }) ?? {};
  assert.match(calls[0], /WHO IT IS PITCHED AT: children/);
  if (talk) assert.equal(talk.level, "curious");
  calls.length = 0;
  await writeSlideScript({ deck: { title: "Tides", slides: [{ type: "bullets", headline: "The moon pulls" }] }, plan: {}, slide: { type: "bullets", headline: "The moon pulls" }, index: 0, research: "", level: LEVEL_KEYS[0], chat });
  assert.match(calls[0], /WHO IT IS PITCHED AT: children/);
  calls.length = 0;
  await writeSlideScript({ deck: { title: "Tides", slides: [{ type: "bullets", headline: "The moon pulls" }] }, plan: {}, slide: { type: "bullets", headline: "The moon pulls" }, index: 0, research: "", chat });
  assert.doesNotMatch(calls[0], /PITCHED/, "nothing is said when nobody chose");
});

test("each level says what it is and shows it", () => {
  const samples = LEVEL_KEYS.map((k) => LEVELS[k].sample);
  assert.equal(new Set(samples).size, LEVEL_KEYS.length);
  for (const k of LEVEL_KEYS) { assert.ok(LEVELS[k].hint, k); assert.equal(tooHard([LEVELS[k].sample], k, "tides gravity"), null, k); }
});

test("every level fills its slides, and those who know the subject are given the most", () => {
  for (const level of LEVEL_KEYS) assert.ok(factsWanted(level) >= 3 && factsWanted(level) <= factsWanted("deep"), level);
  assert.equal(factsWanted(undefined), 3);
  assert.match(amountNote("deep"), /Four or five points/);
  assert.match(amountNote("nonsense"), /Three or four points/);
});

test("a card whose sentence runs on from its title is told of, and made whole", () => {
  const slide = { type: "cards", headline: "Gentle eruptions", cards: [{ title: "Mafic magma creates gentler", body: "effusive eruptions." }, { title: "Evacuation", body: "People can leave in time." }] };
  assert.deepEqual(cutSentences(slide), ["Mafic magma creates gentler"]);
  assert.deepEqual(wholeSentences(slide), { type: "bullets", headline: "Gentle eruptions", bullets: ["Mafic magma creates gentler effusive eruptions.", "Evacuation: People can leave in time."] });
  const sound = { type: "cards", headline: "x", cards: [{ title: "Street trees", body: "pH 6 soil suits them." }] };
  assert.equal(wholeSentences(sound), sound, "two words are a name, whatever follows");
});

test("a number that lost its sign gets back the one its facts give it", () => {
  const facts = ["Bleaching hit 21% of reefs in 1998 and 68% during the third event.", "The water was 1.5 °C warmer for 68 days in one bay."];
  const big = (value, label = "of reefs") => withSigns({ type: "big-number", value, label }, facts[0]).value;
  assert.equal(big("68"), "68%");
  assert.equal(big("68", "percent of reefs"), "68");
  assert.equal(big("1998"), "1998");
  assert.equal(withSigns({ type: "stats", stats: [{ value: "1.5", label: "warmer" }] }, facts).stats[0].value, "1.5°C");
  assert.equal(withSigns({ value: "68" }, facts).value, "68", "given with two meanings, it is left as it is");
});

test("what could be is not told as what was", () => {
  const point = { says: "Reflective roofs could have saved lives in London's 2018 heatwave", facts: [{ text: "One study found that reflective roofs could have saved the lives of more than 240 people who died in London's 2018 heatwave." }, { text: "White roofs reflect 80% of sunlight." }] };
  const headline = (h) => lostDoubt({ type: "takeaway", headline: h }, point);
  assert.ok(headline("Reflective roofs prevented over 240 deaths in London's 2018 heatwave"));
  assert.equal(headline("Reflective roofs could have saved 240 lives in London"), null);
  assert.equal(headline("White roofs reflect 80% of sunlight"), null);
  assert.equal(lostDoubt({ headline: "Watered trees cannot end heat stress" }, { says: "Even watered trees could not end heat stress", facts: [] }), null);
  assert.equal(lostDoubt({ headline: "Anything" }, null), null);
});

test("a sign lost from a figure is found in the research when the slide's own facts lack it", () => {
  const slide = { type: "stats", stats: [{ value: "45", label: "energy saved at Quimper supermarket" }] };
  const research = "A walk of 45 metres is enough.\nIn Quimper, a supermarket painted its roof and saved 45% of its energy.";
  assert.equal(withSigns(slide, ["White roofs reflect sunlight."], research).stats[0].value, "45%");
  assert.equal(withSigns(slide, ["White roofs reflect sunlight."]).stats[0].value, "45");
});

test("each level has its own reading and its own order, and all of it is known to the rest", () => {
  const kinds = Object.keys(WRITTEN_FOR);
  for (const key of LEVEL_KEYS) {
    const { serves, passes, find, words } = LEVELS[key].seek;
    assert.ok(find && words && shapeNote(key).includes(LEVELS[key].shape[0]), key);
    assert.ok([...serves, ...passes].every((k) => kinds.includes(k)) && !serves.some((k) => passes.includes(k)), key);
  }
  assert.equal(new Set(LEVEL_KEYS.map(shapeNote)).size, LEVEL_KEYS.length);
  assert.equal(new Set(LEVEL_KEYS.map(seekWords)).size, LEVEL_KEYS.length);
  assert.deepEqual(LEVEL_KEYS.filter(wantsPapers), ["deep"]);
  assert.equal(shapeNote(null), "");
  assert.equal(seekWords(undefined), "statistics evidence", "with no level a search is what it was");
});

test("the search is told who the talk is for", async () => {
  const asked = {};
  for (const level of [null, "curious", "deep"]) await expandQueries("Volcanoes", { level, chat: async ({ messages }) => { asked[level] = messages[0].content; return { data: { asks: [], queries: [] } }; } });
  assert.match(asked.curious, /for kids/);
  assert.match(asked.deep, /journal articles/);
  assert.doesNotMatch(asked.null, /The talk is for/);
  const web = [{ url: "https://a.com/1" }, { url: "https://b.com/2" }, { url: "https://c.com/3" }];
  assert.deepEqual(await diversityFollowups("Volcanoes", web, { level: "curious" }), [], "no journals are looked for on a child's behalf");
  assert.equal((await diversityFollowups("Volcanoes", web, { level: "deep" })).length, 1);
});

test("pages written for quite other people are left out, unless little would remain", async () => {
  const pages = ["children", "beginners", "students", "students", "specialists", "specialists"].map((of, i) => ({ url: `https://x.test/${i}`, title: `P${i}`, text: `Volcano page ${i}`, of }));
  const chat = async ({ schema }) => ({ data: { pages: schema.properties.pages.items.properties.page.enum.map((page, i) => ({ page, about: "volcanoes", written_for: pages[i].of, useful: "yes" })) } });
  const deep = await pagesOnTopic("Volcanoes", pages, { chat, level: "deep" });
  assert.deepEqual(deep.kept.map((p) => p.of), ["specialists", "specialists", "students", "students"]);
  assert.deepEqual(deep.aside.map((p) => p.for).sort(), ["beginners", "children"]);
  const curious = await pagesOnTopic("Volcanoes", pages, { chat, level: "curious" });
  assert.deepEqual(curious.kept.map((p) => p.of).slice(0, 2), ["children", "beginners"]);
  assert.ok(!curious.kept.some((p) => p.of === "specialists"));
  assert.deepEqual(pagesForLevel(pages.slice(0, 3), "deep", (p) => p.of).kept.length, 3, "a thin search keeps what it has");
  let asked; await pagesOnTopic("Volcanoes", pages, { chat: async (q) => { asked = q; return { data: { pages: [] } }; } });
  assert.doesNotMatch(JSON.stringify(asked), /written_for/, "with no level nothing more is asked");
});

test("the plan is told the order a talk for them is built in", async () => {
  for (const level of ["curious", "deep", "decide"]) {
    let system; await thinkTalk({ brief: "Volcanoes", pages: [], total: 6, level, chat: async ({ messages }) => { system ??= messages[0].content; return { data: {} }; } });
    assert.ok(system.includes(LEVELS[level].shape[0]), level);
  }
});

test("a sentence that stops half way, and one that speaks of the notes, are sent back", () => {
  const card = (body) => ({ type: "cards", headline: "Scaling", cards: [{ title: "Scaling", body }] });
  for (const cut of ["If query and key components have mean 0 and variance 1", "The Transformer paper shows that scores must"]) assert.deepEqual(unfinishedLines(card(cut)), [cut]);
  for (const whole of ["If the variance is 1, the scores stay small", "Pressure builds like shaking a soda can", "When the link drops the node keeps its limits."]) assert.deepEqual(unfinishedLines(card(whole)), [], whole);
  assert.deepEqual(strayLines(card("Formula from the research notes")), ["Formula from the research notes"]);
  assert.deepEqual(strayLines(card("Take notes while they talk")), []);
});

test("what the brief asks about and no point speaks of is noticed", () => {
  const brief = "How the Raft consensus algorithm keeps replicated logs consistent when servers fail";
  assert.match(unsaid(brief, ["A follower that hears no heartbeat becomes a candidate", "Raft makes split votes rare"])[0], /replicated logs/);
  assert.deepEqual(unsaid(brief, ["Raft's consensus rests on a leader", "The leader keeps every replicated log the same", "A failed server catches up"]), []);
  assert.deepEqual(unsaid("Networking for college students", ["Networking opens doors"]), [], "whom it is for is not what it is about");
  assert.equal(endsWithin("How self-attention works inside a transformer: queries, keys, values and the scaled dot product", 60), "How self-attention works inside a transformer");
});

test("a plan taken from one source of many is sent back, and told which", async () => {
  const about = ["Welded pyroclasts record fragmentation inside shallow diatremes", "Sulphur dioxide flux rises before basaltic paroxysms", "Tremor amplitude tracks bubble bursting in open conduits", "Dome collapse sheds pyroclastic density currents downslope"];
  const pages = about.map((text, i) => ({ url: `https://x.test/${i}`, title: `Study ${i}`, text: `${text}. `.repeat(3) })), read = readPages(pages);
  assert.equal(leansOn([about[0], about[0], about[0], about[1]], read), 0);
  assert.equal(leansOn(about, read), null);
  assert.equal(leansOn([about[0], about[0], about[0], about[0]], readPages(pages.slice(0, 2))), null, "with two sources there is no choice");
  const asked = [];
  const plan = { title: "Volcanoes", question: "Why do volcanoes erupt?", answer: "Pressure in volcanoes", parts: [{ title: "Volcanoes", answers: "x", leads: "", points: [about[0], `${about[0]} again`, `${about[0]} once more`, about[0]] }] };
  await thinkTalk({ brief: "Volcanoes", pages, total: 4, chat: async ({ messages }) => { asked.push(messages.at(-1).content); return { data: plan }; } });
  assert.match(asked[1], /come out of one source, S1 \(Study 0\)/);
});

test("a figure left empty is not a figure, and a cover line is not about the talk", async () => {
  const slide = await straighten({ type: "big-number", headline: "Fragmentation is shallow", value: "", label: "Depth", image: "" }, "big-number");
  assert.equal("value" in slide, false);
  assert.equal((await validateDeck({ title: "T", slides: [slide] })).ok, false);
  assert.equal(coverLine({ subtitle: "A live technical talk for researchers", question: "How do logs stay the same?" }, "Raft"), "How do logs stay the same?");
});

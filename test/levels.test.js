import { test } from "node:test";
import assert from "node:assert/strict";
import { cutSentences, lostDoubt, wholeSentences, withSigns } from "../src/ai/coherence.js";
import { LEVELS, LEVEL_KEYS, amountNote, factsWanted, isLevel, levelNote, levelSaid, readingGrade, tooHard } from "../packages/brief/levels.js";
import { pipelineArgs, setField, withDefaults } from "../packages/brief/brief.js";
import { thinkTalk } from "../src/ai/talk.js";
import { writeSlideScript } from "../src/ai/script.js";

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

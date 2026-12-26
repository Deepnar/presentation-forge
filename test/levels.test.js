import { test } from "node:test";
import assert from "node:assert/strict";
import { LEVELS, LEVEL_KEYS, isLevel, levelNote, levelSaid, readingGrade, tooHard } from "../packages/brief/levels.js";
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

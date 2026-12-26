import { test, after } from "node:test";
import assert from "node:assert/strict";
import { copyFile, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

const scratch = await mkdtemp(path.join(tmpdir(), "forge-understand-"));
process.env.FORGE_DB_PATH = path.join(scratch, "forge.db");
process.env.FORGE_CONFIG_DIR = scratch;
process.env.FORGE_DECKS_DIR = path.join(scratch, "decks");
await copyFile(new URL("../config/models.yaml", import.meta.url), path.join(scratch, "models.yaml"));

const { understand, minutesSaid, stagedDocuments, themeChoices } = await import("../src/ai/understand.js");
const { briefingText, openQuestions, pipelineArgs, ready, setField, withAnswers } = await import("../packages/brief/brief.js");
const { ownersAsked, partsByPerson } = await import("../src/ai/subtopics.js");
const { resolveResearchSource } = await import("../src/ai/pipeline.js");
const { ModelStopError } = await import("../src/ai/stops.js");
const { stageUpload } = await import("../src/ai/upload.js");
after(() => rm(scratch, { recursive: true, force: true }));

/** A model that answers with `data` and remembers what it was sent. */
const model = (data) => { const chat = async (call) => { chat.calls.push(call); return { data }; }; chat.calls = []; return chat; };
const nothing = { topic: "", makes: [], cover: [], people: [], settings: [], questions: [] };
const at = (u, key) => u.fields[key] && [u.fields[key].value, u.fields[key].from];

const WORDS = "Hi, we need a ppt on how tides are predicted for harbour pilots. It must cover the tide tables and the 1953 flood. Asha Rao (roll 14) takes the tables and Vikram takes the flood. 15 minutes, use a lot of pictures.";

test("what somebody wrote fills the brief, each line with where it came from", async () => {
  const chat = model({ ...nothing,
    topic: "How tides are predicted", makes: ["deck"], audience: "harbour pilots", cover: ["the tide tables", "the 1953 flood"],
    people: [{ name: "Asha Rao", roll: "14", covers: "the tide tables" }, { name: "Vikram", covers: "the flood" }],
    settings: [{ setting: "imageSupply", value: "auto", words: "use a lot of pictures" }],
  });
  const u = await understand({ words: WORDS, chat });
  assert.equal(chat.calls.length, 1, "read in one call");
  assert.deepEqual(at(u, "topic"), ["How tides are predicted", "said"]);
  assert.deepEqual(at(u, "makes"), [["deck"], "said"]);
  assert.deepEqual(at(u, "audience"), ["harbour pilots", "said"]);
  assert.deepEqual(u.fields.team.value.members.map((m) => [m.name, m.roll, m.covers]), [["Asha Rao", "14", "the tide tables"], ["Vikram", "", "the flood"]]);
  assert.deepEqual(at(u, "mode"), ["team", "said"]);
  assert.deepEqual(at(u, "imageSupply"), ["all", "said"], "a lot of pictures, whatever the model made of it");
  assert.deepEqual(at(u, "density"), ["balanced", "assumed"]);
  assert.deepEqual(at(u, "researchSource"), ["web", "assumed"]);
  assert.equal(u.fields.maxSlides.value, 15);
  assert.match(u.fields.maxSlides.why, /15 minutes/);
  assert.deepEqual(openQuestions(u), [], "nothing is missing, so nothing is asked");
});

test("what the model made up is left out, not shown as known", async () => {
  const u = await understand({ words: "A presentation on tides, please", chat: model({ ...nothing,
    topic: "Tides", makes: ["deck"], title: "Moonlit Waters", thesis: "Governments neglect coastal towns", cover: ["volcanic eruptions"],
    people: [{ name: "John Smith", roll: "42" }], guide: { name: "Dr. Mehta", designation: "Professor" }, academic: { subject: "Oceanography", year: "TE" },
    settings: [{ setting: "maxSlides", value: "20", words: "twenty slides" }, { setting: "density", value: "dense", words: "a lot of text" }],
  }) });
  for (const key of ["title", "thesis", "cover", "team", "guide", "academic", "maxSlides"]) assert.equal(u.fields[key], undefined, key);
  assert.deepEqual(at(u, "density"), ["balanced", "assumed"]);
});

test("a number has to be the one their words give", async () => {
  const words = "Slides on tides, twelve in all, two parts";
  const read = (settings) => understand({ words, chat: model({ ...nothing, topic: "tides", makes: ["deck"], settings }) });
  assert.deepEqual(at(await read([{ setting: "maxSlides", value: "12", words: "twelve in all" }]), "maxSlides"), [12, "said"]);
  assert.equal(at(await read([{ setting: "maxSlides", value: "20", words: "twelve in all" }]), "maxSlides"), undefined);
});

test("a topic the model lost is taken from the message itself", async () => {
  const u = await understand({ words: "Slides on coral reefs. We are 4 people.", chat: model({ ...nothing, topic: "Quantum computing", makes: ["deck"] }) });
  assert.match(u.fields.topic.value, /coral reefs/);
  assert.equal(u.fields.team.value.size, 4);
});

const REPORT = `Harbour Tide Gauge\nBy Meera Nair (roll 21) and Omar Khan (roll 22)\nGuide: Dr. Sen\n\n# Results\n${"The gauge read within two centimetres of the harbour's own. ".repeat(120)}\n# References\n[1] Peter Watson, Tides, 2004.`;
const SHEET = "Assignment sheet. The presentation must have 10 slides and must show the method. Marks are given for sources.";

test("documents are read too: the names on a report's cover, never the authors it cites", async () => {
  const chat = model({ ...nothing, topic: "The harbour tide gauge", makes: ["deck"], cover: ["show the method"],
    people: [{ name: "Meera Nair", roll: "21" }, { name: "Omar Khan", roll: "22" }, { name: "Peter Watson" }], guide: { name: "Dr. Sen" },
    documents: [{ document: "D1", is: "material" }, { document: "D2", is: "instructions" }],
    settings: [{ setting: "maxSlides", value: "10", words: "must have 10 slides" }],
  });
  const documents = [{ name: "report.docx", token: "up-1", text: REPORT }, { name: "sheet.pdf", token: "up-2", text: SHEET }];
  const u = await understand({ words: "make the ppt for this", documents, chat });
  assert.deepEqual(u.fields.team.value.members.map((m) => m.name), ["Meera Nair", "Omar Khan"]);
  assert.deepEqual([u.fields.team.from, u.fields.guide.from, u.fields.maxSlides.from, u.fields.maxSlides.value], ["document", "document", "document", 10]);
  assert.deepEqual(at(u, "researchSource"), ["upload", "assumed"]);
  assert.deepEqual(pipelineArgs(u).deck.upload, [{ token: "up-1", name: "report.docx" }], "a sheet of rules is not material");
  const sent = chat.calls[0].messages[1].content;
  assert.match(sent, /DOCUMENT D1: report\.docx/);
  assert.match(sent, /Marks are given for sources/);
  assert.ok(sent.length < 60_000);
});

test("many long documents still fit in one call", async () => {
  const chat = model({ ...nothing, topic: "tides", makes: ["deck"] });
  const documents = Array.from({ length: 12 }, (_, i) => ({ name: `d${i}.txt`, text: `Tides ${i}. `.repeat(20_000) }));
  await understand({ words: "tides ".repeat(20_000), documents, chat });
  assert.ok(chat.calls[0].messages[1].content.length < 65_000, String(chat.calls[0].messages[1].content.length));
});

const KEPT = { team: { label: "Group 4", members: [{ name: "Asha", roll: "12", presenting: true }, { name: "Ravi", roll: "13", presenting: true }] }, guide: { name: "Dr. Rao" }, density: "dense", theme: "bauhaus" };

test("saved names and choices fill what was left open, and give way to what was said", async () => {
  const read = (words, data = {}) => understand({ words, kept: KEPT, chat: model({ ...nothing, topic: "tides", makes: ["deck"], ...data }) });
  const plain = await read("A ppt on tides");
  assert.deepEqual([plain.fields.team.from, plain.fields.guide.from, plain.fields.density.from, plain.fields.theme.value], ["kept", "kept", "kept", "bauhaus"]);
  const more = await read("A ppt on tides. We are 5 people");
  assert.deepEqual([more.fields.team.value.size, more.fields.team.value.members.length, more.fields.team.from], [5, 0, "said"], "five are not the saved two");
  const alone = await read("A ppt on tides, I am presenting alone");
  assert.deepEqual([at(alone, "mode"), alone.fields.team], [["solo", "said"], undefined]);
  const named = await read("A ppt on tides by Asha and Zoya", { people: [{ name: "Asha" }, { name: "Zoya" }] });
  assert.deepEqual(named.fields.team.value.members.map((m) => [m.name, m.roll]), [["Asha", "12"], ["Zoya", ""]], "a saved roll number goes with its name");
});

const OWN = [{ ask: "Which result is the talk about?", choices: [{ label: "The gauge", why: "one instrument" }, { label: "The forecast", why: "a method" }, { label: "Other" }] }, { ask: "How many slides do you want?", choices: [{ label: "10" }, { label: "20" }] }];

test("the model may ask its own question, in the shape the app draws", async () => {
  const u = await understand({ words: "A ppt on our tide project, 8 slides, just me", chat: model({ ...nothing, topic: "our tide project", makes: ["deck"], questions: OWN }) });
  const [first, q, ...rest] = openQuestions(u);
  assert.equal(first.id, "level");
  assert.equal(rest.length, 0, "the number of slides is the app's own question, and answered");
  assert.deepEqual([q.id, q.kind, q.best, q.other, q.many], ["own-1", "choice", 0, true, false]);
  assert.deepEqual(q.choices.map((c) => c.label), ["The gauge", "The forecast"], "room for another answer is not a choice");
  const done = withAnswers(u, [{ id: "own-1", picked: ["The forecast", "The gauge", "Nonsense"], other: "and its error" }]);
  assert.deepEqual(done.decisions, [{ ask: q.ask, answer: "The gauge; and its error" }], "one choice where one was asked for");
  assert.match(pipelineArgs(done).deck.briefing, /chose: The gauge; and its error/);
  assert.deepEqual(openQuestions(done), [], "asked once");
});

test("never more than three questions, and only a topic has to be answered", async () => {
  const u = await understand({ words: "Tides, for our class", chat: model({ ...nothing, topic: "Tides", makes: ["deck", "report"], questions: OWN }) });
  const asked = openQuestions(u);
  assert.deepEqual(asked.map((q) => q.id), ["makes", "team", "own-1"]);
  assert.equal(asked.some((q) => q.required), false);
  assert.equal(ready(u), true);
  const blank = await understand({ words: "hi, make me a ppt pls for college", chat: model(nothing) });
  assert.equal(ready(blank), false);
  assert.deepEqual([openQuestions(blank)[0].id, openQuestions(blank)[0].required], ["topic", true]);
  assert.equal(ready(withAnswers(blank, [{ id: "topic", value: "Tides" }])), true);
  const later = withAnswers(u, [{ id: "makes", value: ["report"] }, { id: "team", value: { members: [{ name: "Asha" }, { name: "Ravi" }] } }, { id: "guide", value: { name: "X" } }]);
  assert.deepEqual(at(later, "makes"), [["report"], "said"]);
  assert.equal(later.fields.team.value.members.length, 2);
  assert.equal(later.fields.guide, undefined, "an answer to nothing that was asked");
  assert.equal(withAnswers(u, [{ id: "team", value: { solo: true } }]).fields.mode.value, "solo");
});

test("a line can be changed on the card, and stays so when more is written", async () => {
  const chat = model({ ...nothing, topic: "tides", makes: ["deck"], audience: "sailors" });
  let u = await understand({ words: "A ppt on tides for sailors", chat });
  u = setField(u, "audience", "first-year students");
  u = setField(u, "density", "nonsense");
  assert.deepEqual(at(u, "density"), ["balanced", "assumed"], "not a choice there is");
  const again = await understand({ words: "A ppt on tides for sailors. 9 slides.", before: withAnswers(u, []), chat });
  assert.deepEqual(at(again, "audience"), ["first-year students", "said"]);
  assert.deepEqual(at(again, "maxSlides"), [9, "said"]);
  assert.deepEqual(openQuestions(again), []);
});

test("when the model cannot be used, the message is still read by rule", async () => {
  const broken = async () => { throw new Error("Model did not return JSON."); };
  const u = await understand({ words: "A ppt on coral reefs. We are 3 people, 2 slides each.", kept: KEPT, chat: broken });
  assert.equal(u.unread, true);
  assert.match(u.fields.topic.value, /coral reefs/);
  assert.deepEqual([u.fields.team.value.size, u.fields.slidesPerMember.value, u.fields.makes.value], [3, 2, ["deck"]]);
  for (const odd of [null, [], "text"]) assert.equal((await understand({ words: "A ppt on reefs", chat: model(odd) })).unread, true);
  const byRule = async (words, documents) => (await understand({ words, documents, chat: broken })).fields;
  assert.deepEqual((await byRule("make a report and ppt about solar pumps")).makes.value, ["deck", "report"]);
  assert.deepEqual((await byRule("turn my report into slides")).makes.value, ["deck"]);
  assert.equal((await byRule("turn my report into slides")).topic, undefined, "says nothing of what about");
  assert.deepEqual((await byRule("turn my report into slides", [{ name: "r.docx", text: REPORT }])).topic, { value: "Harbour Tide Gauge", from: "document" });
  assert.equal((await byRule("we r 3 ppl, topic is voting, 12 slides total")).team.value.size, 3);
  await assert.rejects(understand({ words: "reefs", chat: async () => { throw new ModelStopError("key"); } }), (err) => err.code === "key", "a refused key would refuse the deck too");
  await assert.rejects(understand({ words: " " }), /Say what you need/);
});

test("the length of a talk is read only where a talk is spoken of", () => {
  assert.equal(minutesSaid("a 10-15 minute presentation"), 15);
  assert.equal(minutesSaid("a 2 hour talk on soft skills"), 120);
  assert.equal(minutesSaid("two hours presentation"), 120);
  assert.equal(minutesSaid("boil it for 10 minutes"), null);
});

test("the pipeline is handed the brief in its own terms", async () => {
  const u = await understand({ words: WORDS, chat: model({ ...nothing, topic: "How tides are predicted", makes: ["deck"], cover: ["the tide tables", "the 1953 flood"], people: [{ name: "Asha Rao", covers: "the tide tables" }, { name: "Vikram", covers: "the flood" }] }) });
  const { deck, report } = pipelineArgs(u, { model: "m" });
  assert.equal(deck.brief, "How tides are predicted\n- the tide tables\n- the 1953 flood");
  assert.deepEqual(deck.covers, [{ name: "Asha Rao", covers: "the tide tables" }, { name: "Vikram", covers: "the flood" }]);
  assert.deepEqual([deck.mode, deck.researchSource, deck.research, deck.model, deck.upload], ["team", "web", true, "m", undefined]);
  assert.match(briefingText(u), /In their own words:\nHi, we need a ppt/);
  assert.equal(report.depth, "full");
  assert.throws(() => pipelineArgs({ fields: {} }), /topic is missing/);
});

test("people who named their subject get that part", () => {
  const covers = [{ name: "Asha", covers: "tide tables" }, { name: "Ravi", covers: "the 1953 flood" }];
  assert.deepEqual(partsByPerson(covers, ["Asha", "Ravi"]).map((p) => p.title), ["tide tables", "the 1953 flood"]);
  assert.equal(partsByPerson(covers, ["Asha", "Ravi", "Zoya"]), null, "somebody has no subject");
  assert.equal(partsByPerson("covers", ["Asha", "Ravi"]), null);
  const parts = [{ title: "Causes", focus: "the moon" }, { title: "The flood", focus: "1953 in the Netherlands" }, { title: "Tables", focus: "how tide tables are made" }];
  assert.deepEqual(ownersAsked(parts, ["Asha", "Ravi", "Zoya"], covers), ["Zoya", "Ravi", "Asha"]);
  assert.deepEqual(ownersAsked(parts, ["Asha", "Ravi", "Zoya"], null), ["Asha", "Ravi", "Zoya"]);
});

test("several files are one body of material, with the web beside them when asked", async () => {
  const text = (w) => `${w} `.repeat(50).trim();
  const [a, b] = await Promise.all([["a.txt", "gauge"], ["b.txt", "flood"]].map(([name, w]) => stageUpload({ name, text: text(w), ext: "txt", words: 50 })));
  assert.deepEqual((await stagedDocuments([a, b])).map((d) => [d.name, d.token]), [["a.txt", a.token], ["b.txt", b.token]]);
  await assert.rejects(stagedDocuments([{ token: "up-none", name: "gone.pdf" }]), /"gone\.pdf" is no longer here/);
  const only = await resolveResearchSource({ researchSource: "upload", upload: [a, b] });
  assert.deepEqual([only.files.map((f) => f.name), only.words, only.web], [["a.txt", "b.txt"], 100, undefined]);
  assert.equal((await resolveResearchSource({ researchSource: "both", upload: [a, b] })).web, true);
  assert.equal((await resolveResearchSource({ researchSource: "upload", upload: a })).name, "a.txt", "one file as before");
});

test("a theme is offered to the model by name and feel, and taken only if it exists", async () => {
  const themes = await themeChoices();
  assert.ok(themes.length > 30);
  assert.doesNotMatch(JSON.stringify(themes), /#[0-9a-f]{3,8}\b/i, "no colour reaches the model");
  const pick = (words, theme) => understand({ words, themes, chat: model({ ...nothing, topic: "tides", makes: ["deck"], theme }) });
  assert.deepEqual(at(await pick("a ppt on tides, serious look", "bauhaus"), "theme"), ["bauhaus", "assumed"]);
  assert.equal((await pick("a ppt on tides", "made-up")).fields.theme, undefined);
});

test("what somebody says a file is for stands, whatever the model makes of it", async () => {
  const TEMPLATE = "# Seminar report format\n1. Abstract\n2. Methodology\n3. Results\n4. References\nSubmitted by Old Student, roll 99";
  const chat = model({ ...nothing, topic: "Tides", makes: ["report"], people: [{ name: "Old Student", roll: "99" }], documents: [{ document: "D1", is: "material" }] });
  const u = await understand({ words: "A report on tides", chat, documents: [{ name: "format.docx", token: "up-1", text: TEMPLATE, is: "format", set: true }] });
  assert.match(chat.calls[0].messages[1].content, /format\.docx \(they said: a format to follow\)/);
  assert.equal(u.documents[0].is, "format");
  assert.deepEqual(at(u, "cover"), [["Abstract", "Methodology", "Results", "References"], "document"], "its parts are the shape of the work");
  assert.equal(u.fields.team, undefined, "the names on a sample are somebody else's");
  assert.equal(u.fields.researchSource.value, "web", "nothing is written from it");
});

test("an attached picture is for the slides, and goes along with what it shows", async () => {
  const sharp = (await import("sharp")).default;
  const { stagePicture } = await import("../src/ai/upload.js");
  const bytes = await sharp({ create: { width: 640, height: 400, channels: 3, background: "#336699" } }).png().toBuffer();
  const staged = await stagePicture(bytes, "Turbine_hall.png");
  assert.deepEqual([staged.picture, staged.shows, staged.width], [true, "Turbine hall", 640]);
  assert.equal((await stagePicture(bytes, "IMG_2031.png")).shows, "", "a camera's name says nothing");
  await assert.rejects(stagePicture(Buffer.from("<svg/>"), "x.png"), /could not be opened/);
  const documents = await stagedDocuments([{ token: staged.token, name: staged.name, is: "picture", shows: "The turbine hall at La Rance" }]);
  const chat = model({ ...nothing, topic: "Tidal power", makes: ["deck"] });
  const u = await understand({ words: "Slides on tidal power", documents, chat });
  assert.match(chat.calls[0].messages[1].content, /PICTURES THEY ATTACHED FOR THE SLIDES\n- The turbine hall at La Rance/);
  assert.equal(u.fields.researchSource.value, "web");
  assert.deepEqual(pipelineArgs(u).deck.pictures, [{ token: staged.token, name: "Turbine_hall.png", shows: "The turbine hall at La Rance" }]);
  assert.equal(pipelineArgs(u).deck.upload, undefined);
});

test("a picture that was given is shown once, on the point that speaks of it", async () => {
  const { placeFigures, slideTypeFor } = await import("../src/ai/talk.js");
  const point = (says, picture) => ({ says, kind: "explain", facts: [], ...(picture ? { picture } : {}) });
  const parts = [{ points: [point("Tides rise twice a day"), point("The turbine hall turns water into power", { from: "web", shows: "a turbine" }), point("Birds lose feeding ground")] }];
  placeFigures(parts, [{ name: "Picture 1", caption: "Turbine hall", file: "research/figures/1.png" }, { name: "Picture 2", caption: "My cat", file: "research/figures/2.png" }]);
  assert.deepEqual(parts[0].points.map((p) => p.picture?.file), [undefined, "research/figures/1.png", undefined]);
  assert.equal(slideTypeFor(parts[0].points[1]), "illustrated-points");
});

test("only what was asked for is made, whatever the model adds", async () => {
  const made = async (words, makes) => at(await understand({ words, chat: model({ ...nothing, topic: "tides", makes }) }), "makes");
  assert.deepEqual(await made("Make a ppt on tides", ["deck", "report", "script"]), [["deck"], "said"]);
  assert.deepEqual(await made("I need a report on tides", ["deck", "report"]), [["report"], "said"]);
  assert.deepEqual(await made("A ppt and a report on tides", ["deck", "report", "script"]), [["deck", "report"], "said"]);
  assert.deepEqual(await made("Tides and the moon", ["deck", "report", "script"]), [["deck"], "assumed"]);
});

test("the level is what they say of who hears it, and otherwise a guess that is marked", async () => {
  const read = (words, data) => understand({ words, chat: model({ ...nothing, topic: "Volcanoes", makes: ["deck"], ...data }) });
  assert.deepEqual(at(await read("Slides on volcanoes for my 7 year old", { audience: "my 7 year old", level: "basics" }), "level"), ["curious", "said"]);
  assert.deepEqual(at(await read("Slides on volcanoes for the geology society", { audience: "the geology society", level: "deep" }), "level"), ["deep", "assumed"]);
  assert.deepEqual(at(await read("Slides on volcanoes", { level: "clever" }), "level"), ["basics", "assumed"]);
});

const answersWith = (data) => async () => ({ data: { makes: ["deck"], level: "basics", cover: [], people: [], settings: [], questions: [], ...data } });

test("a message that says everything is asked nothing, though the model missed half of it", async () => {
  const words = "12 slides on how the Raft consensus algorithm keeps logs consistent, for engineers who know distributed systems, 15 minutes, just me presenting, only a deck, no pictures. Read https://raft.github.io/raft.pdf and the paper Paxos Made Simple by Leslie Lamport, and fill in from the web.";
  const u = await understand({ words, chat: answersWith({ topic: "how the Raft consensus algorithm keeps logs consistent", level: "deep", settings: [
    { setting: "maxSlides", value: "12", words: "12 slides" }, { setting: "density", value: "sparse", words: "no pictures" }, { setting: "imageSupply", value: "none", words: "no pictures" },
    { setting: "researchSource", value: "web", words: "fill in from the web" }, { setting: "papers", value: "true", words: "the paper Paxos Made Simple" }, { setting: "depth", value: "brief", words: "only a deck" } ] }) });
  const value = (k) => u.fields[k]?.value;
  assert.equal(value("audience"), "Engineers who know distributed systems");
  assert.deepEqual(value("readings"), ["https://raft.github.io/raft.pdf", "Paxos Made Simple by Leslie Lamport"]);
  assert.equal(value("researchSource"), "both");
  assert.equal(value("imageSupply"), "none");
  assert.deepEqual([u.fields.density.from, u.fields.papers.value], ["assumed", false], "a quote about something else proves nothing");
  assert.deepEqual(openQuestions(u), []);
});

test("a bare subject is asked who will hear it first, and never more than three things", async () => {
  const bare = await understand({ words: "something about volcanoes", chat: answersWith({ topic: "something about volcanoes" }) });
  assert.equal(bare.fields.topic.value, "Volcanoes");
  const asked = openQuestions(bare);
  assert.equal(asked[0].id, "level");
  assert.equal(asked[0].choices.length, 5);
  assert.ok(asked.length <= 3);
  assert.equal(withAnswers(bare, [{ id: "level", value: "curious" }]).fields.level.value, "curious");
  const child = await understand({ words: "volcanoes for my class of third graders", chat: answersWith({ topic: "volcanoes", audience: "my class of third graders" }) });
  assert.ok(!openQuestions(child).some((q) => q.id === "level"));
});

test("a question that hands the instruction back is asked properly", async () => {
  const u = await understand({ words: "something about volcanoes", chat: answersWith({ topic: "volcanoes", questions: [{ ask: "which side of the topic the work is about", choices: [{ label: "explains how they work" }, { label: "warns of the danger" }] }] }) });
  const q = openQuestions(u).find((x) => x.id === "own-1");
  assert.deepEqual([q.ask, q.choices.map((c) => c.label)], ["Which side of volcanoes should it be about?", ["Explains how they work", "Warns of the danger"]]);
});

test("a question about this very work is not crowded out by the usual ones", async () => {
  const u = await understand({ words: "volcanoes", chat: answersWith({ topic: "volcanoes", questions: [{ ask: "Which side of volcanoes is it about?", choices: [{ label: "How they erupt", why: "The inside" }, { label: "Living beside one", why: "The people" }] }] }) });
  assert.ok(openQuestions(u).some((q) => /Which side/.test(q.ask)));
});

test("who it is for, how many pictures and which sources are heard in plain words", async () => {
  const read = async (words, data) => { const u = await understand({ words, chat: answersWith(data) }); return { u, v: (k) => u.fields[k]?.value, ids: openQuestions(u).map((q) => q.id) }; };
  const child = await read("photosynthesis for class 3 kids lots of pictures", { topic: "photosynthesis for class 3 kids lots of pictures", level: "curious" });
  assert.deepEqual([child.v("topic"), child.v("audience"), child.v("level"), child.v("imageSupply")], ["Photosynthesis", "Class 3 kids", "curious", "all"]);
  assert.ok(!child.ids.includes("level"));
  const board = await read("should we move our clinic's records to the cloud, need to convince the board next week", { topic: "Move clinic's records to the cloud", cover: ["moving records to the cloud"] });
  assert.deepEqual([board.v("audience"), board.v("level"), board.v("cover")], ["The board", "decide", undefined]);
  const links = await read("CRISPR off-target effects, use only these links https://a.org/x", { topic: "CRISPR off-target effects" });
  assert.equal(links.v("researchSource"), "upload");
  const team = await read("Our team of 4 has a 20 min viva on phishing. Riya does intro, Arjun the model.", { topic: "phishing", people: [{ name: "Riya", roll: "intro", covers: "intro" }], settings: [{ setting: "maxSlides", value: "20", words: "20 min viva" }] });
  assert.equal(team.v("team").members[0].roll ?? "", "");
  const pair = await read("Two of us on phishing. Riya does intro, Arjun the model.", { topic: "phishing", people: [{ name: "Riya" }, { name: "Arjun" }] });
  assert.deepEqual(pair.v("team").members.map((m) => m.covers), ["intro", "model"]);
  assert.deepEqual([team.v("maxSlides"), team.u.fields.maxSlides.from], [20, "assumed"], "minutes are not a number of slides somebody asked for");
  for (const words of ["photo editing apps for students", "Marketing for small companies", "the water cycle"]) assert.equal((await read(words, { topic: words })).v("imageSupply"), "auto", words);
});

test("what the request already names in full is not asked back as a choice between its parts", async () => {
  const sides = [{ label: "Trees and vegetation" }, { label: "White roofs and reflective surfaces" }, { label: "Water features and evaporative cooling" }];
  const ask = (topic, choices) => understand({ words: topic, chat: answersWith({ topic, questions: [{ ask: "Which side should it be about?", choices }] }) });
  assert.deepEqual((await ask("How cities cool down: trees, white roofs and water", sides)).own, []);
  assert.equal((await ask("How cities cool down in a heatwave", sides)).own.length, 1);
  assert.equal((await ask("Volcanoes", [{ label: "How volcanoes erupt" }, { label: "Living beside volcanoes" }])).own.length, 1);
});

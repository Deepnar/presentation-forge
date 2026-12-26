import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { documentFigures, factPages, keepTalk, mustTell, placeFigures, readTalk, samePoint, slideTypeFor, slideTypesFor, soundPoints, talkDigest, talkPoints, tellsChange, thinkTalk, wholeName, withSources } from "../src/ai/talk.js";
import { coverLine, frameLabel, outlineFromTalk } from "../src/ai/generate.js";
import { readPages, sourceOf } from "../src/ai/standing.js";
import { frameUnfilled, frameAsks } from "../src/ai/images.js";
import { citeTalk, referenceLine } from "../src/ai/provenance.js";
import { pagesOnTopic, subjectTerms } from "../src/ai/research.js";
import { repeatedLines, withoutEchoes } from "../src/ai/coherence.js";
import { citeReport } from "../src/ai/report.js";
import { validateDeck } from "../src/validate.js";

const PAGES = [
  { url: "https://trees.example/shade", title: "Street trees", text: "Mature street trees cool the pavement beneath them by up to 12 degrees in the afternoon. Their canopy also lowers the demand for air conditioning in nearby homes." },
  { url: "https://roofs.example/white", title: "Reflective roofs", text: "Reflective white roofs send most sunlight back and keep top floors about 3 degrees cooler. The coating has to be renewed every five years." },
  { url: "https://water.example/ponds", title: "Ponds and fountains", text: "Open water cools the air around it by evaporation, although the effect fades within thirty metres of the bank." },
];
const POINTS = [
  { says: "Shade from mature trees cools a street the most", kind: "figures", facts: [{ fact: "Mature street trees cool the pavement beneath them by up to 12 degrees in the afternoon.", source: "S3" }] },
  { says: "White roofs protect the people living under them", kind: "reasons", facts: [{ fact: "Reflective white roofs send most sunlight back and keep top floors about 3 degrees cooler.", source: "S2" }] },
  { says: "Water only helps those who stand next to it", kind: "warning", facts: [{ fact: "Open water cools the air around it by evaporation, although the effect fades within thirty metres.", source: "S3" }] },
];
const STORY = {
  title: "Cooling a hot city", question: "What cools a city fastest?", answer: "Shade cools a city first, and roofs follow.",
  parts: [
    { title: "1. Streets", answers: "Trees cool streets best", leads: "Homes need their own answer", points: [POINTS[0].says, POINTS[2].says] },
    { title: "Homes", answers: "Roofs protect homes", leads: "", points: [POINTS[1].says] },
  ],
};

/** A model that tells the story, sees nothing wrong with it, and proves what it is asked to. */
const model = (seen = [], over = {}) => async ({ messages, schema }) => {
  const props = schema.properties, user = messages.at(-1).content;
  seen.push({ system: messages[0].content, user, schema });
  if (props.faults) return { data: over.better ?? { faults: [], ...STORY } };
  if (props.parts) return { data: over.story ?? STORY };
  const ids = props.points.items.properties.id?.enum ?? [];
  if (!ids.length) return { data: { points: [] } };
  return { data: { points: ids.map((id) => {
    const says = new RegExp(`${id}: (.+)`).exec(user)[1];
    return { id, link: over.link ?? "Streets are only half of a day.", ...(POINTS.find((p) => p.says === says) ?? { says, kind: "reasons", facts: [] }) };
  }) } };
};
const think = (over = {}) => thinkTalk({ brief: "Cooling a hot city", pages: PAGES, total: 6, chat: model(), ...over });

test("a fact is put under the page it stands on, whichever the model named", async () => {
  const { talk } = await think();
  const facts = talkPoints(talk).flatMap((p) => p.facts);
  assert.equal(facts.find((f) => /pavement/.test(f.text)).source, 0);
  assert.equal(sourceOf("Trees cool the pavement by up to 40 degrees in the afternoon", readPages(PAGES)), null, "a figure the page does not give");
});

test("a point with one fact is looked for more, and only new facts the pages give are added", async () => {
  const answer = model(), shade = "Mature street trees cool the pavement beneath them by up to 12 degrees in the afternoon.";
  let asked = 0;
  const { talk } = await think({ chat: async (q) => {
    if (!q.schema.properties.claims) return answer(q);
    asked++;
    return { data: { claims: q.schema.properties.claims.items.properties.id.enum.map((id) => ({ id, facts: /c1/.test(id) ? [
      { fact: "The canopy of the trees also lowers the demand for air conditioning in nearby homes.", source: "S1" },
      { fact: "Mature street trees cool the pavement by up to 12 degrees.", source: "S1" },
      { fact: "Trees were planted along ninety motorways in Norway last winter.", source: "S1" },
    ] : [] })) } };
  } });
  assert.equal(asked, 1);
  assert.deepEqual(talkPoints(talk)[0].facts.map((f) => f.text), [shade, "The canopy of the trees also lowers the demand for air conditioning in nearby homes."]);
});

test("a plan about something else than the brief is not used", async () => {
  const seven = { ...STORY, title: "The number seven", question: "Why is seven special?", answer: "Seven recurs everywhere." };
  assert.equal(await think({ chat: model([], { story: seven }) }), null);
  assert.deepEqual(subjectTerms("Our final-year project: a smart greenhouse controller"), ["smart", "greenhouse", "controller"]);
});

test("the second look replaces the plan only when it found something", async () => {
  const better = { ...STORY, title: "Cooling a hot city, second" };
  assert.equal((await think({ chat: model([], { better: { faults: ["Two points say the same."], ...better } }) })).talk.title, better.title);
  assert.equal((await think({ chat: model([], { better: { faults: [], ...better } }) })).talk.title, STORY.title);
});

test("a part nothing was found for is searched for by its own claims", async () => {
  const asked = [];
  const { talk } = await think({
    pages: PAGES.filter((p) => !/roof/i.test(p.title)),
    seek: async (wanted) => { asked.push(...wanted); return [PAGES[1]]; },
  });
  assert.deepEqual(asked, [{ title: "Homes", claims: [POINTS[1].says] }]);
  assert.equal(talk.parts[1].title, "Homes");
  assert.equal(talk.parts[1].points[0].facts[0].source, 2, "the page found then is numbered after the first ones");
});

test("a link that only repeats a claim is dropped, and no link is used twice", async () => {
  const links = talkPoints((await think()).talk).map((p) => p.link).filter(Boolean);
  assert.deepEqual(links, ["Streets are only half of a day."]);
});

test("two claims proved by the same fact are one point", () => {
  const facts = [{ text: "An elevator pitch lasts 30 to 60 seconds.", source: 0 }];
  assert.equal(samePoint({ says: "Keep the pitch short", facts }, { says: "Say who you are and what you want", facts }), true);
  const { kept } = soundPoints([{ says: "Keep the pitch short", facts }, { says: "Say who you are and what you want", facts }], { read: null });
  assert.equal(kept.length, 1);
});

test("a finding told in other words with the same figure is still one point", () => {
  const point = (says, text) => ({ says, facts: [{ text }] });
  assert.equal(samePoint(point("A professional headshot signals competence", "Profiles with photos receive 30% more views than those without."), point("Headshots boost recruiter engagement", "Profiles with professional headshots receive 30% more engagement than those without.")), true);
  assert.equal(samePoint(point("Trees cool streets", "Trees cool the pavement by 12 degrees."), point("Roofs cool homes", "White coatings lower bedroom heat by 12 degrees.")), false);
});

test("the example in the rules is not something to say", async () => {
  const links = async (link) => talkPoints((await think({ chat: model([], { link }) })).talk).some((p) => p.link);
  assert.equal(await links("Shade works, but only where there is room for trees."), false);
  assert.equal(await links("Streets are only half of a day."), true);
});

test("a part's name is not left hanging", () => {
  assert.equal(wholeName("The Power of First", "First impressions and networking"), "The Power of First Impressions");
  assert.equal(wholeName("Why first matter", "First impressions and networking"), "Why first impressions matter");
  assert.equal(wholeName("Your first job", "First impressions and networking"), "Your first job");
  assert.equal(wholeName("Cooling the", "Hot cities"), "Cooling");
  assert.equal(wholeName("Street trees", "Hot cities"), "Street trees");
});

const DOCUMENT = `3. System design
Sensor nodes with an ESP32 read temperature and soil moisture and send readings over MQTT to the gateway.
Figure 3.1: System architecture of the controller
As Figure 3.1 shows, the gateway decides.
5. Results
Average water use fell from 58 to 40 litres a day.
Figure 5.1: Daily water use before and after`;

test("a document's own figure is asked for where the text around it is told", () => {
  const figures = documentFigures(DOCUMENT);
  assert.deepEqual(figures.map((f) => f.name), ["Figure 3.1", "Figure 5.1"]);
  const parts = [{ points: [
    { says: "Manual checks miss the hottest hours", kind: "reasons", facts: [{ text: "Checks happen at 7 am and 5 pm." }] },
    { says: "Sensor nodes send readings to the gateway", kind: "parts", facts: [{ text: "Sensor nodes with an ESP32 read temperature and soil moisture." }] },
    { says: "Water use fell by a third", kind: "change", facts: [{ text: "Average water use fell from 58 to 40 litres a day." }] },
  ] }];
  placeFigures(parts, figures);
  const [, design, result] = parts[0].points;
  assert.deepEqual(design.picture, { from: "document", figure: "Figure 3.1", shows: "System architecture of the controller" });
  assert.equal(slideTypeFor(design), "illustrated-points");
  assert.equal(frameLabel(design.picture), "Put Figure 3.1 from your document here: System architecture of the controller");
  assert.equal(result.picture, undefined, "a chart is drawn from the numbers themselves");
});

test("a figure is not placed by the section before its own", () => {
  const text = `2. Literature survey\nEarlier projects sent every reading to a cloud server that made the decisions.\n${DOCUMENT}`;
  const parts = [{ points: [{ says: "Earlier projects let a cloud server decide", kind: "explain", facts: [{ text: "Earlier projects sent every reading to a cloud server." }] }] }];
  placeFigures(parts, documentFigures(text));
  assert.equal(parts[0].points[0].picture, undefined);
});

test("what a report built and what came of it have to be told", async () => {
  const report = `# Controller\n## 1. Problem\n${"Manual checks happen twice a day and miss the hottest hours of the afternoon. ".repeat(2)}\n## 5. Results\n### 5.1 Water\nAverage water use fell from 58 litres a day to 40 litres a day, which is a fall of 31% over the trial.\n## 6. Conclusion\nDone.`;
  const [out, ...others] = mustTell(report);
  assert.equal(others.length, 0);
  assert.match(out.ask, /5\. Results/);
  assert.match(out.text, /31%/);
  assert.doesNotMatch(out.text, /Done/);
  const seen = [];
  const story = { title: "Greenhouse controller", question: "How is a greenhouse watched?", answer: "A controller watches the greenhouse.", parts: [{ title: "Problem", answers: "Checks miss the heat", leads: "", points: ["Manual checks miss the hottest hours of the day"] }] };
  await think({ brief: "A greenhouse controller", document: report, pages: [{ url: null, title: "r.md", kind: "user-provided", text: report }], chat: model(seen, { story, better: { faults: [], ...story } }) });
  assert.ok(seen.some((s) => /one that answers this part of the brief: What came out of it/.test(s.user)), "a plan without the results is asked for them");
});

test("the outline carries each point's id and what the talk argues", async () => {
  const { talk } = await think();
  const plan = await outlineFromTalk(talk, { total: 6 });
  assert.equal(plan.slides[0].type, "title");
  assert.equal(plan.slides.at(-1).type, "closing");
  assert.deepEqual(plan.slides.map((s) => s.point).filter(Boolean), talkPoints(talk).map((p) => p.id));
  assert.equal(plan.argument.answer, STORY.answer);
  const three = await outlineFromTalk(talk, { total: 5, exact: true });
  assert.equal(three.slides.filter((s) => !["title", "closing", "section", "agenda"].includes(s.type)).length, 5);
});

const slide = (over) => ({ type: "bullets", section: 0, headline: "Shade first", bullets: [
  "Mature street trees cool the pavement beneath them by up to 12 degrees.",
  "Reflective white roofs keep top floors about 3 degrees cooler.",
  "People notice the difference on the first day."], ...over });

test("sentences carry the number of the page they stand on, and the references follow it", async () => {
  const { talk } = await think();
  const deck = { title: "Cooling a hot city", theme: "bauhaus", sections: ["Streets"], slides: [
    { type: "title", headline: "Cooling a hot city" }, slide({ point: undefined }), { type: "closing", headline: "Shade first, roofs next" }] };
  deck.slides[1] = slide({});
  const out = await citeTalk(deck, { talk, pages: PAGES });
  assert.match(out.slides[1].bullets[0], /12 degrees \[1\]\.$/);
  assert.match(out.slides[1].bullets[1], /\[2\]\.$/);
  assert.doesNotMatch(out.slides[1].bullets[2], /\[/);
  const refs = out.slides.find((s) => s.type === "references");
  assert.deepEqual(refs.items, ["[1] Street trees. https://trees.example/shade", "[2] Reflective roofs. https://roofs.example/white"]);
  assert.equal(out.slides.at(-1).type, "closing");
  assert.equal((await validateDeck(out)).ok, true);
  const one = await citeTalk(deck, { talk, pages: PAGES.slice(0, 1) });
  assert.doesNotMatch(JSON.stringify(one.slides[1].bullets), /\[\d/, "with one source there is nothing to tell apart");
});

test("a reference too long to print names the site", () => {
  assert.equal(referenceLine({ title: "A page.", url: `https://long.example/${"a".repeat(200)}` }, 4), "[4] A page. long.example");
  assert.equal(referenceLine({ title: "report.docx", url: null }, 1), "[1] report.docx.");
});

test("a picture nobody found becomes a frame that says what goes in it", async () => {
  const deck = await frameUnfilled({ slides: [
    { type: "illustrated-points", headline: "H", points: ["a", "b"], notes: "Say this.\n\n[image] a street lined with old trees" },
    { type: "table", headline: "H", columns: ["A", "B"], rows: [["1", "2"], ["3", "4"]], notes: "[image] a street" }] });
  assert.equal(frameAsks(deck.slides[0]), "Put a picture here: a street lined with old trees");
  assert.equal(deck.slides[0].notes, "Say this.");
  assert.equal(deck.slides[1].notes, "To add: a picture of a street (look for one: https://www.google.com/search?udm=2&q=a%20street).", "a slide with no room keeps the request in its notes");
});

test("pages the model calls useless go, and the person's own never do", async () => {
  const pages = [...PAGES, { url: "https://seven.example", title: "7", text: "Seven is a number." }, { kind: "user-provided", title: "mine.pdf", text: "My notes." }];
  const chat = async ({ schema }) => ({ data: { pages: schema.properties.pages.items.properties.page.enum.map((page) => ({ page, about: "x", useful: page === "S4" ? "no" : "yes" })) } });
  const { kept, aside } = await pagesOnTopic("Cooling a hot city", pages, { chat });
  assert.deepEqual(aside.map((a) => a.title), ["7"]);
  assert.equal(kept.length, 4);
  const broken = await pagesOnTopic("Cooling a hot city", pages, { chat: async () => { throw new Error("no answer"); } });
  assert.equal(broken.kept.length, 5, "unjudged pages stay");
});

test("a line said on an earlier slide is found, and one said twice on a slide is said once", async () => {
  const line = "Mature street trees cool the pavement beneath them by up to 12 degrees.";
  assert.deepEqual(repeatedLines([slide({}), slide({ headline: "Other", bullets: [line] })]).map((r) => [r.index, r.earlier]), [[1, 0]]);
  const deck = { title: "T", theme: "bauhaus", sections: ["S"], slides: [slide({ headline: "Mature street trees cool the pavement beneath them", standfirst: "Reflective white roofs keep top floors cooler by 3 degrees." })] };
  const [out] = (await withoutEchoes(deck)).slides;
  assert.equal(out.standfirst, undefined);
});

test("a kept talk reads back, and travels to a project with its sources and only its facts", async () => {
  const { talk } = await think();
  const dir = await mkdtemp(path.join(tmpdir(), "talk-"));
  try {
    await keepTalk(dir, talk);
    assert.deepEqual(await readTalk(dir), talk);
    assert.equal(await readTalk(path.join(dir, "none")), null);
  } finally { await rm(dir, { recursive: true }); }
  const carried = withSources(talk, PAGES);
  const pages = factPages(carried);
  assert.ok(pages.every((p) => p.url && p.text));
  assert.doesNotMatch(JSON.stringify(carried), /air conditioning/, "nothing of a page but the facts used");
  assert.match(talkDigest(talk), /Question: What cools a city fastest\?/);
});

test("a report marks what it states and lists only the sources used, in that order", () => {
  const report = { title: "T", order: ["Introduction", "References"], content: {
    Introduction: { paragraphs: [
      "Reflective white roofs keep top floors about 3 degrees cooler. Mature street trees cool the pavement beneath them by up to 12 degrees in the afternoon.",
      "The choice depends on the street.", "Every street differs.", "Planning matters."] },
    References: { entries: ["1. Something. x"] } } };
  const out = citeReport(report, PAGES, { depth: "brief" });
  assert.match(out.content.Introduction.paragraphs[0], /cooler \[1\]\. .*afternoon \[2\]\.$/);
  assert.deepEqual(out.content.References.entries.map((e) => e.slice(0, 20)), ["1. Reflective roofs. ", "2. Street trees. tre"].map((e) => e.slice(0, 20)));
});

test("a before and after is drawn only for something that changed", () => {
  const facts = (...texts) => texts.map((text) => ({ text }));
  const drawn = (...texts) => slideTypeFor({ kind: "change", facts: facts(...texts) });
  assert.equal(drawn("Average water use fell from 58 to 40 litres a day."), "before-after");
  assert.equal(drawn("Clerks used to copy each form by hand.", "The scanner reads forty forms a minute."), "before-after");
  assert.equal(drawn("The port handled 2 ships a day in 1990.", "It handled 14 a day in 2020."), "before-after");
  assert.equal(drawn("The first few seconds give a snapshot of you.", "People judge, sometimes unfairly."), "cards", "two things, neither of them later");
  assert.equal(drawn("Schedule a brief meeting after the event."), "bullets");
  assert.equal(tellsChange(facts("Send a note after the event.", "Mention what you spoke of.")), false);
  assert.equal(slideTypeFor({ kind: "compare", facts: facts("Classmates become colleagues.") }), "bullets", "one thing is not a comparison");
});

test("a claim that numbers prove shows the numbers", () => {
  const facts = (...texts) => texts.map((text) => ({ text }));
  const drawn = (says, ...texts) => slideTypeFor({ kind: "reasons", says, facts: facts(...texts) });
  assert.equal(drawn("Water is about 830 times denser than air", "Water is about 830 times denser than air.", "Turbines must be sturdier."), "big-number");
  assert.equal(drawn("Tidal power costs far more than wind", "Tidal energy costs about $130 per megawatt-hour.", "Wind energy costs about $20 per megawatt-hour."), "stats");
  assert.equal(drawn("Follow up soon", "Send a note within 24-48 hours.", "Speak for under 2 minutes."), "cards", "how long to wait is advice");
  assert.equal(drawn("Alumni help", "The network has 830 million members.", "Ask alumni for advice.", "Send a note."), "cards", "one number among reasons is a detail");
  assert.equal(slideTypeFor({ kind: "explain", says: "The gateway decides", facts: facts("The gateway compares readings.", "It switches the relay itself.") }), "bullets");
  assert.equal(slideTypeFor({ kind: "explain", says: "The gateway decides", facts: facts("The gateway compares readings.") }), "emphasis", "one fact is one statement, not a list");
});

test("the cover's second line is not its title again", () => {
  const title = "First Impressions for Students";
  assert.equal(coverLine({ subtitle: "What the first seconds decide", question: "Why?" }, title), "What the first seconds decide");
  assert.equal(coverLine({ question: "How can a student make seven seconds count?" }, title), "How can a student make seven seconds count?");
  assert.equal(coverLine({ subtitle: "First impressions for students", question: "First impressions, for students?", answer: "x".repeat(200) }, title), null);
});

test("two lists may follow each other, never three", () => {
  const explain = { kind: "explain", says: "It decides", facts: [{ text: "It reads." }, { text: "It compares." }, { text: "It switches." }] };
  assert.deepEqual(slideTypesFor([explain, explain, explain, explain, explain, explain, explain]), ["bullets", "bullets", "cards", "bullets", "bullets", "cards", "bullets"]);
  const define = { ...explain, kind: "define" };
  assert.deepEqual(slideTypesFor([explain, explain, define, explain, explain]), ["bullets", "bullets", "definition", "bullets", "bullets"], "what stands between them is change enough");
  const ends = { ...explain, kind: "conclusion" };
  assert.deepEqual(slideTypesFor([ends, ends, ends]), ["takeaway", "bullets", "takeaway"]);
  assert.deepEqual(slideTypesFor([define, define, define]), ["definition", "definition", "definition"], "facts of one shape keep it");
});

test("a thing the brief names is asked for until a claim speaks of it, whatever a part says it covers", async () => {
  const seen = [], street = { title: "Streets", answers: "Trees cool streets best", leads: "", covers: ["A", "B", "C"], points: [POINTS[0].says, POINTS[2].says] };
  const story = { ...STORY, parts: [street] };
  await think({ brief: "Cooling a hot city: trees, white roofs and water", asks: ["trees", "white roofs", "water"], chat: model(seen, { story, better: { faults: [], ...story } }) });
  const wanted = seen.flatMap((s) => [...s.user.matchAll(/one that answers this part of the brief: (.+)/g)].map((m) => m[1]));
  assert.ok(wanted.includes("white roofs"));
  assert.ok(!wanted.includes("trees") && !wanted.includes("water"));
});

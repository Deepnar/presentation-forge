import { test } from "node:test";
import assert from "node:assert/strict";
import { namesOneOf, publisherNames } from "../src/ai/publishers.js";
import { generateReport, withoutNotes } from "../src/ai/report.js";
import { withoutInvitations } from "../src/ai/chartfacts.js";

/**
 * A page that sells something is written about its seller. A report on three
 * ways of storing energy came back as one on a battery maker whose page was
 * read first.
 */

const SOURCES = ["https://www.dyness.com/blog/why", "https://climate.mit.edu/ask", "https://solarmagazine.com/x", "https://www.seci.co.in/ess", "https://cleanpower.org/facts", "https://www.power.com/a"]
  .map((url) => ({ url, title: url }));
const NOTES = "## Storage\nDyness cabinets pair with solar farms. SECI tenders pay for storage. MIT says pumped hydro holds most storage. Power matters, and power is stored.";

test("the companies read from are known by their sites, never public bodies or plain words", () => {
  assert.deepEqual(publisherNames(SOURCES, NOTES, "How solar farms store energy"), ["dyness", "seci"]);
  assert.deepEqual(publisherNames(SOURCES, NOTES, "How Dyness batteries work"), ["seci"], "asked about, it is the subject");
  assert.deepEqual(publisherNames([{ url: "not a url" }, {}], NOTES, ""), []);
  assert.equal(namesOneOf("The Dyness's cabinets", ["dyness"]), "dyness");
  assert.equal(namesOneOf("Dynessian", ["dyness"]), null);
});

const clean = (n) => `Pumped hydro stores energy as water held high, and point ${n} is that it gives it back when demand returns.`;
const sales = (n) => `Dyness cabinets serve this need well, as point ${n} shows. ${clean(n)}`;
const run = async ({ plans, body }) => {
  const asked = [];
  const chat = async ({ messages }) => {
    const text = messages[1].content;
    asked.push(text);
    if (!/^SECTION: /m.test(text)) return { data: plans.shift() };
    const name = /^SECTION: (.*)$/m.exec(text)[1];
    return { data: body(name, /could not be used/.test(text)) };
  };
  const out = await generateReport({
    inputs: { meta: { brief: "How solar farms store energy: batteries and pumped hydro. 3 people, 10 slides." }, plan: { title: "Storing solar energy", sections: [] }, research: NOTES, identity: {}, sources: SOURCES },
    structure: ["Introduction", "Conclusion"], persist: false, chat,
  });
  return { ...out, asked };
};
const plan = (title, focus) => ({ title, sections: [{ name: "Introduction", focus }, { name: "Conclusion", focus: "What follows." }] });
const four = (make) => ({ paragraphs: [1, 2, 3, 4].map(make) });

test("the notes are never named to somebody who has not seen them", () => {
  const cases = {
    "Research notes indicate that pumped hydro leads.": "Pumped hydro leads.",
    "It works. According to the research notes, this holds.": "It works. This holds.",
    "However, research notes caution that the cost is high.": "However, the cost is high.",
    "As the research notes on the clean energy future observe, farms vary.": "Farms vary.",
    "As stated in the research notes, lithium absorbs power.": "Lithium absorbs power.",
    "While the research notes detail the role of cells, more is needed.": "While the sources detail the role of cells, more is needed.",
    "Research shows that notes matter.": "Research shows that notes matter.",
  };
  for (const [from, to] of Object.entries(cases)) assert.equal(withoutNotes(from), to);
});

test("a plan about the seller is asked for again, and loses its name if it comes back the same", async () => {
  const sold = plan("Dyness storage solutions", "How Dyness leads.");
  const again = await run({ plans: [sold, plan("Storing solar energy", "Why storage is needed.")], body: () => four(clean) });
  assert.equal(again.report.title, "Storing solar energy");
  assert.match(again.asked[1], /It was about dyness/);
  assert.doesNotMatch(again.asked[0], /3 people/, "who presents is not the report's subject");
  const stuck = await run({ plans: [sold, sold], body: () => four(clean) });
  assert.equal(stuck.report.title, "Storing solar energy");
  assert.ok(!stuck.asked.some((t) => /FOCUS: .*Dyness/.test(t)));
});

test("a section about the seller is asked for again, then kept without it", async () => {
  const good = plan("Storing solar energy", "Why storage is needed.");
  const fixed = await run({ plans: [good], body: (_n, again) => four(again ? clean : sales) });
  assert.doesNotMatch(JSON.stringify(fixed.report), /dyness/i);
  const stuck = await run({ plans: [good], body: () => ({ ...four(sales), table: { caption: "Dyness models", header: ["Model", "Use"], rows: [["A", "Farms"], ["B", "Homes"]] } }) });
  assert.doesNotMatch(JSON.stringify(stuck.report.content), /dyness/i);
  assert.equal(stuck.report.content.Introduction.paragraphs.length, 4);
  const once = await run({ plans: [good], body: () => four((n) => (n === 1 ? sales(1) : clean(n))) });
  assert.match(once.report.content.Introduction.paragraphs[0], /Dyness/, "named once, it is evidence");
});

test("a slide never sends its audience to a company the brief does not name", () => {
  const closing = { type: "closing", headline: "Storage carries the evening", body: "Batteries lead today. Contact EASYWAY for a quote.", cta: "Contact EASYWAY for a project-based recommendation." };
  assert.deepEqual(withoutInvitations(closing, "how farms store energy"), { type: "closing", headline: "Storage carries the evening", body: "Batteries lead today." });
  assert.equal(withoutInvitations(closing, "a pitch for EasyWay"), closing, "the person's own company");
  const plain = { type: "closing", headline: "Call on your council to act", cta: "Contact your local grid operator." };
  assert.equal(withoutInvitations(plain, ""), plain);
});

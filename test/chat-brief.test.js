import { test } from "node:test";
import assert from "node:assert/strict";
import { applyFormat, briefOf, cardLines, formatOf, keptOf, nameOf, sayField, sayOrigin, withUsualTheme } from "../app/web/src/lib/chatBrief.js";
import { cleanPlan, removePart } from "../app/web/src/lib/outline.js";
import { pipelineArgs, setField, withDefaults } from "../packages/brief/brief.js";

const brief = (fields = {}, rest = {}) => withDefaults({ words: "", own: [], documents: [], fields: Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, { value: v, from: "said" }])), ...rest });

test("a line says its value and who it came from", () => {
  const u = brief({ topic: "Tides", team: { members: [{ name: "Asha", roll: "", presenting: true }, { name: "Ben", roll: "", presenting: false }] }, maxSlides: 12 });
  assert.equal(sayField(u, "team"), "Asha");
  assert.equal(sayField(u, "maxSlides"), "12 slides");
  assert.equal(sayField(setField(u, "mode", "solo"), "team"), "Just me");
  assert.equal(sayField(brief({ team: { size: 11 } }), "team"), "11 people");
  assert.equal(sayField(u, "audience"), "");
});

test("an unsaid line is a guess, a saved one is from last time, a file is named", () => {
  const u = brief({ topic: "Tides" }, { documents: [{ name: "notes.pdf", token: "t", words: 900, is: "material" }] });
  assert.equal(sayOrigin(u, "topic"), null, "their own words need no mark");
  assert.equal(sayOrigin(u, "researchSource")[0], "my guess");
  const more = { ...u, fields: { ...u.fields, guide: { value: { name: "Dr. Rao" }, from: "kept" }, audience: { value: "Class", from: "document" } } };
  assert.equal(sayOrigin(more, "guide")[0], "last time");
  assert.equal(sayOrigin(more, "audience")[0], "notes.pdf");
});

test("the card shows what matters for what is made, and the rest behind one press", () => {
  const { shown, more } = cardLines(brief({ topic: "Tides", thesis: "The moon does it" }));
  assert.ok(shown.includes("thesis") && shown.includes("maxSlides"));
  assert.ok(more.includes("guide") && !shown.includes("guide"));
  assert.equal([...shown, ...more].filter((k, i, all) => all.indexOf(k) !== i).length, 0, "no line twice");
  const report = cardLines(brief({ topic: "Tides", makes: ["report"] }));
  assert.equal(report.shown.includes("maxSlides"), false);
  assert.ok([...report.shown, ...report.more].includes("depth"));
});

test("a chat from before the brief still starts the same work", () => {
  const u = briefOf({ topic: "Tides", kind: "deck", briefing: { audience: "Class", maxSlides: 12, team: { members: [{ name: "Asha", roll: "4", presenting: true }] }, researchSource: "upload", uploadedSource: { token: "t1", name: "notes.pdf", words: 500 } } });
  const { makes, deck } = pipelineArgs(u);
  assert.deepEqual(makes, ["deck"]);
  assert.deepEqual([deck.brief, deck.maxSlides, deck.upload, deck.identity.team.members[0].name], ["Tides", 12, [{ token: "t1", name: "notes.pdf" }], "Asha"]);
  assert.deepEqual(briefOf({ topic: "Tides", kind: "report", briefing: {} }).fields.makes.value, ["report"]);
});

test("a format is people, length and look, and never the subject", () => {
  const u = brief({ topic: "Tides", team: { members: [{ name: "Asha" }] }, maxSlides: 9, theme: "swiss-international" }), format = formatOf(u);
  assert.equal("topic" in format, false);
  const other = applyFormat(brief({ topic: "Rocks" }), format);
  assert.deepEqual([other.fields.topic.value, other.fields.maxSlides.value, other.fields.team.value.members[0].name], ["Rocks", 9, "Asha"]);
  assert.equal("topic" in keptOf(u), false);
});

test("the usual look stands in for a guess, not for a choice", () => {
  assert.equal(withUsualTheme(brief({ topic: "x" }), "sci-fi-hud").fields.theme.value, "sci-fi-hud");
  assert.equal(withUsualTheme(brief({ topic: "x", theme: "warm-humanist" }), "sci-fi-hud").fields.theme.value, "warm-humanist");
});

test("a chat is named by what was said, or by its first file", () => {
  assert.equal(nameOf("Tides\n and   the moon"), "Tides and the moon");
  assert.equal(nameOf("", [{ name: "my_final-report.pdf" }]), "my final report");
  assert.ok(nameOf("word ".repeat(40)).length <= 60);
  assert.equal(nameOf(""), "New chat");
});

test("an outline goes on without empty slides, and a removed part keeps its slides", () => {
  const plan = { title: "T", sections: ["A", "B", "C"], owners: ["x", "y", "z"], slides: [{ type: "title", purpose: "T" }, { type: "bullets", section: 2, purpose: " c " }, { type: "bullets", section: 9, purpose: "far" }, { type: "bullets", section: 1, purpose: "  " }] };
  assert.deepEqual(cleanPlan(plan).slides.map((s) => [s.section, s.purpose]), [[null, "T"], [2, "c"], [2, "far"]]);
  const less = removePart({ ...plan, slides: [{ section: 0, purpose: "a" }, { section: 1, purpose: "b" }, { section: 2, purpose: "c" }] }, 1);
  assert.deepEqual([less.sections, less.owners, less.slides.map((s) => s.section)], [["A", "C"], ["x", "z"], [0, 0, 1]]);
  assert.equal(removePart({ sections: ["A"], slides: [] }, 0).sections.length, 1);
});

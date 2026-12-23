// Who presents which slide of a project, and a project as a PDF, Markdown or
// a zip of everything it holds.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import YAML from "yaml";
import JSZip from "jszip";
import { pairSlides, withSlideId, mergedOrder } from "../src/projects/deck-pairs.js";

const scratch = await mkdtemp(path.join(tmpdir(), "forge-output-"));
process.env.FORGE_DB_PATH = path.join(scratch, "forge.db");
process.env.FORGE_CONFIG_DIR = path.join(scratch, "config");
process.env.FORGE_DECKS_DIR = path.join(scratch, "decks");
process.env.FORGE_PROJECTS_BACKEND = "sqlite";
process.env.FORGE_HOSTED = "0";
const { importGeneratedProject } = await import("../src/projects/import-generated.js");
const { projectPresenters, setPresenters, shareOut } = await import("../src/projects/presenters.js");
const { projectDownload } = await import("../src/projects/downloads.js");
const { changeProjectTheme } = await import("../src/projects/retheme.js");
const { slideLayoutOptions } = await import("../src/projects/slide-layouts.js");
const store = await import("../src/projects/store.js");
const { closeDb } = await import("../src/db.js");

const owner = "owner@example.test";
const bullets = (headline, more = {}) => ({ type: "bullets", headline, bullets: ["First claim", "Second claim", "Third claim", "Fourth claim"], ...more });
let serial = 0;
async function project(more = {}) {
  const slug = `out-${++serial}`, dir = path.join(process.env.FORGE_DECKS_DIR, slug);
  await mkdir(path.join(dir, "research"), { recursive: true });
  await writeFile(path.join(dir, "research", "notes.md"), "What was read");
  await writeFile(path.join(dir, "deck.yaml"), YAML.stringify({ title: "Shared talk", slides: [
    { type: "title", headline: "Shared talk" }, bullets("One", { presenter: "Asha", notes: "Say hello" }), bullets("Two", { cites: [{ url: "https://example.test/a", title: "A paper" }] }), bullets("Three"), bullets("Four"),
  ] }));
  await writeFile(path.join(dir, "meta.yaml"), YAML.stringify({ owner, status: "ready", team: { label: "Group 4", members: [{ name: "Asha" }, { name: "Ravi" }] }, ...more }));
  return (await importGeneratedProject({ slug, requestId: "request-one", principal: { email: owner } })).project;
}
const line = (scene) => scene.elements.find((e) => e.id.endsWith(":chrome:presenter"))?.paragraphs[0].runs[0].text;

before(async () => mkdir(process.env.FORGE_DECKS_DIR, { recursive: true }));
after(async () => { closeDb(); await rm(scratch, { recursive: true, force: true }); });

test("slides are paired by what they say, then by title, then in order", () => {
  const s = (id, title, text) => ({ id, title, blocks: [{ id: `${id}-b1`, text }] });
  const before = [s("legacy-s1", "A", "a"), s("legacy-s2", "B", "b"), s("legacy-s3", "C", "c")];
  const after = [s("legacy-s1", "New", "n"), s("legacy-s2", "C", "c"), s("legacy-s3", "A", "changed"), s("legacy-s4", "B", "b")];
  assert.deepEqual(pairSlides(before, after), [{ id: "legacy-s5", same: false }, { id: "legacy-s3", same: true }, { id: "legacy-s1", same: false }, { id: "legacy-s2", same: true }]);
  assert.deepEqual(pairSlides(before, before.map((x) => ({ ...x, title: `${x.title}!` }))).map((p) => p.id), before.map((x) => x.id), "all retitled: still the same slides");
  assert.deepEqual(withSlideId(s("legacy-s1", "legacy-s1", "x"), "legacy-s12").blocks[0].id, "legacy-s12-b1");
  assert.deepEqual(mergedOrder({ before: ["a", "b", "c"], after: ["c", "a", "b"], current: ["a", "b", "c"] }), ["c", "a", "b"], "theirs was the deck's order, so the deck's holds");
});

test("a named presenter is drawn on the slide and survives a theme, a layout and a rewrite", async () => {
  const p = await project();
  const seen = await projectPresenters({ owner, id: p.id });
  assert.deepEqual(seen.people, ["Asha", "Ravi"]);
  assert.deepEqual(seen.slides.map((s) => [s.can, s.name]), [[false, ""], [true, "Asha"], [true, "Group 4"], [true, "Group 4"], [true, "Group 4"]]);
  await assert.rejects(setPresenters({ owner, id: p.id, baseRevision: 0, slides: { [p.scenes[0].id]: "Ravi" } }), { code: "bad-presenters" });
  const { doc } = await setPresenters({ owner, id: p.id, baseRevision: 0, slides: { [p.scenes[2].id]: "  Ravi   Rao " } });
  assert.equal(line(doc.scenes[2]), "Ravi Rao");
  assert.equal(doc.revision, 1);
  const themed = (await changeProjectTheme({ owner, id: p.id, theme: "art-deco", baseRevision: 1 })).doc;
  assert.deepEqual(themed.scenes.map(line), [undefined, "Asha", "Ravi Rao", "Group 4", "Group 4"]);
  const { options } = await slideLayoutOptions({ owner, id: p.id, slideId: p.scenes[2].id });
  assert.ok(options.length > 0 && options.every((o) => o.scene.presenter === "Ravi Rao" && line(o.scene) === "Ravi Rao"));
  const back = (await setPresenters({ owner, id: p.id, baseRevision: 2, slides: { [p.scenes[2].id]: null } })).doc;
  assert.equal(line(back.scenes[2]), "Group 4", "back to the deck's own");
  assert.equal((await setPresenters({ owner, id: p.id, baseRevision: 0, slides: {} })).status, "stale");
});

test("slides are shared out in turn, and a team with no name still gets its line", async () => {
  assert.deepEqual(Object.values(shareOut(["1", "2", "3", "4", "5"], ["A", "B", "C"])), ["A", "A", "B", "B", "C"]);
  const p = await project({ team: { label: "", members: [] } });
  assert.equal(line(p.scenes[2]), undefined);
  const { doc } = await setPresenters({ owner, id: p.id, baseRevision: 0, share: ["Mina", "Omar"] });
  assert.deepEqual(doc.scenes.map(line), [undefined, "Mina", "Mina", "Omar", "Omar"]);
});

test("a project comes out as Markdown, a PDF and a zip with its sources beside it", async () => {
  const p = await project();
  const md = (await projectDownload({ owner, id: p.id, format: "md" })).bytes.toString("utf8");
  assert.match(md, /^# Shared talk\n/); assert.match(md, /## 2\. One\n\n\*Asha\*\n\n- First claim/); assert.match(md, /> Say hello/);
  const { bytes } = await projectDownload({ owner, id: p.id, format: "zip" });
  const zip = await JSZip.loadAsync(bytes);
  assert.deepEqual(Object.keys(zip.files).sort(), ["presentation.pdf", "presentation.pptx", "research.md", "slides.md", "sources.md", "speaker script.docx"]);
  assert.match(await zip.file("sources.md").async("string"), /A paper\n  https:\/\/example\.test\/a/);
  assert.equal((await zip.file("presentation.pdf").async("nodebuffer")).subarray(0, 5).toString(), "%PDF-");
  await assert.rejects(projectDownload({ owner: "other@example.test", id: p.id, format: "md" }), { code: "not-found" });
});

test("a project that names somebody else's deck gets none of its files", async () => {
  const theirs = await project(), slug = theirs.origin.sourceDeck;
  const mine = await store.createProject({ owner: "other@example.test", title: "Mine", scenes: theirs.scenes.slice(0, 1), origin: { kind: "import", sourceDeck: slug } });
  const { bytes } = await projectDownload({ owner: "other@example.test", id: mine.doc.id, format: "zip" });
  assert.ok(!(await JSZip.loadAsync(bytes)).file("research.md"));
});

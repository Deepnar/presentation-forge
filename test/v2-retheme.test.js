// Changing a project's theme recompiles its stored DeckIntent in the new
// theme and carries the person's edits across — the F3 foundation: a
// project keeps the structure it was compiled from, server-side.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import YAML from "yaml";

const scratch = await mkdtemp(path.join(tmpdir(), "forge-retheme-"));
process.env.FORGE_DB_PATH = path.join(scratch, "forge.db");
process.env.FORGE_CONFIG_DIR = path.join(scratch, "config");
process.env.FORGE_DECKS_DIR = path.join(scratch, "decks");
process.env.FORGE_PROJECTS_BACKEND = "sqlite";
process.env.FORGE_HOSTED = "0";
const { importGeneratedProject } = await import("../src/projects/import-generated.js");
const { changeProjectTheme } = await import("../src/projects/retheme.js");
const store = await import("../src/projects/store.js");
const { createDocument } = await import("../packages/model/engine.ts");
const { validateScene } = await import("../packages/model/scene.ts");
const { keepNotes } = await import("../src/projects/slide-choices.js");
const { FOLDED_NOTES_HEADING } = await import("../packages/compiler/mechanisms.ts");
const { closeDb } = await import("../src/db.js");

const owner = "owner@example.test";
const deck = {
  title: "Retheme", theme: "warm-humanist",
  slides: [
    { type: "title", headline: "Retheme" },
    { type: "bullets", headline: "Points", bullets: ["One point", "Two point", "Three point", "Four point"], presenter: "Ada" },
    { type: "cards", headline: "Cards", cards: [{ title: "A", body: "First" }, { title: "B", body: "Second" }, { title: "C", body: "Third" }] },
    { type: "table", headline: "Values", columns: ["Cell", "Score"], rows: [["A", "1"], ["B", "2"]] },
  ],
};
let serial = 0;
async function imported() {
  const slug = `retheme-${++serial}`, dir = path.join(process.env.FORGE_DECKS_DIR, slug);
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, "deck.yaml"), YAML.stringify(deck));
  await writeFile(path.join(dir, "meta.yaml"), YAML.stringify({ owner, status: "ready" }));
  return (await importGeneratedProject({ slug, requestId: `request-${serial}`, principal: { email: owner } })).project;
}
const save = (project, scenes) => store.saveProject({ owner, id: project.id, baseRevision: project.revision, title: project.title, scenes, theme: project.theme, origin: project.origin });

before(async () => mkdir(process.env.FORGE_DECKS_DIR, { recursive: true }));
after(async () => { closeDb(); await rm(scratch, { recursive: true, force: true }); });

test("an imported project keeps its DeckIntent and chrome recipe server-side", async () => {
  const project = await imported();
  const { intent } = await store.getProjectIntent({ owner, id: project.id });
  assert.equal(intent.deck.slides.length, 4);
  assert.equal(intent.chrome.slides.length, 4);
  assert.equal(intent.chrome.slides[1].presenterText, "Ada");
  assert.equal((await store.getProjectIntent({ owner: "someone@else.test", id: project.id })).intent, null, "owner-checked");
  assert.equal("intent" in project, false, "the browser's document never carries it");
});

test("a new theme restyles every slide and keeps the person's edits, order and deletions", async () => {
  const project = await imported();
  const doc = await createDocument(structuredClone(project.scenes));
  const [, points, cards] = project.scenes;
  const heading = points.elements.find((e) => e.id.endsWith(":title:heading"));
  const frame = cards.elements.find((e) => e.id.endsWith(":frame"));
  const apply = (slideId, op) => doc.apply({ id: `e-${Math.random()}`, slideId, op, baseRevision: doc.snapshot().revision, actor: "human" });
  await apply(points.id, { type: "element.updateText", id: heading.id, paragraphs: [{ runs: [{ ...heading.paragraphs[0].runs[0], text: "My heading" }] }] });
  await apply(cards.id, { type: "element.move", id: frame.id, x: frame.x + 0.5, y: frame.y });
  // The person moves the table slide first and deletes the title slide.
  const edited = doc.snapshot().scenes;
  const reordered = [edited[3], edited[1], edited[2]];
  const saved = await save(project, reordered);
  assert.equal(saved.status, "saved");

  const result = await changeProjectTheme({ owner, id: project.id, theme: "editorial-magazine", mode: "light", baseRevision: saved.doc.revision });
  assert.equal(result.status, "saved");
  const next = result.doc;
  assert.deepEqual(next.theme, { name: "editorial-magazine", variant: "light" });
  assert.deepEqual(next.scenes.map((s) => s.id), reordered.map((s) => s.id), "same slides, same order, the deleted one stays deleted");
  for (const scene of next.scenes) assert.ok((await validateScene(scene)).ok);
  assert.notDeepEqual(next.scenes[1].background, saved.doc.scenes[1].background, "the ground changed");
  assert.equal(next.scenes[1].elements.find((e) => e.id === heading.id).paragraphs[0].runs[0].text, "My heading", "their wording is kept");
  assert.equal(next.scenes[2].elements.find((e) => e.id === frame.id).x, frame.x + 0.5, "their move is kept");
  const number = next.scenes[0].elements.find((e) => e.id.endsWith(":chrome:slide-number"));
  assert.equal(number?.paragraphs[0].runs[0].text, "1 / 3", "numbering follows their order");
  const history = await store.listRevisions({ owner, id: project.id });
  assert.ok(history.revisions.some((r) => /Changed the theme to editorial-magazine/.test(r.summary ?? "")));
});

test("words a person changed or added take the new theme's paint, and keep the colour they chose", async () => {
  const project = await imported();
  const doc = await createDocument(structuredClone(project.scenes));
  const [, points, cards] = project.scenes;
  const heading = points.elements.find((e) => e.id.endsWith(":title:heading")), other = cards.elements.find((e) => e.id.endsWith(":title:heading"));
  const apply = (slideId, op) => doc.apply({ id: `e-${Math.random()}`, slideId, op, baseRevision: doc.snapshot().revision, actor: "human" });
  const run = heading.paragraphs[0].runs[0];
  await apply(points.id, { type: "element.updateText", id: heading.id, paragraphs: [{ runs: [{ ...run, text: "Mine and " }, { ...run, text: "red", color: "FF0000" }] }] });
  await apply(points.id, { type: "element.add", element: { id: "own", kind: "text", x: 1, y: 6, w: 3, h: 0.5, paragraphs: [{ runs: [{ ...run, text: "Added" }] }] } });
  await apply(cards.id, { type: "element.setTextStyle", id: other.id, style: { italic: true } });
  const saved = await save(project, doc.snapshot().scenes);
  assert.equal(saved.status, "saved");
  const { doc: next } = await changeProjectTheme({ owner, id: project.id, theme: "linear-dark", mode: "dark", baseRevision: saved.doc.revision });
  const plain = await imported();
  const { doc: untouched } = await changeProjectTheme({ owner, id: plain.id, theme: "linear-dark", mode: "dark", baseRevision: plain.revision });
  const at = (d, i, id) => d.scenes[i].elements.find((e) => e.id === id).paragraphs[0].runs;
  const want = at(untouched, 1, heading.id)[0];
  assert.notEqual(want.color, run.color);
  const [mine, red] = at(next, 1, heading.id);
  assert.deepEqual([mine.text, mine.color, mine.family], ["Mine and ", want.color, want.family]);
  assert.deepEqual([red.text, red.color, red.family], ["red", "FF0000", want.family]);
  assert.equal(at(next, 1, "own")[0].color, want.color);
  assert.deepEqual([at(next, 2, other.id)[0].color, at(next, 2, other.id)[0].italic], [want.color, true]);
});

test("dark appearance, a stale revision, and a project without a stored intent", async () => {
  const project = await imported();
  const dark = await changeProjectTheme({ owner, id: project.id, theme: "warm-humanist", mode: "dark", baseRevision: 0 });
  assert.equal(dark.status, "saved");
  assert.deepEqual(dark.doc.theme, { name: "warm-humanist", variant: "dark" });
  assert.equal((await changeProjectTheme({ owner, id: project.id, theme: "warm-humanist", mode: "light", baseRevision: 0 })).status, "stale");
  const bare = await store.createProject({ owner, title: "Bare", scenes: project.scenes });
  await assert.rejects(changeProjectTheme({ owner, id: bare.doc.id, theme: "warm-humanist", mode: "dark", baseRevision: 0 }), { code: "no-intent" });
  await assert.rejects(changeProjectTheme({ owner: "someone@else.test", id: project.id, theme: "warm-humanist", baseRevision: 1 }), { code: "not-found" });
});

test("a slide the Assistant added restyles with the rest", async () => {
  const project = await imported();
  const { compileSlide } = await import("../src/projects/slide-compile.js");
  const added = await compileSlide({ owner, id: project.id }, { slide: { title: "Added", blocks: [{ kind: "list", items: ["One", "Two", "Three"] }] }, index: 1, total: 5 });
  assert.ok(added?.id);
  const scenes = [project.scenes[0], added, ...project.scenes.slice(1)];
  const saved = await save(project, scenes);
  const result = await changeProjectTheme({ owner, id: project.id, theme: "editorial-magazine", mode: "light", baseRevision: saved.doc.revision });
  const after = result.doc.scenes.find((s) => s.id === added.id);
  assert.equal(after.layoutState, "managed", "recompiled, not kept as a hand-made slide");
  assert.notDeepEqual(after.background, added.background);
  assert.ok(JSON.stringify(after.elements).includes("Three"));
});

test("a rewrite counts only on the slide that took it: rejected or undone, a new theme keeps the older wording", async () => {
  const { compileSlide } = await import("../src/projects/slide-compile.js");
  const project = await imported(), at = 1, id = project.scenes[at].id;
  const rewrite = (text) => compileSlide({ owner, id: project.id }, { slide: { title: "Points", blocks: [{ kind: "text", text }, { kind: "text", label: "Nothing said" }] }, index: at, total: 4, replaces: id });
  const words = (doc) => JSON.stringify(doc.scenes[at].elements);
  const theme = async (doc, name) => (await changeProjectTheme({ owner, id: project.id, theme: name, mode: "light", baseRevision: doc.revision })).doc;

  await rewrite("Never approved");
  let doc = await theme(project, "editorial-magazine");
  assert.ok(words(doc).includes("Two point") && !words(doc).includes("Never approved"), "rejected: the original stays");

  const taken = await rewrite("Approved wording");
  assert.equal(JSON.stringify(taken).includes("Nothing said"), false, "a block with no words draws nothing");
  doc = (await store.saveProject({ owner, id: project.id, baseRevision: doc.revision, title: doc.title, theme: doc.theme, origin: doc.origin, scenes: doc.scenes.map((s) => s.id === id ? taken : s) })).doc;
  await rewrite("Rejected later");
  doc = await theme(doc, "warm-humanist");
  assert.ok(words(doc).includes("Approved wording") && !words(doc).includes("Rejected later"));
  doc = await theme(doc, "editorial-magazine");
  assert.ok(words(doc).includes("Approved wording"), "the mark survives a theme change");

  doc = (await store.saveProject({ owner, id: project.id, baseRevision: doc.revision, title: doc.title, theme: doc.theme, origin: doc.origin, scenes: doc.scenes.map((s) => s.id === id ? project.scenes[at] : s) })).doc;
  doc = await theme(doc, "warm-humanist");
  assert.ok(words(doc).includes("Two point") && !words(doc).includes("Approved wording"), "undone: the original again");
  assert.equal(await compileSlide({ owner, id: project.id }, { slide: { title: "Empty", blocks: [{ kind: "text" }] }, index: 1, total: 4, replaces: id }), null);
});

test("a slide laid out another way draws each card under its own text, reordered by the person or not", async () => {
  const { slideInLayout } = await import("../src/projects/slide-layouts.js");
  const project = await imported();
  // A list slide has no cards; laid out as parts it gains one per block.
  const { compileSlide } = await import("../src/projects/slide-compile.js");
  const id = project.scenes[1].id;
  const plain = await compileSlide({ owner, id: project.id }, { slide: { title: "Points", blocks: [{ kind: "text", text: "One claim worth remembering." }, { kind: "list", items: ["First", "Second", "Third"] }] }, index: 1, total: 4, replaces: id });
  let doc = (await save(project, project.scenes.map((s) => s.id === id ? plain : s))).doc;
  const covered = (scene) => scene.elements.filter((e) => e.kind === "text").filter((t) => scene.elements.some((f) => f.id === t.id.replace(/:content$/, ":frame") && f.id !== t.id && f.z >= t.z)).map((t) => t.id);
  const { scene } = await slideInLayout({ owner, id: project.id, slideId: id, layout: "cards", index: 1, total: 4 });
  assert.ok(scene?.elements.some((e) => e.id.endsWith(":frame")), "cards were drawn");
  assert.deepEqual(covered(scene), []);

  const live = await createDocument(structuredClone(doc.scenes));
  const heading = plain.elements.find((e) => e.id.endsWith(":title:heading")).id;
  await live.apply({ id: "top", slideId: id, op: { type: "element.reorder", id: heading, toIndex: 99 }, baseRevision: 0, actor: "human" });
  doc = (await save(doc, live.snapshot().scenes)).doc;
  const again = (await slideInLayout({ owner, id: project.id, slideId: id, layout: "cards", index: 1, total: 4 })).scene;
  assert.deepEqual(covered(again), []);
  assert.equal([...again.elements].sort((a, b) => a.z - b.z).at(-1).id, heading, "their order stands");
});

test("a script written into the notes stays through a change of theme", async () => {
  const project = await imported();
  const doc = await createDocument(structuredClone(project.scenes));
  const script = "Good morning. Here is why each of these four points matters to you.";
  // As the script writer leaves them: not marked as the person's own words.
  await doc.apply({ id: "script", slideId: null, op: { type: "slide.setNotes", id: project.scenes[1].id, notes: script, edited: false }, baseRevision: doc.snapshot().revision, actor: "human" });
  const saved = await save(project, doc.snapshot().scenes);
  const { doc: next } = await changeProjectTheme({ owner, id: project.id, theme: "editorial-magazine-dark", mode: "light", baseRevision: saved.doc.revision });
  assert.equal(next.scenes[1].notes, script);
});

test("only the words a layout had no room for change in the notes", () => {
  const list = (...words) => `${FOLDED_NOTES_HEADING}\n${words.map((w) => `- ${w}`).join("\n")}`;
  const notes = (had, fresh) => keepNotes({ notes: fresh }, { notes: had }).notes;
  assert.equal(notes(`Mine.\n\n${list("old", "older")}\n\nSource: a book`, `Theirs.\n\n${list("new")}`), `Mine.\n\nSource: a book\n\n${list("new")}`);
  assert.equal(notes(list("old"), "Theirs."), undefined);
  assert.equal(notes(undefined, list("new")), list("new"));
});

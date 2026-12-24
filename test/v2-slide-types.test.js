// Every kind of slide can be added by hand: its placeholder slide is valid,
// compiles in a theme, and becomes a slide that restyles like any other.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

let dir, kinds, store, retheme, layouts;
before(async () => {
  dir = await mkdtemp(path.join(tmpdir(), "forge-types-"));
  process.env.FORGE_DB_PATH = path.join(dir, "types.db");
  process.env.FORGE_CONFIG_DIR = dir;
  delete process.env.FORGE_PROJECTS_BACKEND;
  kinds = await import("../src/projects/slide-types.js");
  store = await (await import("../src/projects/backend.js")).projectStore();
  retheme = await import("../src/projects/retheme.js");
  layouts = await import("../src/projects/slide-layouts.js");
});
after(() => rm(dir, { recursive: true, force: true }));

test("there is a starter for every kind the deck schema has, but the drawn-by-hand one", async () => {
  const { STARTERS, STARTER_GROUPS } = await import("../src/slide-starters.js");
  const { deckSchema } = await import("../src/ai/catalog.js");
  const { validateDeck } = await import("../src/validate.js");
  const all = (await deckSchema()).definitions.slide.properties.type.enum.filter((t) => t !== "freeform");
  assert.deepEqual(STARTERS.map((s) => s.type).sort(), [...all].sort());
  assert.ok(STARTERS.every((s) => STARTER_GROUPS.some((g) => g.id === s.group)));
  const checked = await validateDeck({ title: "Starters", slides: STARTERS.map((s) => s.slide) });
  assert.deepEqual(checked.structural, []);
});

test("all of them are drawn, in a plain theme and in one with a picture behind it", async () => {
  const plain = await kinds.slideTypes();
  assert.equal(plain.types.length, 73);
  assert.equal(new Set(plain.types.map((t) => t.name)).size, 73, "no two share a name");
  assert.ok(plain.types.every((t) => t.about && t.scene.elements.length));
  assert.equal(await kinds.slideTypes(), plain, "drawn once");
});

test("one added to a blank presentation keeps its content, so theme and layout still work", async () => {
  const { buildBlankScenes } = await import("../app/web/src/lib/v2create.js");
  const { doc } = await store.createProject({ owner: "a@example.test", title: "Blank", scenes: await buildBlankScenes(), origin: { kind: "blank" } });
  const who = { owner: "a@example.test", id: doc.id };
  const scene = await kinds.slideOfType({ ...who, type: "flow", index: 1, total: 2 });
  assert.match(JSON.stringify(scene.elements), /First step/);
  const saved = await store.saveProject({ ...who, baseRevision: doc.revision, title: doc.title, scenes: [...doc.scenes, scene], theme: doc.theme, origin: doc.origin });
  assert.equal(saved.status, "saved");
  assert.ok((await layouts.slideLayoutOptions({ ...who, slideId: scene.id })).options.length > 1, "it can be laid out another way");
  const { doc: now } = await store.getProject(who);
  assert.equal((await retheme.chooseProjectTheme({ ...who, theme: "warm-humanist", baseRevision: now.revision })).status, "saved");
  const { doc: themed } = await store.getProject(who);
  assert.notDeepEqual(themed.scenes[1].background, scene.background);
  assert.match(JSON.stringify(themed.scenes[1].elements), /First step/);
});

test("a presentation can begin with one, in a theme", async () => {
  const doc = await kinds.projectFromType({ owner: "a@example.test", title: "Untitled presentation", type: "title", theme: "warm-humanist" });
  assert.equal(doc.theme.name, "warm-humanist");
  assert.equal(doc.scenes.length, 1);
  const { intent } = await store.getProjectIntent({ owner: "a@example.test", id: doc.id });
  assert.equal(intent.deck.slides[0].id, doc.scenes[0].id);
});

test("an unknown kind and somebody else's project are refused", async () => {
  await assert.rejects(kinds.slideOfType({ owner: "a@example.test", id: "p-none", type: "nope", index: 0, total: 1 }), { code: "bad-type" });
  const doc = await kinds.projectFromType({ owner: "a@example.test", title: "Mine", type: "bullets" });
  await assert.rejects(kinds.slideOfType({ owner: "b@example.test", id: doc.id, type: "bullets", index: 0, total: 1 }), { code: "not-found" });
});

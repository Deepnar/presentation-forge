// Deleting an account removes everything it made: its V2 projects (with
// the rows that cascade from them) and its legacy deck folders. Nobody
// else's work, and no ownerless local project, is touched.
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, writeFile, rm, access } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import YAML from "yaml";

const scratch = await mkdtemp(path.join(tmpdir(), "forge-delete-"));
process.env.FORGE_DB_PATH = path.join(scratch, "forge.db");
process.env.FORGE_CONFIG_DIR = path.join(scratch, "config");
process.env.FORGE_DECKS_DIR = path.join(scratch, "decks");
process.env.FORGE_PROJECTS_BACKEND = "sqlite";
process.env.FORGE_HOSTED = "0";
const auth = await import("../src/auth.js");
const { importGeneratedProject } = await import("../src/projects/import-generated.js");
const store = await import("../src/projects/store.js");
const { listPresets, savePreset } = await import("../src/presets.js");
const { closeDb } = await import("../src/db.js");
after(async () => { closeDb(); await rm(scratch, { recursive: true, force: true }); });

async function deckFor(owner, slug) {
  const dir = path.join(process.env.FORGE_DECKS_DIR, slug);
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, "deck.yaml"), YAML.stringify({ title: slug, theme: "warm-humanist", slides: [
    { type: "title", headline: slug },
    { type: "bullets", headline: "Points", bullets: ["One point", "Two point", "Three point", "Four point"] },
  ] }));
  await writeFile(path.join(dir, "meta.yaml"), YAML.stringify({ owner, status: "ready" }));
  return dir;
}

test("an account's projects and decks go with it; nobody else's do", async () => {
  const gone = "leaving@example.test", stays = "staying@example.test";
  await auth.register({ name: "Leaving", email: gone, password: "test-password-123" });
  await auth.register({ name: "Staying", email: stays, password: "test-password-123" });

  const goneDeck = await deckFor(gone, "leaving-deck");
  const staysDeck = await deckFor(stays, "staying-deck");
  const mine = await importGeneratedProject({ slug: "leaving-deck", requestId: "r-leaving", principal: { email: gone } });
  const theirs = await importGeneratedProject({ slug: "staying-deck", requestId: "r-staying", principal: { email: stays } });
  const local = await store.createProject({ owner: null, title: "Local", scenes: theirs.project.scenes });
  assert.equal((await store.listProjects({ owner: gone })).projects.length, 1);

  for (const email of [gone, stays]) await savePreset(email, { name: "Our format", team: { members: [{ name: "A teammate" }] } });

  await auth.deleteUserAccount(gone);

  assert.deepEqual((await store.listProjects({ owner: gone })).projects, [], "the account's projects are gone");
  assert.equal((await store.getProject({ admin: true, id: mine.project.id })).doc, null, "the row itself is gone, not only hidden");
  await assert.rejects(() => access(goneDeck), "its deck folder is gone");

  assert.deepEqual(await listPresets(gone), [], "its saved formats, teammates' names included, are gone");
  assert.equal((await listPresets(stays)).length, 1);
  assert.equal((await store.listProjects({ owner: stays })).projects.length, 1, "another account's project stays");
  await access(staysDeck);
  assert.ok((await store.getProject({ owner: null, id: local.doc.id })).doc, "an ownerless local project stays");
});

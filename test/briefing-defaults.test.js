import { test, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

const scratch = await mkdtemp(path.join(tmpdir(), "forge-briefing-"));
process.env.FORGE_DB_PATH = path.join(scratch, "forge.db");
process.env.FORGE_CONFIG_DIR = scratch;
const auth = await import("../src/auth.js");
const { briefingDefaults, saveBriefingDefaults } = await import("../src/briefing-defaults.js");
const { understand } = await import("../src/ai/understand.js");
after(() => rm(scratch, { recursive: true, force: true }));

test("names and preferences come back for the next deck, its subject does not", async () => {
  await auth.register({ name: "A", email: "a@example.test", password: "test-password-123" });
  await auth.register({ name: "B", email: "b@example.test", password: "test-password-123" });
  const [a, b] = ["a@example.test", "b@example.test"].map(auth.getUserId);
  assert.equal(briefingDefaults(a), null);
  saveBriefingDefaults(a, {
    team: { label: "Group 4", members: [{ name: "Asha", roll: "12", presenting: true }, { name: "  " }] },
    guide: { name: "Dr. Rao" }, academic: { subject: "Physics", year: "TE" },
    density: "dense", branding: "loud", thesis: "Tides matter", title: "Tides",
  });
  const kept = briefingDefaults(a);
  assert.equal(briefingDefaults(b), null, "another account's");
  assert.deepEqual(kept.team.members, [{ name: "Asha", roll: "12", presenting: true }]);
  assert.equal("branding" in kept, false, "not a choice there is");

  const next = (themes) => understand({ words: "Tides and the moon", kept: { ...kept, theme: "my:gone" }, themes, chat: async () => ({ data: { topic: "Tides and the moon", makes: ["deck"], cover: [], people: [], settings: [], questions: [] } }) });
  const u = await next([{ name: "swiss-international", label: "Swiss" }]);
  assert.deepEqual([u.fields.team.value.members[0].name, u.fields.team.from], ["Asha", "kept"]);
  assert.equal(u.fields.density.value, "dense");
  assert.equal(u.fields.branding.value, "full");
  assert.equal(u.fields.thesis, undefined);
  assert.equal(u.fields.theme, undefined, "a theme since removed is not a choice");
});

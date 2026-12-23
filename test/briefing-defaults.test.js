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
const { initialBriefing, rememberBriefing } = await import("../app/web/src/lib/briefing.js");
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

  rememberBriefing(kept);
  const next = initialBriefing({ guide: { name: "Default guide", designation: "Professor" } });
  assert.equal(next.team.members[0].name, "Asha");
  assert.deepEqual(next.guide, { name: "Dr. Rao", designation: "Professor" });
  assert.equal(next.density, "dense");
  assert.equal(next.branding, "full");
  assert.equal(next.thesis, "");
  assert.equal(next.title, "");
  next.team.members[0].name = "Changed";
  assert.equal(initialBriefing({}).team.members[0].name, "Asha", "one deck's names are its own");
  rememberBriefing(null);
  assert.deepEqual(initialBriefing({}).team.members, []);
});

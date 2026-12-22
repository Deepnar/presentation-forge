import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { getDb, setDbPathForTest } from "../src/db.js";
import * as store from "../src/projects/store.js";
import { reserveByokCall, settleByokCall, startByokRun, ByokBudgetError } from "../src/byok-budget.js";
import { reserveAuto } from "../src/limits.js";
import { seed } from "./v2-tool-fixture.js";

// A project save keeps its transaction open across awaits, on the connection
// that token accounting also writes to.

test("token accounting inside a project's open transaction neither fails nor undoes the save", async (t) => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "forge-shared-connection-"));
  setDbPathForTest(path.join(dir, "forge.db"));
  t.after(async () => { await store.closeProjectStore(); await rm(dir, { recursive: true, force: true }); });
  const db = getDb(), owner = "owner@forge.invalid", now = new Date().toISOString();
  db.prepare("INSERT INTO users(email,name,created_at,verified_at) VALUES(?,?,?,?)").run(owner, "Owner", now, now);
  const userId = db.prepare("SELECT id FROM users WHERE email=?").get(owner).id;
  const { doc } = await store.createProject({ owner, title: "Shared", scenes: seed() });
  const scenes = structuredClone(doc.scenes);
  scenes[0].notes = "Saved while a call was being counted.";

  let entered, release;
  const inside = new Promise((resolve) => { entered = resolve; });
  const held = new Promise((resolve) => { release = resolve; });
  const saving = store.withRuntimeTransaction({ owner, id: doc.id }, async (tx) => {
    await tx.saveScenes(scenes, { kind: "runtime" });
    entered();
    await held;
  });
  await inside;
  assert.equal(db.isTransaction, true, "the save is still open");
  const call = reserveByokCall({ userId, provider: "p", tokens: 100 });
  assert.equal(settleByokCall(call.eventId, 40), true);
  assert.ok(startByokRun({ userId, provider: "p", estimate: 100 }).eventId);
  assert.equal(typeof reserveAuto({ userId, upcomingTokens: 10 }).allowed, "boolean");
  assert.throws(() => reserveByokCall({ userId, provider: "p", tokens: 1e12 }), ByokBudgetError);
  assert.equal(db.isTransaction, true, "a refused call leaves the save open");
  release();
  await saving;

  assert.equal((await store.getProject({ owner, id: doc.id })).doc.scenes[0].notes, scenes[0].notes);
  assert.equal(db.prepare("SELECT SUM(tokens) AS n FROM byok_events WHERE user_id=?").get(userId).n, 140);
  assert.throws(() => reserveByokCall({ userId, provider: "p", tokens: 1e12 }), ByokBudgetError);
  assert.equal(db.isTransaction, false, "and on its own it cleans up after itself");
});

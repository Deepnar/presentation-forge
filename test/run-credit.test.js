import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import YAML from "yaml";

/** A provider whose credit runs out halfway through a deck, and is topped up. */

const scratch = await mkdtemp(path.join(tmpdir(), "forge-run-credit-"));
process.env.FORGE_CONFIG_DIR = scratch;
process.env.FORGE_DB_PATH = path.join(scratch, "forge.db");
process.env.FORGE_DECKS_DIR = path.join(scratch, "decks");
process.env.CREDIT_TEST_KEY = "sk-test-key-12345678";
await writeFile(path.join(scratch, "models.yaml"), `
host: http://127.0.0.1:1
providers:
  paid: { type: openai-compatible, baseURL: "https://paid.invalid/v1", apiKey: "env:CREDIT_TEST_KEY", models: [paid-model] }
roles: { author: { model: local-model } }
defaults: { max_retries: 2, request_timeout_ms: 5000 }
`);
const { generationStatus, writeDeckContent } = await import("../src/ai/pipeline.js");
const realFetch = globalThis.fetch;
test.after(() => { globalThis.fetch = realFetch; return rm(scratch, { recursive: true, force: true }); });

test("a deck whose credit ran out goes on from the same slide once there is more", async () => {
  const purposes = ["Tides", "Tides come from the moon", "Spring tides follow full moons", "Neap tides are weaker", "Harbours plan around them"];
  const plan = { title: "Tides", sections: ["One"], slides: purposes.map((purpose, i) => ({ type: i ? "bullets" : "title", ...(i ? { section: 0 } : {}), purpose })) };
  const dir = path.join(process.env.FORGE_DECKS_DIR, "tides");
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, "meta.yaml"), YAML.stringify({ brief: "Tides" }));

  const points = [null, ["Its pull lifts the sea twice daily.", "Coasts facing it swell first.", "The far side bulges too."],
    ["Sun and moon then pull together.", "Beaches vanish at noon.", "Low water exposes wrecks."],
    ["Half moons split the pull.", "Currents run gently.", "Divers choose these weeks."],
    ["Pilots read printed tables.", "Big ships wait outside.", "Locks open on a timetable."]];
  let credit = 3;
  const asked = [];
  globalThis.fetch = async (_url, init) => {
    const text = JSON.parse(init.body).messages.at(-1).content;
    const i = purposes.findIndex((p) => text.split("\n").includes(`purpose: ${p}`));
    asked.push(i);
    if (credit-- <= 0) return new Response('{"error":{"code":"insufficient_quota"}}', { status: 429 });
    const slide = i ? { type: "bullets", headline: purposes[i], bullets: points[i] } : { type: "title", headline: "Tides" };
    return Response.json({ choices: [{ message: { content: JSON.stringify({ ops: [{ op: "append_slide", slide }] }) }, finish_reason: "stop" }], usage: { prompt_tokens: 10, completion_tokens: 10 } });
  };
  const write = (resume) => writeDeckContent({ slug: "tides", plan, model: "paid-model", identity: {}, resume });
  const slides = async () => YAML.parse(await readFile(path.join(dir, "deck.yaml"), "utf8")).slides.map((s) => s.headline);

  await assert.rejects(write(false), { code: "credit" });
  assert.deepEqual(await slides(), purposes.slice(0, 3), "no empty slide stands in for the rest");
  assert.deepEqual(asked, [0, 1, 2, 3], "refused once, not asked again and again");
  const stopped = await generationStatus("tides");
  assert.equal(stopped.partial, true);
  assert.match(stopped.stop.message, /Add credit/);

  credit = 99;
  await write(true);
  assert.deepEqual(await slides(), purposes);
  assert.deepEqual(asked.slice(4), [3, 4], "only what was missing is written");
  assert.equal((await generationStatus("tides")).stop, null);
});

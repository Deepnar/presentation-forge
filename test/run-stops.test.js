import { test, after } from "node:test";
import assert from "node:assert/strict";
import { copyFile, mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

const scratch = await mkdtemp(path.join(tmpdir(), "forge-run-stops-"));
process.env.FORGE_DB_PATH = path.join(scratch, "forge.db");
process.env.FORGE_CONFIG_DIR = scratch;
process.env.FORGE_DECKS_DIR = path.join(scratch, "decks");

await copyFile(new URL("../config/models.yaml", import.meta.url), path.join(scratch, "models.yaml"));

const express = (await import("express")).default;
const YAML = (await import("yaml")).default;
const auth = await import("../src/auth.js");
const { CloudHttpError, rateLimitWait } = await import("../src/ai/ratelimit.js");
const { ModelStopError, refusalStop, stopOf } = await import("../src/ai/stops.js");
const { generateDeck } = await import("../src/ai/generate.js");
const { generationStatus, RUN_FILE } = await import("../src/ai/pipeline.js");
const { reserveByokCall, setByokBudget } = await import("../src/byok-budget.js");
const { registerGenerationRoutes } = await import("../app/server/generation-routes.js");

after(() => rm(scratch, { recursive: true, force: true }));

/**
 * A deck whose credit ran out was filled up with empty slides and called
 * written; one refused by the daily limit sat on "Queued…" for good. Neither
 * could be continued once the limit was raised.
 */

const reply = (status, body) => new CloudHttpError({ status, headers: new Headers() }, body);

test("a provider's refusal is read as a reason only when every later call would meet it", () => {
  const code = (status, body) => refusalStop(reply(status, body))?.code ?? null;
  assert.equal(code(402, "Payment Required"), "credit");
  assert.equal(code(429, '{"code":"insufficient_quota"}'), "credit", "waiting does not bring credit back");
  assert.equal(code(400, "Your credit balance is too low"), "credit");
  assert.equal(code(401, "invalid key"), "key");
  assert.equal(code(403, "input was flagged by moderation"), null, "about one slide's words");
  assert.equal(code(429, "slow down"), null);
  assert.equal(code(500, "oops"), null);
  assert.throws(() => rateLimitWait(reply(429, "slow"), 99), (err) => stopOf(err).code === "allowance");
});

const plan = { title: "Tides", sections: ["One"], slides: [{ type: "title", purpose: "Tides" }, ...["Tides come from the moon", "Spring tides follow full moons", "Neap tides are weaker", "Harbours plan around them"].map((purpose) => ({ type: "bullets", section: 0, purpose }))] };
const slideFor = (i) => ({ data: { ops: [{ op: "append_slide", slide: i === 0 ? { type: "title", headline: "Tides" } : { type: "bullets", headline: plan.slides[i].purpose, bullets: [`${plan.slides[i].purpose} every month.`, "Sailors read tables of them.", "Boats wait for deep water."] } }] } });
const write = async (fails) => {
  const kept = [];
  let call = 0;
  const run = generateDeck({
    brief: "Tides", plan, theme: null,
    chat: async ({ messages }) => {
      call++;
      const i = plan.slides.findIndex((s) => messages[1].content.split("\n").includes(`purpose: ${s.purpose}`));
      const err = fails(i, call);
      if (err) throw err;
      return slideFor(i);
    },
    onSlide: async (deck) => { kept.push(deck.slides.length); },
  });
  return { result: await run.catch((err) => err), kept };
};

test("writing stops where the credit ran out, keeping the slides before it", async () => {
  const { result, kept } = await write((i) => (i >= 2 ? new ModelStopError("credit") : null));
  assert.equal(result.code, "credit");
  assert.deepEqual(kept, [1, 2]);
});

test("one unanswered call costs a slide, two in a row stop the writing", async () => {
  const down = () => new ModelStopError("unreachable");
  const once = await write((i, call) => (call === 2 ? down() : null));
  assert.equal(once.result.deck.slides.length, 5);
  const twice = await write((i) => (i >= 1 ? down() : null));
  assert.equal(twice.result.code, "unreachable");
  assert.deepEqual(twice.kept, [1]);
});

test("a deck remembers why it stopped, also before its first slide", async () => {
  const dir = path.join(process.env.FORGE_DECKS_DIR, "tides");
  await mkdir(dir, { recursive: true });
  const stop = { code: "credit", message: "No credit." };
  await writeFile(path.join(dir, RUN_FILE), JSON.stringify({ total: 4, written: 0, stop }));
  let status = await generationStatus("tides");
  assert.equal(status.partial, true);
  assert.deepEqual(status.stop, stop);
  await writeFile(path.join(dir, "deck.yaml"), YAML.stringify({ slides: plan.slides }));
  status = await generationStatus("tides");
  assert.equal(status.partial, false);
  assert.equal(status.stop, null, "written since");
});

test("a run the daily limit refuses is over, says so, and can be started again", async (t) => {
  await auth.register({ name: "Key owner", email: "key@example.test", password: "test-password-123" });
  const userId = auth.getUserId("key@example.test");
  setByokBudget(userId, 10_000);
  reserveByokCall({ userId, provider: "p", tokens: 9_000 });
  const dir = path.join(process.env.FORGE_DECKS_DIR, "stuck");
  await mkdir(dir, { recursive: true });

  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => { req.user = { email: "key@example.test" }; next(); });
  registerGenerationRoutes(app, {
    withRenderSlot: (fn) => fn,
    startSSE: (res) => {
      res.writeHead(200, { "Content-Type": "text/event-stream" });
      return { send: (event, data) => res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`), close: () => res.end(), done: new Promise(() => {}) };
    },
    isAutoRoute: async () => false, reserveAutoOrThrow: () => null, settleRequest: () => {},
  });
  const server = await new Promise((resolve) => { const s = app.listen(0, "127.0.0.1", () => resolve(s)); });
  t.after(() => server.close());
  const ask = async () => {
    const res = await fetch(`http://127.0.0.1:${server.address().port}/api/decks/stuck/generate/resume`, { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}", signal: AbortSignal.timeout(10_000) });
    const text = await res.text();
    return JSON.parse(text.split("event: error\ndata: ")[1]);
  };
  const refused = await ask();
  assert.equal(refused.code, "limit");
  assert.equal(refused.budget.limit, 10_000);
  setByokBudget(userId, 500_000);
  assert.match((await ask()).error, /no approved outline/, "the new run starts; it does not join the refused one");
});

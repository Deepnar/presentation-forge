import { test, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { createServer } from "node:http";
import { CloudHttpError, askedWait, rateLimitWait, waitFor } from "../src/ai/ratelimit.js";

const scratch = await mkdtemp(path.join(tmpdir(), "forge-rate-"));
process.env.FORGE_CONFIG_DIR = path.join(scratch, "config");
process.env.FORGE_DB_PATH = path.join(scratch, "forge.db");
process.env.FREE_TIER_KEY = "test-key";
await mkdir(process.env.FORGE_CONFIG_DIR, { recursive: true });
after(() => rm(scratch, { recursive: true, force: true }));

const headers = (h) => new Headers(h);
const limited = (askedMs) => Object.assign(new CloudHttpError(new Response("", { status: 429 }), "slow down"), { askedMs });

test("the wait a provider asks for is read from either header", () => {
  const now = Date.parse("2026-12-22T10:00:00Z");
  assert.equal(askedWait(headers({ "retry-after": "12" }), now), 12_000);
  assert.equal(askedWait(headers({ "retry-after": "Tue, 22 Dec 2026 10:00:30 GMT" }), now), 30_000);
  assert.equal(askedWait(headers({ "x-ratelimit-reset": String(now + 4_000) }), now), 4_000);
  assert.equal(askedWait(headers({ "x-ratelimit-reset": String(now / 1000 + 5) }), now), 5_000);
  assert.equal(askedWait(headers({}), now), null);
});

test("only a rate limit waits, and a spent allowance says when it returns", () => {
  assert.equal(rateLimitWait(new CloudHttpError(new Response("", { status: 500 }), "broken"), 0), null);
  assert.equal(rateLimitWait(Object.assign(new Error("safety budget reached"), { status: 429 }), 0), null, "the account's own guard is not a provider asking for time");
  assert.equal(rateLimitWait(limited(2_000), 0), 2_250);
  assert.ok(rateLimitWait(limited(null), 1) > rateLimitWait(limited(null), 0), "with no header it backs off");
  assert.throws(() => rateLimitWait(limited(5 * 3_600_000), 0), /allowance is used up; it resets in about 5 hours/);
  assert.throws(() => rateLimitWait(limited(1_000), 6), /kept refusing/);
});

test("a wait ends at once when the run is stopped", async () => {
  const ctrl = new AbortController();
  const started = Date.now();
  setTimeout(() => ctrl.abort(), 20);
  await assert.rejects(waitFor(30_000, ctrl.signal), { name: "AbortError" });
  assert.ok(Date.now() - started < 2_000);
});

test("chat waits out more refusals than it has retries", async () => {
  let calls = 0;
  let body = "";
  const server = createServer((req, res) => {
    calls++;
    body = "";
    req.on("data", (d) => { body += d; });
    if (calls <= 4) { res.writeHead(429, { "Retry-After": "0" }).end("slow down"); return; }
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ choices: [{ message: { content: "done" }, finish_reason: "stop" }], usage: { prompt_tokens: 5, completion_tokens: 2 } }));
  });
  const port = await new Promise((r) => server.listen(0, "127.0.0.1", () => r(server.address().port)));
  try {
    await writeFile(path.join(process.env.FORGE_CONFIG_DIR, "models.yaml"), [
      "host: http://127.0.0.1:1", "defaults:", "  max_retries: 1",
      "roles:", "  author:", "    model: local:1b",
      "providers:", "  free:", "    type: openai-compatible", `    baseURL: http://127.0.0.1:${port}/v1`,
      "    apiKey: env:FREE_TIER_KEY", "    thinking_param: reasoning", "    models:", "      - some/model:free",
    ].join("\n"));
    const { chat } = await import("../src/ai/ollama.js");
    const res = await chat({ role: "author", model: "some/model:free", messages: [{ role: "user", content: "hi" }] });
    assert.equal(res.content, "done");
    assert.equal(calls, 5);
    assert.deepEqual(JSON.parse(body).reasoning, { enabled: false }, "a role that does not think says so");
  } finally { server.close(); }
});

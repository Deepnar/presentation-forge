import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

const scratch = await mkdtemp(path.join(tmpdir(), "forge-quiet-host-"));
process.env.FORGE_CONFIG_DIR = path.join(scratch, "config");
process.env.FORGE_DB_PATH = path.join(scratch, "forge.db");
process.env.FORGE_KEY_PEPPER = "test-only-quiet-host-pepper-32-chars";
await mkdir(process.env.FORGE_CONFIG_DIR, { recursive: true });
await writeFile(path.join(process.env.FORGE_CONFIG_DIR, "models.yaml"), `
host: http://127.0.0.1:1
providers:
  router:
    type: openai-compatible
    baseURL: https://router.invalid/v1
    apiKey: env:ROUTER_API_KEY
    thinking_param: reasoning
    models: [free-model]
roles:
  author:
    model: local-model
    num_predict: 1000
defaults:
  max_retries: 1
  request_timeout_ms: 20000
  stall_ms: 60
`);

const auth = await import("../src/auth.js");
const { runAsAccount } = await import("../src/account.js");
const { setUserApiKey, setHostedForTest } = await import("../src/cloud.js");
const { chat, chatJSON } = await import("../src/ai/ollama.js");
await auth.register({ name: "Key owner", email: "owner@example.test", password: "test-password-123" });
const userId = auth.getUserId("owner@example.test");
await setUserApiKey(userId, "router", "sk-test-key-12345678");
setHostedForTest(false);

const originalFetch = global.fetch;
test.after(() => { global.fetch = originalFetch; setHostedForTest(null); return rm(scratch, { recursive: true, force: true }); });

const asOwner = (fn) => runAsAccount({ userId, email: "owner@example.test" }, fn);
const says = (content, extra = {}) => `data: ${JSON.stringify({ choices: [{ delta: { content }, ...extra }] })}\n\n`;
/** An event stream of `[ms to wait, text]`; it stays open, like a host that never answers, unless `end`. */
function events(init, pieces, end = true) {
  const body = new ReadableStream({ async start(c) {
    const stop = () => { try { c.error(Object.assign(new Error("aborted"), { name: "AbortError" })); } catch { /* closed */ } };
    init.signal.addEventListener("abort", stop);
    for (const [ms, text] of pieces) { await new Promise((r) => setTimeout(r, ms)); if (init.signal.aborted) return; c.enqueue(new TextEncoder().encode(text)); }
    if (end) c.close();
  } });
  return new Response(body, { status: 200, headers: { "Content-Type": "text/event-stream" } });
}
const ask = (more = {}) => asOwner(() => chat({ role: "author", model: "free-model", messages: [{ role: "user", content: "Go" }], ...more }));

test("a host that takes the request and goes quiet is asked again within the minute, not five", async () => {
  const bodies = [];
  global.fetch = async (_url, init) => {
    bodies.push(JSON.parse(init.body));
    // Keep-alive comments are the router waiting too, not an answer.
    if (bodies.length === 1) return events(init, [[0, ": PROCESSING\n\n"], [40, ": PROCESSING\n\n"], [40, ": PROCESSING\n\n"]], false);
    return events(init, [[5, says("{\"ok\":")], [40, says("true}")], [40, says("", { finish_reason: "stop" })],
      [5, `data: ${JSON.stringify({ choices: [], usage: { prompt_tokens: 7, completion_tokens: 3 } })}\n\ndata: [DONE]\n\n`]]);
  };
  const started = performance.now();
  const res = await asOwner(() => chatJSON({ role: "author", model: "free-model", schema: { type: "object" }, messages: [{ role: "user", content: "Go" }] }));
  assert.deepEqual(res.data, { ok: true }, "an answer longer than the limit survives while it keeps coming");
  assert.equal(bodies.length, 2);
  assert.equal(bodies[0].stream, true);
  assert.deepEqual([res.promptCount, res.evalCount], [7, 3], "the usage comes in a last piece with no choice in it");
  assert.ok(performance.now() - started < 5000);
});

test("a host quiet every time is named, and an error inside a stream is an error", async () => {
  global.fetch = async (_url, init) => events(init, [], false);
  await assert.rejects(ask(), /The model host sent nothing for/);
  let calls = 0;
  global.fetch = async (_url, init) => { calls++; return events(init, [[0, `data: ${JSON.stringify({ error: { code: 502, message: "Provider returned error" } })}\n\n`]]); };
  await assert.rejects(ask(), /Cloud 502: Provider returned error/);
  assert.equal(calls, 2);
});

test("a call with tools is still answered whole", async () => {
  let body;
  global.fetch = async (_url, init) => {
    body = JSON.parse(init.body);
    return new Response(JSON.stringify({ choices: [{ message: { content: "", tool_calls: [{ id: "a", function: { name: "f", arguments: "{}" } }] }, finish_reason: "tool_calls" }] }), { status: 200 });
  };
  const res = await ask({ tools: [{ type: "function", function: { name: "f", parameters: {} } }] });
  assert.equal(body.stream, false);
  assert.equal(res.toolCalls[0].function.name, "f");
});

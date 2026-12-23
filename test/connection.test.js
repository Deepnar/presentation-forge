import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

const scratch = await mkdtemp(path.join(tmpdir(), "forge-connection-"));
process.env.FORGE_CONFIG_DIR = scratch;
process.env.FORGE_DB_PATH = path.join(scratch, "forge.db");
process.env.FORGE_KEY_PEPPER = "test-only-connection-pepper-32-chars!";
for (const k of ["OPENAI_API_KEY", "OPENCODE_GO_API_KEY", "OPENROUTER_API_KEY"]) delete process.env[k];
// The install's own list has services in it that are not the person's.
await writeFile(path.join(scratch, "models.yaml"), `
host: http://127.0.0.1:1
providers:
  openai: { type: openai-compatible, baseURL: "https://api.openai.com/v1", apiKey: "env:OPENAI_API_KEY" }
  opencode-go: { type: openai-compatible, baseURL: "https://opencode.ai/zen/go/v1", apiKey: "env:OPENCODE_GO_API_KEY", models: [static-model] }
roles:
  author: { model: local-model, num_predict: 4000, top_p: 0.8 }
  research: { model: local-model }
  assistant: { model: local-model }
  critic: { model: local-model, vision: true }
defaults: { max_retries: 1, request_timeout_ms: 5000 }
`);

const auth = await import("../src/auth.js");
const { runAsAccount } = await import("../src/account.js");
const { setHostedForTest, setRoutingPreference, cloudProvider, cloudStatus } = await import("../src/cloud.js");
const { saveUserKey } = await import("../src/vault.js");
const { chat, resolveRole, roleCanSeeImages, modelChoices } = await import("../src/ai/ollama.js");
const { cleanAddress, chooseModel, connect, connectionFor, connectionStatus, disconnect } = await import("../src/connection.js");
const { forget } = await import("../src/ai/adapt.js");

const realFetch = globalThis.fetch;
test.after(() => { globalThis.fetch = realFetch; setHostedForTest(null); return rm(scratch, { recursive: true, force: true }); });

let n = 0;
async function account() {
  const email = `c${++n}@example.test`;
  await auth.register({ name: "C", email, password: "test-password-123" });
  const userId = auth.getUserId(email);
  return { userId, as: (fn) => runAsAccount({ userId, email }, fn) };
}

/** A made-up service: what it accepts, and everything that was sent anywhere. */
function service({ at, key, models, refuse = () => null }) {
  const sent = [];
  forget();
  globalThis.fetch = async (url, init = {}) => {
    const u = String(url), h = init.headers ?? {};
    const body = init.body ? JSON.parse(init.body) : null;
    sent.push({ url: u, key: h.Authorization?.replace("Bearer ", "") ?? h["x-api-key"], body });
    if (!u.startsWith(`${at}/`)) return new Response("no", { status: 404 });
    if ((h.Authorization !== `Bearer ${key}`) && h["x-api-key"] !== key) return Response.json({ error: { message: "bad key" } }, { status: 401 });
    if (u.startsWith(`${at}/models`)) return Response.json({ data: models });
    const no = refuse(body);
    if (no) return Response.json({ error: { message: no } }, { status: 400 });
    return Response.json({ model: body.model, choices: [{ message: { content: '{"ok":true}' }, finish_reason: "stop" }], usage: { prompt_tokens: 5, completion_tokens: 2 } });
  };
  return sent;
}

test("a key is only ever sent to the service it belongs to", async () => {
  setHostedForTest(false);
  const { userId, as } = await account();
  const key = "sk-or-v1-test-key-0001";
  const sent = service({ at: "https://openrouter.ai/api/v1", key, models: [{ id: "a/writer" }, { id: "b/other" }] });

  await assert.rejects(connect({ userId, provider: "openai", key }), /belongs to OpenRouter/);
  assert.equal(sent.length, 0, "a key that says whose it is goes nowhere else, even when asked to");

  await connect({ userId, provider: "openrouter", key, model: "a/writer" });
  await setRoutingPreference("cloud", userId);
  await as(async () => {
    await chat({ role: "author", messages: [{ role: "user", content: "x" }] });
    await chat({ role: "author", model: "b/other", messages: [{ role: "user", content: "x" }] });
    await modelChoices(); await cloudStatus(userId);
  });
  assert.ok(sent.length > 3);
  assert.deepEqual([...new Set(sent.filter((s) => s.key).map((s) => new URL(s.url).hostname))], ["openrouter.ai"]);
  assert.ok(sent.filter((s) => s.key).every((s) => s.key === key));
});

test("a key saved before its provider was asked for finds its own service", async () => {
  const { userId, as } = await account();
  const key = "sk-or-v1-test-key-0002";
  saveUserKey(userId, "opencode-go", key);
  const sent = service({ at: "https://openrouter.ai/api/v1", key, models: [{ id: "a/writer" }] });
  assert.equal((await as(() => cloudProvider({ all: true }))).id, "openrouter");
  assert.deepEqual([...new Set(sent.filter((s) => s.key).map((s) => new URL(s.url).hostname))], ["openrouter.ai"]);
});

test("connected once, every role runs there and every model of the key is offered", async () => {
  const { userId, as } = await account();
  const key = "gsk_test-key-0003";
  const models = [{ id: "llama-3.3-70b-versatile", created: 5 }, { id: "small", architecture: { input_modalities: ["text", "image"] } }, { id: "whisper-large" }, { id: "text-embedding-1" }];
  service({ at: "https://api.groq.com/openai/v1", key, models });
  assert.equal((await connect({ userId, provider: "groq", key })).model, "llama-3.3-70b-versatile");
  await setRoutingPreference("cloud", userId);
  await as(async () => {
    for (const role of ["author", "research", "assistant", "critic"]) {
      const r = await resolveRole(role);
      assert.equal(r.model, "llama-3.3-70b-versatile", role);
      assert.equal(r.backend.billingOwner, "user");
    }
    assert.equal((await roleCanSeeImages("critic")).ok, false);
    assert.deepEqual((await modelChoices()).cloud.models, ["llama-3.3-70b-versatile", "small"], "not the ones that cannot write");
    await assert.rejects(chooseModel(userId, "nobody-has-this"), /cannot use that model/);
    await chooseModel(userId, "small");
    assert.equal((await resolveRole("author")).model, "small");
    assert.equal((await roleCanSeeImages("critic")).ok, true);
  });
  const shown = await connectionStatus(userId, { models: true });
  assert.equal(shown.keyEnds, "0003");
  assert.equal(JSON.stringify(shown).includes(key), false);
  disconnect(userId);
  assert.equal(await connectionFor(userId), null);
});

test("any other service works by its address, with or without its version", async () => {
  const { userId, as } = await account();
  const key = "whatever-key-0004";
  service({ at: "https://ai.example.test/v1", key, models: [{ id: "house-model" }] });
  await connect({ userId, provider: "custom", baseURL: "ai.example.test/", key });
  await setRoutingPreference("cloud", userId);
  const c = await as(() => connectionFor(userId));
  assert.equal(c.baseURL, "https://ai.example.test/v1");
  assert.equal(c.model, "house-model");
  await assert.rejects(connect({ userId, provider: "custom", baseURL: "ai.example.test", key: "wrong-key-000000" }), { code: "bad-key" });
  assert.equal((await connectionFor(userId)).apiKey, key, "a refused key replaces nothing");
});

test("a service that refuses a setting is asked again without it, once", async () => {
  const { userId, as } = await account();
  const key = "sk-ant-test-key-0005";
  const sent = service({
    at: "https://api.anthropic.com/v1", key, models: [{ id: "claude-sonnet-test" }],
    refuse: (b) => b.response_format ? "response_format.type: must be json_schema, not json_object"
      : b.max_tokens != null ? "Unsupported parameter: 'max_tokens'. Use 'max_completion_tokens' instead."
        : b.temperature != null && b.top_p != null ? "`temperature` and `top_p` cannot both be specified"
          : b.max_completion_tokens > 2048 ? "max_completion_tokens: 4000 > 2048, which is the maximum allowed" : null,
  });
  await connect({ userId, provider: "anthropic", key });
  await setRoutingPreference("cloud", userId);
  const ask = () => as(() => chat({ role: "author", messages: [{ role: "user", content: "x" }], format: { type: "object" } }));
  assert.equal((await ask()).content, '{"ok":true}');
  const before = sent.length;
  await ask();
  const again = sent.slice(before).filter((s) => s.body);
  assert.equal(again.length, 1, "what it learnt is kept");
  assert.equal(again[0].body.max_completion_tokens, 2048);
  assert.equal("response_format" in again[0].body, false);
  assert.equal(again[0].body.temperature != null, true, "only what was refused is left out");
});

test("a shared server never calls an address inside its own network", async () => {
  const at = (address) => ({ hosted: true, resolve: async () => [{ address }] });
  await assert.rejects(cleanAddress("http://ai.example.test", at("8.8.8.8")), /https/);
  for (const inside of ["127.0.0.1", "10.0.0.5", "169.254.169.254", "::1", "fd00::1", "::ffff:10.0.0.1", "::ffff:a00:1"]) {
    await assert.rejects(cleanAddress("https://ai.example.test", at(inside)), /public web/, inside);
  }
  await assert.rejects(cleanAddress("https://127.0.0.1/v1", { hosted: true }), /public web/);
  await assert.rejects(cleanAddress("https://[::1]/v1", { hosted: true }), /public web/);
  assert.equal(await cleanAddress("https://ai.example.test/v1/chat/completions", at("8.8.8.8")), "https://ai.example.test/v1");
  assert.equal(await cleanAddress("http://localhost:1234/v1", { hosted: false }), "http://localhost:1234/v1");
});

test("a site with no model of its own uses the key an account has, and says so when it has none", async () => {
  setHostedForTest(true);
  try {
    const a = await account(), b = await account();
    const key = "gsk_test-key-0007";
    service({ at: "https://api.groq.com/openai/v1", key, models: [{ id: "m-70b" }] });
    await connect({ userId: a.userId, provider: "groq", key });
    const ask = () => chat({ role: "author", messages: [{ role: "user", content: "x" }] });
    assert.equal((await a.as(ask)).content, '{"ok":true}', "whatever the saved route says");
    assert.equal((await a.as(() => resolveRole("critic"))).model, "m-70b");
    await assert.rejects(b.as(ask), { code: "connect" });
    await assert.rejects(b.as(() => resolveRole("critic")), { code: "connect" });
  } finally { setHostedForTest(false); }
});

test("one account's connection is never another's", async () => {
  const a = await account(), b = await account();
  const key = "gsk_test-key-0006";
  service({ at: "https://api.groq.com/openai/v1", key, models: [{ id: "m-70b" }] });
  await connect({ userId: a.userId, provider: "groq", key });
  assert.equal(await connectionStatus(b.userId, { models: true }), null);
  assert.notEqual((await b.as(() => cloudProvider({ all: true })))?.apiKey, key);
});

test("the Assistant reaches a service on the home network, but a shared server sends no key over plain http", async () => {
  const { createAccountHostPolicy } = await import("../src/agent/account-host-policy.js");
  const { createModelProvider } = await import("../src/agent/model-provider.js");
  const { userId } = await account();
  const binding = { workspace: "w", project: "p", owner: `c${n}@example.test` };
  const backend = { type: "openai-compatible", baseURL: "http://192.168.1.20:8000/v1", apiKey: "k-000000000000", providerId: "custom", billingOwner: "user" };
  const asked = [];
  const policy = createAccountHostPolicy({
    account: async () => ({ id: userId, email: binding.owner, role: "user", verified: true }),
    resolve: async () => ({ backend, model: "house" }),
    transportFactory: (config, options) => { asked.push(config.allowHttp); return createModelProvider(config, options); },
  });
  const { parsePickupBinding } = await import("../packages/agent/turn-pickup.ts");
  const open = async () => (await policy.open(parsePickupBinding({ owner: binding.owner }))).provider();
  setHostedForTest(false);
  assert.equal((await open()).profile.model, "house");
  setHostedForTest(true);
  await assert.rejects(open(), { code: "host-misconfigured" });
  setHostedForTest(false);
  assert.deepEqual(asked, [true, false]);
});

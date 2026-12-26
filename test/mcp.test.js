// Another app working on somebody's presentations over the Model Context
// Protocol: who it may be, what it may touch, and what comes of its slides.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtemp, mkdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import express from "express";

const scratch = await mkdtemp(path.join(tmpdir(), "forge-mcp-"));
process.env.FORGE_DB_PATH = path.join(scratch, "forge.db");
process.env.FORGE_CONFIG_DIR = path.join(scratch, "config");
process.env.FORGE_DECKS_DIR = path.join(scratch, "decks");
process.env.FORGE_PROJECTS_BACKEND = "sqlite";
process.env.FORGE_HOSTED = "0";
delete process.env.FORGE_PUBLIC_URL; delete process.env.FORGE_UI_ORIGIN;
await mkdir(process.env.FORGE_CONFIG_DIR, { recursive: true });
const auth = await import("../src/auth.js");
const access = await import("../src/access-keys.js");
const { registerMcpRoutes } = await import("../app/server/mcp-routes.js");
const store = await import("../src/projects/store.js");
const { closeDb, getDb } = await import("../src/db.js");

const NOW = "2026-07-28", people = {};
let server, base;
before(async () => {
  for (const who of ["ana", "ben"]) {
    const email = `${who}@example.test`;
    await auth.register({ name: who, email, password: "correct horse battery" });
    const user = await auth.authenticate(email, "correct horse battery");
    people[who] = { email, session: await auth.startSession(user), ...access.createAccessKey(auth.getUserId(email), `${who}'s app`) };
  }
  const app = express(); app.use(express.json({ limit: "8mb" }));
  registerMcpRoutes(app, { withRenderSlot: (fn) => fn });
  server = app.listen(0); await new Promise((r) => server.once("listening", r));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(async () => { server.close(); server.closeAllConnections(); closeDb(); await rm(scratch, { recursive: true, force: true }); });

let serial = 0;
const post = (body, { key = people.ana.key, headers = {} } = {}) => fetch(`${base}/mcp`, { method: "POST", headers: { "content-type": "application/json", ...(key ? { authorization: `Bearer ${key}` } : {}), ...headers }, body: JSON.stringify(body) });
async function ask(method, params = {}, options = {}) {
  const res = await post({ jsonrpc: "2.0", id: ++serial, method, params: { ...params, _meta: { "io.modelcontextprotocol/protocolVersion": NOW, "io.modelcontextprotocol/clientCapabilities": {} } } },
    { ...options, headers: { "mcp-protocol-version": NOW, "mcp-method": method, ...(params.name ? { "mcp-name": params.name } : {}), ...options.headers } });
  return { status: res.status, body: await res.json() };
}
const use = async (name, args = {}, options) => (await ask("tools/call", { name, arguments: args }, options)).body.result;
const words = (result) => result.content.map((c) => c.text ?? "").join("\n");

const SLIDES = [
  { type: "title", headline: "Why tides happen", standfirst: "The Moon, the Sun and a turning Earth" },
  { type: "bullets", headline: "The Moon does most of the work", bullets: ["Its pull is stronger on the near side of the Earth", "The water there rises towards it", "A second bulge forms on the far side"], notes: "Pause here and draw it." },
  { type: "compare", headline: "Spring and neap", left: { title: "Spring", body: "At new and full Moon.", points: ["Sun and Moon in line", "The highest tides"] }, right: { title: "Neap", body: "At the half Moon.", points: ["Sun and Moon at right angles", "The lowest range"] } },
];

test("clients of the present and of the older protocol are both answered", async () => {
  const found = await ask("server/discover");
  assert.equal(found.status, 200);
  assert.equal(found.body.result.resultType, "complete");
  assert.ok(found.body.result.supportedVersions.includes(NOW));
  const { body } = await ask("tools/list");
  assert.ok(body.result.tools.length >= 10 && body.result.ttlMs > 0);
  for (const t of body.result.tools) assert.ok(t.description && t.inputSchema.type === "object" && typeof t.annotations.readOnlyHint === "boolean", t.name);

  const old = await (await post({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "old", version: "1" } } })).json();
  assert.equal(old.result.protocolVersion, "2025-06-18");
  assert.equal(old.result.serverInfo.name, "presentation-forge");
  assert.equal((await post({ jsonrpc: "2.0", method: "notifications/initialized" })).status, 202);
  const listed = await (await post({ jsonrpc: "2.0", id: 2, method: "tools/list" })).json();
  assert.equal(listed.result.tools.length, body.result.tools.length);
  assert.equal(listed.result.resultType, undefined);
});

test("what the protocol says to refuse is refused in its words", async () => {
  const unknown = await post({ jsonrpc: "2.0", id: 1, method: "tools/list", params: { _meta: { "io.modelcontextprotocol/protocolVersion": "2031-01-01" } } });
  assert.equal(unknown.status, 400);
  assert.equal((await unknown.json()).error.code, -32022);
  const lying = await ask("tools/list", {}, { headers: { "mcp-method": "tools/call" } });
  assert.deepEqual([lying.status, lying.body.error.code], [400, -32020]);
  const missing = await ask("resources/list");
  assert.deepEqual([missing.status, missing.body.error.code], [404, -32601]);
  assert.equal((await ask("tools/call", { name: "constructor", arguments: {} })).body.error.code, -32602);
  assert.equal((await fetch(`${base}/mcp`, { headers: { authorization: `Bearer ${people.ana.key}` } })).status, 405);
});

test("only a key opens it, a key opens nothing else, and one taken back stops working", async () => {
  for (const key of [null, "forge_nothing", people.ana.session]) assert.equal((await post({ jsonrpc: "2.0", id: 1, method: "tools/list" }, { key })).status, 401);
  assert.equal((await fetch(`${base}/mcp`, { method: "POST", headers: { "content-type": "application/json", cookie: `forge_session=${people.ana.session}` }, body: "{}" })).status, 401);
  const listed = (token) => fetch(`${base}/api/access-keys`, { headers: { authorization: `Bearer ${token}` } });
  assert.equal((await listed(people.ana.key)).status, 401);
  const mine = await (await listed(people.ana.session)).json();
  assert.equal(mine.keys.length, 1);
  assert.ok(!JSON.stringify(mine).includes(people.ana.key), "a key is shown once");
  assert.ok(!JSON.stringify(getDb().prepare("SELECT * FROM access_keys").all()).includes(people.ana.key), "and kept as a hash");

  const { key: spare } = await (await fetch(`${base}/api/access-keys`, { method: "POST", headers: { authorization: `Bearer ${people.ana.session}`, "content-type": "application/json" }, body: JSON.stringify({ name: "Spare" }) })).json();
  assert.equal((await post({ jsonrpc: "2.0", id: 1, method: "ping" }, { key: spare.key })).status, 200);
  await fetch(`${base}/api/access-keys/${spare.id}`, { method: "DELETE", headers: { authorization: `Bearer ${people.ben.session}` } });
  assert.equal((await post({ jsonrpc: "2.0", id: 1, method: "ping" }, { key: spare.key })).status, 200, "nobody else can remove it");
  await fetch(`${base}/api/access-keys/${spare.id}`, { method: "DELETE", headers: { authorization: `Bearer ${people.ana.session}` } });
  assert.equal((await post({ jsonrpc: "2.0", id: 1, method: "ping" }, { key: spare.key })).status, 401);
});

test("an app makes a presentation, changes it, looks at it and hands over the file", async () => {
  const made = await use("create_presentation", { title: "Tides", theme: "swiss-international", slides: SLIDES });
  assert.ok(!made.isError, words(made));
  const { id, url, slides } = made.structuredContent;
  assert.equal(url, `http://localhost:5173/#/project/${id}`);
  assert.equal(slides.length, 3);
  assert.match(words(await use("list_presentations")), /Tides, 3 slides/);
  const read = words(await use("read_presentation", { id }));
  assert.match(read, /The water there rises towards it/);
  assert.match(read, /Pause here and draw it/);

  const added = await use("add_slides", { id, after: 2, slides: [{ type: "stats", headline: "In numbers", stats: [{ value: "12.4 h", label: "between high tides" }, { value: "46%", label: "the Sun's pull beside the Moon's" }] }] });
  assert.ok(!added.isError, words(added));
  assert.deepEqual(added.structuredContent.slides.map((s) => s.id).filter((s) => slides.some((x) => x.id === s)), slides.map((s) => s.id), "the others stay");
  assert.equal(added.structuredContent.slides.findIndex((s) => !slides.some((x) => x.id === s.id)), 2);
  const swapped = await use("replace_slide", { id, slide: 3, with: { type: "quote", headline: "Newton", quote: "The sea ought twice to rise and twice to fall every day", attribution: "Isaac Newton" } });
  assert.ok(!swapped.isError, words(swapped));
  assert.match(words(await use("read_presentation", { id })), /twice to rise/);
  assert.equal((await use("remove_slide", { id, slide: 3 })).structuredContent.slides.length, 3);
  const themed = await use("change_theme", { id, theme: "warm-humanist" });
  assert.ok(!themed.isError, words(themed));
  const { doc } = await store.getProject({ owner: people.ana.email, id });
  assert.equal(doc.theme.name, "warm-humanist");
  assert.equal(doc.revision, 4, "each change is a revision History can take back");

  const seen = await use("look_at_slide", { id, slide: 2 });
  const png = Buffer.from(seen.content[1].data, "base64");
  assert.deepEqual([seen.content[1].mimeType, png.readUInt32BE(16)], ["image/png", 1280]);

  const link = (await use("export_presentation", { id })).structuredContent.url;
  const file = await fetch(link.replace("http://localhost:5173", base));
  assert.equal(file.status, 200);
  assert.equal(Buffer.from(await file.arrayBuffer()).subarray(0, 2).toString(), "PK");
  assert.equal((await fetch(`${base}/api/handoff/nothing`)).status, 404);
});

test("nobody's app reaches somebody else's presentation", async () => {
  const { id } = (await use("create_presentation", { title: "Private", slides: SLIDES })).structuredContent, theirs = { key: people.ben.key };
  assert.doesNotMatch(words(await use("list_presentations", {}, theirs)), /Private/);
  for (const [name, args] of [["read_presentation", {}], ["look_at_slide", { slide: 1 }], ["add_slides", { slides: SLIDES }], ["replace_slide", { slide: 1, with: SLIDES[0] }], ["remove_slide", { slide: 1 }], ["change_theme", { theme: "swiss-international" }], ["export_presentation", {}]]) {
    const out = await use(name, { id, ...args }, theirs);
    assert.ok(out.isError, name);
    assert.match(words(out), /no presentation with that id/, name);
  }
  assert.equal((await store.getProject({ owner: people.ana.email, id })).doc.revision, 0);
});

test("a slide that will not do is sent back with the reason, and nothing is kept", async () => {
  const before = words(await use("list_presentations"));
  for (const [slides, why] of [
    [[{ type: "bullets", headline: "No points" }], /bullets/],
    [[{ type: "hologram", headline: "x" }], /type/],
    [[{ type: "freeform", html: "<img src=file:///etc/passwd>" }], /no freeform/],
    [[], /at least one/], ["bullets", /list/], [[null], /object/],
  ]) {
    const out = await use("create_presentation", { title: "Bad", slides });
    assert.ok(out.isError, JSON.stringify(slides));
    assert.match(words(out), why);
  }
  assert.match(words(await use("create_presentation", { title: "Bad", theme: "../../etc/passwd", slides: SLIDES })), /no theme/);
  assert.match(words(await use("change_theme", { id: "../x", theme: "nope" })), /no presentation/);
  assert.equal(words(await use("list_presentations")), before);
});

test("a picture is described, never read from this computer or fetched", async () => {
  const out = await use("create_presentation", { title: "Pictures", slides: [
    { type: "image-text", headline: "One", image: "/etc/passwd", body: ["Words beside a picture"] },
    { type: "bullets", headline: "Two", bullets: ["One thing", "Another thing", "A third thing"], picture: "a harbour at low tide" },
  ] });
  assert.ok(!out.isError, words(out));
  const kept = JSON.stringify((await store.getProject({ owner: people.ana.email, id: out.structuredContent.id })).doc.scenes);
  assert.doesNotMatch(kept, /etc\/passwd/);
  assert.match(kept, /harbour at low tide/);
});

test("an app that starts a program is served by the small one that passes messages on", async () => {
  const child = spawn(process.execPath, [path.resolve("src/mcp/stdio.js")], { env: { ...process.env, FORGE_KEY: people.ana.key, FORGE_URL: base }, stdio: ["pipe", "pipe", "inherit"] });
  let out = ""; child.stdout.on("data", (d) => { out += d; });
  const say = (m) => child.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", ...m })}\n`);
  say({ id: "a", method: "server/discover", params: { _meta: { "io.modelcontextprotocol/protocolVersion": NOW } } });
  say({ method: "notifications/initialized" });
  say({ id: "b", method: "tools/call", params: { name: "list_themes", arguments: {}, _meta: { "io.modelcontextprotocol/protocolVersion": NOW } } });
  for (let i = 0; i < 100 && out.trim().split("\n").length < 2; i++) await new Promise((r) => setTimeout(r, 50));
  child.kill();
  const answers = Object.fromEntries(out.trim().split("\n").map((l) => JSON.parse(l)).map((a) => [a.id, a]));
  assert.ok(answers.a.result.supportedVersions.includes(NOW));
  assert.match(answers.b.result.content[0].text, /warm-humanist/);
});

test("a cover in the words other tools use keeps both its lines", async () => {
  const made = await use("create_presentation", { title: "Why bridges sway", slides: [{ type: "title", title: "Why bridges sway", subtitle: "Resonance, wind and people" }, { type: "closing", headline: "Damp it, or do not march on it" }] });
  const read = words(await use("read_presentation", { id: made.structuredContent.id }));
  assert.match(read, /Resonance, wind and people/);
  assert.equal(read.split("Damp it, or do not march on it").length, 2, "a closing says its heading once");
});

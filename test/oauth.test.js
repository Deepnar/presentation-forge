// Another app signs a person in, as claude.ai and ChatGPT do: who may ask,
// where the answer may go, and what the pass it gets is good for.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import { mkdtemp, mkdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import express from "express";

const scratch = await mkdtemp(path.join(tmpdir(), "forge-oauth-"));
Object.assign(process.env, { FORGE_DB_PATH: path.join(scratch, "forge.db"), FORGE_CONFIG_DIR: path.join(scratch, "config"), FORGE_DECKS_DIR: path.join(scratch, "decks"), FORGE_PROJECTS_BACKEND: "sqlite", FORGE_HOSTED: "0", FORGE_PUBLIC_URL: "https://forge.test" });
await mkdir(process.env.FORGE_CONFIG_DIR, { recursive: true });
const auth = await import("../src/auth.js"), oauth = await import("../src/oauth.js");
const { registerMcpRoutes } = await import("../app/server/mcp-routes.js"), { registerOauthRoutes } = await import("../app/server/oauth-routes.js");
const { closeDb, getDb } = await import("../src/db.js");

const BACK = "https://claude.example/api/callback", people = {};
let server, base;
before(async () => {
  for (const who of ["ana", "ben"]) {
    const email = `${who}@example.test`;
    await auth.register({ name: who, email, password: "correct horse battery" });
    people[who] = { session: await auth.startSession(await auth.authenticate(email, "correct horse battery")), id: auth.getUserId(email) };
  }
  const app = express(); app.set("trust proxy", true); app.use(express.json({ limit: "8mb" }));
  registerMcpRoutes(app, { withRenderSlot: (fn) => fn }); registerOauthRoutes(app);
  server = app.listen(0); await new Promise((r) => server.once("listening", r));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(async () => { server.close(); server.closeAllConnections(); closeDb(); await rm(scratch, { recursive: true, force: true }); });

let visitor = 0; // each test asks from its own address, so none meets the limit
const from = () => ({ "x-forwarded-for": `10.1.${++visitor >> 8}.${visitor & 255}` });
const register = async (over = {}) => { const r = await fetch(`${base}/oauth/register`, { method: "POST", headers: { "content-type": "application/json", ...from() }, body: JSON.stringify({ client_name: "Claude", redirect_uris: [BACK], ...over }) }); return { status: r.status, body: await r.json() }; };
const verifier = randomBytes(32).toString("base64url"), code_challenge = createHash("sha256").update(verifier).digest("base64url");
const authorize = (q) => fetch(`${base}/oauth/authorize?${new URLSearchParams({ response_type: "code", redirect_uri: BACK, code_challenge, code_challenge_method: "S256", state: "s1", resource: "https://forge.test/mcp", ...q })}`, { redirect: "manual", headers: from() });
const token = async (body) => { const r = await fetch(`${base}/oauth/token`, { method: "POST", body: new URLSearchParams(body) }); return { status: r.status, store: r.headers.get("cache-control"), body: await r.json() }; };
const api = async (url, { who = "ana", ...o } = {}) => { const r = await fetch(`${base}${url}`, { ...o, headers: { ...(who ? { authorization: `Bearer ${people[who].session}` } : {}), "content-type": "application/json" } }); return { status: r.status, body: await r.json() }; };
const mcp = async (pass) => { const r = await fetch(`${base}/mcp`, { method: "POST", headers: { "content-type": "application/json", ...(pass ? { authorization: `Bearer ${pass}` } : {}) }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "ping" }) }); return r; };
async function signIn(who = "ana", q = {}) {
  const client_id = q.client_id ?? (await register()).body.client_id, sent = await authorize({ ...q, client_id });
  const id = sent.headers.get("location").split("/connect/")[1];
  const { body } = await api(`/api/oauth/requests/${id}`, { who, method: "POST", body: JSON.stringify({ allow: true }) });
  const code = new URL(body.to).searchParams.get("code");
  return { client_id, id, to: body.to, code, trade: { grant_type: "authorization_code", code, client_id, redirect_uri: q.redirect_uri ?? BACK, code_verifier: verifier } };
}

test("an app without a pass is told where to get one, and finds everything it needs", async () => {
  const refused = await mcp();
  assert.equal(refused.status, 401);
  const about = /resource_metadata="([^"]+)"/.exec(refused.headers.get("www-authenticate"))[1];
  assert.equal(about, "https://forge.test/.well-known/oauth-protected-resource");
  for (const at of ["/.well-known/oauth-protected-resource", "/.well-known/oauth-protected-resource/mcp"]) {
    const doc = await (await fetch(base + at)).json();
    assert.equal(doc.resource, "https://forge.test/mcp"); assert.deepEqual(doc.authorization_servers, ["https://forge.test"]);
  }
  const doc = await (await fetch(`${base}/.well-known/oauth-authorization-server`)).json();
  assert.equal(doc.issuer, "https://forge.test"); assert.deepEqual(doc.code_challenge_methods_supported, ["S256"]);
  assert.equal(doc.authorization_response_iss_parameter_supported, true);
});

test("a person says yes, the app gets a pass for /mcp and nothing else, and it can be taken back", async () => {
  const { id, to, trade } = await signIn();
  assert.match(to, /^https:\/\/claude\.example\/api\/callback\?/);
  assert.equal(new URL(to).searchParams.get("state"), "s1"); assert.equal(new URL(to).searchParams.get("iss"), "https://forge.test");
  assert.equal((await api(`/api/oauth/requests/${id}`)).status, 404, "asked once");
  const given = await token({ ...trade, resource: "https://forge.test/mcp" });
  assert.equal(given.status, 200); assert.equal(given.store, "no-store"); assert.equal(given.body.token_type, "Bearer");
  const { access_token: pass, refresh_token } = given.body;
  assert.equal((await mcp(pass)).status, 200);
  assert.equal((await fetch(`${base}/api/access-keys`, { headers: { authorization: `Bearer ${pass}` } })).status, 401);
  assert.equal((await mcp(refresh_token)).status, 401);
  const kept = JSON.stringify(getDb().prepare("SELECT * FROM oauth_grants").all());
  assert.ok(!kept.includes(pass) && !kept.includes(refresh_token), "kept as hashes");
  const [app] = (await api("/api/oauth/grants")).body.apps;
  assert.deepEqual([app.name, app.host], ["Claude", "claude.example"]);
  assert.equal((await api("/api/oauth/grants", { who: "ben" })).body.apps.length, 0);
  await api(`/api/oauth/grants/${app.id}`, { who: "ben", method: "DELETE" });
  assert.equal((await mcp(pass)).status, 200, "nobody else can take it back");
  await api(`/api/oauth/grants/${app.id}`, { method: "DELETE" });
  assert.equal((await mcp(pass)).status, 401);
  assert.equal((await token({ grant_type: "refresh_token", refresh_token, client_id: trade.client_id })).body.error, "invalid_grant");
});

test("no is an answer, and only somebody signed in can give one", async () => {
  const client_id = (await register()).body.client_id, id = (await authorize({ client_id })).headers.get("location").split("/connect/")[1];
  assert.equal((await api(`/api/oauth/requests/${id}`, { who: null })).status, 401);
  assert.deepEqual((await api(`/api/oauth/requests/${id}`)).body.request, { name: "Claude", host: "claude.example", local: false });
  const { to } = (await api(`/api/oauth/requests/${id}`, { method: "POST", body: JSON.stringify({ allow: "yes" }) })).body;
  assert.equal(new URL(to).searchParams.get("error"), "access_denied"); assert.equal(new URL(to).searchParams.get("code"), null);
});

test("a code is good once, for the app and the secret it was made for", async () => {
  for (const wrong of [{ code_verifier: "x".repeat(43) }, { client_id: "app_other" }, { redirect_uri: "https://claude.example/other" }, { code: "nothing" }]) {
    const { trade } = await signIn();
    assert.equal((await token({ ...trade, ...wrong })).body.error, "invalid_grant");
    if (!wrong.code) assert.equal((await token(trade)).body.error, "invalid_grant", "and is spent by a wrong try");
  }
  const { trade } = await signIn(), { access_token } = (await token(trade)).body;
  assert.equal((await mcp(access_token)).status, 200);
  assert.equal((await token(trade)).body.error, "invalid_grant");
  assert.equal((await mcp(access_token)).status, 401, "a code seen twice closes what it opened");
});

test("a refresh is spent when it is used, and a copy used later closes the connection", async () => {
  const { trade } = await signIn(), first = (await token(trade)).body, again = { grant_type: "refresh_token", client_id: trade.client_id };
  const second = (await token({ ...again, refresh_token: first.refresh_token })).body;
  assert.equal((await mcp(first.access_token)).status, 401); assert.equal((await mcp(second.access_token)).status, 200);
  assert.equal((await token({ ...again, refresh_token: second.refresh_token, client_id: "app_other" })).body.error, "invalid_grant");
  assert.equal((await token({ ...again, refresh_token: first.refresh_token })).body.error, "invalid_grant");
  assert.equal((await mcp(second.access_token)).status, 200, "asked twice at once is no theft");
  getDb().prepare("UPDATE oauth_grants SET turned_at=turned_at-120000").run();
  assert.equal((await token({ ...again, refresh_token: first.refresh_token })).body.error, "invalid_grant");
  assert.equal((await mcp(second.access_token)).status, 401);
});

test("a pass runs out, and one for another address is not taken", async () => {
  const { trade } = await signIn(), { access_token } = (await token(trade)).body;
  process.env.FORGE_PUBLIC_URL = "https://elsewhere.test";
  assert.equal(oauth.accountForPass(access_token), null);
  process.env.FORGE_PUBLIC_URL = "https://forge.test";
  assert.ok(oauth.accountForPass(access_token));
  getDb().prepare("UPDATE oauth_grants SET pass_until=1").run();
  assert.equal((await mcp(access_token)).status, 401);
  assert.equal((await token({ ...(await signIn()).trade, resource: "https://elsewhere.test/mcp" })).body.error, "invalid_target");
});

test("nobody is sent to an address the app has not named", async () => {
  const client_id = (await register()).body.client_id;
  for (const redirect_uri of ["https://evil.example/", `${BACK}/x`, `${BACK}?a=1`, "javascript:alert(1)", "http://claude.example/api/callback"]) {
    const r = await authorize({ client_id, redirect_uri });
    assert.equal(r.status, 400, redirect_uri); assert.equal(r.headers.get("location"), null);
  }
  assert.equal((await authorize({ client_id: "app_unknown" })).status, 400);
  for (const [q, error] of [[{ code_challenge_method: "plain" }, "invalid_request"], [{ code_challenge: "" }, "invalid_request"], [{ response_type: "token" }, "unsupported_response_type"], [{ resource: "https://other.test/mcp" }, "invalid_target"]]) {
    const to = new URL((await authorize({ client_id, ...q })).headers.get("location"));
    assert.equal(to.origin, "https://claude.example"); assert.equal(to.searchParams.get("error"), error); assert.equal(to.searchParams.get("iss"), "https://forge.test");
  }
  for (const bad of [["http://claude.example/x"], ["javascript:alert(1)"], ["https://a.example/#x"], ["https://user:pw@a.example/"], [], "https://a.example"]) assert.equal((await register({ redirect_uris: bad })).body.error, "invalid_redirect_uri");
  assert.equal((await register({ token_endpoint_auth_method: "client_secret_basic" })).body.error, "invalid_client_metadata");
});

test("an app on this computer may answer at whichever port is free", async () => {
  const client_id = (await register({ redirect_uris: ["http://127.0.0.1/callback"] })).body.client_id;
  const { id, trade } = await signIn("ana", { client_id, redirect_uri: "http://127.0.0.1:41873/callback" });
  assert.ok(id); assert.equal((await token(trade)).status, 200);
  assert.equal((await authorize({ client_id, redirect_uri: "http://localhost:41873/callback" })).status, 400);
  assert.equal((await authorize({ client_id, redirect_uri: "http://127.0.0.1:41873/other" })).status, 400);
});

test("an app that names itself by its own page is read there, and has to be the one it says", async () => {
  const at = "https://app.example/oauth/client.json", q = { client_id: at, redirect_uri: BACK, response_type: "code", code_challenge, code_challenge_method: "S256" };
  const page = (over) => ({ read: async () => ({ client_id: at, client_name: "ChatGPT", redirect_uris: [BACK], ...over }) });
  for (const over of [{ client_id: "https://other.example/x" }, { redirect_uris: [] }, { redirect_uris: ["javascript:x"] }, { token_endpoint_auth_method: "private_key_jwt" }]) await assert.rejects(oauth.openRequest(q, page(over)), { oauth: "invalid_client" });
  await assert.rejects(oauth.openRequest({ ...q, redirect_uri: "https://evil.example/" }, page()), { oauth: "invalid_request" });
  const { id } = await oauth.openRequest(q, page());
  assert.equal(oauth.requestFor(id).name, "ChatGPT");
  const never = { read: () => assert.fail("not fetched") };
  for (const bad of ["https://127.0.0.1/a", "https://[::1]/a", "https://a.example/", "https://a.example:8443/x", "https://u:p@a.example/x"]) await assert.rejects(oauth.openRequest({ ...q, client_id: bad }, never), { oauth: "invalid_client" });
  // The real reader looks where the name leads before it connects.
  await assert.rejects(oauth.openRequest({ ...q, client_id: "https://localhost/x" }), { oauth: "invalid_client" });
});

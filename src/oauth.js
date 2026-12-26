// Signing in from another app: claude.ai and ChatGPT take no key, they send the
// person here to say yes. OAuth 2.1 as the Model Context Protocol asks for it:
// apps without a secret, PKCE, and a pass that opens /mcp and nothing else.
import https from "node:https";
import { createHash, randomBytes } from "node:crypto";
import { isIP } from "node:net";
import { getDb } from "./db.js";
import { linkBase } from "./mail.js";
import { publicOnly } from "./public-only.js";

export const SCOPE = "presentations";
const MINUTE = 60_000, DAY = 24 * 60 * MINUTE;
const ASKED_MS = 10 * MINUTE, CODE_MS = MINUTE, PASS_MS = 60 * MINUTE, IDLE_MS = 60 * DAY, RETRY_MS = MINUTE;
const MOST_ASKED = 2000, MOST_CLIENTS = 5000, MOST_GRANTS = 20, DOC_BYTES = 64 * 1024, DOC_LATE = 6000, DOC_KEEP = 5 * MINUTE;

const secret = () => randomBytes(32).toString("base64url");
const hashed = (text) => createHash("sha256").update(String(text)).digest("hex");
/** An error in the protocol's own words: `code` is what the app reads. */
const refuse = (code, message) => Object.assign(new Error(message), { oauth: code });
const line = (text, most) => String(text ?? "").replace(/[\p{C}\s]+/gu, " ").trim().slice(0, most);

export const issuer = () => linkBase();
export const resource = () => `${linkBase()}/mcp`;

function table() {
  const d = getDb();
  d.exec(`CREATE TABLE IF NOT EXISTS oauth_clients (
    id TEXT PRIMARY KEY, name TEXT NOT NULL, redirects TEXT NOT NULL, created_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS oauth_grants (
    id TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    client_id TEXT NOT NULL, name TEXT NOT NULL, host TEXT NOT NULL, resource TEXT NOT NULL,
    pass_hash TEXT UNIQUE NOT NULL, pass_until INTEGER NOT NULL,
    refresh_hash TEXT UNIQUE NOT NULL, spent_hash TEXT, turned_at INTEGER NOT NULL,
    created_at INTEGER NOT NULL, last_used INTEGER
  )`);
  return d;
}

/* ------------------------------------------------------ where it may return */

const LOOPBACK = new Set(["localhost", "127.0.0.1", "[::1]"]);
function returnAddress(uri) {
  if (typeof uri !== "string" || uri.length > 1000 || !URL.canParse(uri)) return null;
  const url = new URL(uri), local = LOOPBACK.has(url.hostname);
  if (uri.includes("#") || url.username || url.password) return null;
  return url.protocol === "https:" || (url.protocol === "http:" && local) ? { url, local } : null;
}
// An app on the person's computer listens at whichever port is free that day.
function sameReturn(asked, known) {
  if (asked === known) return true;
  const a = returnAddress(asked), k = returnAddress(known);
  return Boolean(a?.local && k?.local && a.url.protocol === k.url.protocol && a.url.hostname === k.url.hostname && a.url.pathname === k.url.pathname && a.url.search === k.url.search);
}

/* ------------------------------------------------------------------- apps */

/** An app that names itself here, when it has no page of its own that does. */
export function registerClient(body) {
  const redirects = Array.isArray(body?.redirect_uris) ? body.redirect_uris : [];
  if (!redirects.length || redirects.length > 10 || !redirects.every(returnAddress)) throw refuse("invalid_redirect_uri", "Give one to ten addresses to return to, each https or on this computer.");
  if ((body.token_endpoint_auth_method ?? "none") !== "none") throw refuse("invalid_client_metadata", "Only apps without a secret are taken: token_endpoint_auth_method has to be none.");
  const d = table(), now = Date.now();
  d.prepare("DELETE FROM oauth_clients WHERE created_at < ? AND id NOT IN (SELECT client_id FROM oauth_grants)").run(now - DAY);
  if (d.prepare("SELECT COUNT(*) AS n FROM oauth_clients").get().n >= MOST_CLIENTS) throw refuse("temporarily_unavailable", "Too many apps have registered today.");
  const id = `app_${randomBytes(16).toString("hex")}`, name = line(body.client_name, 80) || "An app";
  d.prepare("INSERT INTO oauth_clients (id,name,redirects,created_at) VALUES (?,?,?,?)").run(id, name, JSON.stringify(redirects), now);
  return { client_id: id, client_id_issued_at: Math.floor(now / 1000), client_name: name, redirect_uris: redirects, token_endpoint_auth_method: "none", grant_types: ["authorization_code", "refresh_token"], response_types: ["code"] };
}

const pages = new Map(); // an app's own page -> what it said, and until when
function readPage(address) {
  return new Promise((resolve, reject) => {
    const req = https.get(address, { lookup: publicOnly, signal: AbortSignal.timeout(DOC_LATE), headers: { Accept: "application/json", "User-Agent": "presentation-forge/2" } }, (res) => {
      // A redirect is not followed: the address is the app's name.
      if (res.statusCode !== 200) { res.resume(); return reject(new Error(`answered ${res.statusCode}`)); }
      const parts = []; let size = 0;
      res.on("data", (d) => { size += d.length; if (size > DOC_BYTES) { req.destroy(); reject(new Error("too long")); } else parts.push(d); });
      res.on("end", () => { try { resolve(JSON.parse(Buffer.concat(parts).toString("utf8"))); } catch (e) { reject(e); } });
      res.on("error", reject);
    });
    req.on("error", reject);
  });
}

async function clientFor(id, read = readPage) {
  const unknown = (why) => refuse("invalid_client", `This app could not be recognised: ${why}.`);
  if (typeof id !== "string" || id.length > 500) throw unknown("it gave no name");
  if (!id.startsWith("https://")) {
    const row = table().prepare("SELECT * FROM oauth_clients WHERE id=?").get(id);
    if (!row) throw unknown("it has not registered here");
    return { id, name: row.name, redirects: JSON.parse(row.redirects) };
  }
  const known = pages.get(id);
  if (known?.until > Date.now()) return known.client;
  const url = URL.canParse(id) ? new URL(id) : null;
  if (!url || url.pathname === "/" || url.port || url.username || url.password || id.includes("#") || isIP(url.hostname.replace(/^\[|\]$/g, ""))) throw unknown("its address is not one that names an app");
  const doc = await read(id).catch(() => { throw unknown("its own page did not answer"); });
  if (doc?.client_id !== id || !Array.isArray(doc.redirect_uris) || !doc.redirect_uris.length || !doc.redirect_uris.every(returnAddress)) throw unknown("its own page does not describe it");
  if ((doc.token_endpoint_auth_method ?? "none") !== "none") throw unknown("it wants to prove itself in a way this server does not know");
  const client = { id, name: line(doc.client_name, 80) || url.hostname, redirects: doc.redirect_uris.slice(0, 50) };
  if (pages.size >= 200) pages.delete(pages.keys().next().value);
  pages.set(id, { client, until: Date.now() + DOC_KEEP });
  return client;
}

/* -------------------------------------------------------- asking the person */

const asked = new Map(), codes = new Map();
function keep(map, key, value, ms) {
  const now = Date.now();
  for (const [k, v] of map) if (v.until < now || map.size >= MOST_ASKED) map.delete(k); else break; // oldest first
  map.set(key, { ...value, until: now + ms });
}
const live = (map, key) => { const v = map.get(String(key)); return v && v.until > Date.now() ? v : null; };

function returning(to, state, answer) {
  const url = new URL(to);
  for (const [k, v] of Object.entries({ ...answer, ...(state ? { state } : {}), iss: issuer() })) url.searchParams.set(k, v);
  return url.href;
}

/**
 * An app sends the person here. Gives `{ id }` of a request to put to them, or
 * `{ to }` when the app has to be told that its request is wrong. An app that
 * is unknown, or wants an answer somewhere it never named, is thrown out: it
 * is sent nothing.
 */
export async function openRequest(q, { read } = {}) {
  const client = await clientFor(q.client_id, read);
  if (typeof q.redirect_uri !== "string" || !returnAddress(q.redirect_uri) || !client.redirects.some((r) => sameReturn(q.redirect_uri, r))) throw refuse("invalid_request", "This app asked to return to an address it has not named.");
  const state = typeof q.state === "string" ? q.state.slice(0, 2000) : "", wrong = (error, error_description) => ({ to: returning(q.redirect_uri, state, { error, error_description }) });
  if (q.response_type !== "code") return wrong("unsupported_response_type", "Only response_type=code is known here.");
  if (q.code_challenge_method !== "S256" || !/^[\w-]{43}$/.test(String(q.code_challenge ?? ""))) return wrong("invalid_request", "PKCE with S256 is needed.");
  if (q.resource != null && !isResource(q.resource)) return wrong("invalid_target", `This server gives passes for ${resource()} only.`);
  const id = secret();
  keep(asked, id, { client, redirect: q.redirect_uri, state, challenge: q.code_challenge }, ASKED_MS);
  return { id };
}
const isResource = (r) => typeof r === "string" && r.replace(/\/$/, "") === resource();

/** What the person is asked. The app's name is its own word; where the answer goes is not. */
export function requestFor(id) {
  const r = live(asked, id);
  if (!r) return null;
  const { url, local } = returnAddress(r.redirect);
  return { name: r.client.name, host: url.host, local };
}

/** The person's answer: where to send them, once. */
export function decide(id, userId, allow) {
  const r = live(asked, id);
  asked.delete(String(id));
  if (!r) return null;
  if (!allow) return returning(r.redirect, r.state, { error: "access_denied" });
  const code = secret();
  keep(codes, hashed(code), { userId, client: r.client, redirect: r.redirect, challenge: r.challenge }, CODE_MS);
  return returning(r.redirect, r.state, { code });
}

/* ------------------------------------------------------------------ passes */

const passes = () => ({ pass: `forgeo_${secret()}`, refresh: `forger_${secret()}` });
const handed = ({ pass, refresh }) => ({ access_token: pass, token_type: "Bearer", expires_in: PASS_MS / 1000, refresh_token: refresh, scope: SCOPE });

function forCode(b) {
  const key = hashed(b.code ?? ""), c = live(codes, key);
  const wrong = refuse("invalid_grant", "This code is not good, or no longer.");
  if (!c) throw wrong;
  // Used twice, somebody else has seen it: what it opened is closed.
  if (c.grant) { table().prepare("DELETE FROM oauth_grants WHERE id=?").run(c.grant); codes.delete(key); throw wrong; }
  const proof = createHash("sha256").update(String(b.code_verifier ?? "")).digest("base64url");
  if (c.client.id !== b.client_id || c.redirect !== b.redirect_uri || proof !== c.challenge) { codes.delete(key); throw wrong; }
  const d = table(), now = Date.now(), given = passes(), id = randomBytes(8).toString("hex");
  d.prepare("DELETE FROM oauth_grants WHERE turned_at < ?").run(now - IDLE_MS);
  d.prepare("DELETE FROM oauth_grants WHERE user_id=? AND id NOT IN (SELECT id FROM oauth_grants WHERE user_id=? ORDER BY COALESCE(last_used, created_at) DESC LIMIT ?)").run(c.userId, c.userId, MOST_GRANTS - 1);
  d.prepare("INSERT INTO oauth_grants (id,user_id,client_id,name,host,resource,pass_hash,pass_until,refresh_hash,turned_at,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)")
    .run(id, c.userId, c.client.id, c.client.name, new URL(c.redirect).hostname, resource(), hashed(given.pass), now + PASS_MS, hashed(given.refresh), now, now);
  c.grant = id;
  return handed(given);
}

function forRefresh(b) {
  const d = table(), now = Date.now(), hash = hashed(b.refresh_token ?? ""), wrong = refuse("invalid_grant", "Sign in again.");
  const g = d.prepare("SELECT * FROM oauth_grants WHERE refresh_hash=? OR spent_hash=?").get(hash, hash);
  if (!g || g.client_id !== b.client_id) throw wrong;
  if (g.refresh_hash !== hash) {
    // One spent a moment ago is an app asking twice at once; later it is a copy.
    if (now - g.turned_at > RETRY_MS) d.prepare("DELETE FROM oauth_grants WHERE id=?").run(g.id);
    throw wrong;
  }
  if (g.turned_at < now - IDLE_MS || g.resource !== resource()) { d.prepare("DELETE FROM oauth_grants WHERE id=?").run(g.id); throw wrong; }
  const given = passes();
  d.prepare("UPDATE oauth_grants SET pass_hash=?, pass_until=?, refresh_hash=?, spent_hash=?, turned_at=? WHERE id=?").run(hashed(given.pass), now + PASS_MS, hashed(given.refresh), hash, now, g.id);
  return handed(given);
}

/** The app comes for its pass, with a code or with the refresh it was given. */
export function exchange(body) {
  const b = body ?? {};
  if (b.resource != null && !isResource(b.resource)) throw refuse("invalid_target", `This server gives passes for ${resource()} only.`);
  if (b.grant_type === "authorization_code") return forCode(b);
  if (b.grant_type === "refresh_token") return forRefresh(b);
  throw refuse("unsupported_grant_type", "Known here: authorization_code and refresh_token.");
}

/** Whose pass this is, or null when it is no pass, has run out, or was given for another address. */
export function accountForPass(pass) {
  if (typeof pass !== "string" || !/^forgeo_[\w-]{43}$/.test(pass)) return null;
  const d = table();
  const g = d.prepare("SELECT g.id, g.resource, g.pass_until, u.id AS user_id, u.email, u.verified_at FROM oauth_grants g JOIN users u ON u.id=g.user_id WHERE g.pass_hash=?").get(hashed(pass));
  if (!g || g.pass_until < Date.now() || g.resource !== resource()) return null;
  d.prepare("UPDATE oauth_grants SET last_used=? WHERE id=?").run(Date.now(), g.id);
  return { userId: g.user_id, email: g.email, verified: Boolean(g.verified_at), keyId: g.id };
}

const iso = (ms) => (ms ? new Date(ms).toISOString() : null);
export const listGrants = (userId) => table().prepare("SELECT * FROM oauth_grants WHERE user_id=? AND turned_at>=? ORDER BY created_at DESC, id").all(userId, Date.now() - IDLE_MS)
  .map((g) => ({ id: g.id, name: g.name, host: g.host, createdAt: iso(g.created_at), lastUsed: iso(g.last_used) }));
export const removeGrant = (userId, id) => table().prepare("DELETE FROM oauth_grants WHERE id=? AND user_id=?").run(String(id), userId).changes > 0;

/* ------------------------------------------------------------- what we tell */

export const resourceMetadata = () => ({ resource: resource(), resource_name: "Presentation Forge", authorization_servers: [issuer()], scopes_supported: [SCOPE], bearer_methods_supported: ["header"], resource_documentation: `${linkBase()}/#/docs` });
export const serverMetadata = () => ({
  issuer: issuer(), authorization_endpoint: `${issuer()}/oauth/authorize`, token_endpoint: `${issuer()}/oauth/token`, registration_endpoint: `${issuer()}/oauth/register`,
  response_types_supported: ["code"], grant_types_supported: ["authorization_code", "refresh_token"], code_challenge_methods_supported: ["S256"], token_endpoint_auth_methods_supported: ["none"],
  scopes_supported: [SCOPE], client_id_metadata_document_supported: true, authorization_response_iss_parameter_supported: true,
});
export const challenge = () => `Bearer resource_metadata="${linkBase()}/.well-known/oauth-protected-resource", scope="${SCOPE}"`;

// The one AI connection of an account: whose key it is, where that service
// answers, which models the key can use and the one chosen. The key goes to
// that address and to no other.
import { createHash } from "node:crypto";
import { lookup } from "node:dns/promises";
import { BlockList, isIP } from "node:net";
import { readFile } from "node:fs/promises";
import path from "node:path";
import YAML from "yaml";
import { CONFIG } from "./paths.js";
import { isHosted } from "./cloud.js";
import { isAutoProviderId } from "./autoid.js";
import { CUSTOM, providerById, providerOfKey } from "./ai-providers.js";
import { clearUserKey, loadUserKey, saveUserKey, setUserKeyModel } from "./vault.js";
import { adapted, learnFrom } from "./ai/adapt.js";

const refuse = (code, message) => Object.assign(new Error(message), { code, status: 422, expose: true });

/* ------------------------------------------------------------- addresses */

const inside = new BlockList();
for (const [net, bits] of [["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16], ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15], ["224.0.0.0", 3]]) inside.addSubnet(net, bits, "ipv4");
for (const [net, bits] of [["::", 127], ["64:ff9b::", 96], ["fc00::", 7], ["fe80::", 10], ["ff00::", 8]]) inside.addSubnet(net, bits, "ipv6");

export function isInside(address) {
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(address)?.[1];
  if (mapped) return isInside(mapped);
  const kind = isIP(address);
  // A mapped address in its hexadecimal spelling is read as inside, too.
  return !kind || /^::ffff:/i.test(address) || inside.check(address, kind === 6 ? "ipv6" : "ipv4");
}

/** A typed address, cleaned. A shared server only calls out to the public web. */
export async function cleanAddress(raw, { hosted = isHosted(), resolve = lookup } = {}) {
  let url;
  try { url = new URL(/^[a-z]+:\/\//i.test(String(raw).trim()) ? String(raw).trim() : `https://${String(raw).trim()}`); } catch { throw refuse("bad-address", "That is not a web address."); }
  if (!["https:", ...(hosted ? [] : ["http:"])].includes(url.protocol)) throw refuse("bad-address", "The address has to start with https://.");
  if (url.username || url.password) throw refuse("bad-address", "Leave the name and password out of the address.");
  if (hosted) {
    const host = url.hostname.replace(/^\[|\]$/g, "");
    const found = isIP(host) ? [{ address: host }] : await resolve(host, { all: true }).catch(() => { throw refuse("bad-address", "No service answers at that address."); });
    if (!found.length || found.some((a) => isInside(a.address))) throw refuse("bad-address", "That address is not on the public web.");
  }
  return `${url.origin}${url.pathname}`.replace(/\/+$/, "").replace(/\/(chat\/completions|responses|models)$/, "");
}

/* ---------------------------------------------------------------- models */

const KEEP_MS = 10 * 60_000, KEEP_FAILED_MS = 30_000;
const lists = new Map();
// Models that answer with something other than text cannot write a deck.
const NOT_CHAT = /embed|whisper|tts|transcri|dall-e|image|imagen|veo|sora|moderation|rerank|realtime|audio|speech|lyria|guard|ocr/i;

function readModel(raw) {
  const id = String(typeof raw === "string" ? raw : raw?.id ?? raw?.name ?? "").replace(/^models\//, "");
  if (!id) return null;
  const outputs = raw?.architecture?.output_modalities, inputs = raw?.architecture?.input_modalities;
  // Some that make music say they answer in text as well.
  if (Array.isArray(outputs) ? !outputs.includes("text") || outputs.includes("audio") : NOT_CHAT.test(id)) return null;
  const price = raw?.pricing;
  return {
    id, name: String(raw?.display_name ?? raw?.name ?? id).replace(/^models\//, ""),
    free: price?.prompt != null ? Number(price.prompt) === 0 && Number(price.completion) === 0 : false,
    vision: Array.isArray(inputs) ? inputs.includes("image") : null,
    created: Number(raw?.created) || Date.parse(raw?.created_at ?? "") / 1000 || 0,
  };
}

async function askForModels({ baseURL, apiKey, listHeaders, custom }) {
  let res;
  try {
    res = await fetch(`${baseURL}/models${listHeaders ? "?limit=1000" : ""}`, {
      headers: listHeaders ? listHeaders(apiKey) : { Authorization: `Bearer ${apiKey}` },
      ...(custom ? { redirect: "error" } : {}), signal: AbortSignal.timeout(15_000),
    });
  } catch { return { models: [], status: 0 }; }
  if (!res.ok) return { models: [], status: res.status, said: (await res.text().catch(() => "")).slice(0, 300) };
  const body = await res.json().catch(() => null);
  const raw = Array.isArray(body) ? body : Array.isArray(body?.data) ? body.data : Array.isArray(body?.models) ? body.models : [];
  const seen = new Map();
  for (const m of raw.map(readModel)) if (m && !seen.has(m.id)) seen.set(m.id, m);
  return { models: [...seen.values()], status: 200 };
}

/** Every model this key can write with, asked of the service and kept a while. */
export async function connectionModels(connection, { fresh = false } = {}) {
  const id = createHash("sha256").update(`${connection.baseURL}\n${connection.apiKey}`).digest("hex");
  const known = lists.get(id);
  if (!fresh && known && Date.now() - known.at < (known.value.models.length ? KEEP_MS : KEEP_FAILED_MS)) return known.value;
  const value = await askForModels(connection);
  if (lists.size > 500) lists.clear();
  lists.set(id, { at: Date.now(), value });
  return value;
}

/** The model to start with: a tested one, else the newest of the usual kind. */
export function firstModel(connection, models) {
  const ids = new Set(models.map((m) => m.id));
  const tested = connection.tested?.find((m) => ids.has(m));
  if (tested) return tested;
  const usual = models.filter((m) => connection.first?.test(m.id)).sort((a, b) => b.created - a.created);
  return usual[0]?.id ?? models[0]?.id ?? null;
}

/* ------------------------------------------------------------ connection */

async function installProviders() {
  try { return YAML.parse(await readFile(path.join(CONFIG, "models.yaml"), "utf8"))?.providers ?? {}; } catch { return {}; }
}

// What is known of a service: our list, then what this install says of it.
async function describe(id) {
  const known = providerById(id), own = isAutoProviderId(id) ? null : (await installProviders())[id];
  if (!known && own?.type !== "openai-compatible") return null;
  return {
    id, custom: false, label: own?.label ?? known?.label ?? id,
    baseURL: String(own?.baseURL ?? known.baseURL).replace(/\/+$/, ""),
    first: known?.first ?? null, listHeaders: known?.listHeaders ?? null,
    tested: Array.isArray(own?.models) ? own.models : [],
    thinkingParam: own?.thinking_param ?? known?.thinkingParam ?? null,
    supportsThinking: Boolean(own?.supports_thinking),
    sessionHeader: own?.session_header === true || known?.sessionHeader === true,
    responsesModels: own?.responses_models ?? [],
  };
}

const custom = (baseURL) => ({
  id: CUSTOM, custom: true, label: new URL(baseURL).hostname, baseURL, first: null, listHeaders: null, tested: [],
  thinkingParam: null, supportsThinking: false, sessionHeader: false, responsesModels: [],
});

/** The account's connection, or null when it has none. */
export async function connectionFor(userId) {
  const saved = userId ? loadUserKey(userId) : null;
  if (!saved?.apiKey) return null;
  // Keys saved before anybody was asked whose they were carry a guess.
  const spec = saved.baseURL ? custom(await cleanAddress(saved.baseURL)) : await describe(providerOfKey(saved.apiKey) ?? saved.provider);
  return spec ? { ...spec, apiKey: saved.apiKey, model: saved.model ?? spec.tested[0] ?? null } : null;
}

const SAYS = {
  key: (label) => `${label} did not accept this key. Check that all of it was copied and that it belongs to ${label}.`,
  silent: (label) => `${label} did not answer. Check the address, or try again in a moment.`,
};

async function tryModel(connection, model) {
  const id = `${connection.baseURL}|${model}`;
  const body = { model, messages: [{ role: "user", content: "Reply with OK." }], max_tokens: 64 };
  for (let i = 0; i < 5; i++) {
    const sent = adapted(id, body);
    let res;
    try {
      res = await fetch(`${connection.baseURL}/chat/completions`, {
        method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${connection.apiKey}` },
        body: JSON.stringify(sent), ...(connection.custom ? { redirect: "error" } : {}), signal: AbortSignal.timeout(45_000),
      });
    } catch { return { ok: false, status: 0, said: "" }; }
    const text = await res.text().catch(() => "");
    if (res.ok) return { ok: true, status: 200, said: "" };
    if (!learnFrom(id, { status: res.status, text, body: sent })) return { ok: false, status: res.status, said: text.slice(0, 300) };
  }
  return { ok: false, status: 400, said: "" };
}

const plain = (said) => { try { const e = JSON.parse(said); return String(e.error?.message ?? e.message ?? e.error ?? "").slice(0, 200); } catch { return ""; } };

/** Checks a key with one short question, then keeps it. */
export async function connect({ userId, provider, baseURL, key, model = null }) {
  const apiKey = String(key ?? "").trim();
  if (apiKey.length < 12 || /\s/.test(apiKey)) throw refuse("bad-key", "That does not look like a whole API key.");
  const theirs = providerOfKey(apiKey);
  if (provider !== CUSTOM && theirs && theirs !== provider) throw refuse("other-provider", `This key belongs to ${providerById(theirs).label}. Choose that provider for it.`);
  let spec = provider === CUSTOM ? custom(await cleanAddress(baseURL)) : await describe(provider);
  if (!spec) throw refuse("no-provider", "Choose which service this key belongs to.");
  let connection = { ...spec, apiKey };
  let found = await connectionModels(connection, { fresh: true });
  // People paste the address without its version.
  if (spec.custom && !found.models.length && found.status !== 401 && !/\/v\d+\w*$/.test(spec.baseURL)) {
    const versioned = { ...connection, baseURL: `${spec.baseURL}/v1` }, second = await connectionModels(versioned, { fresh: true });
    if (second.models.length || second.status === 401) { connection = versioned; found = second; }
  }
  if ([401, 403].includes(found.status) || (found.status === 400 && /api.?key/i.test(found.said ?? ""))) throw refuse("bad-key", SAYS.key(connection.label));
  if (found.status === 0) throw refuse("silent", SAYS.silent(connection.label));
  const chosen = model || firstModel(connection, found.models);
  if (!chosen) throw refuse("no-models", `${connection.label} answered but listed no model that writes text. Type the name of the model to use.`);
  const tried = await tryModel(connection, chosen);
  if (!tried.ok) {
    if ([401, 403].includes(tried.status)) throw refuse("bad-key", SAYS.key(connection.label));
    if (tried.status === 0) throw refuse("silent", SAYS.silent(connection.label));
    // Out of credit or too many requests: the key is right, so it is kept.
    if (![402, 429].includes(tried.status)) throw refuse("model-refused", `${connection.label} would not answer with ${chosen}.${plain(tried.said) ? ` It said: ${plain(tried.said)}` : ""}`);
  }
  saveUserKey(userId, connection.id, apiKey, { baseURL: connection.custom ? connection.baseURL : null, model: chosen });
  return { ...connection, model: chosen, warning: tried.ok ? null : tried.status === 402 ? "The key works, but its credit is used up." : "The key works, but the service is busy or its allowance is used up right now." };
}

export async function chooseModel(userId, model) {
  const connection = await connectionFor(userId);
  if (!connection) throw refuse("not-connected", "Connect an AI service first.");
  const { models } = await connectionModels(connection);
  if (models.length && !models.some((m) => m.id === model)) throw refuse("no-model", "This key cannot use that model.");
  setUserKeyModel(userId, model);
}

export const disconnect = (userId) => clearUserKey(userId);

/** What the app may see: everything but the key. */
export async function connectionStatus(userId, { models = false } = {}) {
  const c = await connectionFor(userId).catch(() => null);
  if (!c) return null;
  const list = models ? (await connectionModels(c)).models : [];
  // In the order the list gives them: the first is the one decks are judged on.
  const tested = new Set(c.tested), rank = (m) => (m.tested ? c.tested.indexOf(m.id) : c.tested.length);
  return {
    provider: c.id, label: c.label, address: c.custom ? c.baseURL : null, model: c.model ?? firstModel(c, list), keyEnds: c.apiKey.slice(-4),
    ...(models ? { models: list.map((m) => ({ id: m.id, name: m.name, free: m.free, tested: tested.has(m.id) })).sort((a, b) => rank(a) - rank(b) || b.free - a.free || a.name.localeCompare(b.name)) } : {}),
  };
}

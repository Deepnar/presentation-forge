// Settings: what can be looked at is shown, what is only a choice is kept
// until the page is loaded again, and nothing asks for a key.
import { data } from "./data.js";
import { needsForge, ok, refuse } from "./http.js";

const chosen = {};
const settled = async (path) => structuredClone((await data("settled"))[path] ?? {});
const presets = [];

async function connection() {
  const answer = await settled("/api/connection");
  if (chosen.model) answer.connection.model = chosen.model;
  return answer;
}
const first = (list) => (chosen.model ? [chosen.model, ...list.filter((m) => m !== chosen.model)] : list);
async function models() {
  const answer = await settled("/api/models");
  answer.cloud.models = first(answer.cloud.models);
  answer.route = answer.cloud.route = chosen.route ?? answer.route;
  return answer;
}

const NO_KEY = "Keep your key: this trial cannot use one. It goes into the Forge you run on your own computer, under Settings, AI connection.";
const refused = (what) => () => { throw needsForge(what); };

export const routes = [
  ["GET", /^\/api\/models$/, async () => ok(await models())],
  ["GET", /^\/api\/connection$/, async () => ok(await connection())],
  ["PUT", /^\/api\/connection\/model$/, (_at, { body }) => { chosen.model = String(body.model ?? ""); return ok(); }],
  ["PUT", /^\/api\/connection$/, () => { throw refuse("trial", NO_KEY); }],
  ["DELETE", /^\/api\/connection$/, () => { throw refuse("trial", "There is no key here to remove. This one is only an example."); }],
  ["PUT", /^\/api\/cloud\/routing$/, (_at, { body }) => { chosen.route = body.route; return ok({ route: body.route }); }],
  ["PUT", /^\/api\/cloud\/budget$/, async (_at, { body }) => { chosen.limit = Number(body.dailyTokens) || null; return ok(await cloud()); }],
  ["GET", /^\/api\/cloud$/, async () => ok(await cloud())],
  ["GET", /^\/api\/identity$/, async () => ok({ ...await settled("/api/identity"), ...(chosen.identity ? { identity: chosen.identity } : {}) })],
  ["PUT", /^\/api\/identity$/, (_at, { body }) => { chosen.identity = body.identity; return ok({ identity: body.identity }); }],
  ["PUT", /^\/api\/briefing$/, () => ok()],
  ["GET", /^\/api\/presets$/, () => ok({ presets })],
  ["POST", /^\/api\/presets$/, (_at, { body }) => { const preset = { ...body, id: crypto.randomUUID() }; presets.push(preset); return ok({ preset, presets }); }],
  ["PUT", /^\/api\/presets\/([^/]+)$/, ([id], { body }) => { const i = presets.findIndex((p) => p.id === id); if (i >= 0) presets[i] = { ...body, id }; return ok({ preset: presets[i], presets }); }],
  ["DELETE", /^\/api\/presets\/([^/]+)$/, ([id]) => { const i = presets.findIndex((p) => p.id === id); if (i >= 0) presets.splice(i, 1); return ok({ presets }); }],
  ["GET", /^(\/api\/(?:types|policy|fonts|brand|donor|my-themes|access-keys|auto\/usage|oauth\/grants))$/, async ([path]) => ok(await settled(path))],
  ["POST", /^\/api\/my-themes(?:\/.*)?$/, refused("Making your own theme")],
  ["POST", /^\/api\/access-keys$/, refused("Connecting other AI apps")],
  ["POST", /^\/api\/brand\/.*$/, refused("Adding your own logo")],
  ["POST", /^\/api\/donor$/, refused("Using your own report template")],
  ["POST", /^\/api\/briefing\/upload$/, refused("Reading your own files")],
];

async function cloud() {
  const answer = await settled("/api/cloud");
  answer.cloud.models = first(answer.cloud.models);
  if (chosen.limit) answer.budget.limit = answer.budget.remaining = chosen.limit;
  return answer;
}

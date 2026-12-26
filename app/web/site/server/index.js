// Forge's server, inside the page. The app calls /api/… as it always does;
// here those calls never leave the browser. The landing needs a few files;
// the rest (compiler, exporter, recorded run) is loaded when the trial begins.
import { data } from "./data.js";
import { failed, json, ok, refuse } from "./http.js";

const USER = { email: "guest@trial.example", name: "Guest", role: "user", verified: true };
const TRYING = "forge.trying";
const trying = () => sessionStorage.getItem(TRYING) === "1";

const landing = [
  ["GET", /^\/api\/auth\/me$/, () => ok({ user: trying() ? USER : null, verifyRequired: false })],
  ["GET", /^\/api\/auth\/registration$/, async () => ok({ open: true, mail: false, verifyRequired: false, trial: { example: (await data("run")).words } })],
  ["GET", /^\/api\/auth\/google\/config$/, () => ok({ clientId: null })],
  ["POST", /^\/api\/auth\/trial$/, () => { sessionStorage.setItem(TRYING, "1"); return ok({ user: USER, token: "trial" }); }],
  ["POST", /^\/api\/auth\/logout$/, () => { sessionStorage.removeItem(TRYING); return ok(); }],
  ["GET", /^\/api\/themes$/, async () => ok({ themes: (await data("themes")).list })],
  ["GET", /^\/api\/landing\/([\w.-]+)\.json$/, async ([file]) => json(await data(`landing/${file}`))],
  ["GET", /^\/api\/auto\/status$/, () => ok({ auto: { configured: false } })],
];

async function answer(url, init) {
  const method = (init.method ?? "GET").toUpperCase(), { signal } = init;
  const find = (routes) => { for (const [m, pattern, run] of routes) { const at = m === method && pattern.exec(url.pathname); if (at) return () => run(at.slice(1).map(decodeURIComponent), request); } return null; };
  const request = {
    signal, query: url.searchParams, headers: new Headers(init.headers),
    get body() { try { return JSON.parse(init.body ?? "{}") ?? {}; } catch { return {}; } },
    bytes: async () => new Uint8Array(await new Response(init.body).arrayBuffer()),
  };
  const run = find(landing) ?? find((await import("./app.js")).routes);
  if (!run) throw refuse("not-found", "This trial has no such page.");
  return run();
}

export function answerInPage() {
  const beyond = window.fetch.bind(window);
  window.fetch = async (input, init = {}) => {
    const url = new URL(typeof input === "string" ? input : input.url ?? input, location.href);
    if (url.origin !== location.origin || !url.pathname.startsWith("/api/")) return beyond(input, init);
    if (init.signal?.aborted) throw new DOMException("Stopped", "AbortError");
    try { return await answer(url, init); }
    catch (err) { if (!err.code) console.error(err); return failed(err); }
  };
}

// How fast the app is to a person: every page opened cold in a real browser
// slowed to a weak laptop and to a phone, against a database with many
// projects and one long deck.
//   npm run speed                 build, measure, print
//   npm run speed -- --check      fail when a page is over tools/speed.budget.json
//   npm run speed -- --only editor --machine phone --files   what it fetched
//   npm run speed -- --use        how it feels in use: drag, type, scroll
//   npm run speed -- --server     what each request costs, alone and eight at once
//   npm run speed -- --no-build --json out/speed.json
// Bytes and milliseconds come from Chrome itself (what crossed the network,
// long tasks, first paint); "ready" is when the part people came for is there.
import { execFileSync, spawn } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";

const args = process.argv.slice(2), flag = (name) => args.includes(`--${name}`), value = (name) => (args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : null);
const root = process.cwd(), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const { importApiFixture } = await import(pathToFileURL(path.join(root, "test/v2-import-fixture.js")));

const MACHINES = {
  laptop: { cpu: 4, down: 10e6, up: 5e6, latency: 40, width: 1366, height: 768, mobile: false },
  phone: { cpu: 6, down: 1.6e6, up: 750e3, latency: 150, width: 390, height: 844, mobile: true },
};
const PAGES = {
  landing: { route: "#/home", ready: "document.querySelector('h1')", guest: true },
  start: { route: "#/chat", ready: "document.querySelector('textarea')" },
  projects: { route: "#/projects", ready: "document.querySelector('main [data-cover-state=ready] svg, [data-project-list] [data-cover-state=ready] svg, [data-cover-state=ready] svg')" },
  themes: { route: "#/themes", ready: "document.querySelector('main button, main a')" },
  editor: { route: "#/project/:long", ready: "document.querySelector('[data-fonts-ready=true]') && document.querySelector('[data-save-state], [data-topbar]') && document.querySelectorAll('svg text').length > 20" },
};

function client(ws) {
  let seq = 0; const waiting = new Map(), listeners = new Set();
  ws.addEventListener("message", (event) => {
    const message = JSON.parse(String(event.data));
    if (message.id) { const w = waiting.get(message.id); waiting.delete(message.id); if (message.error) w?.reject(new Error(message.error.message)); else w?.resolve(message.result); } else for (const l of listeners) l(message);
  });
  const send = (method, params = {}) => new Promise((resolve, reject) => { const id = ++seq; waiting.set(id, { resolve, reject }); ws.send(JSON.stringify({ id, method, params })); });
  return { send, on: (l) => { listeners.add(l); return () => listeners.delete(l); },
    evaluate: async (expression) => { const r = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text); return r.result.value; } };
}

async function browser() {
  const profile = await mkdtemp(path.join(tmpdir(), "forge-speed-")), port = 28000 + Math.floor(Math.random() * 4000);
  const chrome = spawn(process.env.FORGE_CHROME || "google-chrome-stable", ["--headless=new", "--disable-gpu", "--no-sandbox", "--disable-dev-shm-usage", "--no-first-run", "--disable-extensions", "--disable-background-networking", "--disable-component-update", `--user-data-dir=${profile}`, `--remote-debugging-port=${port}`, "about:blank"], { stdio: "ignore" });
  const stop = async () => { chrome.kill(); await new Promise((r) => { chrome.once("exit", r); setTimeout(r, 4000); }); await rm(profile, { recursive: true, force: true }).catch(() => {}); };
  try {
    for (let i = 0; i < 100; i++) {
      const tab = await fetch(`http://127.0.0.1:${port}/json/list`).then((r) => r.json()).then((all) => all.find((t) => t.type === "page")).catch(() => null);
      if (tab) { const ws = new WebSocket(tab.webSocketDebuggerUrl); await new Promise((resolve, reject) => { ws.addEventListener("open", resolve, { once: true }); ws.addEventListener("error", reject, { once: true }); }); return { ...client(ws), stop }; }
      await sleep(100);
    }
    throw new Error("the browser never answered");
  } catch (error) { await stop(); throw error; }
}

const WATCH = `window.__speed={blocked:0,longest:0,lcp:0,cls:0,moved:[]};
new PerformanceObserver(l=>{for(const e of l.getEntries()){__speed.blocked+=Math.max(0,e.duration-50);__speed.longest=Math.max(__speed.longest,e.duration)}}).observe({type:'longtask',buffered:true});
new PerformanceObserver(l=>{for(const e of l.getEntries())__speed.lcp=e.startTime}).observe({type:'largest-contentful-paint',buffered:true});
new PerformanceObserver(l=>{for(const e of l.getEntries())if(!e.hadRecentInput){__speed.cls+=e.value;__speed.moved.push([Math.round(e.startTime),+e.value.toFixed(3),...(e.sources||[]).slice(0,4).map(s=>(s.node?.className?.baseVal??s.node?.className??s.node?.nodeName)+' '+[s.previousRect.x,s.previousRect.y,s.previousRect.width,s.previousRect.height].map(Math.round)+' > '+[s.currentRect.x,s.currentRect.y,s.currentRect.width,s.currentRect.height].map(Math.round))])}}).observe({type:'layout-shift',buffered:true});`;

async function visit(page, machine, base, { route, ready, guest }, token, warm) {
  const m = MACHINES[machine];
  const session = guest ? "localStorage.removeItem('forge.token')" : `localStorage.setItem('forge.token',${JSON.stringify(token)})`;
  await page.send("Page.navigate", { url: "about:blank" });
  if (!warm) await page.send("Network.clearBrowserCache");
  await page.send("Emulation.setDeviceMetricsOverride", { width: m.width, height: m.height, deviceScaleFactor: 1, mobile: m.mobile });
  await page.send("Emulation.setCPUThrottlingRate", { rate: m.cpu });
  await page.send("Network.emulateNetworkConditions", { offline: false, latency: m.latency, downloadThroughput: m.down / 8, uploadThroughput: m.up / 8 });
  const { identifier } = await page.send("Page.addScriptToEvaluateOnNewDocument", { source: `if(location.protocol==='http:'){${session}};${WATCH}` });
  const seen = new Map(), files = []; let bytes = 0, script = 0, api = 0, requests = 0, ended = Infinity;
  const off = page.on(({ method, params }) => {
    if (method === "Network.responseReceived") seen.set(params.requestId, params);
    if (method === "Network.loadingFinished" && performance.now() < ended) {
      const r = seen.get(params.requestId); if (!r) return;
      files.push([Math.round(performance.now() - from), Math.round(params.encodedDataLength / 100) / 10, r.response.headers["Content-Encoding"] ?? r.response.headers["content-encoding"] ?? "-", r.response.url.replace(base, "")]);
      requests++; bytes += params.encodedDataLength;
      if (r.type === "Script") script += params.encodedDataLength;
      if (r.response.url.includes("/api/")) api += params.encodedDataLength;
    }
  });
  const from = performance.now();
  try {
    await page.send("Page.navigate", { url: `${base}/${route}` });
    let at = null;
    while (performance.now() - from < 30000) {
      at = await page.evaluate(`(${ready})?performance.now():null`).catch(() => null);
      if (at) break;
      await sleep(25);
    }
    if (!at) throw new Error(`${route} was never ready on the ${machine}: ${await page.evaluate("document.body?.innerText.slice(0,300)").catch(() => "")}`);
    ended = performance.now();
    if (flag("files") && !warm) console.log(`${route} on the ${machine}: when (ms), kB, encoding\n${files.sort((a, b) => b[1] - a[1]).slice(0, 25).map((f) => `  ${f.join("  ")}`).join("\n")}`);
    const paint = await page.evaluate("performance.getEntriesByName('first-contentful-paint')[0]?.startTime??null");
    await sleep(600);
    const watched = await page.evaluate("window.__speed");
    if (flag("files") && !warm) console.log(`what moved: when, how much, what\n${watched.moved.map((m) => `  ${m.join("  |  ")}`).join("\n")}`);
    return { ready: Math.round(at), paint: Math.round(paint ?? 0), blocked: Math.round(watched.blocked), longest: Math.round(watched.longest), shift: +watched.cls.toFixed(3), kB: Math.round(bytes / 1000), scriptkB: Math.round(script / 1000), apikB: Math.round(api / 1000), requests };
  } finally { off(); await page.send("Page.removeScriptToEvaluateOnNewDocument", { identifier }); }
}

// What a hand does, and how long each touch took to show (Event Timing, which
// counts from the press to the next painted frame) and how even the frames were.
const FEEL = `window.__feel={slow:[],frames:[],on:true};
new PerformanceObserver(l=>{for(const e of l.getEntries())if(e.interactionId||e.name.startsWith('pointer'))__feel.slow.push([e.name,Math.round(e.duration)])}).observe({type:'event',durationThreshold:16,buffered:false});
(()=>{let last=performance.now();requestAnimationFrame(function f(t){__feel.frames.push(t-last);last=t;if(__feel.on)requestAnimationFrame(f)})})();void 0`;
async function use(page, base, long, token) {
  const mouse = (type, x, y, buttons = 0) => page.send("Input.dispatchMouseEvent", { type, x, y, button: type === "mouseMoved" && !buttons ? "none" : "left", buttons, clickCount: 1 });
  const key = async (text) => { await page.send("Input.dispatchKeyEvent", { type: "keyDown", text, key: text }); await page.send("Input.dispatchKeyEvent", { type: "keyUp", key: text }); };
  const until = async (test) => { for (let i = 0; i < 200; i++) { if (await page.evaluate(`Boolean(${test})`).catch(() => false)) return; await sleep(50); } throw new Error(`never: ${test}`); };
  const at = (selector, n = 0) => page.evaluate(`(()=>{const r=[...document.querySelectorAll(${JSON.stringify(selector)})][${n}].getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})()`);
  const feel = async (name, work) => {
    await page.evaluate(FEEL); await sleep(200); await page.evaluate("__feel.frames.length=0;__feel.slow.length=0");
    await work(); await sleep(400);
    const { slow, frames } = await page.evaluate("(__feel.on=false,__feel)"); frames.sort((a, b) => a - b); slow.sort((a, b) => b[1] - a[1]);
    out[name] = { worst: slow[0]?.[1] ?? 0, by: slow[0]?.[0] ?? "", frame95: Math.round(frames[Math.floor(frames.length * 0.95)] ?? 0), "longest frame": Math.round(frames.at(-1) ?? 0), "late frames": `${frames.filter((f) => f > 34).length}/${frames.length}` };
  };
  const out = {};
  await visit(page, "laptop", base, { ...PAGES.editor, route: `#/project/${long}` }, token, true);
  await until("document.querySelector('[data-edit-state]')"); await sleep(1500);
  await feel("next slide, ten times", async () => { for (let i = 0; i < 10; i++) { await page.send("Input.dispatchKeyEvent", { type: "keyDown", key: "PageDown", code: "PageDown", windowsVirtualKeyCode: 34 }); await page.send("Input.dispatchKeyEvent", { type: "keyUp", key: "PageDown", code: "PageDown", windowsVirtualKeyCode: 34 }); await sleep(550); } });
  const unit = "[data-stage-live] [data-el]:not([data-locked])";
  await until(`document.querySelector(${JSON.stringify(unit)})`);
  const [x, y] = await at(unit);
  await feel("drag an object", async () => { await mouse("mousePressed", x, y, 1); for (let i = 1; i <= 60; i++) { await mouse("mouseMoved", x + i * 3, y + i * 2, 1); await sleep(12); } await mouse("mouseReleased", x + 180, y + 120); });
  await feel("undo", async () => { for (const type of ["keyDown", "keyUp"]) await page.send("Input.dispatchKeyEvent", { type, key: "z", code: "KeyZ", windowsVirtualKeyCode: 90, modifiers: 2 }); });
  await visit(page, "laptop", base, PAGES.start, token, true); await sleep(1000);
  await page.evaluate("document.querySelector('textarea').focus()");
  await feel("type in the chat", async () => { for (const c of "How solar panels turn light into power") { await key(c); await sleep(25); } });
  for (const [name, where] of [["scroll the landing page", { ...PAGES.landing }], ["scroll the projects", PAGES.projects], ["scroll the themes", PAGES.themes]]) {
    await visit(page, "laptop", base, where, token, true); await sleep(1200);
    await feel(name, async () => { for (let i = 0; i < 60; i++) { await page.send("Input.dispatchMouseEvent", { type: "mouseWheel", x: 680, y: 400, deltaX: 0, deltaY: 240 }); await sleep(30); } });
  }
  return out;
}

/** What the server takes for the things the pages ask of it. */
async function serve(app, long) {
  const out = {}, ask = async (route, options = {}) => { const r = await app.request(route, { token: app.token, ...options }); const body = await r.arrayBuffer(); if (!r.ok) throw new Error(`${route}: ${r.status} ${Buffer.from(body).toString().slice(0, 200)}`); return body; };
  const time = async (name, work, times = 12) => {
    const each = [], lap = async (list) => { const from = performance.now(); await work(); list.push(performance.now() - from); };
    let kB = 0; for (let i = 0; i < times; i++) await lap(each);
    kB = Math.round(((await work())?.byteLength ?? 0) / 1000);
    const together = []; await Promise.all(Array.from({ length: Math.min(8, times) }, () => lap(together)));
    const ms = (list, at) => Math.round([...list].sort((a, b) => a - b)[Math.min(list.length - 1, Math.floor(list.length * at))]);
    out[name] = { first: Math.round(each[0]), usual: ms(each, 0.5), "eight at once, slowest": ms(together, 1), kB };
  };
  await time("who is signed in", () => ask("/api/auth/me"));
  await time("list of projects", () => ask("/api/v2/projects"));
  const { project } = JSON.parse(Buffer.from(await ask(`/api/v2/projects/${long}`)).toString());
  await time("one cover", () => ask(`/api/v2/projects/${long}/cover?revision=${project.revision}`));
  await time("open fifty slides", () => ask(`/api/v2/projects/${long}`));
  await time("its history", () => ask(`/api/v2/projects/${long}/revisions`));
  await time("types of slide", () => ask("/api/v2/slide-types"));
  await time("themes", () => ask("/api/themes"));
  await time("old decks", () => ask("/api/decks"));
  let revision = project.revision;
  const save = async () => { const r = JSON.parse(Buffer.from(await ask(`/api/v2/projects/${long}`, { method: "PUT", body: JSON.stringify({ scenes: project.scenes, title: project.title, baseRevision: revision }) })).toString()); revision = r.project?.revision ?? r.revision; };
  const laps = []; for (let i = 0; i < 6; i++) { const from = performance.now(); await save(); laps.push(performance.now() - from); }
  out["save fifty slides"] = { first: Math.round(laps[0]), usual: Math.round(laps.sort((a, b) => a - b)[3]) };
  await time("PowerPoint of fifty slides", () => ask(`/api/v2/projects/${long}/export.pptx`), 2);
  return out;
}

/** Many projects, one of them with fifty slides. */
async function seed(app) {
  const deck = JSON.parse(await readFile(path.join(root, "app/web/src/scenes/mech-warm-humanist-chromed.json"), "utf8"));
  const scenes = Array.from({ length: 50 }, (_, i) => {
    const from = deck.scenes[i % deck.scenes.length], to = `slide-${i + 1}`;
    return JSON.parse(JSON.stringify(from).replaceAll(`"${from.id}:`, `"${to}:`).replaceAll(`"id":"${from.id}"`, `"id":"${to}"`));
  });
  const make = async (title, slides) => {
    const response = await app.request("/api/v2/projects", { token: app.token, method: "POST", body: JSON.stringify({ title, theme: { name: deck.theme }, scenes: slides }) }), body = await response.json();
    if (!response.ok) throw new Error(`seeding failed: ${JSON.stringify(body).slice(0, 400)}`);
    return body.project.id;
  };
  for (let i = 0; i < 49; i++) await make(`Project ${i + 1}`, scenes.slice(i % 5, (i % 5) + 5));
  return make("The long one", scenes);
}

if (!flag("no-build")) execFileSync(path.join(root, "node_modules/.bin/vite"), ["build", "--config", "app/web/vite.config.js", "--logLevel", "error"], { cwd: root, stdio: ["ignore", "ignore", "inherit"] });
const app = await importApiFixture(), page = await browser(), results = {};
try {
  const long = await seed(app);
  for (const domain of ["Page", "Network", "Runtime"]) await page.send(`${domain}.enable`);
  if (flag("server")) console.table(await serve(app, long));
  else if (flag("use")) console.table(await use(page, app.base, long, app.token));
  else for (const [name, what] of Object.entries(PAGES)) {
    if (value("only") && !value("only").split(",").includes(name)) continue;
    for (const machine of Object.keys(MACHINES)) {
      if (value("machine") && value("machine") !== machine) continue;
      const at = { ...what, route: what.route.replace(":long", long) };
      results[`${name} ${machine}`] = { ...(await visit(page, machine, app.base, at, app.token, false)), again: (await visit(page, machine, app.base, at, app.token, true)).ready };
    }
  }
} finally { await page.stop(); await app.stop(); }
if (Object.keys(results).length) console.table(results);
if (value("json")) await writeFile(value("json"), `${JSON.stringify(results, null, 2)}\n`);
if (flag("check")) {
  const budget = JSON.parse(await readFile(path.join(root, "tools/speed.budget.json"), "utf8")), over = [];
  for (const [name, most] of Object.entries(budget)) for (const [what, limit] of Object.entries(most)) if (results[name] && results[name][what] > limit) over.push(`${name}: ${what} ${results[name][what]}, budget ${limit}`);
  if (over.length) { console.error(`Over budget:\n  ${over.join("\n  ")}`); process.exitCode = 1; } else console.log("Within budget.");
}

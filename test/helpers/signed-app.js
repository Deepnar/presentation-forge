// The built app with its own API and one signed-in account, for tests that
// drive it in real Chrome.
import assert from "node:assert/strict";
import { createServer, request } from "node:http";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { spawn, execSync } from "node:child_process";
import { tmpdir } from "node:os";
import path from "node:path";

const ROOT = new URL("../..", import.meta.url).pathname, DIST = path.join(ROOT, "app", "web", "dist");
const MIME = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".woff2": "font/woff2", ".svg": "image/svg+xml" };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

export async function waitFor(page, expr, ms = 30000) {
  const end = Date.now() + ms;
  for (;;) {
    // A page element cannot be handed over; that it is there can.
    const v = await page.evaluate(`(() => { const v = (${expr}); return v instanceof Element || v?.nodeType ? true : v; })()`).catch(() => null);
    if (v) return v;
    if (Date.now() > end) throw new Error(`never came true: ${expr.slice(0, 160)}`);
    await wait(120);
  }
}

export async function click(page, selector) {
  const at = await waitFor(page, `(() => { const n = document.querySelector(${JSON.stringify(selector)}); if (!n) return null; n.scrollIntoView({ block: 'nearest', inline: 'nearest' }); const r = n.getBoundingClientRect(); return r.width ? [r.left + r.width / 2, r.top + r.height / 2] : null; })()`);
  await page.click(at[0], at[1]);
}

/** `{ skipped }` where there is no Chrome; otherwise the running app. */
export async function startApp({ web, api }) {
  try { execSync("command -v google-chrome-stable", { stdio: "pipe" }); } catch { return { skipped: "no chrome binary on PATH", stop: async () => {} }; }
  execSync("node_modules/.bin/vite build --config app/web/vite.config.js", { cwd: ROOT, stdio: "pipe", timeout: 300000 });
  const scratch = await mkdtemp(path.join(tmpdir(), "forge-app-"));
  const proc = spawn("node", ["app/server/index.js"], { cwd: ROOT, stdio: ["ignore", "pipe", "pipe"],
    env: { ...process.env, FORGE_API_PORT: String(api), FORGE_CONFIG_DIR: path.join(scratch, "config"), FORGE_DB_PATH: path.join(scratch, "forge.db"), FORGE_DECKS_DIR: path.join(scratch, "decks"), FORGE_HOSTED: "0" } });
  await new Promise((resolve, reject) => {
    const late = setTimeout(() => reject(new Error("the api never came up")), 25000);
    for (const out of [proc.stdout, proc.stderr]) out.on("data", (d) => { if (String(d).includes(`localhost:${api}`)) { clearTimeout(late); resolve(); } });
  });
  const server = createServer(async (req, res) => {
    if (req.url.startsWith("/api/")) {
      const onward = request({ port: api, host: "127.0.0.1", path: req.url, method: req.method, headers: req.headers }, (r) => { res.writeHead(r.statusCode, r.headers); r.pipe(res); });
      onward.on("error", () => { res.writeHead(502); res.end(); });
      return req.pipe(onward);
    }
    const file = path.join(DIST, decodeURIComponent(new URL(req.url, "http://x").pathname).replace(/\/$/, "/index.html"));
    try { const body = await readFile(file); res.writeHead(200, { "Content-Type": MIME[path.extname(file)] ?? "application/octet-stream" }); res.end(body); }
    catch { res.writeHead(404); res.end(); }
  });
  await new Promise((r) => server.listen(web, "127.0.0.1", r));
  const base = `http://127.0.0.1:${web}/`;
  const call = async (method, p, body, token) => {
    const r = await fetch(`http://127.0.0.1:${api}${p}`, { method, headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body ? { "Content-Type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined });
    return { status: r.status, body: await r.json().catch(() => null) };
  };
  const { body: { token } } = await call("POST", "/api/auth/register", { name: "Tester", email: "tester@example.test", password: "password-123" });
  assert.ok(token, "the test account is registered");
  return {
    base,
    api: (method, p, body) => call(method, p, body, token),
    async open(hash, size) {
      const { openViewer } = await import("../../tools/chrome-shot.mjs");
      const page = await openViewer(`${base}scenes.html?deck=mech-warm-humanist-plain`, size);
      await page.evaluate(`localStorage.setItem('forge.token', ${JSON.stringify(token)}); location.href = ${JSON.stringify(base + hash)}; 1`);
      await waitFor(page, `!location.pathname.endsWith('scenes.html') && location.hash === ${JSON.stringify(hash)} && document.getElementById('root')?.childElementCount > 0`, 60000);
      return page;
    },
    async stop() { server.closeAllConnections?.(); await new Promise((r) => server.close(r)); proc.kill(); await wait(500); await rm(scratch, { recursive: true, force: true }); },
  };
}

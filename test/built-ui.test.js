import test from "node:test";
import assert from "node:assert/strict";
import { get } from "node:http";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { brotliDecompressSync, gunzipSync } from "node:zlib";
import express from "express";
import { builtUi, smallerJson } from "../app/server/assets.js";
import { precompressPlugin } from "../app/web/precompress-plugin.js";

const served = async (t, app) => {
  const server = app.listen(0, "127.0.0.1"); await new Promise((r) => server.once("listening", r)); t.after(() => server.close());
  return (route, headers = {}) => new Promise((resolve, reject) => get({ port: server.address().port, host: "127.0.0.1", path: route, headers }, (res) => {
    const parts = []; res.on("data", (d) => parts.push(d)); res.on("end", () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(parts) }));
  }).on("error", reject));
};

test("the built interface goes out small, is kept by the browser, and is whole for one that cannot unpack it", async (t) => {
  const dir = await mkdtemp(path.join(tmpdir(), "forge-ui-")); t.after(() => rm(dir, { recursive: true, force: true }));
  await mkdir(path.join(dir, "assets"));
  const code = "export const word = 'slide';\n".repeat(200), page = `<!doctype html>${"<p>hello</p>".repeat(200)}`;
  await writeFile(path.join(dir, "assets", "app-1a2b.js"), code); await writeFile(path.join(dir, "assets", "tiny.js"), "1"); await writeFile(path.join(dir, "index.html"), page);
  const plugin = precompressPlugin(); plugin.configResolved({ root: dir, build: { outDir: "." } }); await plugin.writeBundle();
  const app = express(); app.use(await builtUi(dir)); app.use((_req, res) => res.status(404).end("none"));
  const ask = await served(t, app);
  const br = await ask("/assets/app-1a2b.js", { "accept-encoding": "gzip, deflate, br, zstd" });
  assert.equal(br.headers["content-encoding"], "br"); assert.match(br.headers["content-type"], /javascript/);
  assert.match(br.headers["cache-control"], /immutable/); assert.match(br.headers.vary, /Accept-Encoding/i);
  assert.equal(brotliDecompressSync(br.body).toString(), code); assert.ok(br.body.length < code.length / 10);
  const gz = await ask("/assets/app-1a2b.js", { "accept-encoding": "gzip" });
  assert.equal(gz.headers["content-encoding"], "gzip"); assert.equal(gunzipSync(gz.body).toString(), code);
  const raw = await ask("/assets/app-1a2b.js");
  assert.equal(raw.headers["content-encoding"], undefined); assert.equal(raw.body.toString(), code);
  assert.equal((await ask("/assets/tiny.js", { "accept-encoding": "br" })).body.toString(), "1");
  const home = await ask("/", { "accept-encoding": "br" });
  assert.equal(home.headers["cache-control"], "no-cache"); assert.match(home.headers["content-type"], /html/); assert.equal(brotliDecompressSync(home.body).toString(), page);
  assert.equal((await ask("/assets/gone.js", { "accept-encoding": "br" })).status, 404);
  await rm(path.join(dir, "assets", "app-1a2b.js.br"));
  const again = await ask("/assets/app-1a2b.js", { "accept-encoding": "br" });
  assert.equal(again.headers["content-encoding"], undefined); assert.equal(again.body.toString(), code, "a build under a running server");
  assert.equal((await ask("/../package.json", { "accept-encoding": "br" })).status, 404);
});

test("answers in JSON are squeezed for another machine only, and small ones left alone", async (t) => {
  let from = "10.0.0.7";
  const app = express();
  app.use((req, _res, next) => { Object.defineProperty(req.socket, "remoteAddress", { value: from, configurable: true }); next(); }, smallerJson);
  const long = { words: "a slide and its words ".repeat(500) };
  app.get("/long", (_req, res) => res.json(long)); app.get("/short", (_req, res) => res.json({ ok: true })); app.get("/picture", (_req, res) => res.type("png").send(Buffer.alloc(5000)));
  const ask = await served(t, app), all = { "accept-encoding": "gzip, br" };
  const small = await ask("/long", all);
  assert.equal(small.headers["content-encoding"], "br"); assert.deepEqual(JSON.parse(brotliDecompressSync(small.body)), long);
  assert.equal(Number(small.headers["content-length"]), small.body.length);
  assert.equal((await ask("/short", all)).headers["content-encoding"], undefined);
  assert.equal((await ask("/picture", all)).headers["content-encoding"], undefined);
  assert.equal((await ask("/long", { ...all, "x-forwarded-for": "10.0.0.9" })).headers["content-encoding"], undefined, "a proxy does it itself");
  from = "127.0.0.1";
  assert.equal((await ask("/long", all)).headers["content-encoding"], undefined);
});

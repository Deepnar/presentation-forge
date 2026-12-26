// The public trial answers the app's requests in the page. This keeps the two
// in step: a request the app gains has to be answered there, or listed here.
import test from "node:test";
import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";

const root = path.join(import.meta.dirname, ".."), web = path.join(root, "app/web/src");
const read = async (dir, kind) => Promise.all((await readdir(dir, { recursive: true })).filter((f) => kind.test(f)).map((f) => readFile(path.join(dir, f), "utf8")));

/** Answered before the trial begins (site/server/index.js). */
const LANDING = [/^\/api\/themes$/, /^\/api\/landing\//, /^\/api\/auto\/status$/];
/** Pages the trial never opens. */
const ELSEWHERE = [/^\/api\/admin\//, /^\/api\/auth\//, /^\/api\/oauth\//, /^\/api\/v2\/(examples|snapshot|scenes|themes)/,
  // Asked only about a file, a key or a saved export, and the trial has none.
  /^\/api\/v2\/projects\/x\/(files\/x|native-export)$/, /^\/api\/access-keys\/x$/, /^\/api\/auto\/test$/];

test("the trial answers what the app asks for", async () => {
  const { routes } = await import("../app/web/site/server/app.js"), patterns = [...LANDING, ...routes.map(([, pattern]) => pattern)];
  const asked = new Set((await read(web, /\.jsx?$/)).flatMap((text) => [...text.matchAll(/["'`](\/api\/(?:\$\{(?:[^{}]|\{[^{}]*\})*\}|[^"'`?\s$])*)/g)].map((m) => m[1].replace(/(?<=\/)\$\{(?:[^{}]|\{[^{}]*\})*\}/g, "x").replace(/revisions\/x$/, "revisions/0").replace(/\$\{.*$/, ""))));
  assert.ok(asked.size > 60, `${asked.size} requests read`);
  const missing = [...asked].filter((url) => !ELSEWHERE.some((p) => p.test(url)) && !patterns.some((p) => p.test(url)));
  assert.deepEqual(missing.sort(), []);
});

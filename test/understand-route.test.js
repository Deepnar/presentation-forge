import { test, after } from "node:test";
import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import path from "node:path";

/**
 * From a message and two attached files to a deck started from them, over
 * HTTP, with a stand-in for the model.
 */
const scratch = await mkdtemp(path.join(tmpdir(), "forge-understand-route-"));
process.env.FORGE_DB_PATH = path.join(scratch, "forge.db");
process.env.FORGE_CONFIG_DIR = path.join(scratch, "config");
process.env.FORGE_DECKS_DIR = path.join(scratch, "decks");
process.env.FORGE_TCET_API_KEY = "a-key";
await mkdir(process.env.FORGE_CONFIG_DIR, { recursive: true });
await mkdir(process.env.FORGE_DECKS_DIR, { recursive: true });

const READ = {
  topic: "how the harbour tide gauge works", makes: ["deck"], cover: ["the gauge", "the flood"],
  people: [{ name: "Asha", covers: "the gauge" }, { name: "Ravi", covers: "the flood" }],
  documents: [{ document: "D1", is: "material" }, { document: "D2", is: "material" }],
  settings: [], questions: [{ ask: "Who should it persuade?", choices: [{ label: "The harbour board" }, { label: "Engineers" }] }],
};
const asked = [];
const provider = createServer((req, res) => {
  let raw = "";
  req.on("data", (c) => { raw += c; });
  req.on("end", () => {
    const json = (body) => { res.writeHead(200, { "Content-Type": "application/json" }); res.end(JSON.stringify(body)); };
    if (req.url.endsWith("/models")) return json({ data: [{ id: "stand-in" }] });
    const system = JSON.parse(raw).messages[0].content;
    asked.push(JSON.parse(raw).messages);
    json({ choices: [{ message: { content: JSON.stringify(system.includes("only find out what is wanted") ? READ : {}) }, finish_reason: "stop" }], usage: { completion_tokens: 1, prompt_tokens: 1 } });
  });
});
const port = await new Promise((r) => provider.listen(0, "127.0.0.1", () => r(provider.address().port)));
await writeFile(path.join(process.env.FORGE_CONFIG_DIR, "models.yaml"), `host: http://127.0.0.1:1
roles:
  author:
    model: stand-in
  utility:
    model: stand-in
providers:
  tcet-auto:
    type: openai-compatible
    baseURL: http://127.0.0.1:${port}/v1
    apiKey: env:FORGE_TCET_API_KEY
    models:
      - stand-in
`);

const express = (await import("express")).default;
const YAML = (await import("yaml")).default;
const auth = await import("../src/auth.js");
const { stageUpload, uploadStageDir } = await import("../src/ai/upload.js");
const { listPictures, writePictures } = await import("../src/ai/document-pictures.js");
const { pipelineArgs, withAnswers } = await import("../packages/brief/brief.js");
const { registerGenerationRoutes } = await import("../app/server/generation-routes.js");

await auth.register({ name: "A", email: "a@example.test", password: "test-password-123" });
const app = express();
app.use(express.json());
app.use((req, _res, next) => { req.user = { email: "a@example.test" }; next(); });
registerGenerationRoutes(app, {
  withRenderSlot: (fn) => fn,
  startSSE: (res) => {
    res.writeHead(200, { "Content-Type": "text/event-stream" });
    return { send: (event, data) => res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`), close: () => res.end(), done: new Promise(() => {}) };
  },
  isAutoRoute: async () => false, reserveAutoOrThrow: () => null, settleRequest: () => {},
});
const server = await new Promise((resolve) => { const s = app.listen(0, "127.0.0.1", () => resolve(s)); });
after(async () => { server.close(); provider.close(); await rm(scratch, { recursive: true, force: true }); });

const post = async (url, body) => {
  const res = await fetch(`http://127.0.0.1:${server.address().port}${url}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(60_000) });
  return Object.fromEntries((await res.text()).split("\n\n").filter(Boolean).map((f) => { const [, event, data] = /^event: (\w+)\ndata: (.*)$/s.exec(f); return [event, JSON.parse(data)]; }));
};

test("a message and two files become a brief, and the brief starts a deck", async () => {
  const text = (about) => `${about}. ${`${about} was measured every day at the harbour wall. `.repeat(20)}`;
  const documents = await Promise.all([["gauge.txt", "The gauge"], ["flood.txt", "The flood"]].map(([name, about]) => stageUpload({ name, text: text(about), ext: "txt", words: 200 })));
  const words = "Slides on how the harbour tide gauge works. Asha takes the gauge and Ravi takes the flood.";
  const { status, result } = await post("/api/briefing/understand", { words, documents, model: "stand-in" });
  assert.deepEqual(status, { status: "understanding", documents: 2 });
  assert.equal(asked.length, 1, "one call reads it all");
  assert.deepEqual(result.questions.map((q) => q.id), ["level", "own-1", "maxSlides"]);
  assert.deepEqual(await readdir(process.env.FORGE_DECKS_DIR), [], "nothing is made yet");

  const settled = withAnswers(result.brief, [{ id: "own-1", picked: ["Engineers"] }, { id: "maxSlides", value: 8 }]);
  const { deck } = pipelineArgs(settled, { model: "stand-in" });
  // The stand-in has no outline to give: what the run was handed is what is looked at.
  await post("/api/decks", deck);
  const [slug] = await readdir(process.env.FORGE_DECKS_DIR);
  const dir = path.join(process.env.FORGE_DECKS_DIR, slug);
  const meta = YAML.parse(await readFile(path.join(dir, "meta.yaml"), "utf8"));
  assert.deepEqual([meta.maxSlides, meta.researchSource, meta.owners], [8, "upload", ["Asha", "Ravi"]]);
  assert.deepEqual(meta.subtopics.map((s) => s.title), ["the gauge", "the flood"]);
  assert.match(meta.briefing, /"Who should it persuade\?" and chose: Engineers/);
  const pages = JSON.parse(await readFile(path.join(dir, "research", "pages.json"), "utf8"));
  assert.deepEqual(pages.map((p) => [p.title, p.kind]), [["gauge.txt", "user-provided"], ["flood.txt", "user-provided"]]);
  assert.ok(asked.slice(1).some((m) => /\[S1\] gauge\.txt/.test(m[1].content) && /\[S2\] flood\.txt/.test(m[1].content)), "both files are in front of the model, each under its name");
});

test("a file that is gone is named, and an empty message is refused", async () => {
  const before = asked.length;
  assert.match((await post("/api/briefing/understand", { words: "tides", documents: [{ token: "up-gone-0", name: "notes.pdf" }] })).error.error, /"notes\.pdf" is no longer here/);
  assert.match((await post("/api/briefing/understand", { words: "  " })).error.error, /Say what you need/);
  assert.equal(asked.length, before);
});

test("the web is added to a person's files, and finding nothing there takes nothing away", async (t) => {
  const real = globalThis.fetch, tried = [];
  globalThis.fetch = async (url, ...rest) => {
    if (/^http:\/\/127\.0\.0\.1:\d{4,}/.test(String(url)) && !/:1\//.test(String(url))) return real(url, ...rest);
    tried.push(String(url));
    throw new Error("no network here");
  };
  t.after(() => { globalThis.fetch = real; });
  const upload = await stageUpload({ name: "own.txt", text: "The tide wall holds four metres of water. ".repeat(20), ext: "txt", words: 160 });
  // As finding pictures in the upload leaves them.
  await writePictures(path.join(uploadStageDir(), `${upload.token}.d`), [{ name: "Figure 1", caption: "The wall", ext: "png", bytes: Buffer.from("png"), width: 2, height: 1 }]);
  const { error } = await post("/api/decks", { brief: "The tide wall in our town", researchSource: "both", research: true, upload: [upload], maxSlides: 4, model: "stand-in" });
  assert.match(error.error, /no outline/, "the stand-in writes none; the failed search did not end the run");
  assert.ok(tried.length > 0, "it did look");
  const slug = (await readdir(process.env.FORGE_DECKS_DIR)).find((d) => /wall/.test(d));
  const pages = JSON.parse(await readFile(path.join(process.env.FORGE_DECKS_DIR, slug, "research", "pages.json"), "utf8"));
  assert.deepEqual(pages.map((p) => p.title), ["own.txt"]);
  assert.match(await readFile(path.join(process.env.FORGE_DECKS_DIR, slug, "research", "notes.md"), "utf8"), /holds four metres/);
  const [figure] = await listPictures(path.join(process.env.FORGE_DECKS_DIR, slug, "research"));
  assert.deepEqual([figure.name, figure.from], ["Figure 1", "own.txt"], "the deck keeps its document's pictures");
});

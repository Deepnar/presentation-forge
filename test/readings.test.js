// What a person names to be read: found in their words, opened safely, put
// before anything a search brings, and said when it could not be.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { gzipSync } from "node:zlib";
import { addressOf, readingsIn, readLink, readNamed, titleAndAuthors } from "../src/ai/readings.js";
import { pipelineArgs, setField, withDefaults } from "../packages/brief/brief.js";
import { understand } from "../src/ai/understand.js";
import { thinkTalk } from "../src/ai/talk.js";
import { resolveResearchSource } from "../src/ai/pipeline.js";
import { cardLines, sayField } from "../app/web/src/lib/chatBrief.js";

const page = `<!doctype html><html><head><title>Tidal bores</title></head><body><nav>Menu</nav><article><h1>Tidal bores</h1>${"<p>A tidal bore is a wave that runs up a river as the tide comes in, against the flow of the river itself. It needs a wide, shallow mouth and a large range of tide.</p>".repeat(6)}</article></body></html>`;
let server, base;
before(async () => {
  server = http.createServer((req, res) => {
    if (req.url === "/moved") return res.writeHead(302, { location: "/page" }).end();
    if (req.url === "/round") return res.writeHead(302, { location: "/round" }).end();
    if (req.url === "/named") return /Mozilla/.test(req.headers["user-agent"]) ? res.writeHead(403).end() : res.writeHead(200, { "content-type": "text/html" }).end(page);
    if (req.url === "/closed") return res.writeHead(403).end();
    if (req.url === "/empty") return res.writeHead(200, { "content-type": "text/html" }).end("<!doctype html><p>Hi</p>");
    if (req.url === "/page") return res.writeHead(200, { "content-type": "text/html", "content-encoding": "gzip" }).end(gzipSync(page));
    if (req.url === "/notes") return res.writeHead(200, { "content-type": "text/plain" }).end(`Notes on tidal bores\n${"The bore runs up the river against its flow. ".repeat(20)}`);
    res.writeHead(404).end();
  }).listen(0);
  await new Promise((r) => server.once("listening", r));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => { server.close(); server.closeAllConnections(); });

test("links and paper numbers are found in plain words, whole and once", () => {
  assert.deepEqual(readingsIn("Use https://en.wikipedia.org/wiki/Raft_(algorithm), (see https://a.org/x). And doi:10.1145/3341301.3359630, arXiv:1706.03762v5! Again https://a.org/x"),
    ["https://en.wikipedia.org/wiki/Raft_(algorithm)", "https://a.org/x", "10.1145/3341301.3359630", "arXiv:1706.03762"]);
  assert.deepEqual(readingsIn("a deck on tides, 10.5 million people"), []);
});

test("a number becomes its address, and a title stays a title", () => {
  assert.equal(addressOf("arXiv:1706.03762"), "https://arxiv.org/pdf/1706.03762");
  assert.equal(addressOf("https://arxiv.org/abs/1706.03762v7"), "https://arxiv.org/pdf/1706.03762v7");
  assert.equal(addressOf("10.1145/3341301.3359630"), "https://doi.org/10.1145/3341301.3359630");
  assert.equal(addressOf("doi 10.1145/3341301.3359630"), "https://doi.org/10.1145/3341301.3359630", "one said with doi in front is no title");
  assert.equal(addressOf("www.noaa.gov/tides"), "https://www.noaa.gov/tides");
  assert.equal(addressOf("Attention Is All You Need"), null);
  assert.deepEqual(titleAndAuthors("Deep Learning by LeCun, Bengio and Hinton"), { title: "Deep Learning", authors: ["lecun", "bengio", "hinton"] });
  assert.deepEqual(titleAndAuthors("Stand by me, and other tides").authors, []);
});

test("a link is read, through a redirect too, and what cannot be is said plainly", async () => {
  const got = await readLink(`${base}/moved`, { hosted: false });
  assert.equal(got.title, "Tidal bores");
  assert.match(got.text, /runs up a river/);
  assert.doesNotMatch(got.text, /Menu/);
  assert.equal((await readLink(`${base}/named`, { hosted: false })).title, "Tidal bores", "turned away as a browser, let in by name");
  assert.match((await readLink(`${base}/notes`, { hosted: false })).title, /Notes on tidal bores/);
  const { pages, unread } = await readNamed([`${base}/page`, `${base}/closed`, `${base}/gone`, `${base}/empty`, `${base}/round`], { hosted: false });
  assert.deepEqual(pages.map((p) => [p.title, p.chosen]), [["Tidal bores", true]]);
  assert.deepEqual(unread.map((u) => u.why), ["the site does not let the app read it", "there is no page there", "there is hardly any text on it to read", "it keeps sending readers somewhere else"]);
});

test("a shared server opens nothing that is not on the public web", async () => {
  for (const url of [`${base}/page`, "http://localhost/", "http://169.254.169.254/latest/meta-data/", "http://[::1]/", "http://[::ffff:127.0.0.1]/", "http://10.0.0.1/", "http://2130706433/", "https://example.com:5174/", "file:///etc/passwd"]) {
    await assert.rejects(readLink(url, { hosted: true }), (e) => e.why === "it is not an address on the public web", url);
  }
});

test("naming something to read has it read first, with the web filling in", () => {
  let u = withDefaults({ words: "", fields: { topic: { value: "Tides", from: "said" } }, documents: [] });
  assert.equal(u.fields.researchSource.value, "web");
  assert.equal(pipelineArgs(u).deck.readings, undefined);
  u = setField(u, "readings", ["https://a.org/x", "On the tides"]);
  assert.equal(u.fields.researchSource.value, "both");
  const { deck, report } = pipelineArgs(u);
  assert.deepEqual([deck.readings, report.readings, deck.researchSource, deck.upload], [["https://a.org/x", "On the tides"], ["https://a.org/x", "On the tides"], "both", undefined]);
  assert.equal(pipelineArgs(setField(u, "researchSource", "upload")).deck.research, false, "only theirs, when they say so");
  assert.equal(pipelineArgs(setField(u, "researchSource", "web")).deck.readings, undefined);
  assert.equal(setField(u, "readings", []).fields.researchSource.value, "web");
  assert.ok(cardLines(u).shown.includes("readings"));
  assert.equal(sayField(u, "readings"), "a.org/x · On the tides");
});

test("a paper named in the message is taken when it stands there, and never made up", async () => {
  const words = "Slides on transformers for my class. Base it on the paper Attention Is All You Need and https://jalammar.github.io/illustrated-transformer/.";
  const chat = async () => ({ data: { topic: "transformers", makes: ["deck"], level: "basics", cover: [], people: [], settings: [], questions: [], readings: ["Attention Is All You Need", "Deep Residual Learning"] } });
  const u = await understand({ words, chat });
  assert.deepEqual(u.fields.readings.value, ["https://jalammar.github.io/illustrated-transformer/", "Attention Is All You Need"]);
  assert.equal(u.fields.researchSource.value, "both");
});

test("only links and no file is a source of its own", async () => {
  const src = await resolveResearchSource({ researchSource: "upload", readings: ["https://a.org/x"] });
  assert.deepEqual([src.mode, src.files, src.readings, src.web], ["upload", [], ["https://a.org/x"], undefined]);
  await assert.rejects(resolveResearchSource({ researchSource: "upload" }), /no uploaded file/);
});

test("the plan is told what they asked to have read, and may lean on it", async () => {
  const says = "Welded pyroclasts record fragmentation inside shallow diatremes", pages = [says, "Sulphur flux rises before eruptions", "Tremor tracks bubble bursting", "Domes shed density currents"].map((text, i) => ({ url: `https://x.test/${i}`, title: `Study ${i}`, text: `${text}. `.repeat(3), ...(i ? {} : { chosen: true }) }));
  const asked = [], plan = { title: "Volcanoes", question: "Why do volcanoes erupt?", answer: "Volcanoes", parts: [{ title: "Volcanoes", answers: "x", leads: "", points: [says, says, says, says] }] };
  await thinkTalk({ brief: "Volcanoes", pages, total: 4, chat: async ({ messages }) => { asked.push(messages.at(-1).content); return { data: plan }; } });
  assert.match(asked[0], /THEY ASKED FOR THESE TO BE READ.*S1 \(Study 0\)/);
  assert.doesNotMatch(asked[1], /come out of one source/);
});

test("a paper with a name like the one asked for is not the one asked for", async () => {
  const real = globalThis.fetch, titles = ["Attention is All You Need Until You Need Retention", "Is Attention All You Need?"], text = "We study attention in long sequences and what it needs. ".repeat(12);
  globalThis.fetch = async (url) => {
    if (String(url).includes("arxiv.org/api")) return new Response(`<feed>${titles.map((t, i) => `<entry><id>http://arxiv.org/abs/2501.0000${i}</id><title>${t}</title><summary>${text}</summary><author><name>A Person</name></author></entry>`).join("")}</feed>`);
    if (String(url).includes("crossref")) return Response.json({ message: { items: [{ DOI: "10.1/x", title: ["Attention Is All You Need"], URL: "https://doi.org/10.1/x", abstract: text, author: [{ given: "Ashish", family: "Vaswani" }] }] } });
    if (String(url).includes("openalex")) return Response.json({ results: [{ id: "https://openalex.org/W1", title: "A Closed Paper", doi: null, authorships: [{ author: { display_name: "Lin Wu" } }], locations: [], abstract_inverted_index: Object.fromEntries(text.trim().split(" ").map((w, i) => [`${w}${i}`, [i]])) }] });
    return Response.json({ results: [] });
  };
  try {
    const { pages, unread } = await readNamed(["Attention Is All You Need by Vaswani"], { hosted: true });
    assert.deepEqual(pages.map((p) => [p.title, p.url]), [["Attention Is All You Need", "https://doi.org/10.1/x"]]);
    assert.deepEqual(unread, [{ asked: "Attention Is All You Need by Vaswani", why: "only its summary is open to read", part: true }]);
    const closed = await readNamed(["A Closed Paper by Lin Wu"], { hosted: true });
    assert.deepEqual([closed.pages[0].url, closed.unread[0].part], ["https://openalex.org/W1", true]);
    assert.equal((await readNamed(["Attention Is All You Need by Hinton"], { hosted: true })).unread[0].why, "nothing was found under that name");
  } finally { globalThis.fetch = real; }
});

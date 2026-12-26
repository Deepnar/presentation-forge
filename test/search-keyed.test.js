// A search service with a key is asked first, and the bundled one stands behind it.
import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import { search } from "../src/search.js";
import { keyedServices } from "../src/search-keyed.js";

const real = globalThis.fetch, warn = console.warn;
afterEach(() => { globalThis.fetch = real; console.warn = warn; delete process.env.BRAVE_SEARCH_API_KEY; delete process.env.TAVILY_API_KEY; });
const pages = (n, extra = {}) => Array.from({ length: n }, (_, i) => ({ title: `Tides <strong>and</strong> the Moon&#x27;s pull ${i}`, url: `https://s${i}.org/tides`, description: "How tides rise", content: "How tides rise", ...extra }));
const serve = (answers) => { const asked = []; globalThis.fetch = async (url, options = {}) => { const host = new URL(url).hostname; asked.push({ host, url: String(url), options }); const a = answers[host] ?? { results: [] }; return a instanceof Response ? a : Response.json(a); }; return asked; };

test("with a key the service answers and the bundled search is left alone", async () => {
  process.env.BRAVE_SEARCH_API_KEY = "b-key";
  const asked = serve({ "api.search.brave.com": { web: { results: [...pages(5), { title: "Tides xxx", url: "https://thing.xxx/tides", description: "tides" }] } } });
  const { results } = await search("how tides work");
  assert.deepEqual(asked.map((a) => a.host), ["api.search.brave.com"]);
  assert.equal(asked[0].options.headers["X-Subscription-Token"], "b-key");
  assert.match(asked[0].url, /safesearch=strict/);
  assert.equal(results.length, 5);
  assert.equal(results[0].title, "Tides and the Moon's pull 0");
  assert.deepEqual(keyedServices(), ["Brave Search"]);
});

test("a service that refuses is passed over for the next, then for the bundled search, and its key is never printed", async () => {
  process.env.BRAVE_SEARCH_API_KEY = "b-key"; process.env.TAVILY_API_KEY = "t-key";
  const said = []; console.warn = (...a) => said.push(a.join(" "));
  const refused = () => new Response("b-key t-key", { status: 429 });
  let asked = serve({ "api.search.brave.com": refused(), "api.tavily.com": { results: pages(4) } });
  assert.equal((await search("how tides work")).results.length, 4);
  assert.deepEqual(asked.map((a) => a.host), ["api.search.brave.com", "api.tavily.com"]);
  asked = serve({ "api.search.brave.com": refused(), "api.tavily.com": refused(), localhost: { results: pages(6) } });
  assert.equal((await search("how tides work")).results.length, 6);
  assert.equal(asked.at(-1).host, "localhost");
  assert.ok(said.length && !said.join().includes("-key"));
});

test("a few keyed results are kept when the bundled search is down", async () => {
  process.env.TAVILY_API_KEY = "t-key";
  serve({ "api.tavily.com": { results: pages(2) }, localhost: new Response("", { status: 500 }) });
  assert.equal((await search("how tides work")).results.length, 2);
});

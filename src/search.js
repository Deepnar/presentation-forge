import { Readability } from "@mozilla/readability";
import { parseHTML } from "linkedom";
import TurndownService from "turndown";
import { keyedSearch } from "./search-keyed.js";

const SEARX = process.env.SEARXNG_URL ?? "http://localhost:8888";
const UA = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126 Safari/537.36";

const JINA_ENABLED = process.env.RESEARCH_JINA === "1";

const FETCH_TIMEOUT = 12_000;
const MAX_BYTES = 4 * 1024 * 1024;   // pathological pages exist; cap before parsing
const MAX_CONCURRENT = 4;            // politeness, and SearXNG's upstreams throttle

const BLOCKED_HOSTS = new Set([
  "pinterest.com", "www.pinterest.com",
  "facebook.com", "www.facebook.com",
  "x.com", "twitter.com",
  "instagram.com", "www.instagram.com",
]);

const turndown = new TurndownService({
  headingStyle: "atx",
  codeBlockStyle: "fenced",
  bulletListMarker: "-",
});
turndown.remove(["script", "style", "noscript", "iframe", "form"]);
turndown.addRule("stripImages", { filter: "img", replacement: () => "" });
turndown.addRule("unwrapLinks", { filter: "a", replacement: (content) => content });

class Semaphore {
  #active = 0;
  #queue = [];
  constructor(limit) { this.limit = limit; }
  async run(fn) {
    if (this.#active >= this.limit) await new Promise((r) => this.#queue.push(r));
    this.#active++;
    try { return await fn(); }
    finally {
      this.#active--;
      this.#queue.shift()?.();
    }
  }
}
const gate = new Semaphore(MAX_CONCURRENT);

// Asked when the usual engines answer with little of use. They mind a robot
// less, and one that is missing from an installation is passed over.
const SPARE_ENGINES = "yandex,seznam,mwmbl,wikibooks", ENOUGH_FOUND = 4;

// Safe search is asked for, and not every engine keeps to it.
const ADULT = /porn|\bxxx\b|xvideos|xhamster|xnxx|redtube|youporn|onlyfans|brazzers|chaturbate|hentai|\bnsfw\b|\bsex\s+(?:videos?|tubes?|movies?|cams?|chat)\b|\b(?:nude|naked)\s+(?:girls?|teens?|women|celebs?|pics?|photos?|videos?)\b|\bescorts?\s+(?:service|girls?)\b/i;
export const isAdult = (r) => ADULT.test(`${r.title ?? ""} ${r.url} ${r.content ?? ""}`) || /\.(?:xxx|porn|adult|sex)$/.test(hostOf(r.url) ?? "");

// An engine that takes us for a robot answers with pages about nothing that
// was asked: "Paxos Made Simple" came back as questions on browser caches.
const COMMON = new Set("the and for with from that this what when where which who why how does are was were has have had can could should would into than then their its about between over under more most made make used using use not your you our".split(" "));
const wordsOf = (text) => [...new Set((String(text).toLowerCase().normalize("NFKD").replace(/\p{M}/gu, "").match(/[\p{L}\p{N}]{3,}/gu) ?? []).filter((w) => !COMMON.has(w)))];
export function isDecoy(r, asked) {
  if (!asked.length) return false;
  const text = `${r.title ?? ""} ${r.content ?? ""} ${decodeURIComponentSafe(r.url)}`.toLowerCase().normalize("NFKD").replace(/\p{M}/gu, "");
  // The start of a word is enough: "erupt" for "eruptions".
  const met = asked.filter((w) => text.includes(w.slice(0, Math.max(4, w.length - 3)))).length;
  return met < (asked.length >= 4 ? 2 : 1);
}
function decodeURIComponentSafe(url) { try { return decodeURIComponent(url); } catch { return String(url); } }

function hostOf(url) {
  try { return new URL(url).hostname.replace(/^www\./, ""); }
  catch { return null; }
}

async function withTimeout(url, options = {}, ms = FETCH_TIMEOUT) {
  // Over the body too: a page that starts and never ends holds a run as long.
  const late = AbortSignal.timeout(ms);
  return fetch(url, { ...options, signal: options.signal ? AbortSignal.any([options.signal, late]) : late, redirect: "follow" });
}

export async function search(query, {
  limit = 10,
  perHost = 2,
  categories = "general",
  language = "en",
  timeRange = "",
} = {}) {
  const ask = async (which, late) => {
    const params = new URLSearchParams({ q: query, format: "json", language, safesearch: "2", ...which });
    if (timeRange) params.set("time_range", timeRange);
    let res;
    try {
      res = await withTimeout(`${SEARX}/search?${params}`, { headers: { "User-Agent": UA } }, late);
    } catch (err) {
      throw new Error(
        `SearXNG unreachable at ${SEARX} (${err.message}). ` +
        `Start it with: docker compose -f docker/docker-compose.yml up -d`,
      );
    }
    if (!res.ok) throw new Error(`SearXNG returned ${res.status}`);
    return res.json();
  };

  const general = categories === "general", asked = general ? wordsOf(query) : [];
  const seenUrl = new Set(), hostCount = new Map(), out = [];
  const keep = (results) => {
    for (const r of results ?? []) {
      if (out.length >= limit) return;
      if (!r.url || seenUrl.has(r.url) || isAdult(r) || isDecoy(r, asked)) continue;
      const host = hostOf(r.url);
      if (!host || BLOCKED_HOSTS.has(host)) continue;

      const n = hostCount.get(host) ?? 0;
      if (n >= perHost) continue;

      seenUrl.add(r.url);
      hostCount.set(host, n + 1);
      out.push({
        title: r.title?.trim() ?? "",
        url: r.url,
        host,
        snippet: r.content?.trim() ?? "",
        engine: r.engine ?? "",
        score: r.score ?? 0,
        published: r.publishedDate ?? null,
      });
    }
  };

  if (general) keep(await keyedSearch(query, { limit: limit * 2, language, timeRange }));
  if (out.length >= Math.min(limit, ENOUGH_FOUND)) return { query, results: out, answers: [], suggestions: [] };
  const body = await ask({ categories }, 20_000).catch((err) => { if (out.length) return {}; throw err; });
  keep(body.results);
  if (general && out.length < Math.min(limit, ENOUGH_FOUND)) keep((await ask({ engines: SPARE_ENGINES }, 12_000).catch(() => null))?.results);

  return {
    query,
    results: out,
    answers: body.answers ?? [],
    suggestions: (body.suggestions ?? []).slice(0, 5),
  };
}

/** Pages that show a picture, from whichever image engines the search has. */
export async function imagePages(query, { limit = 20, signal } = {}) {
  const params = new URLSearchParams({ q: query, format: "json", categories: "images", safesearch: "2" });
  const res = await withTimeout(`${SEARX}/search?${params}`, { headers: { "User-Agent": UA }, ...(signal ? { signal } : {}) }, 15_000);
  if (!res.ok) return [];
  return ((await res.json()).results ?? []).filter((r) => r.url && !BLOCKED_HOSTS.has(hostOf(r.url)) && !isAdult(r)).slice(0, limit)
    .map((r) => ({ landing: r.url, title: String(r.title ?? "").replace(/\s*\.\.\.\s*\S*$/, "").trim(), creator: null, licence: null }));
}

const ABSTRACT_WORDS = 60;
const WIKIPEDIA = "https://en.wikipedia.org/w/api.php";

async function wikipedia(query, limit = 3) {
  const params = new URLSearchParams({ action: "query", list: "search", srsearch: query, srlimit: String(limit), format: "json" });
  const res = await withTimeout(`${WIKIPEDIA}?${params}`, { headers: { "User-Agent": "presentation-forge/1.0" } });
  if (!res.ok) return [];
  return ((await res.json()).query?.search ?? []).map((r) => ({
    title: r.title,
    url: `https://en.wikipedia.org/wiki/${encodeURIComponent(r.title.replace(/ /g, "_"))}`,
    host: "en.wikipedia.org",
    snippet: String(r.snippet ?? "").replace(/<[^>]+>/g, ""),
    engine: "wikipedia",
    score: 0,
    published: null,
  }));
}

// The sentences of a page's main part, as they stand.
function plainText(document) {
  const root = document.querySelector("main, [role=main], article") ?? document.body;
  if (!root) return "";
  for (const el of root.querySelectorAll("nav, header, footer, aside, form, script, style, noscript, button, [role=navigation]")) el.remove();
  const lines = [...root.querySelectorAll("h1, h2, h3, p, li, blockquote, td")].map((el) => el.textContent.replace(/\s+/g, " ").trim());
  return [...new Set(lines)].filter((l) => l.split(" ").length >= 8 && /[.!?:;]/.test(l)).join("\n\n");
}

/** What a web page says, without what stands around it, or null when it says nothing. */
export function articleFrom(html, url) {
  const { document } = parseHTML(html);
  const article = new Readability(document, { charThreshold: 250 }).parse();
  let text = article?.content ? turndown.turndown(article.content).replace(/\n{3,}/g, "\n\n").trim() : "";
  // A short answer inside a large frame is taken for part of the frame.
  if (text.length < 200) {
    const plain = plainText(parseHTML(html).document);
    if (plain.length > text.length) text = plain;
  }
  if (!text) return null;
  return {
    url, title: (article?.title || document.title || "").trim(), byline: article?.byline?.trim() ?? null,
    siteName: article?.siteName?.trim() ?? null, excerpt: article?.excerpt?.trim() ?? null, words: text.split(/\s+/).length, text,
  };
}

export async function fetchPage(url) {
  return gate.run(async () => {
    const base = { url, host: hostOf(url), ok: false, title: "", text: "", error: null };
    try {
      const res = await withTimeout(url, {
        headers: { "User-Agent": UA, Accept: "text/html,application/xhtml+xml" },
      });
      if (!res.ok) return { ...base, error: `HTTP ${res.status}` };

      const type = res.headers.get("content-type") ?? "";
      if (!/text\/html|application\/xhtml/i.test(type)) {
        return { ...base, error: `unsupported content-type: ${type.split(";")[0]}` };
      }

      const buf = await res.arrayBuffer();
      if (buf.byteLength > MAX_BYTES) return { ...base, error: "page too large" };
      const html = new TextDecoder("utf-8").decode(buf);

      const article = articleFrom(html, res.url || url);
      if (article?.text.length >= 200) return { ...article, host: hostOf(article.url), ok: true, error: null };

      if (JINA_ENABLED) {
        const jina = await jinaRead(url, res.url || url);
        if (jina?.text) return { ...jina, error: null };
      }

      return { ...base, error: article ? "article body too short to be useful" : "no extractable article body" };
    } catch (err) {
      return { ...base, error: err.name === "AbortError" ? "timed out" : err.message };
    }
  });
}

async function jinaRead(originalUrl, finalUrl) {
  const target = `https://r.jina.ai/${encodeURIComponent(finalUrl || originalUrl)}`;
  let res;
  try {
    res = await withTimeout(target, { headers: { "User-Agent": UA, Accept: "text/plain" } }, 20_000);
  } catch {
    return { ok: false, error: "jina timeout" };
  }
  if (!res.ok) return { ok: false, error: `jina HTTP ${res.status}` };

  const text = (await res.text()).trim();
  if (text.length < 200) return { ok: false, error: "jina body too short" };

  const firstLine = text.split("\n").find((l) => l.trim());
  const title = firstLine?.replace(/^#+\s*/, "").trim() ?? finalUrl;
  return {
    ok: true,
    url: finalUrl || originalUrl,
    host: hostOf(finalUrl || originalUrl),
    title: title.slice(0, 200),
    words: text.split(/\s+/).length,
    text: text.slice(0, MAX_BYTES),
  };
}

// `pick` orders (and may drop) the results before any page is read. It is
// given many more than will be read: what an engine ranks tenth is often the
// first one that is about the subject.
//
// The general engines refuse an address that asks often, and the one left can
// answer "urban heat island" with football forums. When too little on the
// subject comes back, the scholarly engines and Wikipedia are asked: they
// neither throttle a deck's worth of queries nor guess.
export async function researchQuery(query, { limit = 8, read = 5, pick = null, ...opts } = {}) {
  const found = await search(query, { limit: pick ? Math.max(limit, 30) : limit, ...opts });
  if (pick) {
    found.results = pick(found.results).slice(0, limit);
    if (found.results.length < read) {
      const [wiki, papers] = await Promise.all([
        wikipedia(query).catch(() => []),
        search(query, { limit: 30, perHost: 10, categories: "science" }).then((r) => r.results, () => []),
      ]);
      const have = new Set(found.results.map((r) => r.url));
      found.results = [...found.results, ...pick([...wiki, ...papers]).filter((r) => !have.has(r.url))].slice(0, limit);
    }
  }
  const pages = await Promise.all(found.results.slice(0, read).map(async (r) => {
    const page = await fetchPage(r.url);
    // A publisher's page is often closed to a reader like this one; the
    // abstract the engine gave with it is the paper's own words.
    if (page.ok || !pick || r.snippet.split(/\s+/).length < ABSTRACT_WORDS) return page;
    return { url: r.url, host: r.host, ok: true, title: r.title, words: r.snippet.split(/\s+/).length, text: r.snippet, error: null };
  }));

  return {
    query,
    results: found.results,
    answers: found.answers,
    suggestions: found.suggestions,
    pages: pages.filter((p) => p.ok),
    failed: pages.filter((p) => !p.ok).map(({ url, error }) => ({ url, error })),
  };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const query = process.argv.slice(2).join(" ");
  if (!query) {
    console.error('usage: node src/search.js "<query>"');
    process.exit(2);
  }
  const r = await researchQuery(query);
  console.log(`\n  "${r.query}" — ${r.results.length} results, ${r.pages.length} extracted\n`);
  for (const p of r.pages) {
    console.log(`  ${p.title.slice(0, 68)}`);
    console.log(`    ${p.host} · ${p.words} words`);
  }
  for (const f of r.failed) console.log(`  skipped ${hostOf(f.url)} — ${f.error}`);
  if (r.suggestions.length) console.log(`\n  refine: ${r.suggestions.join(" · ")}`);
}

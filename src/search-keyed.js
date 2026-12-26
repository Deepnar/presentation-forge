// Search services that take a key. The bundled search asks the public engines
// as a browser would, and an address that asks for many people is soon taken
// for a robot; a site that others use needs one of these.

const TIME = { day: "pd", week: "pw", month: "pm", year: "py" };
const WAIT = 12_000;

const SERVICES = [
  {
    name: "Brave Search", key: () => process.env.BRAVE_SEARCH_API_KEY?.trim(),
    ask: (key, { query, limit, language, timeRange }) => [`https://api.search.brave.com/res/v1/web/search?${new URLSearchParams({
      q: query.slice(0, 400), count: String(Math.min(20, limit)), safesearch: "strict", search_lang: language, ...(TIME[timeRange] ? { freshness: TIME[timeRange] } : {}),
    })}`, { headers: { Accept: "application/json", "X-Subscription-Token": key } }],
    read: (body) => (body.web?.results ?? []).map((r) => ({ title: plain(r.title), url: r.url, content: plain([r.description, ...(r.extra_snippets ?? [])].filter(Boolean).join(" ")), publishedDate: r.page_age ?? null })),
  },
  {
    name: "Tavily", key: () => process.env.TAVILY_API_KEY?.trim(),
    ask: (key, { query, limit, timeRange }) => ["https://api.tavily.com/search", {
      method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
      body: JSON.stringify({ query: query.slice(0, 400), max_results: Math.min(20, limit), search_depth: "basic", ...(TIME[timeRange] ? { time_range: timeRange } : {}) }),
    }],
    read: (body) => (body.results ?? []).map((r) => ({ title: r.title, url: r.url, content: r.content, score: r.score, publishedDate: r.published_date ?? null })),
  },
];

const ENTITIES = { "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": '"', "&#x27;": "'", "&#39;": "'" };
const plain = (text) => String(text ?? "").replace(/<[^>]+>/g, "").replace(/&(?:amp|lt|gt|quot|#x27|#39);/g, (e) => ENTITIES[e]);

/** The services a key is set for, in the order they are asked. */
export const keyedServices = () => SERVICES.filter((s) => s.key()).map((s) => s.name);

/**
 * Results in the shape SearXNG gives, from the first service that answers; null
 * when no key is set or none answered. Says which service failed and never
 * what was sent, since that holds the key.
 */
export async function keyedSearch(query, { limit = 10, language = "en", timeRange = "" } = {}) {
  for (const s of SERVICES) {
    const key = s.key();
    if (!key) continue;
    try {
      const [url, options] = s.ask(key, { query, limit, language, timeRange });
      const res = await fetch(url, { ...options, signal: AbortSignal.timeout(WAIT) });
      if (!res.ok) throw new Error(`answered ${res.status}`);
      return s.read(await res.json()).map((r) => ({ ...r, engine: s.name }));
    } catch (err) {
      console.warn(`  search: ${s.name} ${err.name === "TimeoutError" ? "did not answer in time" : err.message}`);
    }
  }
  return null;
}

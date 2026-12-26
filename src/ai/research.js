
import { chatJSON, DEFAULT_EXCERPT_CHARS } from "./ollama.js";
import { researchQuery } from "../search.js";
import { selectResearch } from "./retrieve.js";
import { endsRun } from "./stops.js";
import { isLevel, pagesForLevel, seekNote, seekWords, WRITTEN_FOR } from "../../packages/brief/levels.js";
import { readFile } from "node:fs/promises";
import path from "node:path";

export const RESEARCH_EXCERPT = DEFAULT_EXCERPT_CHARS;

export function excerptResearch(text, cap = RESEARCH_EXCERPT) {
  if (!text) return "";
  if (text.length <= cap) return text;
  const cut = text.lastIndexOf("\n", cap);
  return text.slice(0, cut > 0 ? cut : cap);
}

export async function readResearchPages(deckDir) {
  try {
    const raw = await readFile(path.join(deckDir, "research", "pages.json"), "utf8");
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return null;
    const pages = parsed.filter((p) => typeof p?.text === "string" && p.text.trim());
    return pages.length ? pages : null;
  } catch {
    return null;
  }
}

export function researchSummary(sources = [], notes = "") {
  const list = Array.isArray(sources) ? sources : [];
  const domains = new Set();
  const academic = [];
  const listicle = [];
  let paperCount = 0;
  let userProvided = 0;

  const hostOf = (url) => {
    try { return new URL(url).hostname.replace(/^www\./, ""); } catch { return ""; }
  };
  const looksAcademic = (url) =>
    /\.(edu|ac\.|gov|int)\b|arxiv\.org|doi\.org|wikipedia\.org|ncbi|researchgate|scholar\.google/i.test(url ?? "");
  const looksListicle = (host) =>
    /^(medium\.com|substack\.com|quora\.com|reddit\.com|slideshare\.net|pinterest|buzzfeed|lifehacker|hubspot|wordpress\.com)$/.test(host ?? "");

  for (const s of list) {
    if (String(s.kind).toLowerCase() === "user-provided") {
      userProvided++;
      continue;
    }
    const host = hostOf(s.url);
    if (host) domains.add(host);
    if (String(s.kind).toLowerCase() === "paper" || /arxiv\.org|doi\.org/.test(s.url ?? "")) {
      paperCount++;
      academic.push(s);
    } else if (looksAcademic(s.url)) {
      academic.push(s);
    } else if (looksListicle(host)) {
      listicle.push(s);
    }
  }

  const domainCount = {};
  for (const d of domains) domainCount[d] = 0;
  for (const s of list) {
    const host = hostOf(s.url);
    if (host) domainCount[host] = (domainCount[host] ?? 0) + 1;
  }
  const singleSourceDomains = Object.entries(domainCount).filter(([, n]) => n === 1).map(([d]) => d);

  return {
    total: list.length,
    domains: [...domains],
    distinctDomains: domains.size,
    academicCount: academic.length,
    listicleCount: listicle.length,
    paperCount,
    academic,
    listicle,
    singleSourceDomains,
    userProvided,
    notesWords: String(notes ?? "").trim().split(/\s+/).filter(Boolean).length,
  };
}

const ANGLES = [
  { key: "keywords", hint: "the core terms and synonyms people search for" },
  { key: "science", hint: "the mechanism or concept behind the topic" },
  { key: "practical", hint: "how it is applied or done in practice" },
  { key: "regional", hint: "the local/Indian context and its specifics" },
  { key: "data", hint: "statistics, figures, benchmarks, studies" },
  { key: "counterpoint", hint: "opposing views, limitations, controversies" },
];

export async function expandQueries(brief, { chat, max = 8, briefing = "", level = null } = {}) {
  const schema = {
    type: "object",
    required: ["asks", "queries"],
    properties: {
      asks: {
        type: "array",
        minItems: 1,
        maxItems: 4,
        items: { type: "string", minLength: 3, maxLength: 140 },
        description: "One search query for each separate thing the TOPIC asks",
      },
      queries: {
        type: "array",
        minItems: 5,
        maxItems: max,
        items: { type: "string", minLength: 3, maxLength: 140 },
      },
    },
  };
  try {
    const run = chat ?? chatJSON;
    const angleList = ANGLES.map((a) => `${a.key}: ${a.hint}`).join("\n");
    const userBlock = briefing?.trim()
      ? `TOPIC\n${brief}\n\nBRIEFING (use thesis/evidence to steer data queries)\n${briefing}`
      : `TOPIC\n${brief}`;
    const res = await run({
      role: "research",
      schema,
      messages: [
        {
          role: "system",
          content:
            "You turn one topic into 5-7 concrete web-search queries, one per angle:\n" +
            angleList +
            "\nFirst, in `asks`, one query for each separate thing the topic asks: 'how X works and which " +
            "ones succeeded' is two, and the second must find named examples. " +
            "\nQueries must be specific search terms (plain noun phrases, not questions). " +
            "Each must retrieve DIFFERENT material and be 3-8 words, never a single generic word and never the whole topic sentence verbatim. " +
            "Include the evidence figures (numbers, scheme names from the briefing) in at least one data-angle query so the notes will contain the figures the plan needs. " +
            (seekNote(level) ? `\n${seekNote(level)} Every query is written to find that kind of page.\n` : "") +
            "Return {asks, queries}.",
        },
        { role: "user", content: userBlock },
      ],
    });
    const usable = (list) => (Array.isArray(list) ? list : []).filter((q) => typeof q === "string" && q.trim().length >= 3);
    // What the topic asks comes before the angles on it: the page budget
    // runs out, and a half of the brief nobody searched for is never written.
    const queries = [...usable(res.data?.asks), ...usable(res.data?.queries)].map((q) => aboutSubject(q, brief));
    const base = String(brief).split("\n")[0].trim().slice(0, 120);
    return [...new Set([base, ...queries])].slice(0, max);
  } catch {
    return [String(brief).trim().split("\n")[0].trim()];
  }
}

export async function diversityFollowups(brief, sources, { max = 2, level = null } = {}) {
  const s = researchSummary(sources);
  const follows = [];
  if (s.distinctDomains < 3) follows.push(`${brief} different sources sites`);
  if (level === "curious" || level === "new") return follows.slice(0, max);
  if (s.academicCount === 0) follows.push(`${brief} journal article research study`);
  if (s.listicleCount > s.academicCount && s.academicCount === 0) {
    follows.push(`${brief} .edu OR .ac.in academic source`);
  }
  return follows.slice(0, max);
}

export async function gapQueries(brief, notes, { chat, max = 3, level = null } = {}) {
  const schema = {
    type: "object",
    required: ["gaps"],
    properties: {
      gaps: {
        type: "array",
        minItems: 1,
        maxItems: max,
        items: { type: "string", minLength: 3, maxLength: 140 },
      },
    },
  };
  try {
    const run = chat ?? chatJSON;
    const res = await run({
      role: "research",
      schema,
      messages: [
        {
          role: "system",
          content:
            "You review a research-notes excerpt about a topic and find what is still MISSING " +
            (isLevel(level) ? `for this talk. ${seekNote(level)} What would they miss? ` : "for a strong academic submission. Think like an examiner: what would they expect to be covered? ") +
            "Return 1-3 concrete web-search queries for the missing material.",
        },
        { role: "user", content: `TOPIC\n${brief}\n\nNOTES EXCERPT\n${String(notes ?? "").slice(0, 3000)}` },
      ],
    });
    return (res.data?.gaps ?? []).filter((q) => typeof q === "string" && q.trim().length >= 3).slice(0, max).map((q) => aboutSubject(q, brief));
  } catch {
    return [];
  }
}

function evidenceFacts(evidence) {
  const t = String(evidence ?? "");
  if (!t.trim()) return [];
  const parts = t.split(/[,;|\n]+/).map((s) => s.trim()).filter(Boolean);
  const facts = [];
  for (const p of parts) {
    if (/\d/.test(p)) facts.push(p.slice(0, 90));
  }
  if (!facts.length && parts.length) return parts.slice(0, 2).map((s) => s.slice(0, 90));
  return facts.slice(0, 4);
}

function missingFacts(facts, notes) {
  const norm = String(notes ?? "").toLowerCase().replace(/,/g, "");
  const out = [];
  for (const f of facts) {
    const key = f.toLowerCase().replace(/,/g, "").split(/\s+/).filter(Boolean).slice(0, 3).join(" ");
    const tokens = f.toLowerCase().split(/\s+/).filter((w) => /\d/.test(w) || w.length > 4);
    const hit = tokens.some((tok) => norm.includes(tok.toLowerCase().replace(/,/g, "")));
    if (!hit) out.push(f);
    else if (key && !norm.includes(key)) {
    }
  }
  return [...new Set(out)];
}

const TOPIC_STOP = new Set([
  "the", "and", "for", "with", "from", "into", "that", "this", "their", "there",
  "what", "when", "which", "while", "about", "after", "before", "between",
  "road", "scale", "case", "study", "using", "used", "based", "toward", "towards",
  "new", "more", "most", "than", "then", "such", "also", "over", "under", "your",
  // How a topic is asked about, not what it is about. "How solid-state
  // batteries work and why they matter" let in a YouTube help page on "they"
  // and "work", and Wikipedia's "Manufacturing" on "works".
  // What is being made, said before its subject: "Our final-year project: a
  // smart greenhouse" is about the greenhouse.
  "project", "projects", "mini-project", "mega-project", "final-year", "final", "semester",
  "presentation", "seminar", "assignment", "report", "slides", "deck", "talk", "topic", "subject",
  "they", "them", "these", "those", "have", "does", "will", "could", "should",
  "would", "work", "works", "working", "matter", "matters", "important",
  "importance", "explained", "explain", "understanding", "introduction",
  "overview", "guide", "role", "impact", "future", "need", "needs", "make",
  "makes", "made", "good", "better", "best", "like", "just", "every", "some",
  "first", "cause", "causes", "method", "methods", "result", "results",
  "measured", "effect", "effects", "reduce", "reduces", "reducing",
]);

// A topic word as a page may write it: "batteries" is also "battery", and
// "solid-state" also "solid state".
function termPattern(term) {
  const safe = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/-/g, "[-\\s\\u2010\\u2011]?");
  const stem = safe.length > 4 ? safe.replace(/ies$/, "(?:y|ies)").replace(/([^s])s$/, "$1s?") : safe;
  return new RegExp(`\\b${stem}`, "g");
}

export function topicTerms(brief) {
  const out = new Set();
  for (const w of String(brief).toLowerCase().replace(/[^\p{L}\p{N}\s-]+/gu, " ").split(/\s+/)) {
    if (w.length >= 4 && !TOPIC_STOP.has(w)) out.add(w);
  }
  return [...out];
}

/**
 * The words of the brief's subject: its first clause, before the colon or the
 * second question. The rest says which side of it to cover. Judged on every
 * word, "…and what an Indian city should do first" let Indian Motorcycle and
 * the history of India into a talk about urban heat.
 */
export function subjectTerms(brief) {
  const line = String(brief ?? "").trim().split("\n")[0];
  const subject = topicTerms(line.split(/:\s+|[?;]\s+|,?\s+and\s+(?=(?:how|why|which|what|whether|where|when|who)\b)/i)[0]);
  return subject.length >= 2 ? subject : topicTerms(brief);
}

// A query for one part of the brief, still about its subject: "Indian city
// first steps" on its own finds India.
function aboutSubject(query, brief) {
  const terms = subjectTerms(brief);
  if (terms.length < 2 || topicalHits(query, terms).distinct >= Math.max(1, Math.floor(terms.length / 2))) return query;
  const missing = terms.filter((t) => !topicalHits(query, [t]).hits).slice(0, 4);
  return `${query.trim()} ${missing.join(" ")}`.slice(0, 140);
}

/**
 * Pages for claims the notes prove nothing of. Each claim is its own search:
 * put beside the whole subject, it finds the subject's pages again.
 */
export async function pagesForClaims(brief, wanted, { known = [], profile, level = null, model, signal, onProgress } = {}) {
  const held = new Set(known);
  const queries = wanted.flatMap(({ title, claims }) => [title, ...claims.slice(0, 2)]).map((q) => String(q).replace(/[.\s]+$/, "").slice(0, 140)).filter((q) => topicTerms(q).length);
  const pages = [];
  for (const query of [...new Set(queries)].slice(0, 6)) {
    if (signal?.aborted) break;
    onProgress?.({ query });
    const terms = topicTerms(query);
    const found = await researchQuery(query, { limit: profile?.per_query_limit ?? 8, read: 3, pick: (results) => rankResults(results.filter((r) => !held.has(r.url)), terms) });
    for (const page of found.pages) {
      if (held.has(page.url) || !String(page.text ?? "").trim()) continue;
      held.add(page.url);
      pages.push({ url: page.url ?? null, title: page.title ?? "", words: page.words ?? 0, text: page.text });
    }
  }
  const asked = `${brief}\nWanted now: ${wanted.flatMap((w) => w.claims).join(" ")}`;
  return (await pagesOnTopic(asked, pages, { model, signal, level })).kept;
}

const LOOK = 260;

/**
 * The pages read that are about the topic, judged by what they say. Words
 * alone let through whatever shares them: a talk on first impressions was
 * built on pages about the number seven, an airline and a solitaire game.
 * Pages the person gave are theirs to judge.
 */
export async function pagesOnTopic(brief, pages, { chat, model, signal, level = null } = {}) {
  const pitched = isLevel(level);
  const asked = pages.map((page, i) => ({ page, i })).filter(({ page }) => page.kind !== "user-provided");
  if (asked.length < 2) return { kept: pages, aside: [] };
  const label = (i) => `S${i + 1}`;
  const look = ({ page, i }) => {
    const text = String(page.text ?? "").replace(/\s+/g, " ");
    const near = selectResearch(String(page.text ?? ""), brief, { budget: 600, minChunks: 1 }).replace(/\s+/g, " ");
    return `${label(i)}. ${page.title || page.url}\n   ${text.slice(0, LOOK)}\n   ... ${near.slice(0, LOOK)}`;
  };
  try {
    const res = await (chat ?? chatJSON)({
      role: "research",
      model,
      signal,
      schema: {
        type: "object",
        required: ["pages"],
        properties: {
          pages: {
            type: "array",
            minItems: asked.length,
            maxItems: asked.length,
            items: {
              type: "object",
              required: ["page", "about", ...(pitched ? ["written_for"] : []), "useful"],
              properties: { page: { enum: asked.map(({ i }) => label(i)) }, about: { type: "string", maxLength: 60 }, ...(pitched ? { written_for: { enum: Object.keys(WRITTEN_FOR) } } : {}), useful: { enum: ["yes", "no"] } },
            },
          },
        },
      },
      messages: [
        {
          role: "system",
          content: [
            "A search brought back pages for a presentation on the TOPIC. You see each page's title and",
            "two short pieces of it. For every page, in order, say in a few words what it is `about`,",
            "then whether somebody preparing this talk could take anything `useful` from it.",
            "no: it is about something else and only shares a word with the topic, or it explains nothing",
            "(a price list, a booking, sign-in or help page).",
            "yes: it explains any side of the topic, or gives an example, figures or an opposing view on",
            "it, whoever published it. A company's page that explains the topic is a yes.",
            ...(pitched ? ["`written_for` is who the page was written for, by its words and its site, and has nothing to", `do with whether it is useful: ${Object.entries(WRITTEN_FOR).map(([k, v]) => `${k} (${v})`).join("; ")}.`] : []),
          ].join("\n"),
        },
        { role: "user", content: `TOPIC\n${brief}\n\nPAGES\n${asked.map(look).join("\n")}\n\nTOPIC, again: ${String(brief).split("\n")[0]}` },
      ],
    });
    const seen = Array.isArray(res.data?.pages) ? res.data.pages : [];
    const off = new Set(seen.filter((p) => p?.useful === "no").map((p) => String(p.page)));
    const readers = new Map(seen.map((p) => [pages[Number(String(p?.page).slice(1)) - 1], p?.written_for]));
    const about = pages.filter((_, i) => !off.has(label(i))), given = about.filter((p) => p.kind === "user-provided");
    const fit = pagesForLevel(about.filter((p) => p.kind !== "user-provided"), level, (p) => readers.get(p));
    const named = (page) => ({ title: page.title ?? "", url: page.url ?? null });
    return {
      kept: [...given, ...fit.kept],
      aside: [...asked.filter(({ i }) => off.has(label(i))).map(({ page }) => named(page)), ...fit.aside.map((p) => ({ ...named(p), for: readers.get(p) }))],
    };
  } catch (err) {
    if (signal?.aborted || endsRun(err)) throw err;
    return { kept: pages, aside: [] };
  }
}

export function topicalDensity(text, terms) {
  if (!terms.length) return Infinity; // nothing to judge against: judge nothing
  const { hits, words } = topicalHits(text, terms);
  if (!words) return 0;
  return (hits / words) * 1000;
}

export function topicalHits(text, terms) {
  const lower = String(text ?? "").toLowerCase();
  const words = lower.split(/\s+/).filter(Boolean).length;
  let hits = 0, distinct = 0;
  for (const t of terms) {
    const n = (lower.match(termPattern(t)) ?? []).length;
    hits += n;
    if (n) distinct++;
  }
  return { hits, words, distinct };
}

export const RELEVANCE_FLOOR = 4.0;

export const RELEVANCE_MIN_HITS = 2;

export function hostDiversifier(pages, seenUrl, { maxPerHost = 4, minCorpus = 6, terms = [] } = {}) {
  const hostOf = (u) => {
    try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return String(u); }
  };
  const hostCount = new Map();
  const overflow = [];

  const offtopic = [];

  const absorb = (batch) => {
    for (const item of batch ?? []) {
      if (!item?.ok || seenUrl.has(item.url)) continue;
      seenUrl.add(item.url);
      if (terms.length) {
        const { hits, words, distinct } = topicalHits(item.text, terms);
        const density = words ? (hits / words) * 1000 : 0;
        // One of the topic's words, however often, is another subject: "electric"
        // alone is guitars, "manufacturing" alone is every factory.
        if (density < RELEVANCE_FLOOR || hits < RELEVANCE_MIN_HITS || distinct < Math.min(2, terms.length)) {
          offtopic.push({ url: item.url, density, hits });
          continue;
        }
      }
      const host = hostOf(item.url);
      const seen = hostCount.get(host) ?? 0;
      if (seen >= maxPerHost) { overflow.push(item); continue; }
      hostCount.set(host, seen + 1);
      pages.push(item);
    }
  };

  const backfill = () => {
    while (pages.length < minCorpus && overflow.length) pages.push(overflow.shift());
  };

  return { absorb, backfill, offtopic };
}

// Search results in the order they are worth reading: the ones whose title and
// snippet speak of the topic first, and those that never mention it not at
// all. An engine that splits "solid-state" into "solid" ranks SolidJS above
// the battery articles, and reading in the engine's order spent the budget
// there.
export function rankResults(results, terms) {
  if (!terms.length) return results;
  const scored = results.map((r, i) => ({
    r, i, score: topicalHits(r.title, terms).distinct * 2 + topicalHits(r.snippet, terms).distinct,
  }));
  return scored.filter((s) => s.score > 0).sort((a, b) => b.score - a.score || a.i - b.i).map((s) => s.r);
}

export async function researchSubtopic({ title, focus = "", topic = "", profile, level = null, onProgress } = {}) {
  const p = {
    per_query_limit: 8, per_query_read: 4,
    ...(profile ?? {}),
  };
  // A part's own words are often anybody's: "Financing models" alone finds
  // car loans. Every search and every page kept is about the subject too.
  const subject = topic ? subjectTerms(topic) : [];
  const about = (q) => (topic ? aboutSubject(q, topic) : q);
  const seen = new Set();
  const queries = [];
  for (const q of [about(String(title)), about(`${title} ${seekWords(level)}`), about(topicTerms(focus.replace(/\S*\d\S*/g, "")).slice(0, 7).join(" "))]) {
    const query = q.trim().slice(0, 140);
    if (query.length >= 3 && !seen.has(query.toLowerCase())) {
      seen.add(query.toLowerCase());
      queries.push(query);
    }
    if (queries.length >= 3) break;
  }

  const pages = [];
  const seenUrl = new Set();
  const terms = [...new Set([...topicTerms(`${title} ${focus}`), ...subject])];
  const onSubject = (text) => !subject.length || topicalHits(text, subject).distinct >= Math.min(2, subject.length);
  const pick = (results) => rankResults(results.filter((r) => onSubject(`${r.title} ${r.snippet}`)), terms);
  const { absorb, backfill, offtopic } = hostDiversifier(pages, seenUrl, {
    maxPerHost: p.max_per_host,
    minCorpus: p.min_corpus,
    terms,
  });

  for (const q of queries) {
    onProgress?.({ query: q });
    absorb((await researchQuery(q, { limit: p.per_query_limit, read: p.per_query_read, pick })).pages.filter((x) => onSubject(x.text)));
  }

  backfill();

  if (offtopic.length) onProgress?.({ offtopic: offtopic.length });
  return { query: String(title), pages, offtopic };
}

export async function deepResearch(brief, { onProgress, profile, briefing = "", level = null } = {}) {
  const p = {
    per_query_limit: 8, per_query_read: 4,
    followup_sources: 3, followup_limit: 6, followup_read: 3,
    gap_max: 3, gap_limit: 5, gap_read: 3,
    ...(profile ?? {}),
  };
  const evidence = (() => {
    const m = String(briefing).match(/Evidence \/ constraints:\s*(.+)/i);
    return m ? m[1] : "";
  })();
  const facts = evidenceFacts(evidence);
  const queries = await expandQueries(brief, { max: profile?.angle_max ?? 8, briefing, level });
  const pages = [];
  const seenUrl = new Set();

  const terms = subjectTerms(brief);
  const pick = (results) => rankResults(results, terms);
  const { absorb, backfill, offtopic } = hostDiversifier(pages, seenUrl, {
    maxPerHost: p.max_per_host,
    minCorpus: p.min_corpus,
    terms,
  });

  for (const q of queries) {
    onProgress?.({ query: q });
    absorb((await researchQuery(q, { limit: p.per_query_limit, read: p.per_query_read, pick })).pages);
  }

  backfill();

  const top = [...pages]
    .sort((a, b) => (b.words ?? 0) - (a.words ?? 0))
    .slice(0, p.followup_sources);
  for (const s of top) {
    const q = String(s.title ?? "").trim().slice(0, 90);
    if (!q) continue;
    onProgress?.({ query: `↳ ${q}` });
    absorb((await researchQuery(q, { limit: p.followup_limit, read: p.followup_read, pick })).pages);
  }

  const sourceRecords = pages.map((page) => ({ url: page.url, title: page.title, words: page.words }));
  for (const q of await diversityFollowups(brief, sourceRecords, { max: p.diversity_max ?? 2, level })) {
    onProgress?.({ query: `↳ ${q}` });
    absorb((await researchQuery(q, { limit: p.followup_limit, read: p.followup_read, pick })).pages);
  }
  for (const q of await gapQueries(brief, pages.map((page) => page.text).join("\n\n").slice(0, 4000), { max: p.gap_max, level })) {
    onProgress?.({ query: `gap ↳ ${q}` });
    absorb((await researchQuery(q, { limit: p.gap_limit, read: p.gap_read, pick })).pages);
  }

  if (facts.length) {
    const notesSoFar = pages.map((page) => page.text).join("\n\n");
    const missing = missingFacts(facts, notesSoFar);
    for (const f of missing.slice(0, 3)) {
      const q = `${f} ${String(brief).split("\n")[0].slice(0, 50)}`.slice(0, 120);
      onProgress?.({ query: `evidence ↳ ${q}` });
      absorb((await researchQuery(q, { limit: p.gap_limit, read: p.gap_read, pick })).pages);
    }
  }

  backfill();

  if (offtopic.length) onProgress?.({ offtopic: offtopic.length });
  return { query: brief, pages, offtopic };
}

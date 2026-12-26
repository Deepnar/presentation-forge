import { extractClaims, flattenSlide, stems, withoutCopiedMarks } from "./grounding.js";
import { readPages, sourceOf, standsOn } from "./standing.js";
import { talkPoints } from "./talk.js";
import { creditedSources } from "./document-refs.js";
import { endsWithin } from "./generate.js";
import { validateDeck } from "../validate.js";
import { auditDeckFit } from "../v2-fit.js";
import { DIVIDER_TYPES, FRONT_MATTER_TYPES, REFERENCE_TYPES } from "./team.js";

export { REFERENCE_TYPES };

export const MAX_REFERENCE_ITEMS = 10;

const isMappable = (slide) =>
  !DIVIDER_TYPES.has(slide?.type) &&
  !FRONT_MATTER_TYPES.has(slide?.type) &&
  !REFERENCE_TYPES.has(slide?.type);

function slideClaims(slide) {
  const found = new Set();
  for (const text of flattenSlide(slide)) {
    for (const claim of extractClaims(text, { names: false })) found.add(claim);
    for (const m of String(text).match(/\d[\d,.]*(?:\.\d+)?\s?[%°](?:C)?/g) ?? []) {
      found.add(m.trim());
    }
  }
  return [...found];
}

function hasUnit(claim) {
  return /[a-z%°]/i.test(String(claim).replace(/[\d\s,.\-+×x]/g, ""));
}

function escapeRegExp(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function normalizeStrict(s) {
  return String(s).toLowerCase().replace(/,/g, "").replace(/[\s'’]+/g, " ").trim();
}


// How far around a figure its subject is looked for. A bare small number is
// on every long page, so its subject has to stand right beside it.
const AROUND = 240;
const BESIDE = 60;

/**
 * How often the page states the claim about the same thing. A number alone is
 * a coincidence: "80%" of one page is about cities and of another about a
 * religion, and the second was cited for urban heat. The words around it have
 * to be the slide's own as well.
 */
function strictGrounded(claim, text, about) {
  const norm = normalizeStrict(text);
  const n = normalizeStrict(claim);
  const after = hasUnit(claim) ? "[\\s.,;:!?()\\[\\]]" : "[\\s.,;:!?()\\[\\]%°a-zA-Z]";
  const reach = hasUnit(claim) || /\d{3}|\./.test(n) ? AROUND : BESIDE;
  let count = 0;
  for (const m of norm.matchAll(new RegExp(`(^|\\s)${escapeRegExp(n)}(?=${after}|$)`, "g"))) {
    let shared = 0;
    for (const w of stems(norm.slice(Math.max(0, m.index - reach), m.index + n.length + reach))) if (about.has(w)) shared++;
    if (shared >= Math.min(2, about.size)) count++;
  }
  return count;
}

const SOURCES_PER_SLIDE = 3;

export function slideSourceUse(slide, pages, section = null, common = new Set()) {
  const claims = slideClaims(slide);
  if (!claims.length || !pages?.length) return [];
  const own = stems(flattenSlide(slide).join(" "));
  // The words the whole deck is about are on every page of its research and
  // mark none of them.
  const rarer = new Set([...own].filter((w) => !common.has(w)));
  const about = rarer.size >= 2 ? rarer : own;
  const unit = claims.filter(hasUnit);
  const bare = claims.filter((c) => !hasUnit(c));
  const use = [];
  for (let i = 0; i < pages.length; i++) {
    const page = pages[i] ?? {};
    const text = page.text ?? "";
    if (!text.trim()) continue;
    if (page.subtopic != null && section != null && page.subtopic !== section) continue;
    if (unit.some((c) => strictGrounded(c, text, about))) { use.push(i); continue; }
    let hits = 0;
    for (const c of bare) {
      hits += Math.min(2, strictGrounded(c, text, about));
      if (hits >= 2) break;
    }
    if (hits >= 2) use.push(i);
  }
  if (use.length <= SOURCES_PER_SLIDE) return use;
  // Every page on a topic carries its common figures (a year, a round
  // number), so with many pages all of them "support" every slide. What marks
  // a slide's source is the claim few pages carry.
  const carriers = new Map(claims.map((c) => [c, pages.filter((p) => strictGrounded(c, p?.text ?? "", about)).length]));
  const weight = (i) => claims.reduce((sum, c) => sum + (strictGrounded(c, pages[i].text, about) ? (hasUnit(c) ? 2 : 1) / carriers.get(c) : 0), 0);
  return use.map((i) => ({ i, w: weight(i) })).sort((a, b) => b.w - a.w || a.i - b.i).slice(0, SOURCES_PER_SLIDE).map((x) => x.i).sort((a, b) => a - b);
}

function commonWords(deck) {
  const slides = (deck?.slides ?? []).filter(isMappable).map((s) => stems(flattenSlide(s).join(" ")));
  if (slides.length < 6) return new Set();
  const seen = new Map();
  for (const words of slides) for (const w of words) seen.set(w, (seen.get(w) ?? 0) + 1);
  return new Set([...seen].filter(([, n]) => n * 2 > slides.length).map(([w]) => w));
}

export function mapDeckSources(deck, pages) {
  const common = commonWords(deck);
  const out = [];
  for (let i = 0; i < (deck?.slides ?? []).length; i++) {
    const slide = deck.slides[i];
    if (!isMappable(slide)) continue;
    const use = slideSourceUse(slide, pages, slide.section ?? null, common);
    if (use.length) out.push({ slide: i, pages: use });
  }
  return out;
}

// One address however it was written: scheme, "www.", a trailing slash, a
// fragment and letter case are not a different page.
function sameAddress(url) {
  try {
    const u = new URL(String(url));
    if (!/^https?:$/.test(u.protocol)) return null;
    return `${u.hostname.replace(/^www\./, "")}${u.pathname.replace(/\/+$/, "")}${u.search}`.toLowerCase();
  } catch {
    return null;
  }
}

/**
 * Citations, from the pages the research read. A model asked for a source
 * writes a plausible address: most citations in the decks measured pointed at
 * pages nobody had opened, some at none that exist. So a slide cites the pages
 * that carry its facts, and keeps a citation it came with only when that
 * address was read, or stands in the text of a page that was.
 */
export function citeDeckSources(deck, pages) {
  const read = (pages ?? []).filter((p) => sameAddress(p?.url));
  const byAddress = new Map(read.map((p) => [sameAddress(p.url), p]));
  const common = commonWords(deck);
  const slides = (deck?.slides ?? []).map((slide) => {
    const { cites: given, ...rest } = slide;
    if (!isMappable(slide)) return rest;
    const cites = new Map();
    const add = (url, title) => cites.set(sameAddress(url), { url, ...(title ? { title: String(title).slice(0, 300) } : {}) });
    for (const i of slideSourceUse(slide, read, slide.section ?? null, common)) add(read[i].url, read[i].title);
    for (const cite of Array.isArray(given) ? given : []) {
      const address = sameAddress(cite?.url);
      if (!address || cites.has(address)) continue;
      const page = byAddress.get(address);
      if (page) add(page.url, page.title);
      else if (read.some((p) => String(p.text ?? "").includes(cite.url))) add(cite.url, cite.title);
    }
    return cites.size ? { ...rest, cites: [...cites.values()] } : rest;
  });
  return { ...deck, slides };
}

function hostOf(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}

function itemText(page, slideNums) {
  const host = page.url ? hostOf(page.url) : "";
  const title = String(page.title ?? "").trim() || host || "Uploaded file";
  const tail = ` — used on slide${slideNums.length > 1 ? "s" : ""} ${slideNums.join(", ")}`;
  const head = host && title !== host ? `${title} (${host})` : title;
  const room = 220 - tail.length;
  const cut = head.length > room ? `${head.slice(0, Math.max(0, room - 1)).trimEnd()}…` : head;
  return `${cut}${tail}`;
}

export function buildReferencesSlide(deck, pages, { maxItems = MAX_REFERENCE_ITEMS } = {}) {
  if (!pages?.length) return null;
  const uses = mapDeckSources(deck, pages);
  if (!uses.length) return null;

  const byPage = new Map();
  for (const { slide, pages: idxs } of uses) {
    for (const p of idxs) {
      if (!byPage.has(p)) byPage.set(p, []);
      byPage.get(p).push(slide + 1);
    }
  }
  const ranked = [...byPage.entries()].sort(
    ([a, sa], [b, sb]) => sb.length - sa.length || (pages[b]?.words ?? 0) - (pages[a]?.words ?? 0),
  );

  const items = ranked.slice(0, maxItems).map(([p, slides]) => itemText(pages[p], slides));
  if (!items.length) return null;
  return { type: "references", headline: "References", items };
}

export function insertReferencesSlide(deck, slide) {
  if (!slide) return { deck, inserted: false };
  if ((deck?.slides ?? []).some((s) => REFERENCE_TYPES.has(s?.type))) {
    return { deck, inserted: false };
  }
  const slides = [...(deck?.slides ?? [])];
  let at = slides.findIndex((s) => s?.type === "closing");
  if (at === -1) at = slides.length;
  const inherit = slides[at]?.section ?? [...slides].reverse().find((s) => Number.isInteger(s?.section))?.section ?? 0;
  const seated = slide.section == null ? { ...slide, section: inherit } : slide;
  slides.splice(at, 0, seated);
  return { deck: { ...deck, slides }, inserted: true, index: at };
}

// Where a slide's sentences are kept: a mark goes after one, never on a label.
const PROSE = ["body", "text", "what", "detail", "description", "definition", "sub"];
const UNMARKED = new Set(["headline", "standfirst", "notes", "speaker_note", "presenter", "type", "section", "cites", "image", "caption", "chart", "columns", "rows", "row_labels", "nodes", "edges"]);
const said = (text) => typeof text === "string" && text.trim().split(/\s+/).length >= 5;

/** Every sentence of a slide a source mark may follow, with a way to write it back. */
function sentences(slide) {
  const out = [];
  const list = (items, at) => items.forEach((item, i) => {
    if (said(item)) out.push({ text: item, path: [...at, i] });
    else if (item && typeof item === "object") {
      const field = PROSE.find((f) => said(item[f]));
      if (field) out.push({ text: `${item.title ?? item.label ?? ""} ${item[field]}`, path: [...at, i, field] });
    }
  });
  for (const [key, value] of Object.entries(slide)) {
    if (UNMARKED.has(key)) continue;
    if (said(value)) out.push({ text: value, path: [key] });
    else if (Array.isArray(value)) list(value, [key]);
    else if (value && typeof value === "object") for (const [inner, v] of Object.entries(value)) {
      if (Array.isArray(v)) list(v, [key, inner]);
      else if (PROSE.includes(inner) && said(v)) out.push({ text: v, path: [key, inner] });
    }
  }
  return out;
}

function withMarks(slide, marks) {
  const out = structuredClone(slide);
  for (const { path, number } of marks) {
    const last = path.at(-1);
    const home = path.slice(0, -1).reduce((o, k) => o[k], out);
    // Before the full stop, as a reference is written.
    home[last] = home[last].replace(/([.!?])?\s*$/, (_, stop) => ` [${number}]${stop ?? ""}`);
  }
  return out;
}

/** A slide without the numbers a model copied along from the report: they count another list. */
function withoutOldMarks(slide) {
  const strip = (v, key) => (typeof v === "string" ? (key === "image" ? v : withoutCopiedMarks(v)) : Array.isArray(v) ? v.map((x) => strip(x)) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, strip(x, k)])) : v);
  return slide.type === "code" ? slide : strip(slide);
}

const REFERENCES_A_SLIDE = 7;
// One long unbroken address sets the whole list small.
const ADDRESS_MOST = 84;

const nameOf = (page) => {
  const host = page.url ? hostOf(page.url) : "";
  const title = String(page.title ?? "").replace(/\s+/g, " ").replace(/[\s|\u2013\u2014-]+$/, "").trim();
  return endsWithin(title || host || "Uploaded file", 120);
};

/** One line of the references: its number, what it is, and where it can be opened. */
export function referenceLine(page, number) {
  if (page.from) {
    // An entry out of the person's own report, told as the report tells it.
    const bare = page.url ? page.title.split(page.url)[0].replace(/(?:available(?: at)?|retrieved from|url|doi)\s*:?\s*$/i, "") : page.title;
    const where = ` (ref. ${page.from.number} in ${endsWithin(page.from.name || "the report", 40)})`;
    return `[${number}] ${endsWithin(bare.replace(/[.,;\s]+$/, ""), 130)}.${page.url && page.url.length <= 60 ? ` ${page.url}` : ""}${where}`;
  }
  const address = page.url ? (String(page.url).length <= ADDRESS_MOST ? page.url : hostOf(page.url)) : "";
  const name = nameOf(page).replace(/[.\s]+$/, "");
  return `[${number}] ${name}${/[?!]$/.test(name) ? "" : "."}${address ? ` ${address}` : ""}`;
}

/**
 * The sources of a deck built from a talk. Every sentence is looked up in the
 * pages read, those its point was proved from first, and carries the number
 * of the one it stands on; the references list them in that order, so they
 * run part by part. A sentence no page holds carries none, and one out of the
 * person's own report is credited to the source the report cites there.
 */
export async function citeTalk(deck, { talk, plan = null, pages = [] }) {
  const bare = { ...deck, slides: deck.slides.map(({ cites, ...slide }) => withoutOldMarks(slide)) };
  if (!pages.length) return bare;
  const credited = creditedSources(pages);
  const read = readPages(pages);
  const points = new Map(talkPoints(talk).map((p) => [p.id, p]));
  const lined = plan?.slides?.length === deck.slides.length;
  const found = bare.slides.map((slide, i) => {
    if (!isMappable(slide)) return { marks: [], pages: [] };
    const facts = points.get(lined ? plan.slides[i].point : null)?.facts ?? [];
    const prefer = [...new Set(facts.map((f) => f.source).filter((s) => s != null && pages[s]))];
    const marks = sentences(slide)
      .map((s) => ({ ...s, page: sourceOf(s.text, read, { prefer }) })).filter((m) => m.page != null)
      .map((m) => ({ ...m, keys: credited.of(m.text, m.page) })).filter((m) => m.keys.length);
    // A chart or a table has no sentence to mark, but it has its sources.
    const whole = flattenSlide(slide).join(" ");
    const behind = facts.filter((f) => f.source != null && pages[f.source] && stands(f.text, whole)).flatMap((f) => credited.of(f.text, f.source));
    return { marks, pages: [...new Set([...marks.flatMap((m) => m.keys), ...behind])].slice(0, SOURCES_PER_SLIDE + 1) };
  });
  const numbers = new Map();
  for (const f of found) for (const p of f.pages) if (!numbers.has(p)) numbers.set(p, numbers.size + 1);
  if (!numbers.size) return bare;

  // One source is said once, in the references; a mark tells sources apart.
  const several = numbers.size > 1;
  let slides = bare.slides.map((slide, i) => (several ? withMarks(slide, found[i].marks.map((m) => ({ ...m, number: m.keys.filter((k) => numbers.has(k)).map((k) => numbers.get(k)).join(", ") })).filter((m) => m.number)) : slide));
  for (const [i, slide] of slides.entries()) {
    if (slide !== bare.slides[i] && !(await validateDeck({ ...bare, slides: [slide] })).ok) slides[i] = bare.slides[i];
  }
  // A mark never costs a slide its text.
  const crowded = (audit) => new Map(audit.slides.map((s) => [s.index, s.findings.length + s.folded.length]));
  if (several) {
    const [before, after] = [crowded(await auditDeckFit(bare)), crowded(await auditDeckFit({ ...bare, slides }))];
    slides = slides.map((s, i) => ((after.get(i) ?? 0) > (before.get(i) ?? 0) ? bare.slides[i] : s));
  }
  slides = slides.map((slide, i) => {
    const cites = found[i].pages.map(credited.get).filter((p) => p.url).map((p) => ({ url: p.url, ...(p.title ? { title: String(p.title).slice(0, 300) } : {}) }));
    return cites.length ? { ...slide, cites } : slide;
  });
  const lines = [...numbers].map(([p, n]) => referenceLine(credited.get(p), n));
  const lists = [];
  for (let at = 0; at < lines.length; at += REFERENCES_A_SLIDE) lists.push(lines.slice(at, at + REFERENCES_A_SLIDE));
  let out = { ...deck, slides };
  for (const [n, items] of lists.entries()) {
    const slide = { type: "references", headline: lists.length > 1 ? `References (${n + 1} of ${lists.length})` : "References", items };
    const at = out.slides.findIndex((s) => s.type === "closing");
    const last = out.slides.findLast((s) => Number.isInteger(s.section))?.section ?? 0;
    out = { ...out, slides: at < 0 ? [...out.slides, { ...slide, section: last }] : [...out.slides.slice(0, at), { ...slide, section: out.slides[at].section ?? last }, ...out.slides.slice(at)] };
  }
  return out;
}

const stands = (fact, slide) => standsOn(fact, readPages([{ text: slide }]), 0) >= 0.5;

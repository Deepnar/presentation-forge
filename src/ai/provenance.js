import { extractClaims, flattenSlide, stems } from "./grounding.js";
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

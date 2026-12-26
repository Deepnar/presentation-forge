import { createHash } from "node:crypto";
import { mkdir, writeFile, readdir } from "node:fs/promises";
import path from "node:path";
import { deckSchema } from "./catalog.js";
import { validateDeck } from "../validate.js";
import { readCredits, writeCredits } from "../credits.js";
import { auditDeckFit } from "../v2-fit.js";
import { convertGeneratedDeck } from "../projects/legacy-conversion.js";
import { imagePages } from "../search.js";
import { pictureSearch } from "../../packages/model/picture.ts";

const UA = process.env.FORGE_IMAGE_UA
  ?? "PresentationForge/1.0 (presentation deck generator; +https://codeberg.org/presentation-forge)";

const COMMONS = "https://commons.wikimedia.org/w/api.php";
const OPENVERSE = "https://api.openverse.org/v1/images/";

const STOPWORDS = new Set([
  "a", "an", "the", "of", "for", "in", "on", "at", "to", "with", "and", "or",
  "showing", "shows", "that", "this", "its", "it", "as", "by", "from", "into",
  "is", "are", "be", "being", "over", "under", "between", "about", "via",
  "during", "after", "before", "near", "above", "below", "along", "through", "against", "across", "beside", "behind", "inside", "outside", "while",
]);

const PICTURE_KIND = new Set([
  "diagram", "photo", "photograph", "image", "picture", "illustration", "chart",
  "graphic", "graph", "visual", "view", "shot", "closeup", "render", "rendering",
  "artwork", "icon", "infographic", "schematic", "figure", "drawing", "sketch",
  "screenshot", "map",
]);

const FORMATS = [
  { ext: "png", mime: "image/png", magic: [0x89, 0x50, 0x4e, 0x47] },
  { ext: "jpg", mime: "image/jpeg", magic: [0xff, 0xd8, 0xff] },
  { ext: "gif", mime: "image/gif", magic: [0x47, 0x49, 0x46, 0x38] },
];

const MIN_BYTES = 8_000;
const MAX_BYTES = 8_000_000;
const MIN_WIDTH = 640;
const ASPECT = { min: 0.3, max: 3.5 };

export function licenceTier(code) {
  const c = String(code ?? "").trim().toLowerCase();
  if (!c) return null;
  if (/(^|[-_])nc([-_]|$)/.test(c) || /(^|[-_])nd([-_]|$)/.test(c)) return null;
  if (/^(cc0|pdm|pd|public[-_ ]?domain)/.test(c)) return 0;
  if (/^cc[-_]?by[-_]?sa/.test(c) || /^by[-_]?sa/.test(c)) return 2;
  if (/^cc[-_]?by/.test(c) || /^by(\b|[-_])/.test(c)) return 1;
  return null;
}

function plainText(html) {
  return String(html ?? "")
    .replace(/<[^>]*>/g, " ")
    .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"').replace(/&#0?39;|&apos;/g, "'").replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function queryTerms(description) {
  return String(description ?? "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s-]+/gu, " ")
    .split(/\s+/)
    .filter((w) => w.length > 1 && !STOPWORDS.has(w));
}

export function queryLadder(description) {
  const terms = queryTerms(description);
  if (!terms.length) return [];
  const subject = terms.filter((w) => !PICTURE_KIND.has(w));
  const ranked = [...(subject.length ? subject : terms)].sort((a, b) => b.length - a.length);
  const inOrder = (keep) => {
    const want = new Set(keep);
    return (subject.length ? subject : terms).filter((w) => want.has(w));
  };

  const rungs = [
    terms,
    subject,
    // The thing is named first and its setting after it: "tree canopy over a
    // city street" is a tree canopy before it is anything else.
    ...(subject.length > 3 ? [subject.slice(0, 3), subject.slice(0, 2)] : []),
    inOrder(ranked.slice(0, 2)),
  ];

  const seen = new Set();
  const out = [];
  for (const r of rungs) {
    const q = r.join(" ").trim();
    if (!q || seen.has(q)) continue;
    seen.add(q);
    out.push(q);
  }
  return out;
}

/** Forgets that a site asked to be left alone. For tests. */
export const reopenPictureSites = () => { openverseShutUntil = 0; };

export function makeBudget({ openverse = 24 } = {}) {
  return { openverse, commons: 60, notes: [] };
}

// A run's own signal says when it is stopped, not that a site has gone quiet.
const within = (signal, ms) => (signal ? AbortSignal.any([signal, AbortSignal.timeout(ms)]) : AbortSignal.timeout(ms));
const WAIT_MOST = 5_000, BUSY_WAITS = [1_000, 2_500, 5_000];
// Until when Openverse has said it will not answer: its free day is ten
// searches, and it then asks for a wait of hours.
let openverseShutUntil = 0;

async function getJSON(url, { headers = {}, signal, retries = 2 } = {}) {
  for (let attempt = 0; ; attempt++) {
    let res;
    try {
      res = await fetch(url, {
        headers: { "User-Agent": UA, Accept: "application/json", ...headers },
        signal: within(signal, 20_000),
      });
    } catch (err) {
      if (attempt >= retries || signal?.aborted) return { error: String(err?.message ?? err) };
      await new Promise((r) => setTimeout(r, 400 * (attempt + 1)));
      continue;
    }
    if ((res.status >= 500 || res.status === 429) && attempt < retries) {
      const after = Number(res.headers.get("retry-after")) * 1000;
      if (after > WAIT_MOST) return { error: `HTTP ${res.status}`, headers: res.headers, shutFor: after };
      await new Promise((r) => setTimeout(r, after > 0 ? after : 600 * (attempt + 1)));
      continue;
    }
    if (!res.ok) return { error: `HTTP ${res.status}`, headers: res.headers };
    try {
      const body = await res.json();
      // Commons says it is too busy in an answer that is otherwise a success.
      const busy = /busy|ratelimited|maxlag/.test(body?.error?.code ?? "");
      if (busy && attempt < BUSY_WAITS.length && !signal?.aborted) { await new Promise((r) => setTimeout(r, BUSY_WAITS[attempt])); continue; }
      return body?.error ? { error: String(body.error.code ?? "refused"), headers: res.headers } : { body, headers: res.headers };
    } catch (err) {
      return { error: `bad JSON: ${String(err?.message ?? err)}` };
    }
  }
}

async function commonsSearch(query, { signal, budget }) {
  if (budget.commons <= 0) return [];
  budget.commons--;
  const params = new URLSearchParams({
    action: "query", format: "json", origin: "*",
    generator: "search", gsrsearch: query, gsrnamespace: "6", gsrlimit: "12",
    prop: "imageinfo", iiprop: "url|size|mime|extmetadata", iiurlwidth: "1600",
  });
  const { body, error } = await getJSON(`${COMMONS}?${params}`, { signal });
  if (error || !body) {
    if (error) budget.notes.push(`commons "${query}": ${error}`);
    return [];
  }
  const pages = body.query?.pages ?? {};
  const out = [];
  for (const page of Object.values(pages)) {
    const info = page.imageinfo?.[0];
    // A scanned book has a picture of its first page.
    if (!info || /pdf|djvu/i.test(info.mime ?? "")) continue;
    const em = info.extmetadata ?? {};
    const code = em.License?.value ?? "";
    const tier = licenceTier(code);
    if (tier === null) continue;
    const src = info.thumburl || info.url;
    if (!src) continue;
    const width = info.thumbwidth || info.width;
    const height = info.thumbheight || info.height;
    out.push({
      src,
      source: "wikimedia-commons",
      title: plainText(page.title).replace(/^File:/, "").replace(/\.[a-z0-9]+$/i, ""),
      creator: plainText(em.Artist?.value) || null,
      licence: plainText(em.LicenseShortName?.value) || code,
      licence_code: code,
      licence_url: em.LicenseUrl?.value ?? null,
      attribution_required: tier > 0,
      landing: info.descriptionurl ?? `https://commons.wikimedia.org/wiki/${encodeURIComponent(page.title)}`,
      about: plainText([em.ImageDescription?.value, String(em.Categories?.value ?? "").replaceAll("|", ", ")].filter(Boolean).join(". ")).slice(0, 600),
      width, height, tier, query,
    });
  }
  return out;
}

async function openverseSearch(query, { signal, budget, any = false }) {
  if (budget.openverse <= 0 || Date.now() < openverseShutUntil) return [];
  budget.openverse--;
  const params = new URLSearchParams({
    q: query, page_size: "20",
    ...(any ? {} : { license_type: "commercial,modification" }),
  });
  const token = process.env.OPENVERSE_API_TOKEN;
  const { body, error, headers, shutFor } = await getJSON(`${OPENVERSE}?${params}`, {
    signal,
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (shutFor) openverseShutUntil = Date.now() + shutFor;
  const left = Number(headers?.get?.("x-ratelimit-available-anon_sustained"));
  if (Number.isFinite(left) && left < 20 && !token) budget.openverse = 0;
  if (error || !body) {
    if (error) budget.notes.push(`openverse "${query}": ${error}`);
    return [];
  }
  const out = [];
  for (const r of body.results ?? []) {
    const tier = licenceTier(r.license);
    if (tier === null && !any) continue;
    if (!r.url) continue;
    out.push({
      src: r.url,
      source: r.source ? `openverse/${r.source}` : "openverse",
      title: r.title ?? null,
      creator: r.creator ?? null,
      licence: [r.license, r.license_version].filter(Boolean).join(" ").toUpperCase(),
      licence_code: r.license,
      licence_url: r.license_url ?? null,
      attribution: r.attribution ?? null,
      attribution_required: tier > 0,
      landing: r.foreign_landing_url ?? null,
      about: (r.tags ?? []).map((t) => t?.name).filter(Boolean).join(", ").slice(0, 600),
      width: r.width, height: r.height, tier, query,
    });
  }
  return out;
}

function usable(c) {
  if (c.width && c.width < MIN_WIDTH) return false;
  if (c.width && c.height) {
    const a = c.width / c.height;
    if (a < ASPECT.min || a > ASPECT.max) return false;
  }
  return true;
}

export function rankCandidates(list) {
  return [...list].filter(usable).sort((a, b) => {
    if (a.tier !== b.tier) return a.tier - b.tier;
    return (b.width ?? 0) - (a.width ?? 0);
  });
}

function sniff(buf) {
  return FORMATS.find((f) => f.magic.every((b, i) => buf[i] === b)) ?? null;
}

async function download(src, absNoExt, { signal }) {
  let res;
  try {
    res = await fetch(src, {
      headers: { "User-Agent": UA, Accept: "image/*" },
      redirect: "follow",
      signal: within(signal, 30_000),
    });
  } catch {
    return null;
  }
  if (!res.ok) return null;
  const len = Number(res.headers.get("content-length"));
  if (Number.isFinite(len) && len > MAX_BYTES) return null;
  let buf;
  try {
    buf = Buffer.from(await res.arrayBuffer());
  } catch {
    return null;
  }
  if (buf.length < MIN_BYTES || buf.length > MAX_BYTES) return null;
  const fmt = sniff(buf);
  if (!fmt) return null;
  const abs = `${absNoExt}.${fmt.ext}`;
  await mkdir(path.dirname(abs), { recursive: true });
  await writeFile(abs, buf);
  return { abs, ext: fmt.ext, bytes: buf.length };
}

const key = (s) => createHash("sha256").update(s).digest("hex").slice(0, 12);

async function cached(dir, k) {
  try {
    const files = await readdir(dir);
    return files.find((f) => f.startsWith(`${k}.`) && f !== `${k}.json`) ?? null;
  } catch {
    return null;
  }
}

function stem(term) {
  const t = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  if (t.length > 4 && /(?:es)$/.test(t)) return t.slice(0, -2);
  if (t.length > 3 && /s$/.test(t)) return t.slice(0, -1);
  return t;
}

export function subjectMatches(candidate, terms) {
  if (!terms.length) return 1;                 // nothing to judge against
  const text = [candidate?.title, candidate?.about, candidate?.attribution, candidate?.creator]
    .filter(Boolean).join(" ").toLowerCase();
  if (!text.trim()) return 0;
  return terms.filter((t) => new RegExp(`\\b${stem(t)}`).test(text)).length;
}

// Right by its words and wrong for the room, unless the talk is about it.
const GRIM = /\b(?:cemeter|crematori|grave(?:s|yard|stone)?\b|tomb|funeral|corpse|dead bod|autops|execution|massacre|nude|naked)/i;

export function rankBySubject(list, terms) {
  if (!terms.length) return [...list];
  const floor = Math.min(3, Math.max(2, Math.ceil(terms.length * 0.6)));
  return list
    .filter((c) => !GRIM.test(`${c?.title ?? ""} ${c?.about ?? ""}`) || GRIM.test(terms.join(" ")))
    .map((c) => ({ c, n: subjectMatches(c, terms) }))
    .filter((x) => x.n >= floor || (terms.length > 3 && subjectMatches(x.c, terms.slice(0, 2)) === 2))
    .sort((a, b) => b.n - a.n)
    .map((x) => x.c);
}

/**
 * What a model is asked before a picture is taken. A title says where a
 * photographer stood: "Under the Tree Canopy" was a squirrel.
 */
export function pictureChoice(description, candidates, topic = "") {
  return {
    schema: { type: "object", required: ["pick"], properties: { pick: { type: "integer", minimum: 0, maximum: candidates.length } } },
    messages: [
      { role: "system", content: [
        "Pick the photograph for a slide from what an archive says of each. It has to show what",
        "is wanted as its main subject, so that everybody in the room sees why it is there.",
        "Answer with its number, or 0 when none does. A slide without a picture is better than",
        "one with the wrong picture.",
      ].join("\n") },
      { role: "user", content: `TOPIC OF THE TALK\n${topic}\n\nWANTED\n${description}\n\nTHE PHOTOGRAPHS\n${candidates.map((c, i) => `${i + 1}. ${c.title ?? "Untitled"}. ${(c.about ?? "").slice(0, 220)}`).join("\n")}` },
    ],
  };
}

const LOOKS_MOST = 2;

/** `choose` is given the likely pictures and says which one, -1 for none of them, or null when it cannot say. */
export async function supplyImage(description, deckDir, { signal, budget = makeBudget(), choose = null } = {}) {
  const ladder = queryLadder(description);
  if (!ladder.length) return null;
  const autoDir = path.join(deckDir, "assets", "auto");
  const k = key(`${path.basename(deckDir)}:${ladder[0]}`);

  const hit = await cached(autoDir, k);
  if (hit) {
    const rel = `assets/auto/${hit}`;
    const known = (await readCredits(deckDir)).find((c) => c.file === rel) ?? null;
    return { rel, credit: known, cachedFile: true };
  }

  const subject = queryTerms(description).filter((w) => !PICTURE_KIND.has(w)), seen = new Set();
  let looks = 0;

  for (const query of ladder) {
    let candidates = await commonsSearch(query, { signal, budget });
    if (!rankCandidates(candidates).length) {
      candidates = candidates.concat(await openverseSearch(query, { signal, budget }));
    }
    let likely = rankBySubject(rankCandidates(candidates), subject).filter((c) => !seen.has(c.src)).slice(0, choose ? 8 : 4);
    if (choose && likely.length && looks < LOOKS_MOST) {
      looks++;
      const pick = await choose(description, likely);
      for (const c of likely) seen.add(c.src);
      if (pick === -1) continue;
      if (likely[pick]) likely = [likely[pick], ...likely.filter((_, i) => i !== pick && pick == null)];
    } else if (choose && looks) continue;
    for (const c of likely) {
      const got = await download(c.src, path.join(autoDir, k), { signal });
      if (!got) continue;
      return {
        rel: `assets/auto/${path.basename(got.abs)}`,
        credit: {
          file: `assets/auto/${path.basename(got.abs)}`,
          query, description: String(description ?? "").trim(),
          title: c.title, creator: c.creator,
          licence: c.licence, licence_code: c.licence_code, licence_url: c.licence_url,
          attribution: c.attribution ?? null,
          attribution_required: c.attribution_required,
          source: c.source, landing: c.landing,
          width: c.width ?? null, height: c.height ?? null, bytes: got.bytes,
          fetched: new Date().toISOString(),
        },
      };
    }
  }
  return null;
}

const _imageSeats = new Map();

export async function imageSeat(type) {
  if (_imageSeats.has(type)) return _imageSeats.get(type);
  const schema = await deckSchema();
  const rule = schema.definitions.slide.allOf?.find((r) => {
    const t = r.if?.properties?.type;
    return t?.const === type || (Array.isArray(t?.enum) && t.enum.includes(type));
  });
  const props = rule?.then?.properties ?? {};
  const required = new Set(rule?.then?.required ?? []);
  const seat = props.image && !required.has("image") ? "image" : null;
  _imageSeats.set(type, seat);
  return seat;
}

/** Whether a picture can stand beside this slide, asked of the layout itself. */
export async function holdsPicture(slide) {
  try {
    const { dropped } = await convertGeneratedDeck({ title: "Picture", slides: [{ ...slide, section: undefined, picture: { shows: "Picture" } }] });
    return !dropped.some((d) => d.path.endsWith(".picture"));
  } catch { return false; }
}

/** The slide with a picture in it: in the layout's own place for one, or beside whatever it shows. */
export async function seatImage(slide, rel, shows = "", ratio = null) {
  const seat = await imageSeat(slide.type);
  if (seat) return { ...slide, [seat]: rel };
  if (!await holdsPicture(slide)) return null;
  return { ...slide, picture: { ...(slide.picture?.side ? { side: slide.picture.side } : {}), src: rel, ...(ratio ? { ratio: Math.round(ratio * 100) / 100 } : {}), ...(shows ? { shows: shows.slice(0, 300) } : {}) } };
}

const NOTE = /^[ \t]*\[image\][ \t]*([^\n]*)\r?\n?/gim;

function imageNote(slide) {
  NOTE.lastIndex = 0;
  const m = NOTE.exec(String(slide.notes ?? ""));
  return m ? m[1].trim() : null;
}

function withoutNote(notes) {
  const left = String(notes ?? "").replace(NOTE, "").trim();
  return left || undefined;
}

const FRAME = /^\[image\]\s*/i;

/** What an unfilled frame asks for, or null for a slide with none. */
export const frameAsks = (slide) => (FRAME.test(slide?.image ?? "") ? slide.image.replace(FRAME, "") : slide?.picture && !slide.picture.src ? slide.picture.shows ?? "" : null);

const linkOf = ({ url, title, by, licence, site }) => Object.fromEntries(Object.entries({ url, title: title?.slice(0, 200), by: by?.slice(0, 120), licence: licence?.slice(0, 80), site: site?.slice(0, 80) }).filter(([, v]) => v));
const webAddress = (url) => { try { const u = new URL(url); return /^https?:$/.test(u.protocol) && u.href.length <= 1000 ? u : null; } catch { return null; } };

/**
 * A picture that shows what was asked for and may not be put on the slide as
 * it is: where it can be seen, for the person to judge, ask for or take
 * themselves. Any site will do, free to use or not, for it is only named and
 * nothing of it is fetched; with none about the subject it is a search.
 */
export async function findPictureLink(description, { signal, budget = makeBudget(), pages = imagePages } = {}) {
  const subject = queryTerms(description).filter((w) => !PICTURE_KIND.has(w));
  if (!subject.length) return null;
  for (const query of queryLadder(description)) {
    const licensed = await openverseSearch(query, { signal, budget, any: true });
    const found = await pages(query, { signal }).catch(() => []);
    const best = rankBySubject([...licensed.filter(usable), ...found].filter((c) => webAddress(c.landing)), subject)[0];
    if (best) return linkOf({ url: best.landing, title: best.title, by: best.creator, licence: best.licence, site: webAddress(best.landing).hostname.replace(/^www\./, "") });
  }
  return null;
}

/**
 * A picture asked for and not found becomes an empty frame where it would
 * stand, saying what belongs in it and where one can be seen, so the person
 * can put it there. A slide its words fill keeps the request with its notes.
 */
export async function frameUnfilled(deck, { links = new Map(), audit = auditDeckFit } = {}) {
  const slides = [...deck.slides], framed = new Set(), keep = (index, notes, asked) => {
    const link = links.get(index) ?? pictureSearch(asked);
    return [withoutNote(notes), `To add: a picture of ${asked}${links.has(index) ? ` (one is at ${link.url})` : ` (look for one: ${link.url})`}.`].filter(Boolean).join("\n\n");
  };
  for (const [index, slide] of slides.entries()) {
    const asked = imageNote(slide), link = links.get(index) ?? (asked && !/^put /i.test(asked) ? pictureSearch(asked) : undefined);
    if (!asked) continue;
    const seat = await imageSeat(slide.type), shows = /^put /i.test(asked) ? asked : `Put a picture here: ${asked}`;
    const { notes, ...rest } = slide, left = withoutNote(notes);
    const clean = { ...rest, ...(left ? { notes: left } : {}) };
    if (seat ? slide[seat] : slide.picture?.src) { slides[index] = clean; continue; }
    if (seat) slides[index] = { ...clean, [seat]: `[image] ${shows}`, ...(link ? { picture: { link } } : {}) };
    else if (await holdsPicture(slide)) { slides[index] = { ...clean, picture: { shows: shows.slice(0, 300), ...(link ? { link } : {}) } }; framed.add(index); }
    else slides[index] = { ...slide, notes: keep(index, notes, asked) };
  }
  if (framed.size) {
    const [before, after] = [await crowding(deck, audit), await crowding({ ...deck, slides }, audit)];
    for (const index of framed) if (after[index] > before[index]) slides[index] = { ...deck.slides[index], notes: keep(index, deck.slides[index].notes, imageNote(deck.slides[index])) };
  }
  return slides.some((s, i) => s !== deck.slides[i]) ? { ...deck, slides } : deck;
}

/** The deck of somebody who wants no pictures looked for: only what is theirs to put in is asked for. */
export const withoutPictureWishes = (deck) => ({ ...deck, slides: deck.slides.map((slide) => {
  if (!imageNote(slide)) return slide;
  const { notes, ...rest } = slide, left = withoutNote(notes);
  return left ? { ...rest, notes: left } : rest;
}) });

// Per slide, how much of its text the editor's layouts cannot seat, or move
// to the notes to make room, over the covering themes. A slide the editor
// cannot take at all is the most crowded of any.
async function crowding(deck, audit) {
  const { slides, skipped = [] } = await audit(deck);
  const refused = new Set(skipped.map((s) => s.index));
  return slides.map((s) => refused.has(s.index) ? Infinity : s.findings.length + s.folded.length);
}

async function slideErrors(deck, index) {
  const { ok, errors } = await validateDeck(deck);
  if (ok) return [];
  const at = new RegExp(`/slides/${index}(?![0-9])`);
  return (errors ?? []).filter((e) => at.test(String(e)));
}

/**
 * What a model is asked when a slide has room for a picture and nobody said of
 * what. It shows no good answer: a small model gave the example back as its
 * own, and a talk on heatwaves opened with buses charging at a depot.
 */
export function pictureQuestion(slide, topic) {
  const said = [slide.title, slide.headline, slide.subtitle, ...(slide.points ?? []), ...(slide.bullets ?? [])].map((x) => (typeof x === "string" ? x : x?.text ?? "")).filter(Boolean);
  return {
    schema: { type: "object", required: ["subject"], properties: { subject: { type: "string", minLength: 12, maxLength: 60 } } },
    messages: [
      { role: "system", content: [
        "Name the PHOTOGRAPH that would illustrate this slide of a talk.",
        "Three to six words: a physical thing the talk is about, and the place it is in or what",
        "it is doing. Somebody who knows only the topic has to see at once why it is there.",
        "Every word is literal and concrete. One word alone is a category, not a photograph, and",
        "a figure of speech is not one either.",
        "Never name a brand, a product or a model number: no photograph in a public archive is",
        "labelled with one. Say what the thing IS.",
      ].join("\n") },
      { role: "user", content: `TOPIC OF THE TALK\n${topic}\n\nTHE SLIDE\n${said.join("\n").slice(0, 400)}` },
    ],
  };
}

// What an "Every slide" leaves alone: a list of sources is not looked at.
const PLAIN_TYPES = new Set(["references", "bibliography", "data-source", "agenda"]);

/**
 * The requests for pictures a deck of this many has. A few: the cover's and
 * one more for every six slides, taken evenly over the talk. Every slide:
 * one more for each that has room and did not ask, described by `describe`.
 */
export async function pictureWishes(deck, amount, describe = null) {
  const asks = deck.slides.map((s, i) => (imageNote(s) ? i : -1)).filter((i) => i >= 0);
  if (amount === "few") {
    const most = Math.max(1, Math.round(deck.slides.length / 6));
    if (asks.length <= most) return deck;
    const keep = new Set(Array.from({ length: most }, (_, k) => asks[Math.floor((k + 0.5) * asks.length / most)]));
    const { slides } = withoutPictureWishes(deck);
    return { ...deck, slides: deck.slides.map((s, i) => (keep.has(i) ? s : slides[i])) };
  }
  if (amount !== "all" || !describe) return deck;
  const slides = [...deck.slides];
  for (const [i, slide] of slides.entries()) {
    const seat = await imageSeat(slide.type);
    if (imageNote(slide) || PLAIN_TYPES.has(slide.type) || slide.picture || (seat ? slide[seat] : !await holdsPicture(slide))) continue;
    const shows = (await describe(slide, i))?.trim();
    if (shows) slides[i] = { ...slide, notes: [slide.notes, `[image] ${shows}`].filter(Boolean).join("\n\n") };
  }
  return { ...deck, slides };
}

export async function supplyDeckImages(deck, deckDir, { signal, budget = makeBudget(), onProgress, audit = auditDeckFit, describeSeat = null, choose = null, pages = null, amount = "auto" } = {}) {
  deck = await pictureWishes(deck, amount, describeSeat);
  const wanted = [];
  for (const [index, slide] of deck.slides.entries()) {
    const description = imageNote(slide);
    if (description) { wanted.push({ index, description }); continue; }
    const seat = await imageSeat(slide.type);
    // A cover says what the talk is about at a glance; any other slide has a
    // picture where its point asks for one.
    if ((seat ? !slide[seat] && amount !== "few" : slide.type === "title" && !slide.picture) && describeSeat) {
      const description = (await describeSeat(slide, index))?.trim();
      if (description) wanted.push({ index, description, fromSeat: true });
    }
  }
  if (!wanted.length) return { deck, asked: deck, supplied: [], skipped: [], credits: [], notes: [] };

  let out = deck;
  const supplied = [];
  const skipped = [];
  const credits = [];

  for (const [n, { index, description, fromSeat }] of wanted.entries()) {
    onProgress?.({ index, description, done: n, total: wanted.length });
    const slide = out.slides[index];
    const probe = await seatImage(slide, "assets/auto/probe.png", description);
    if (!probe) {
      skipped.push({ index, description, optional: fromSeat, reason: `type "${slide.type}" cannot carry an image without losing content` });
      continue;
    }

    const found = await supplyImage(description, deckDir, { signal, budget, choose });
    if (!found) {
      skipped.push({ index, description, optional: fromSeat, reason: "no freely-licenced image found", ...(fromSeat ? {} : { link: await findPictureLink(description, { signal, budget, ...(pages ? { pages } : {}) }) }) });
      continue;
    }

    const seated = await seatImage(slide, found.rel, description, found.credit?.width && found.credit?.height ? found.credit.width / found.credit.height : null);
    if (!seated) {
      skipped.push({ index, description, optional: fromSeat, reason: "could not be seated" });
      continue;
    }
    seated.notes = withoutNote(seated.notes);
    if (seated.notes === undefined) delete seated.notes;

    const next = { ...out, slides: out.slides.map((s, i) => (i === index ? seated : s)) };
    const beforeErrs = await slideErrors(out, index);
    const afterErrs = await slideErrors(next, index);
    if (afterErrs.length > beforeErrs.length) {
      skipped.push({ index, description, optional: fromSeat, reason: `promotion to ${seated.type} did not validate` });
      continue;
    }
    out = next;
    supplied.push({
      index, rel: found.rel, description, type: seated.type, from: slide.type,
      credit: found.credit ?? null, was: slide,
    });
  }

  if (supplied.length) {
    const [before, after] = [await crowding(deck, audit), await crowding(out, audit)];
    const worse = supplied.filter(({ index }) => after[index] > before[index]);
    if (worse.length) {
      const revert = new Map(worse.map((w) => [w.index, w.was]));
      out = { ...out, slides: out.slides.map((sl, i) => revert.get(i) ?? sl) };
      for (const w of worse) {
        skipped.push({
          index: w.index, description: w.description,
          reason: "the picture would not leave room for the slide's own words",
        });
      }
      const dropped = new Set(worse.map((w) => w.index));
      for (let i = supplied.length - 1; i >= 0; i--) {
        if (dropped.has(supplied[i].index)) supplied.splice(i, 1);
      }
    }
  }

  for (const { index, credit } of supplied) {
    if (credit) credits.push({ ...credit, slide: index + 1 });
  }
  await writeCredits(deckDir, credits);
  return {
    deck: out, asked: out,
    supplied: supplied.map(({ was: _was, credit: _credit, ...rest }) => rest),
    skipped, credits, notes: budget.notes,
  };
}

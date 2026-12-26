// What a person named to be read: links, papers by number, papers by title.
// Theirs come before anything a search finds, and one that cannot be read is
// said, never passed over: the work would claim to stand on it.
import http from "node:http";
import https from "node:https";
import { lookup } from "node:dns";
import { isIP } from "node:net";
import { promisify } from "node:util";
import { brotliDecompress, gunzip, inflate } from "node:zlib";
import { articleFrom, search } from "../search.js";
import { paperFullTexts, searchPapers } from "../papers.js";
import { extractFile } from "../projects/file-extract.js";
import { isInside } from "../connection.js";
import { isHosted } from "../cloud.js";
import { jaccard } from "./coherence.js";

export const READINGS_MOST = 12;
const BYTES_MOST = 20 * 1024 * 1024, HOPS_MOST = 5, LATE = 20_000, WORDS_LEAST = 40;
const UA = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126 Safari/537.36";

const LINK = /\bhttps?:\/\/[^\s<>"'`]+/gi;
const DOI = /\b(?:doi:?\s*)?(10\.\d{4,9}\/[^\s<>"'`]+)/gi;
const ARXIV = /\barxiv:\s*(\d{4}\.\d{4,5})(?:v\d+)?\b/gi;
const trimmed = (link) => { let l = link.replace(/[.,;:!?'"]+$/, ""); while (/[)\]]$/.test(l) && !/[([]/.test(l)) l = l.slice(0, -1).replace(/[.,;:!?]+$/, ""); return l; };

/** The links and paper numbers in what somebody wrote, as they wrote them. */
export function readingsIn(words) {
  const text = String(words ?? ""), links = [...text.matchAll(LINK)].map((m) => trimmed(m[0]));
  const rest = text.replace(LINK, " ");
  return [...new Set([...links, ...[...rest.matchAll(DOI)].map((m) => trimmed(m[1])), ...[...rest.matchAll(ARXIV)].map((m) => `arXiv:${m[1]}`)])].slice(0, READINGS_MOST);
}

/** The address a reading stands at, or null when it is a title. */
export function addressOf(reading) {
  const said = String(reading ?? "").trim();
  const arxiv = /^(?:arxiv:\s*|https?:\/\/(?:www\.)?arxiv\.org\/(?:abs|pdf|html)\/)(\d{4}\.\d{4,5}(?:v\d+)?)(?:\.pdf)?$/i.exec(said);
  if (arxiv) return `https://arxiv.org/pdf/${arxiv[1]}`;
  if (/^(?:doi:?\s*)?10\.\d{4,9}\/\S+$/i.test(said)) return `https://doi.org/${said.replace(/^doi:?\s*/i, "")}`;
  if (/^https?:\/\/\S+$/i.test(said)) return said;
  return /^(?:www\.)?[\w-]+(?:\.[\w-]+)+\/\S*$/i.test(said) || /^www\.\S+$/i.test(said) ? `https://${said}` : null;
}

const DOI_ONLY = /^(?:doi:?\s*|https?:\/\/(?:dx\.)?doi\.org\/)?(10\.\d{4,9}\/\S+)$/i;
const refuse = (why) => Object.assign(new Error(why), { why });
const NOT_PUBLIC = "it is not an address on the public web";

// The address is checked as it is connected to, so a name that answers with
// a public one first and a private one after gains nothing.
const publicOnly = (host, options, done) => lookup(host, { ...options, all: true }, (err, found) => {
  if (err) return done(err);
  if (found.some((a) => isInside(a.address))) return done(refuse(NOT_PUBLIC));
  return options.all ? done(null, found) : done(null, found[0].address, found[0].family);
});

function get(address, { hosted, signal, as = UA }) {
  const url = new URL(address);
  if (!/^https?:$/.test(url.protocol)) throw refuse(NOT_PUBLIC);
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (hosted && ((isIP(host) && isInside(host)) || (url.port && !["80", "443"].includes(url.port)))) throw refuse(NOT_PUBLIC);
  return new Promise((resolve, reject) => {
    const req = (url.protocol === "https:" ? https : http).get(url, {
      signal, ...(hosted ? { lookup: publicOnly } : {}),
      headers: { "User-Agent": as, Accept: "text/html,application/xhtml+xml,application/pdf,text/plain;q=0.9,*/*;q=0.5", "Accept-Encoding": "gzip, br" },
    }, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) { res.resume(); resolve({ next: new URL(res.headers.location, url).href }); return; }
      const parts = []; let size = 0;
      res.on("data", (d) => { size += d.length; if (size > BYTES_MOST) { req.destroy(); reject(refuse("it is too large to read")); } else parts.push(d); });
      res.on("end", () => resolve({ status: res.statusCode, type: res.headers["content-type"] ?? "", coded: res.headers["content-encoding"], bytes: Buffer.concat(parts) }));
      res.on("error", reject);
    });
    req.on("error", reject);
  });
}

const OPENS = { gzip: promisify(gunzip), br: promisify(brotliDecompress), deflate: promisify(inflate) };

/** One address read as text: a web page, a PDF or a document. Throws with the reason in plain words. */
export async function readLink(address, { hosted = isHosted(), signal } = {}) {
  const late = AbortSignal.timeout(LATE), both = signal ? AbortSignal.any([signal, late]) : late;
  let at = address, got = null;
  try {
    // Some sites turn a browser's name away and let a program in under its own.
    for (const as of [UA, "presentation-forge/1.0"]) {
      at = address; got = null;
      for (let hop = 0; hop <= HOPS_MOST && !got?.bytes; hop++) { got = await get(at, { hosted, signal: both, as }); if (got.next) at = got.next; }
      if (![403, 429].includes(got?.status)) break;
    }
  } catch (err) {
    if (signal?.aborted) throw err;
    throw refuse(err.why ?? (late.aborted ? "it took too long to answer" : err.code === "ENOTFOUND" ? "there is no such site" : "the site did not answer"));
  }
  if (!got?.bytes) throw refuse("it keeps sending readers somewhere else");
  if ([401, 402, 403, 429, 451].includes(got.status)) throw refuse("the site does not let the app read it");
  if (got.status === 404 || got.status === 410) throw refuse("there is no page there");
  if (got.status >= 400) throw refuse("the site answered with an error");
  const bytes = OPENS[got.coded] ? await OPENS[got.coded](got.bytes, { maxOutputLength: BYTES_MOST }).catch(() => { throw refuse("it could not be read"); }) : got.bytes;
  const file = decodeURIComponent(new URL(at).pathname.split("/").at(-1) || "").slice(0, 120);
  let page, web = false;
  if (/html/i.test(got.type) || /^\s*<(?:!doctype html|html)/i.test(bytes.subarray(0, 300).toString("latin1"))) { web = true; page = articleFrom(new TextDecoder("utf-8").decode(bytes), at); }
  else {
    const read = await extractFile(bytes, /text\/plain/i.test(got.type) ? "page.txt" : file || "file").catch(() => null);
    page = read ? { url: at, title: titleIn(read.text) || file, text: read.text } : null;
  }
  const words = String(page?.text ?? "").split(/\s+/).filter(Boolean).length;
  if (words < WORDS_LEAST) throw refuse("there is hardly any text on it to read");
  return { url: address, title: page.title, text: page.text, words, web };
}

// A paper opens with its title, over one line or two.
const titleIn = (text) => String(text).split("\n").map((l) => l.replace(/\s+/g, " ").trim()).find((l) => l.length >= 12 && l.length <= 200 && /\p{L}{3}/u.test(l) && !/^(?:arxiv|doi|https?:|vol\b|published|proceedings|journal|copyright|provided)/i.test(l)) ?? "";

// Every word counts: "Attention Is All You Need Until You Need Retention" is
// another paper than the one it is named after.
const SAME_TITLE = 0.8;
const wordsOf = (t) => new Set(String(t ?? "").toLowerCase().normalize("NFKD").replace(/\p{M}/gu, "").match(/[\p{L}\p{N}]+/gu) ?? []);
const alike = (a, b) => jaccard(wordsOf(a), wordsOf(b));

/** "Deep Learning by LeCun, Bengio and Hinton": the title, and who has to have written it. */
export function titleAndAuthors(said) {
  const cut = /^(.{4,}?)[\s,(]+by\s+((?:\p{Lu}[\p{L}.'’-]*(?:,\s*|\s+and\s+|\s*&\s*|\s+)?(?:et al\.?)?)+)[).]*$/u.exec(String(said).trim());
  const names = [...wordsOf(cut?.[2])].filter((w) => w.length > 2 && !["and"].includes(w));
  return names.length ? { title: cut[1].replace(/^["'“‘]|["'”’]$/g, "").trim(), authors: names } : { title: String(said).replace(/^["'“‘]|["'”’.]+$/g, "").trim(), authors: [] };
}

// OpenAlex knows where a paper stands open, which its publisher does not say.
async function openWorks({ title, doi }) {
  const fields = "select=id,title,doi,authorships,locations,abstract_inverted_index";
  const url = doi ? `https://api.openalex.org/works/doi:${encodeURIComponent(doi)}?${fields}` : `https://api.openalex.org/works?filter=title.search:${encodeURIComponent(title.replace(/[,:|"()]+/g, " "))}&per-page=8&${fields}`;
  try {
    const res = await fetch(url, { headers: { "User-Agent": "presentation-forge/1.0" }, signal: AbortSignal.timeout(12_000) });
    if (!res.ok) return [];
    const body = await res.json();
    return (doi ? [body] : body.results ?? []).filter((w) => w.title).map((w) => ({
      title: w.title.replace(/<[^>]+>/g, ""), url: w.doi ?? w.locations?.[0]?.landing_page_url ?? w.id, authors: (w.authorships ?? []).map((a) => a.author?.display_name ?? ""),
      open: [...new Set((w.locations ?? []).filter((l) => l.is_oa).flatMap((l) => [l.pdf_url, l.landing_page_url]).filter(Boolean))],
      abstract: Object.entries(w.abstract_inverted_index ?? {}).flatMap(([word, places]) => places.map((p) => [p, word])).sort((a, b) => a[0] - b[0]).map(([, word]) => word).join(" "),
    }));
  } catch { return []; }
}

// Fewer words than this are a page about a paper, not the paper.
const WHOLE = 1500;
async function openCopy(works, { hosted, signal }) {
  for (const w of works.slice(0, 3)) for (const url of w.open.slice(0, 4)) {
    const page = await readLink(url, { hosted, signal }).catch(() => null);
    if (page?.words >= WHOLE) return { ...page, url: w.url ?? page.url, title: w.title };
  }
  return null;
}

/** A paper by its number: at its publisher, else wherever a copy stands open. */
async function readDoi(doi, options) {
  const page = await readLink(`https://doi.org/${doi}`, options).catch((err) => { if (options.signal?.aborted) throw err; return { why: err.why }; });
  if (page.words >= WHOLE) return page;
  const [work] = await openWorks({ doi });
  if (work) {
    const copy = await openCopy([work], options) ?? await readTitle(work.authors[0] ? `${work.title} by ${work.authors[0]}` : work.title, options).catch(() => null);
    if (copy) return copy.part ? { ...copy, url: `https://doi.org/${doi}` } : copy;
  }
  if (page.text) return page;
  throw refuse(page.why ?? "it could not be read");
}

async function readTitle(said, { hosted, signal }) {
  const { title: name, authors } = titleAndAuthors(said);
  const wrote = (p) => !authors.length || [...wordsOf((p.authors ?? []).join(" "))].some((w) => authors.includes(w));
  const papers = (await searchPapers(name, { limit: 12, title: true, authors })).papers.filter(wrote);
  const [best] = papers.map((p) => ({ p, like: alike(p.title, name) })).sort((a, b) => b.like - a.like || (b.p.html ? 1 : 0) - (a.p.html ? 1 : 0));
  const found = best?.like >= SAME_TITLE ? papers.filter((p) => alike(p.title, name) >= best.like - 0.05) : [];
  for (const paper of found.filter((p) => p.html)) {
    const [full] = await paperFullTexts([paper], { top: 1 });
    if (full) return { url: paper.html.replace("/html/", "/abs/"), title: paper.title, text: full.text, words: full.words };
    const pdf = await readLink(paper.url, { hosted, signal }).catch(() => null);
    if (pdf) return { ...pdf, url: paper.html.replace("/html/", "/abs/"), title: paper.title };
  }
  // A copy its authors or their library put up for anybody.
  const works = (await openWorks({ title: name })).filter((w) => alike(w.title, name) >= SAME_TITLE && wrote(w));
  const copy = await openCopy(works, { hosted, signal });
  if (copy) return copy;
  // Somewhere on the open web, under the same name.
  const asks = [[name, ...authors].join(" "), `${name} pdf`];
  const results = (await Promise.all([search(asks[0], { limit: 15 }), search(asks[1], { limit: 15 }), search(name, { limit: 15, perHost: 10, categories: "science" })].map((p) => p.then((r) => r.results, () => [])))).flat();
  const same = results.filter((r, i) => namedIn(r.title, name) && results.findIndex((o) => o.url === r.url) === i);
  let about = null;
  for (const r of same.slice(0, 6)) {
    const page = await readLink(r.url, { hosted, signal }).catch(() => null);
    // A page that only lists the paper is not the paper.
    if (page && page.words >= WHOLE && (!authors.length || authors.some((a) => wordsOf(page.text.slice(0, 6000)).has(a)))) {
      // A known paper is a document; a web page under its name is about it.
      if (!page.web || !(found.length || works.length)) return { ...page, title: page.web ? page.title || r.title : r.title };
      about ??= { ...page, title: page.title || r.title, part: "the paper itself is not open to read, so a page about it was" };
    }
  }
  if (about) return about;
  const abstract = [...found, ...works].map((p) => ({ p, text: String(p.abstract ?? "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim() })).find((a) => a.text.split(" ").length >= WORDS_LEAST);
  if (abstract) return { url: abstract.p.url, title: abstract.p.title, text: abstract.text, words: abstract.text.split(" ").length, part: "only its summary is open to read" };
  throw refuse(found.length || works.length ? "it exists, but its text is not open to read" : "nothing was found under that name");
}

// A page's title carries its site beside the paper's own: "[1706.03762] Attention Is All You Need | arXiv".
const namedIn = (title, name) => [title, ...String(title).split(/\s+[|–—-]\s+|\]\s*/)].some((part) => alike(part, name) >= SAME_TITLE);

/**
 * Every reading, in the order given: `pages` read, and `unread` with the
 * reason for each that was not, or was only in part.
 */
export async function readNamed(readings, { hosted = isHosted(), signal, onProgress } = {}) {
  const list = [...new Set((readings ?? []).map((r) => String(r).trim()).filter(Boolean))].slice(0, READINGS_MOST);
  const out = new Array(list.length); let next = 0, done = 0;
  const work = async () => {
    while (next < list.length) {
      const i = next++, asked = list[i], address = addressOf(asked);
      try { out[i] = { asked, page: await (DOI_ONLY.test(asked) ? readDoi(DOI_ONLY.exec(asked)[1], { hosted, signal }) : address ? readLink(address, { hosted, signal }) : readTitle(asked, { hosted, signal })) }; }
      catch (err) { if (signal?.aborted) throw err; out[i] = { asked, why: err.why ?? "it could not be read" }; }
      onProgress?.({ done: ++done, total: list.length, name: out[i].page?.title || asked });
    }
  };
  await Promise.all(Array.from({ length: Math.min(3, list.length) }, work));
  const seen = new Set();
  return {
    pages: out.filter((o) => o.page && !seen.has(o.page.url) && seen.add(o.page.url)).map(({ page: { part, web, ...page } }) => ({ ...page, chosen: true })),
    unread: out.filter((o) => o.why || o.page.part).map((o) => ({ asked: o.asked, why: o.why ?? o.page.part, ...(o.page ? { part: true } : {}) })),
  };
}

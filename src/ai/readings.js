// What a person named to be read: links, papers by number, papers by title.
// Theirs come before anything a search finds, and one that cannot be read is
// said, never passed over: the work would claim to stand on it.
import http from "node:http";
import https from "node:https";
import { lookup } from "node:dns";
import { isIP } from "node:net";
import { promisify } from "node:util";
import { brotliDecompress, gunzip, inflate } from "node:zlib";
import { articleFrom, researchQuery } from "../search.js";
import { paperFullTexts, searchPapers } from "../papers.js";
import { extractFile } from "../projects/file-extract.js";
import { isInside } from "../connection.js";
import { isHosted } from "../cloud.js";
import { jaccard } from "./coherence.js";

export const READINGS_MOST = 12;
const BYTES_MOST = 20 * 1024 * 1024, HOPS_MOST = 5, LATE = 20_000, WORDS_LEAST = 40;
const UA = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126 Safari/537.36";

const LINK = /\bhttps?:\/\/[^\s<>"'`]+/gi;
const DOI = /\b(?:doi:\s*)?(10\.\d{4,9}\/[^\s<>"'`]+)/gi;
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
  if (/^(?:doi:\s*)?10\.\d{4,9}\/\S+$/i.test(said)) return `https://doi.org/${said.replace(/^doi:\s*/i, "")}`;
  if (/^https?:\/\/\S+$/i.test(said)) return said;
  return /^(?:www\.)?[\w-]+(?:\.[\w-]+)+\/\S*$/i.test(said) || /^www\.\S+$/i.test(said) ? `https://${said}` : null;
}

const refuse = (why) => Object.assign(new Error(why), { why });
const NOT_PUBLIC = "it is not an address on the public web";

// The address is checked as it is connected to, so a name that answers with
// a public one first and a private one after gains nothing.
const publicOnly = (host, options, done) => lookup(host, { ...options, all: true }, (err, found) => {
  if (err) return done(err);
  if (found.some((a) => isInside(a.address))) return done(refuse(NOT_PUBLIC));
  return options.all ? done(null, found) : done(null, found[0].address, found[0].family);
});

function get(address, { hosted, signal }) {
  const url = new URL(address);
  if (!/^https?:$/.test(url.protocol)) throw refuse(NOT_PUBLIC);
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (hosted && ((isIP(host) && isInside(host)) || (url.port && !["80", "443"].includes(url.port)))) throw refuse(NOT_PUBLIC);
  return new Promise((resolve, reject) => {
    const req = (url.protocol === "https:" ? https : http).get(url, {
      signal, ...(hosted ? { lookup: publicOnly } : {}),
      headers: { "User-Agent": UA, Accept: "text/html,application/xhtml+xml,application/pdf,text/plain;q=0.9,*/*;q=0.5", "Accept-Encoding": "gzip, br" },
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
    for (let hop = 0; hop <= HOPS_MOST && !got?.bytes; hop++) { got = await get(at, { hosted, signal: both }); if (got.next) at = got.next; }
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
  let page;
  if (/html/i.test(got.type) || /^\s*<(?:!doctype html|html)/i.test(bytes.subarray(0, 300).toString("latin1"))) page = articleFrom(new TextDecoder("utf-8").decode(bytes), at);
  else {
    const read = await extractFile(bytes, /text\/plain/i.test(got.type) ? "page.txt" : file || "file").catch(() => null);
    page = read ? { url: at, title: titleIn(read.text) || file, text: read.text } : null;
  }
  const words = String(page?.text ?? "").split(/\s+/).filter(Boolean).length;
  if (words < WORDS_LEAST) throw refuse("there is hardly any text on it to read");
  return { url: address, title: page.title, text: page.text, words };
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
  // Somewhere on the open web, under the same name.
  const web = await researchQuery([name, ...authors].join(" "), { limit: 5, read: 2, pick: (results) => results.filter((r) => namedIn(r.title, name) && (!authors.length || authors.some((a) => wordsOf(`${r.title} ${r.snippet}`).has(a)))) }).catch(() => ({ pages: [] }));
  if (web.pages[0]) return { url: web.pages[0].url, title: web.pages[0].title || name, text: web.pages[0].text, words: web.pages[0].words };
  const abstract = found.map((p) => ({ p, text: String(p.abstract ?? "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim() })).find((a) => a.text.split(" ").length >= WORDS_LEAST);
  if (abstract) return { url: abstract.p.url, title: abstract.p.title, text: abstract.text, words: abstract.text.split(" ").length, part: "only its summary is open to read" };
  throw refuse(found.length ? "it exists, but its text is not open to read" : "nothing was found under that name");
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
      try { out[i] = { asked, page: await (address ? readLink(address, { hosted, signal }) : readTitle(asked, { hosted, signal })) }; }
      catch (err) { if (signal?.aborted) throw err; out[i] = { asked, why: err.why ?? "it could not be read" }; }
      onProgress?.({ done: ++done, total: list.length, name: out[i].page?.title || asked });
    }
  };
  await Promise.all(Array.from({ length: Math.min(3, list.length) }, work));
  const seen = new Set();
  return {
    pages: out.filter((o) => o.page && !seen.has(o.page.url) && seen.add(o.page.url)).map(({ page: { part, ...page } }) => ({ ...page, chosen: true })),
    unread: out.filter((o) => o.why || o.page.part).map((o) => ({ asked: o.asked, why: o.why ?? o.page.part, ...(o.page ? { part: true } : {}) })),
  };
}

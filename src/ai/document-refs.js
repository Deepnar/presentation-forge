import { stems } from "./grounding.js";

// A person's report has its own references. A point taken from a sentence
// that cites one stands on that source, not on the report: the slide credits
// the original, and says where in the report it was found. Read out of the
// report's own list, never asked of a model, which completes a citation it
// half remembers.

const HEADING = /^\s*(?:#{1,4}\s*)?(?:(?:chapter\s+)?\d+(?:\.\d+)*[.):]?\s+)?(?:references?|bibliography|works cited|literature cited|references? (?:and|&) bibliography)\s*:?\s*$/i;
const ANY_HEADING = /^\s*(?:#{1,4}\s+\S|(?:appendix|annexure|chapter)\b)/i;
const NUMBERED = /^\s*(?:\[(\d{1,3})\]|(\d{1,3})[.)])\s+(?=\S)/;
const YEAR = /\b(?:19|20)\d{2}[a-z]?\b/;
const URL_IN = /\b(?:https?:\/\/|doi\.org\/|www\.)[^\s<>"]*[^\s<>".,;:)\]]/i;
const DOI = /\bdoi:\s*(10\.\d{4,9}\/[^\s"<>]*[^\s"<>.,;])/i;

const clean = (text) => String(text ?? "").replace(/\s+/g, " ").trim();
const surname = (text) => (/^(?:[^\p{L}]*\p{Lu}\.)*[^\p{L}]*(\p{Lu}[\p{L}'\u2019-]+)/u.exec(text)?.[1] ?? "").toLowerCase();

function addressIn(entry) {
  const doi = DOI.exec(entry);
  if (doi) return `https://doi.org/${doi[1]}`;
  const found = URL_IN.exec(entry)?.[0];
  return found ? (/^https?:/i.test(found) ? found : `https://${found}`) : null;
}

/** The report's list of references, by number: `{ body, entries: [{ number, text, url, author, year }] }`. */
export function documentReferences(document) {
  const lines = String(document ?? "").split(/\r?\n/);
  // The last such heading: a table of contents names it first.
  const at = lines.findLastIndex((l) => HEADING.test(l));
  if (at < 0) return { body: lines.join("\n"), entries: [] };
  const rest = lines.slice(at + 1);
  const end = rest.findIndex((l) => ANY_HEADING.test(l));
  const list = (end < 0 ? rest : rest.slice(0, end)).map((l) => l.replace(/^\s*[-*\u2022]\s+/, ""));
  const numbered = list.some((l) => NUMBERED.test(l));
  const found = [];
  let open = false;
  for (const line of list) {
    if (!line.trim()) { open = false; continue; }
    const mark = NUMBERED.exec(line);
    // A list Word numbered by itself comes through without its numbers.
    if (mark || (!numbered && (!open || (YEAR.test(found.at(-1).text) && surname(line) && YEAR.test(line))))) {
      found.push({ number: mark ? Number(mark[1] ?? mark[2]) : found.length + 1, text: mark ? line.slice(mark[0].length) : line });
    } else if (found.length) found.at(-1).text += ` ${line.trim()}`;
    open = true;
  }
  const entries = found.map((e) => {
    const text = clean(e.text);
    return { number: e.number, text, url: addressIn(text), author: surname(text), year: YEAR.exec(text)?.[0] ?? "" };
  }).filter((e) => e.text.split(" ").length >= 3);
  return { body: [...lines.slice(0, at), ...(end < 0 ? [] : rest.slice(end))].join("\n"), entries };
}

/** The entries a passage of the report points at: `[3]`, `[2, 5-7]`, `(Kumar et al., 2021)`, `Kumar (2021)`. */
export function pointedAt(passage, entries) {
  const out = new Set();
  for (const [, inside] of String(passage).matchAll(/\[(\d{1,3}(?:\s*[,;\u2013-]\s*\d{1,3})*)\]/g)) {
    for (const piece of inside.split(/[,;]/)) {
      const [from, to = from] = piece.split(/[\u2013-]/).map((n) => Number(n.trim()));
      for (let n = from; n <= Math.min(to, from + 20); n++) { const e = entries.find((x) => x.number === n); if (e) out.add(e); }
    }
  }
  for (const e of entries) {
    if (!e.author || !e.year) continue;
    const name = e.author.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    if (new RegExp(`(?<![\\p{L}])${name}(?![\\p{L}])(?:\\s+et\\s+al\\.?)?[^.()]{0,60}[,(]\\s*${e.year}(?!\\w)`, "iu").test(passage)) out.add(e);
  }
  return [...out];
}

// "...by 30%. [4]" and "...by 30% [4]." both put the mark with their sentence.
const cut = (body) => body.split(/\n\s*\n|\n(?=\s*(?:#|[-*\u2022]\s))/).flatMap((p) => clean(p).split(/(?<=[.!?](?:\s*\[[\d,;\s\u2013-]+\])?)\s+(?=[\p{Lu}\d"\u201c])/u));

/** A lookup from a sentence made out of the report to the sources its own sentence cites. */
export function originalsOf(document) {
  const { body, entries } = documentReferences(document);
  if (!entries.length) return () => [];
  const lines = cut(body).map((text) => ({ text, words: stems(text.replace(/\[[\d,;\s\u2013-]+\]/g, " ")) }));
  return (sentence) => {
    const words = [...stems(sentence)];
    if (words.length < 3) return [];
    let best = null, most = 0.5;
    for (const line of lines) {
      const share = words.filter((w) => line.words.has(w)).length / words.length;
      if (share > most) { most = share; best = line; }
    }
    return best ? pointedAt(best.text, entries) : [];
  };
}

/**
 * The sources behind a set of pages, as references name them. `of(sentence,
 * page)` gives the keys a sentence is credited to: the page itself for one
 * that was searched for, and for a person's own document whatever the
 * document cites there. What it cites nothing for is their own to say.
 */
export function creditedSources(pages) {
  const own = new Map(pages.map((p, i) => [i, p]).filter(([, p]) => p?.kind === "user-provided").map(([i, p]) => [i, originalsOf(p.text)]));
  const found = new Map();
  return {
    of(sentence, page) {
      if (!own.has(page)) { found.set(page, pages[page]); return [page]; }
      return own.get(page)(sentence).slice(0, 2).map((e) => {
        const read = e.url ? pages.findIndex((p) => p?.url === e.url) : -1;
        if (read >= 0) { found.set(read, pages[read]); return read; }
        const key = `${page}#${e.number}`;
        found.set(key, { title: e.text, url: e.url, from: { name: pages[page].title, number: e.number } });
        return key;
      });
    },
    get: (key) => found.get(key),
  };
}

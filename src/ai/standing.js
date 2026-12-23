import { stems, withoutMarks } from "./grounding.js";

// Where in the pages read a sentence stands. A model names a source for what
// it writes and is often one page off, and matching on figures alone leaves
// every slide without a number unsourced while a page that happens to share
// one is cited. So the words decide, weighted by how rare they are in the
// research, inside a passage rather than anywhere on a long page.

const STEP = 400;
const PASSAGE = 900;

const figures = (text) => new Set((String(text).replace(/\\?\[\s?\d{1,4}\s?\\?\]/g, " ").match(/\d[\d,]*(?:\.\d+)?/g) ?? []).map((n) => n.replace(/,/g, "").replace(/\.0+$/, "")));

/** The pages cut into overlapping passages, ready to be asked. */
export function readPages(pages) {
  const seen = new Map();
  let count = 0;
  const cut = (pages ?? []).map((page) => {
    const text = `${page?.title ?? ""}\n${page?.text ?? ""}`;
    const passages = [];
    for (let at = 0; at === 0 || at < text.length - (PASSAGE - STEP); at += STEP) {
      const words = stems(text.slice(at, at + PASSAGE));
      passages.push({ words, at, text });
      count++;
      for (const w of words) seen.set(w, (seen.get(w) ?? 0) + 1);
    }
    return passages;
  });
  const weight = (word) => Math.log(1 + count / (1 + (seen.get(word) ?? 0)));
  return { pages: cut, weight };
}

/** How much of what a sentence says one page says too, 0 to 1. Figures it gives have to be there as well. */
export function standsOn(text, read, page) {
  const said = [...stems(withoutMarks(text))];
  const passages = read.pages[page];
  if (said.length < 3 || !passages) return 0;
  const weights = said.map(read.weight);
  const all = weights.reduce((a, b) => a + b, 0) || 1;
  const wanted = [...figures(withoutMarks(text))];
  let best = 0;
  for (const p of passages) {
    let held = 0, words = 0;
    for (let i = 0; i < said.length; i++) if (p.words.has(said[i])) { held += weights[i]; words++; }
    const share = held / all;
    if (words < 3 || share <= best) continue;
    if (wanted.length) {
      p.figures ??= figures(p.text.slice(p.at, p.at + PASSAGE));
      if (!wanted.every((n) => p.figures.has(n))) continue;
    }
    best = share;
  }
  return best;
}

/** The page a sentence stands on, or null. `prefer` lists the pages it is said to come from. */
export function sourceOf(text, read, { prefer = [], enough = 0.55, said = 0.42 } = {}) {
  let best = null, score = 0;
  for (const page of prefer) {
    const share = standsOn(text, read, page);
    if (share > score) { best = page; score = share; }
  }
  if (score >= said) return best;
  best = null; score = 0;
  for (let page = 0; page < read.pages.length; page++) {
    const share = standsOn(text, read, page);
    if (share > score) { best = page; score = share; }
  }
  return score >= enough ? best : null;
}

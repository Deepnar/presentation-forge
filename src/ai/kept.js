// The words a deck's making took out of its slides. A line is shortened to
// its cap as it is written, to the box it is drawn in afterwards, and a list
// may lose its last point; what each said in full is kept with the deck, and
// goes with it into the editor, where the person decides what becomes of it.
import path from "node:path";
import { readFile, writeFile } from "node:fs/promises";
import { valueAt } from "../v2-fit.js";

export const KEPT_FILE = "kept-text.json";
export const MAX_KEPT_PER_SLIDE = 40;
const MAX_TEXT = 4000;
const norm = (text) => String(text ?? "").replace(/\s+/g, " ").trim();

// What a point that was left out said, whatever shape it had.
export function wordsOf(value) {
  if (typeof value === "string") return norm(value);
  if (Array.isArray(value)) return value.map(wordsOf).filter(Boolean).join(" \u00b7 ");
  if (!value || typeof value !== "object") return "";
  const { label, title, headline, name, icon: _i, id: _d, image: _p, ...rest } = value;
  const head = norm(label ?? title ?? headline ?? name), body = Object.values(rest).map(wordsOf).filter(Boolean).join(" ");
  return head && body ? `${head}: ${body}` : head || body;
}

/**
 * The record with a pass's changes folded in. Each change is
 * `{ index, path, before, after }`, or `{ index, path, before }` for a point
 * left out. A line shortened twice is one entry holding what it first said.
 * `cut` says words are simply gone; a line said again, shorter, by the writer
 * is whole, and keeps its longer version without a warning.
 */
export function keepWords(kept, changes) {
  const out = kept.map((k) => ({ ...k }));
  for (const c of changes ?? []) {
    const before = typeof c.before === "string" ? c.before : wordsOf(c.before);
    if (!norm(before)) continue;
    if (c.after === undefined) {
      const inside = new Set(texts(c.before).map(norm));
      const parts = out.filter((k) => k.index === c.index && inside.has(norm(k.shown)));
      let whole = before;
      for (const p of parts) { whole = whole.replace(norm(p.shown), norm(p.whole)); out.splice(out.indexOf(p), 1); }
      out.push({ index: c.index, type: c.type ?? null, path: c.path, whole, cut: true });
      continue;
    }
    const known = out.find((k) => k.shown !== undefined && k.index === c.index && norm(k.shown) === norm(before));
    const cut = c.how !== "rewritten";
    if (known) Object.assign(known, { shown: c.after, cut });
    else out.push({ index: c.index, type: c.type ?? null, path: c.path, shown: c.after, whole: before, cut });
  }
  return out;
}

function texts(value, out = []) {
  if (typeof value === "string") out.push(value);
  else if (value && typeof value === "object") Object.values(value).forEach((v) => texts(v, out));
  return out;
}

/**
 * The record against the finished slides: what is still true of them, by
 * slide. A shortened line that is no longer there was written anew since, so
 * it is not missing. `clean` takes out of a kept text what its slide was not
 * allowed to say either.
 * @returns {Map<number, Array<{ shown?: string, text: string, cut: boolean }>>}
 */
export function keptBySlide(kept, slides, { clean = (text) => text } = {}) {
  const out = new Map(), said = slides.map((s) => texts(s).map(norm));
  const near = (index, fits) => [0, 1, -1, 2, -2].map((d) => index + d).find((i) => slides[i] && fits(i));
  for (const k of kept ?? []) {
    const text = norm(clean(norm(k.whole))).slice(0, MAX_TEXT);
    let at;
    if (k.shown === undefined) {
      const list = String(k.path).replace(/\[\d+\]$/, "");
      at = near(k.index, (i) => slides[i].type === (k.type ?? slides[i].type) && Array.isArray(valueAt(slides[i], list)));
    } else {
      const shown = norm(k.shown);
      if (text.length <= shown.replace(/\u2026$/, "").length || text === shown) continue;
      at = near(k.index, (i) => said[i].includes(shown)) ?? slides.findIndex((_, i) => said[i].includes(shown));
    }
    if (!text || at === undefined || at < 0) continue;
    const row = out.get(at) ?? [];
    if (row.length < MAX_KEPT_PER_SLIDE) row.push({ ...(k.shown === undefined ? {} : { shown: norm(k.shown) }), text, cut: k.cut === true });
    out.set(at, row);
  }
  return out;
}

export const saveKept = (dir, kept) => writeFile(path.join(dir, KEPT_FILE), JSON.stringify(kept), "utf8");

/** What was kept for the deck in `dir`; a run that stopped midway has it in `runFile`. */
export async function readKept(dir, runFile = null) {
  for (const [file, pick] of [[runFile, (v) => v?.kept], [KEPT_FILE, (v) => v]]) {
    if (!file) continue;
    try {
      const rows = pick(JSON.parse(await readFile(path.join(dir, file), "utf8")));
      if (Array.isArray(rows)) return rows.filter((k) => Number.isInteger(k?.index) && typeof k.whole === "string");
    } catch { /* none kept */ }
  }
  return [];
}

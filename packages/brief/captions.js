// How a document names its figures. Read the same way from its plain text,
// where the plan is made, and from its pages, where the pictures are.

const FIGURE_LINE = /^\W{0,3}((?:fig(?:ure)?|diagram|plate|chart|image)\.?\s*(\d+(?:[.\-\u2013]\d+)*|[IVX]+))\s*[:.)\u2013\u2014-]*\s*(\S.{2,140})$/i;

export const namesFigure = (line) => FIGURE_LINE.test(String(line).trim());

/** The figure a line is the caption of, or null for a sentence about one. */
export function captionIn(line) {
  const m = FIGURE_LINE.exec(String(line).trim());
  if (!m) return null;
  const caption = m[3].replace(/[\s.\u2026]*\d*\s*$/, "").trim();
  // "Figure 3 shows that..." is a sentence about it, not its caption.
  if (!/[a-z]{3}/i.test(caption) || /^(?:shows?|illustrates?|depicts?|presents?|and|is|are|below|above|gives?|describes?)\b/i.test(caption)) return null;
  return { name: `Figure ${m[2]}`, caption: caption.slice(0, 120) };
}

/** An entry of a list of figures: the caption runs on to a page number. */
export const isListed = (line) => /(?:[.\u2026_]{3,}|\s{3,}|\t)\s*[\divxl]+\s*$/i.test(String(line));

const words = (t) => new Set(String(t).toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) ?? []);

/** The picture an empty frame asks for, by its number and, where two files both have a Figure 1, by its caption. */
export function pictureFor(label, pictures) {
  const asked = /^put (figure \S+) from your document here:\s*(.*)$/i.exec(String(label ?? "").replace(/\s+/g, " ").trim());
  if (!asked) return null;
  const wanted = words(asked[2]);
  const shared = (p) => [...words(p.caption)].filter((w) => wanted.has(w)).length;
  return pictures.filter((p) => p.name.toLowerCase() === asked[1].toLowerCase()).sort((a, b) => shared(b) - shared(a))[0] ?? null;
}

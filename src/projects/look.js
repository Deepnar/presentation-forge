// A look: a person's own colours and fonts, laid over one of the product's
// themes as tokens. It comes from a PowerPoint's theme (pptx-look.js) or from
// colours picked by hand (src/my-themes.js), and both go through here, so the
// same rules decide what is readable. The model never sees one: a deck keeps
// its look in a file beside deck.yaml, never inside it.
import { readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";

export const hex = (v) => (typeof v === "string" && /^#?[0-9A-Fa-f]{6}$/.test(v) ? v.replace("#", "").toUpperCase() : null);
const rgb = (h) => [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
const toHex = (c) => c.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, "0")).join("").toUpperCase();
const mix = (a, b, t) => toHex(rgb(a).map((v, i) => v + (rgb(b)[i] - v) * t));
const lum = (h) => {
  const [r, g, b] = rgb(h).map((v) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
export const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
const onColour = (bg) => (contrast(bg, "FFFFFF") >= contrast(bg, "0A0A0A") ? "FFFFFF" : "0A0A0A");
const hashed = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, `#${v}`]));

export const READABLE = 4.5;
const CLEAR = 3;

// Tokens for five colours, named as a PowerPoint scheme names them: lt1 the
// ground, dk1 the text, dk2 an optional darker ground, two accents.
export function colourTokens({ dk1, lt1, dk2, accent1, accent2 }) {
  const tokens = {}, notes = [];
  if (!(dk1 && lt1 && accent1)) return { tokens, notes: ["its colour scheme is incomplete, so the theme's colours are kept"] };
  const accents = { accent: accent1, accent_alt: accent2 ?? accent1 }, on_accent = onColour(accent1);
  // On white, a white card is no card at all.
  const card = contrast(lt1, "FFFFFF") < 1.03 ? mix(lt1, dk1, 0.04) : mix(lt1, "FFFFFF", lum(lt1) > 0.9 ? 0.6 : 0.35);
  // Light text on a dark ground is that way in both appearances.
  const darkGround = lum(lt1) < lum(dk1);
  const own = darkGround
    ? { bg: lt1, surface: mix(lt1, dk1, 0.08), ink: dk1, ink_muted: mix(dk1, lt1, 0.3), ...accents, rule: mix(lt1, dk1, 0.12), on_accent }
    : { bg: lt1, surface: card, ink: dk1, ink_muted: mix(dk1, lt1, 0.35), ...accents, rule: mix(lt1, dk1, 0.15), on_accent };
  const darkBg = lum(dk1) < 0.05 ? dk1 : (dk2 && lum(dk2) < 0.05 ? dk2 : "1E1E1E");
  const dark = darkGround ? own : { bg: darkBg, surface: mix(darkBg, lt1, 0.08), ink: lt1, ink_muted: mix(lt1, darkBg, 0.3), ...accents, rule: mix(darkBg, lt1, 0.12), on_accent };
  if (contrast(own.ink, own.bg) >= READABLE) tokens.palette = hashed(own);
  else notes.push("its text and background colours are too close to read, so the theme's colours are kept");
  if (contrast(dark.ink, dark.bg) >= READABLE) tokens.dark = hashed(dark);
  const light = darkGround ? dk1 : lt1;
  const titleBg = darkGround ? (dk2 && contrast(dk2, light) >= READABLE ? dk2 : lt1) : (dk2 && contrast(dk2, light) >= READABLE ? dk2 : dk1);
  if (tokens.palette && contrast(titleBg, light) >= READABLE) {
    tokens.surfaces = {
      title: hashed({ bg: titleBg, ink: light, muted: mix(light, titleBg, 0.3), accent: accent2 ?? accent1 }),
      section: hashed({ bg: accent1, ink: on_accent, muted: mix(on_accent, accent1, 0.25) }),
    };
  }
  return { tokens, notes };
}

// Things a person should know before choosing these colours; none refuses.
export function colourWarnings({ lt1, accent1, accent2 }) {
  const pale = [["main", accent1], ["second", accent2]].filter(([, c]) => c && lt1 && contrast(c, lt1) < CLEAR).map(([n]) => n);
  return pale.length ? [`The ${pale.join(" and ")} colour ${pale.length > 1 ? "are" : "is"} close to the background, so words and lines in ${pale.length > 1 ? "them" : "it"} will be hard to see.`] : [];
}

export function fontTokens(fonts, installed) {
  const type = {}, notes = [], have = new Set(installed);
  if (fonts.heading && have.has(fonts.heading)) for (const role of ["display", "heading", "stat"]) type[role] = { family: fonts.heading };
  else if (fonts.heading) notes.push(`${fonts.heading} is not available here, so the theme's heading font is kept`);
  if (fonts.body && have.has(fonts.body)) for (const role of ["subhead", "body", "caption", "eyebrow"]) type[role] = { family: fonts.body };
  else if (fonts.body && fonts.body !== fonts.heading) notes.push(`${fonts.body} is not available here, so the theme's body font is kept`);
  return { type, notes };
}

// What the theme painted in its own colours — a rendered backdrop, decoration,
// card fills, chart series — goes when the person's colours come: their text on
// the theme's painting is text nobody checked.
const PAINTED = { plate: { enabled: false }, background: null, chart: null, shape: { card_fill: null } };

const merge = (a, b) => {
  if (!b || typeof b !== "object" || Array.isArray(b)) return b;
  const out = { ...(a && typeof a === "object" && !Array.isArray(a) ? a : {}) };
  for (const [k, v] of Object.entries(b)) out[k] = merge(out[k], v);
  return out;
};

// A theme document with a look laid over its tokens.
export function withLook(themeDoc, look) {
  if (!look?.tokens) return themeDoc;
  const own = look.tokens.palette, was = themeDoc.tokens ?? {};
  const base = own ? merge(was, PAINTED) : was;
  const line = was.shape?.border?.color;
  // An outline drawn in the theme's text colour stays one in the person's.
  if (own && line) base.shape = { ...base.shape, border: { ...base.shape.border, color: hex(line) === hex(was.palette?.ink) ? own.ink : own.rule } };
  return { ...themeDoc, tokens: merge(base, look.tokens) };
}

// A generated deck's look, beside its deck.yaml.
export const DECK_LOOK = "look.json";
export function parseDeckLook(text) {
  try {
    const look = JSON.parse(text);
    return look?.tokens && typeof look.tokens === "object" ? look : null;
  } catch { return null; }
}
export async function readDeckLook(dir) {
  try { return parseDeckLook(await readFile(path.join(dir, DECK_LOOK), "utf8")); } catch { return null; }
}
export async function writeDeckLook(dir, look) {
  if (look) await writeFile(path.join(dir, DECK_LOOK), JSON.stringify(look, null, 2), "utf8");
  else await rm(path.join(dir, DECK_LOOK), { force: true });
}

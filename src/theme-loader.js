// Node/local theme adapter: canonical raw document IO (filesystem +
// YAML). Returns parsed documents; normalization lives in
// packages/core (normalizeDesign). Legacy src/theme.js delegates its
// raw reads to this module while keeping its own public output shape.
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import YAML from "yaml";
import { ROOT, THEMES } from "./paths.js";

export async function listThemeNames() {
  const files = await readdir(THEMES);
  return files.filter((f) => f.endsWith(".yaml") && !f.startsWith("_")).map((f) => f.replace(/\.yaml$/, ""));
}

export async function listStyleNames() {
  const files = await readdir(path.join(ROOT, "styles"));
  return files.filter((f) => f.endsWith(".yaml") && !f.startsWith("_")).map((f) => f.replace(/\.yaml$/, ""));
}

export async function readThemeFile(name) {
  return readFile(path.join(THEMES, `${name}.yaml`), "utf8");
}

export async function readStyleFile(name) {
  return readFile(path.join(ROOT, "styles", `${name}.yaml`), "utf8");
}

export function parseThemeDocument(text) {
  return YAML.parse(text);
}

/**
 * A theme's document. Most themes come in a light and a dark version: one is
 * drawn in full, and the other `extends` it, saying only what differs. Its
 * `swap` replaces a value wherever the full one uses it, so a shape in the
 * background keeps its place and takes another colour.
 */
export async function loadThemeDocument(name) {
  const own = parseThemeDocument(await readThemeFile(name));
  if (!own?.extends) return own;
  const { extends: of, swap = {}, ...said } = own;
  const full = parseThemeDocument(await readThemeFile(of));
  delete full.tokens.dark;
  return laidOver(swapped(full, Object.entries(swap)), said);
}

const swapped = (node, pairs) => {
  if (typeof node === "string") return pairs.reduce((s, [was, now]) => s.replaceAll(was, now), node);
  if (Array.isArray(node)) return node.map((n) => swapped(n, pairs));
  return node && typeof node === "object" ? Object.fromEntries(Object.entries(node).map(([k, v]) => [k, swapped(v, pairs)])) : node;
};
const plain = (v) => v && typeof v === "object" && !Array.isArray(v);
const laidOver = (under, over) => (plain(under) && plain(over)
  ? { ...under, ...Object.fromEntries(Object.entries(over).map(([k, v]) => [k, laidOver(under[k], v)])) }
  : over === undefined ? under : over);

/** The themes drawn in full; every other is a version of one of them. */
export async function listFullThemes() {
  const names = await listThemeNames();
  const full = await Promise.all(names.map(async (n) => !parseThemeDocument(await readThemeFile(n))?.extends));
  return names.filter((_, i) => full[i]);
}

/** Each theme's other version, light for dark and dark for light. */
export async function themePairs() {
  const pairs = new Map();
  await Promise.all((await listThemeNames()).map(async (name) => {
    const of = parseThemeDocument(await readThemeFile(name))?.extends;
    if (of) { pairs.set(name, of); pairs.set(of, name); }
  }));
  return pairs;
}

export async function loadStyleDocument(name) {
  return parseThemeDocument(await readStyleFile(name));
}

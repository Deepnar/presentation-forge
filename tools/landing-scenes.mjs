#!/usr/bin/env node
// The landing page's slides, compiled by the V2 compiler from the committed
// landing deck (decks/_public/landing/deck.yaml) in each showcase theme, and
// written as scene JSON the page draws as SVG. Real scenes, never
// screenshots: re-theming on the page is the same compile the editor does.
// A theme whose scenes need a stored asset (a plate background) is skipped,
// because asset routes are owner-checked and a visitor could not load them.
import { readFile, writeFile, mkdir, readdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import YAML from "yaml";
import { convertGeneratedDeck } from "../src/projects/legacy-conversion.js";
import { compileSceneDeck } from "../src/v2-compile.js";
import { loadThemeDocument } from "../src/theme-loader.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DECK = path.join(ROOT, "decks", "_public", "landing", "deck.yaml");
const OUT = path.join(ROOT, "app", "gallery", "landing", "scenes.json");

// Distinct on purpose: serif and grotesk, light and dark, quiet and loud.
const THEMES = [
  "swiss-international", "editorial-magazine", "linear-dark", "bauhaus",
  "risograph", "art-deco", "neubrutalism", "sci-fi-hud",
  "editorial-serif-light", "memphis-postmodern",
];
// Every theme, for the theme gallery (#/tour-themes): the same four slides,
// so a visitor compares designs, not content.
const GALLERY = path.join(ROOT, "app", "gallery", "landing", "themes-gallery.json");
// The slides the page shows, by legacy type, in deck order.
const TYPES = ["title", "bullets", "stats", "compare"];

const deck = YAML.parse(await readFile(DECK, "utf8"));
deck.slides = deck.slides.filter((s) => TYPES.includes(s.type));
const { intent } = await convertGeneratedDeck(deck);

const compiled = new Map();
const ALL = (await readdir(path.join(ROOT, "themes"))).filter((f) => f.endsWith(".yaml")).map((f) => f.slice(0, -5)).sort();
for (const name of ALL) {
  const { scenes } = await compileSceneDeck({ intent, theme: name, mode: "light" });
  const doc = await loadThemeDocument(name);
  // A theme with a painted background carries it as an image inside the
  // scene (megabytes); the page shows that theme's rendered picture instead.
  const json = JSON.stringify(scenes);
  const usable = !json.includes("asset:") && json.length < 64 * 1024;
  compiled.set(name, { name, label: doc.meta?.label ?? doc.label ?? name, scenes: usable ? scenes : null });
  if (!usable) console.log(`  ${name}: painted background, listed without scenes`);
}
const themes = THEMES.map((n) => compiled.get(n)).filter((t) => t?.scenes);
for (const t of themes) console.log(`  ${t.name.padEnd(24)} ${t.scenes.length} slides`);
await mkdir(path.dirname(OUT), { recursive: true });
// The outline the page shows before the slides exist: each slide's
// headline and what kind of slide it is, in words a visitor would use.
const KIND = { title: "Title", bullets: "Key points", stats: "Figures", compare: "Comparison" };
const outline = deck.slides.map((s) => ({ kind: KIND[s.type], headline: s.headline ?? deck.title }));
await writeFile(OUT, JSON.stringify({ deck: deck.title, subtitle: deck.subtitle ?? "", outline, themes }));
await writeFile(GALLERY, JSON.stringify({ deck: deck.title, themes: [...compiled.values()] }));
console.log(`wrote ${path.relative(ROOT, OUT)} and ${path.relative(ROOT, GALLERY)}`);

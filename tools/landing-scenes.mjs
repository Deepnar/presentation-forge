#!/usr/bin/env node
// Two sets of compiled slides, drawn by the V2 compiler, never screenshots:
//
// - The landing page's: the committed landing deck
//   (decks/_public/landing/deck.yaml), a real topic, in ten showcase themes.
//   On the landing the topic is the story.
// - Every theme picture's: the neutral specimen deck
//   (decks/_public/specimen/deck.yaml) in every theme. A theme picture shows
//   the design, so its words are about nothing in particular. It feeds the
//   theme page (themes-gallery.json) and every thumbnail
//   (app/gallery/<theme>.png), which the app's theme pickers read.
//
// A theme that paints its background carries it as an image inside the
// scene, megabytes each. The gallery lists it without scenes and its
// thumbnail stands in.
import { readFile, writeFile, mkdir, readdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import YAML from "yaml";
import sharp from "sharp";
import { convertGeneratedDeck } from "../src/projects/legacy-conversion.js";
import { compileSceneDeck } from "../src/v2-compile.js";
import { loadThemeDocument } from "../src/theme-loader.js";
import { sceneToSvg } from "../packages/editor/scene-svg.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const LANDING = path.join(ROOT, "decks", "_public", "landing", "deck.yaml");
const SPECIMEN = path.join(ROOT, "decks", "_public", "specimen", "deck.yaml");
const OUT = path.join(ROOT, "app", "gallery", "landing", "scenes.json");
const GALLERY = path.join(ROOT, "app", "gallery", "landing", "themes-gallery.json");
const THUMBS = path.join(ROOT, "app", "gallery");

// Distinct on purpose: serif and grotesk, light and dark, quiet and loud.
const THEMES = [
  "swiss-international", "editorial-magazine", "linear-dark", "bauhaus",
  "risograph", "art-deco", "neubrutalism", "sci-fi-hud",
  "editorial-serif-light", "memphis-postmodern",
];
// The slides shown, by legacy type, in deck order.
const TYPES = ["title", "bullets", "stats", "compare"];
// A thumbnail is the title slide and the figures slide side by side.
const THUMB_SLIDES = [0, 2];
const THUMB_W = 480, THUMB_H = 270;

async function intentOf(file) {
  const deck = YAML.parse(await readFile(file, "utf8"));
  deck.slides = deck.slides.filter((s) => TYPES.includes(s.type));
  const { intent } = await convertGeneratedDeck(deck);
  return { deck, intent };
}

const ALL = (await readdir(path.join(ROOT, "themes"))).filter((f) => f.endsWith(".yaml")).map((f) => f.slice(0, -5)).sort();
const label = async (name) => { const doc = await loadThemeDocument(name); return doc.meta?.label ?? doc.label ?? name; };

// The landing's showcase.
const landing = await intentOf(LANDING);
const showcase = [];
for (const name of THEMES) {
  const { scenes } = await compileSceneDeck({ intent: landing.intent, theme: name, mode: "light" });
  if (JSON.stringify(scenes).includes("asset:")) { console.log(`  landing skips ${name}: needs a stored asset`); continue; }
  showcase.push({ name, label: await label(name), scenes });
}

// Every theme from the specimen: the gallery file and the thumbnails.
const specimen = await intentOf(SPECIMEN);
const gallery = [];
for (const name of ALL) {
  const { scenes } = await compileSceneDeck({ intent: specimen.intent, theme: name, mode: "light" });
  const json = JSON.stringify(scenes);
  const usable = !json.includes("asset:") && json.length < 64 * 1024;
  gallery.push({ name, label: await label(name), scenes: usable ? scenes : null });
  const halves = await Promise.all(THUMB_SLIDES.map((i) =>
    sharp(Buffer.from(sceneToSvg(scenes[i], { wrapText: true }))).resize(THUMB_W, THUMB_H).png().toBuffer()));
  await sharp({ create: { width: THUMB_W * 2, height: THUMB_H, channels: 4, background: "#ffffff" } })
    .composite(halves.map((input, i) => ({ input, left: i * THUMB_W, top: 0 })))
    .png({ palette: true, quality: 90 })
    .toFile(path.join(THUMBS, `${name}.png`));
  console.log(`  ${name.padEnd(24)} ${usable ? "scenes + thumbnail" : "thumbnail only (painted background)"}`);
}

await mkdir(path.dirname(OUT), { recursive: true });
// The outline the landing shows before the slides exist: each slide's
// headline and what kind of slide it is, in words a visitor would use.
const KIND = { title: "Title", bullets: "Key points", stats: "Figures", compare: "Comparison" };
const outline = landing.deck.slides.map((s) => ({ kind: KIND[s.type], headline: s.headline ?? landing.deck.title }));
await writeFile(OUT, JSON.stringify({ deck: landing.deck.title, subtitle: landing.deck.subtitle ?? "", outline, themes: showcase }));
await writeFile(GALLERY, JSON.stringify({ deck: specimen.deck.title, themes: gallery }));
console.log(`wrote ${path.relative(ROOT, OUT)}, ${path.relative(ROOT, GALLERY)} and ${ALL.length} thumbnails`);

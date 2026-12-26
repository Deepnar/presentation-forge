#!/usr/bin/env node
// The public page: the landing and the app as a trial, as files any web host
// can serve. What a server would work out for each visitor is worked out once
// here (themes, painted grounds, the kinds of slide), then Vite builds the
// app itself with server/ answering for it.
//
//   npm run site              prepare and build into app/web/site/dist
//   npm run site -- --data    only prepare, for the dev server
import { createHash } from "node:crypto";
import { copyFile, mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import YAML from "yaml";
import { normalizeDesign } from "../../../packages/core/design.ts";
import { listFullThemes, listThemeNames, loadThemeDocument, themePairs } from "../../../src/theme-loader.js";
import { loadTheme } from "../../../src/theme.js";
import { convertGeneratedDeck } from "../../../src/projects/legacy-conversion.js";
import { slideKinds } from "../../../src/slide-kinds.js";
import { resolvePlateBackgrounds } from "../../../src/v2-plates.js";

const HERE = path.dirname(fileURLToPath(import.meta.url)), ROOT = path.resolve(HERE, "..", "..", "..");
const RECORDED = path.join(HERE, "recorded"), OUT = path.join(HERE, "public", "trial");
const at = (...parts) => path.join(OUT, ...parts);
const json = (name, value) => writeFile(at(`${name}.json`), JSON.stringify(value));
const each = async (items, size, run) => { for (let i = 0; i < items.length; i += size) await Promise.all(items.slice(i, i + size).map(run)); };

await rm(path.join(HERE, "public"), { recursive: true, force: true });
for (const dir of ["plates", "thumbs", "landing", "files", "pages", "assets"]) await mkdir(at(dir), { recursive: true });

// Themes, as the server lists them and as the compiler reads them.
const names = await listThemeNames(), documents = {}, plates = {};
for (const name of names) documents[name] = await loadThemeDocument(name);
const pairs = await themePairs(), full = (await listFullThemes()).sort();
const ordered = [...new Set([...full.flatMap((n) => [n, pairs.get(n)]).filter(Boolean), ...names])];
const list = await Promise.all(ordered.map(async (name) => {
  const t = await loadTheme(name);
  return { name: t.name, label: t.label, summary: t.summary, pair: pairs.get(name) ?? null, palette: t.palette, surfaces: t.surfaces,
    fonts: { heading: t.type.heading?.family, body: t.type.body?.family }, voice: t.voice, plate: t.plate?.enabled === true, thumb: `./trial/thumbs/${name}.webp` };
}));

// The painted grounds: one picture for every surface that looks different.
await each(names, 4, async (name) => {
  const { hasPlate, assets } = await resolvePlateBackgrounds({ themeName: name, mode: "light", design: normalizeDesign({ theme: documents[name], mode: "light" }) });
  if (!hasPlate) return;
  plates[name] = {};
  for (const [surface, a] of Object.entries(assets)) {
    const bytes = await sharp(Buffer.from(a.src.split(",")[1], "base64")).jpeg({ quality: 86, mozjpeg: true, chromaSubsampling: "4:4:4" }).toBuffer();
    const hash = createHash("sha256").update(bytes).digest("hex"), file = `${hash.slice(0, 16)}.jpg`;
    await writeFile(at("plates", file), bytes);
    plates[name][surface] = { file, hash, contrastBg: a.contrastBg };
  }
});
// Drawn already, so the templates they were drawn from can stay behind.
for (const doc of Object.values(documents)) if (doc.plate) doc.plate = { enabled: doc.plate.enabled };
await each(names, 8, (name) => sharp(path.join(ROOT, "app", "gallery", `${name}.png`)).webp({ quality: 82 }).toFile(at("thumbs", `${name}.webp`)));

await json("themes", { list, documents });
await json("plates", plates);
await json("kinds", await slideKinds());

// Two more presentations to open. One Forge made about volcanoes; the other
// is the landing's own deck, there for its layouts: its figures are nobody's,
// so it says so, and the slide that quotes someone stays out.
const deckOf = async (file) => YAML.parse(await readFile(file, "utf8"));
const volcanoes = await deckOf(path.join(RECORDED, "volcanoes.yaml")), sampler = await deckOf(path.join(ROOT, "decks", "_public", "landing", "deck.yaml"));
sampler.slides = sampler.slides.filter((s) => !s.quote);
sampler.subtitle = sampler.slides[0].standfirst = "A sampler of layouts. The figures are examples, not facts.";
const others = [];
for (const [deck, title, theme] of [[volcanoes, volcanoes.title, "chalkboard"], [sampler, "Layout sampler: green hydrogen", sampler.theme]]) others.push({ title, theme, intent: (await convertGeneratedDeck(deck)).intent });
await json("others", others);

const bytesOf = (file) => readFile(path.join(ROOT, file));
for (const file of await readdir(path.join(ROOT, "app", "gallery", "landing"))) await copyFile(path.join(ROOT, "app", "gallery", "landing", file), at("landing", file));
for (const file of ["heatwave.pptx", "heatwave.pdf", "heatwave-report.docx"]) await writeFile(at("files", file), await bytesOf(path.join("published", file)));
for (const dir of ["pages", "assets"]) for (const file of await readdir(path.join(RECORDED, dir))) await copyFile(path.join(RECORDED, dir, file), at(dir, file));
for (const file of await readdir(RECORDED)) if (/\.(json|webp)$/.test(file)) await copyFile(path.join(RECORDED, file), at(file));
console.log(`prepared ${names.length} themes, ${Object.keys(plates).length} of them painted`);

if (!process.argv.includes("--data")) {
  const { build } = await import("vite");
  await build({ configFile: path.join(HERE, "vite.config.js") });
}

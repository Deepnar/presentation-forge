#!/usr/bin/env node
// A small drawing of every kind of slide, for the outline: which one it is, at
// a glance, before a word is written. Each is taken from the slide the
// compiler really makes of the specimen, with words as bars, so a layout that
// changes changes its drawing: node tools/slide-kinds.mjs
import { writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { specimenDeck } from "../src/specimens.js";
import { convertGeneratedDeck } from "../src/projects/legacy-conversion.js";
import { compileSceneDeck } from "../src/v2-compile.js";

export const OUT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../app/web/src/lib/slide-kinds.generated.js");
const W = 64, SCALE = W / 13.333;
const n = (v) => String(Math.round(v * SCALE * 4) / 4);
const box = (x, y, w, h) => (w > 0.02 && h > 0.02 ? `M${n(x)} ${n(y)}h${n(Math.max(w, 0.12))}v${n(Math.max(h, 0.12))}h-${n(Math.max(w, 0.12))}z` : "");
const round = (x, y, w, h) => `M${n(x)} ${n(y + h / 2)}a${n(w / 2)} ${n(h / 2)} 0 1 0 ${n(w)} 0a${n(w / 2)} ${n(h / 2)} 0 1 0 -${n(w)} 0z`;

// Words as bars: as many lines as they would wrap to, at most what a picture
// this small can show.
function words(el, add) {
  let y = el.y;
  const paragraphs = (el.paragraphs ?? []).map((p) => ({ size: Math.max(...p.runs.map((r) => r.size ?? 14), 8) / 72, text: p.runs.map((r) => r.text).join(""), align: p.align }));
  const tall = paragraphs.reduce((sum, p) => sum + p.size * 1.3 * Math.max(1, Math.ceil((p.text.length * p.size * 0.5) / el.w)), 0);
  if (el.valign === "middle") y += Math.max(0, (el.h - tall) / 2);
  if (el.valign === "bottom") y += Math.max(0, el.h - tall);
  for (const p of paragraphs) {
    const long = p.text.length * p.size * 0.5, lines = Math.max(1, Math.ceil(long / el.w)), big = p.size > 0.29;
    for (let i = 0; i < lines && y < el.y + el.h - 0.05; i++) {
      const w = Math.min(el.w, i === lines - 1 ? long - el.w * (lines - 1) : el.w * 0.96), x = el.x + (p.align === "center" ? (el.w - w) / 2 : p.align === "right" ? el.w - w : 0);
      add(big ? "ink" : "soft", box(x, y + p.size * 0.3, w, Math.min(big ? 0.42 : 0.17, p.size * 0.6)));
      y += p.size * 1.3;
    }
  }
}

function chart(el, add) {
  const { x, y, w, h } = el, kind = el.chart.chartKind;
  if (kind === "pie" || kind === "doughnut") { const s = Math.min(w, h) * 0.8; return add("accent", round(x + (w - s) / 2, y + (h - s) / 2, s, s)); }
  add("line", `M${n(x + 0.2)} ${n(y + h * 0.92)}h${n(w - 0.4)}`);
  const values = el.chart.series[0].values.slice(0, 7).map(Math.abs), top = Math.max(...values, 1), step = (w - 0.6) / values.length;
  if (kind === "line" || kind === "area" || kind === "scatter") return add("bold", values.map((v, i) => `${i ? "L" : "M"}${n(x + 0.3 + step * (i + 0.5))} ${n(y + h * (0.9 - (v / top) * 0.75))}`).join(""));
  if (kind === "hbar") return values.forEach((v, i) => add("accent", box(x + 0.3, y + h * 0.08 + (h * 0.8 * i) / values.length, (w - 0.6) * (v / top), (h * 0.8 / values.length) * 0.6)));
  values.forEach((v, i) => add("accent", box(x + 0.3 + step * (i + 0.2), y + h * (0.92 - (v / top) * 0.8), step * 0.6, h * (v / top) * 0.8)));
}

function draw(el, add, dx = 0, dy = 0) {
  if (el.hidden || String(el.id).includes(":chrome:")) return;
  const at = { ...el, x: el.x + dx, y: el.y + dy };
  if (el.kind === "group") return (el.group?.children ?? []).forEach((c) => draw(c, add, at.x, at.y));
  if (el.kind === "chart") return chart(at, add);
  if (el.kind === "line") return add("line", `M${n(at.x)} ${n(at.y)}L${n((el.line?.x2 ?? el.x) + dx)} ${n((el.line?.y2 ?? el.y) + dy)}`);
  if (el.kind === "image") return add("picture", box(at.x, at.y, at.w, at.h));
  if (el.kind === "table") {
    const rows = el.table.rows.slice(0, 6), cols = Math.max(...rows.map((r) => r.length)), rh = Math.min(at.h / rows.length, 0.75), cw = at.w / cols;
    rows.forEach((row, r) => { row.forEach((_, c) => add(r ? "soft" : "ink", box(at.x + c * cw + 0.12, at.y + r * rh + rh * 0.36, cw * (c ? 0.45 : 0.6), 0.2))); add("line", `M${n(at.x)} ${n(at.y + (r + 1) * rh)}h${n(at.w)}`); });
    return;
  }
  if (el.kind === "shape") {
    if (el.shape?.icon) return add("accent", round(at.x + at.w * 0.15, at.y + at.h * 0.15, Math.min(at.w, at.h) * 0.7, Math.min(at.w, at.h) * 0.7));
    const thin = Math.min(at.w, at.h) < 0.14, small = at.w * at.h < 0.6;
    const tone = thin ? "line" : small ? "accent" : "panel";
    return add(tone, thin ? `M${n(at.x)} ${n(at.y)}${at.w > at.h ? `h${n(at.w)}` : `v${n(at.h)}`}` : el.shape?.form === "ellipse" ? round(at.x, at.y, at.w, at.h) : box(at.x, at.y, at.w, at.h));
  }
  if (el.kind === "text") words(at, add);
}

// Said better here than in the specimen, whose own is an odd one of its kind.
const PLAINER = {
  title: { type: "title", headline: "What the presentation is about", standfirst: "One line that says why" },
  section: { type: "section", headline: "The next part of the talk", standfirst: "What it answers" },
  chart: { type: "chart", headline: "What the figures show", chart: { kind: "bar", categories: ["A", "B", "C", "D", "E"], series: [{ name: "Units", values: [3, 5, 4, 7, 9] }] } },
};

/** { type: { ink, soft, panel, accent, picture, line, bold } }, each an SVG path. */
export async function slideKinds() {
  const deck = await specimenDeck(), out = {};
  for (const given of deck.slides) {
    const slide = PLAINER[given.type] ?? given;
    let scene;
    try {
      const { intent } = await convertGeneratedDeck({ title: "Slide", slides: [slide] });
      scene = (await compileSceneDeck({ intent, theme: "swiss-international", mode: "light" })).scenes[0];
    } catch (error) { console.warn(`${slide.type}: no drawing (${error.message})`); continue; }
    const tones = {}, add = (tone, d) => { if (d) tones[tone] = (tones[tone] ?? "") + d; };
    [...scene.elements].sort((a, b) => a.z - b.z).forEach((el) => draw(el, add));
    out[slide.type] = tones;
  }
  return out;
}

export const written = (kinds) => `// Written by tools/slide-kinds.mjs. Do not edit by hand.\nexport const SLIDE_KINDS = ${JSON.stringify(kinds, null, 0).replace(/("[a-z0-9-]+":\{)/g, "\n  $1")}\n;\n`;

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const kinds = await slideKinds();
  await writeFile(OUT, written(kinds));
  console.log(`${Object.keys(kinds).length} kinds, ${(written(kinds).length / 1024).toFixed(1)} KB`);
}

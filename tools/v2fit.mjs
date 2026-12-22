#!/usr/bin/env node
// Which text in a generated deck the V2 compiler cannot seat, slide by
// slide, in the covering themes (src/v2-fit.js).
//
//   npm run v2fit -- --deck decks/<slug>/deck.yaml [--themes a,b] [--json]
import { readFile } from "node:fs/promises";
import { parseArgs } from "node:util";
import YAML from "yaml";
import { auditDeckFit } from "../src/v2-fit.js";

const { values } = parseArgs({ options: { deck: { type: "string" }, themes: { type: "string" }, json: { type: "boolean" } } });
if (!values.deck) {
  console.error("usage: npm run v2fit -- --deck decks/<slug>/deck.yaml [--themes a,b] [--json]");
  process.exit(2);
}
const deck = YAML.parse(await readFile(values.deck, "utf8"));
const report = await auditDeckFit(deck, values.themes ? { themes: values.themes.split(",") } : {});
if (values.json) {
  console.log(JSON.stringify(report, null, 2));
} else {
  console.log(`${values.deck}: ${report.slides.length} slides in ${report.themes.length} themes`);
  for (const s of report.slides) {
    if (!s.findings.length && !s.folded.length) continue;
    console.log(`\nslide ${s.index + 1} (${s.type}) ${s.headline}`);
    const where = (themes) => (themes.length === report.themes.length ? "every theme" : themes.join(", "));
    const named = (fields) => fields.map((f) => `${f.path} (${f.length})`).join(", ") || "no field traced";
    // One line per deck field set and kind, with the themes it fails in.
    const lines = new Map();
    const note = (label, f) => {
      const key = `${label} ${named(f.fields)}`;
      lines.set(key, [...(lines.get(key) ?? []), f.theme]);
    };
    for (const f of s.findings.filter((f) => f.kind === "intent-cap")) console.log(`  too long for the editor: ${named(f.fields)}: ${f.message}`);
    for (const f of s.findings.filter((f) => f.kind !== "intent-cap")) note(f.kind, f);
    for (const f of s.folded) note("moved to notes", f);
    for (const [key, themes] of lines) console.log(`  ${key}: ${where(themes)}`);
  }
  for (const { index, reason } of report.skipped) console.log(`\nslide ${index + 1} not measured: ${reason}`);
  if (!report.compiled) console.log("the editor refuses this deck until those slides are fixed");
  console.log(report.clean ? "\nevery slide fits" : `\n${report.slides.filter((s) => s.findings.length || s.folded.length).length} slides do not fit somewhere`);
}
process.exitCode = report.clean ? 0 : 1;

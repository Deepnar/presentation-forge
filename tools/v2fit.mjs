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
    const byElement = new Map();
    for (const f of s.findings.filter((f) => f.kind !== "intent-cap")) {
      const key = `${f.kind} ${f.elementId} (${f.role})`;
      byElement.set(key, [...(byElement.get(key) ?? []), f.theme]);
    }
    for (const f of s.findings.filter((f) => f.kind === "intent-cap")) console.log(`  too long for the editor: ${f.message}`);
    for (const [key, themes] of byElement) console.log(`  ${key}: ${themes.length === report.themes.length ? "every theme" : themes.join(", ")}`);
    const folded = new Map();
    for (const f of s.folded) folded.set(f.text, [...(folded.get(f.text) ?? []), f.theme]);
    for (const [text, themes] of folded) console.log(`  moved to notes: "${text.slice(0, 70)}" (${themes.length === report.themes.length ? "every theme" : themes.join(", ")})`);
  }
  if (!report.compiled) console.log("\nnot compiled: the editor refuses the deck until those fields are shorter");
  console.log(report.clean ? "\nevery slide fits" : `\n${report.slides.filter((s) => s.findings.length || s.folded.length).length} slides do not fit somewhere`);
}
process.exitCode = report.clean ? 0 : 1;

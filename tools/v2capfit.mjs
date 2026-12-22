#!/usr/bin/env node
// How much text every field holds in the V2 compiler (src/v2-capfit.js).
//
//   npm run v2capfit [-- --types a,b] [--json out/file.json]
import { writeFile } from "node:fs/promises";
import { parseArgs } from "node:util";
import { v2CapFit } from "../src/v2-capfit.js";

const { values } = parseArgs({ options: { types: { type: "string" }, json: { type: "string" } } });
const rows = await v2CapFit(values.types ? { types: values.types.split(",") } : {});
const why = (r) => (r ? `${r.refused ?? r.kinds.join(", ")} — ${r.misses.length > 3 ? `${r.misses.length} themes` : r.misses.join(", ")}` : "");
let type = null;
for (const r of rows) {
  if (r.type !== type) {
    type = r.type;
    const joint = rows.find((x) => x.type === type && x.path === "*");
    console.log(`\n${type}: every field together holds ${joint.at || "less than 0.5"}x today's caps${r.natural.misses.length ? `; ITS OWN SPECIMEN MISSES (${why(r.natural)})` : ""}`);
  }
  if (r.path === "*") continue;
  console.log(`  ${r.path.padEnd(28)} cap ${String(r.cap).padStart(4)}  holds ${String(r.holds).padStart(4)}${r.breaks ? `  then ${why(r.breaks)}` : "+"}`);
}
if (values.json) await writeFile(values.json, JSON.stringify(rows, null, 1));

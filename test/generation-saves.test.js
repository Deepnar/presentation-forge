import { test, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, readFile, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { createServer } from "node:http";
import YAML from "yaml";

// The finishing pass reads deck.yaml, so what is on disk when writing ends is
// the deck. Driven through the real transport against a fake provider, because
// the fault this pins lived between the generator and the file.
const scratch = await mkdtemp(path.join(tmpdir(), "forge-saves-"));
process.env.FORGE_DECKS_DIR = path.join(scratch, "decks");
process.env.FORGE_CONFIG_DIR = path.join(scratch, "config");
process.env.FORGE_DB_PATH = path.join(scratch, "forge.db");
process.env.SAVES_KEY = "k";
await mkdir(process.env.FORGE_CONFIG_DIR, { recursive: true });
await mkdir(path.join(process.env.FORGE_DECKS_DIR, "cells"), { recursive: true });
after(() => rm(scratch, { recursive: true, force: true }));

test("a slide recovered after the last one was written is in the saved deck", async () => {
  let tries = 0;
  const server = createServer((req, res) => {
    let raw = "";
    req.on("data", (d) => { raw += d; }).on("end", () => {
      const asked = /type: ([a-z-]+)\n/.exec(JSON.parse(raw).messages.at(-1).content)?.[1];
      // The closing slide fails while the deck is written (both tries, then
      // its bullets) and succeeds when it is recovered at the end.
      if (asked === "takeaway" || tries) tries++;
      const slide = asked === "title" ? { type: "title", headline: "Cells" }
        : asked === "takeaway" && tries > 3 ? { type: "takeaway", headline: "Recovered", body: "They do not burn." } : { type: asked, headline: 5 };
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ choices: [{ message: { content: JSON.stringify({ ops: [{ op: "append_slide", slide }] }) }, finish_reason: "stop" }] }));
    });
  });
  const port = await new Promise((r) => server.listen(0, "127.0.0.1", () => r(server.address().port)));
  try {
    await writeFile(path.join(process.env.FORGE_CONFIG_DIR, "models.yaml"), [
      "host: http://127.0.0.1:1", "roles:", "  author:", "    provider: fake", "    model: m",
      "providers:", "  fake:", "    type: openai-compatible", `    baseURL: http://127.0.0.1:${port}/v1`, "    apiKey: env:SAVES_KEY", "    models: [m]",
    ].join("\n"));
    const { writeDeckContent } = await import("../src/ai/pipeline.js");
    const plan = { title: "Cells", sections: ["Why"], slides: [{ type: "title", purpose: "Open.", section: 0 }, { type: "takeaway", purpose: "Land the claim.", section: 1 }] };
    await writeDeckContent({ slug: "cells", plan, theme: "warm-humanist" });
    const saved = YAML.parse(await readFile(path.join(process.env.FORGE_DECKS_DIR, "cells", "deck.yaml"), "utf8"));
    assert.deepEqual(saved.slides.map((s) => s.headline), ["Cells", "Recovered"]);
    assert.deepEqual(saved.sections, ["Why", "Recovered"], "and the section the outline left unnamed");
  } finally { server.close(); }
});

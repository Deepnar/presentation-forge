import test from "node:test";
import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, utimes, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { deckThumb } from "../src/preview.js";

test("a deck's picture is drawn when it is first looked at, once, and again after the deck changes", async (t) => {
  const out = await mkdtemp(path.join(tmpdir(), "forge-thumb-"));
  t.after(() => rm(out, { recursive: true, force: true }));
  const thumbs = path.join(out, "preview", "thumbs");
  let drawn = 0;
  const draw = async () => { drawn++; await new Promise((r) => setTimeout(r, 20)); await rm(thumbs, { recursive: true, force: true }); await mkdir(thumbs, { recursive: true }); await writeFile(path.join(thumbs, "slide-1.png"), "x"); };
  const look = (name = "slide-01.png") => deckThumb(out, name, { draw });
  assert.equal(await look(), null, "no deck, no picture");
  await writeFile(path.join(out, "deck.pptx"), "deck");
  const [a, b] = await Promise.all([look(), look()]);
  assert.equal(a, path.join(out, "preview", "thumbs", "slide-1.png"));
  assert.equal(a, b); assert.equal(drawn, 1, "two people looking draw it once");
  await look(); assert.equal(drawn, 1);
  const before = new Date(Date.now() - 60_000);
  await utimes(thumbs, before, before);
  await look(); assert.equal(drawn, 2);
  assert.equal(await look("slide-99.png"), null); assert.equal(drawn, 2, "a page that is not there draws nothing");
  assert.equal(await look("../../deck.pptx"), null, "a name cannot leave its folder");
});

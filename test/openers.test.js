import test from "node:test";
import assert from "node:assert/strict";
import { opener } from "../app/web/src/lib/openers.js";

test("a new chat never opens with the line the last one had", () => {
  for (let after = 0; after < 9; after++) for (const pick of [0, 0.3, 0.7, 0.999999]) assert.notEqual(opener("Asha", { after, pick, hour: 10 }).at, after);
  const seen = new Set(Array.from({ length: 9 }, (_, i) => opener("Asha", { pick: i / 9, hour: 10 }).text));
  assert.ok(seen.size >= 8);
  for (const text of seen) assert.match(text, /, Asha[?.]/);
  assert.equal([...Array(9)].some((_, i) => /,|undefined/.test(opener("", { pick: i / 9, hour: 10 }).text)), false);
});

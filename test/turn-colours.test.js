import { test } from "node:test";
import assert from "node:assert/strict";
import { turnRound } from "../app/web/src/lib/turnColours.js";

test("black and white change places, hue and transparency stay, and twice is the same picture", () => {
  const px = [0, 0, 0, 255, 255, 255, 255, 40, 128, 128, 128, 255, 200, 20, 20, 255, 10, 60, 90, 0];
  const once = turnRound(Uint8ClampedArray.from(px));
  assert.deepEqual([...once.slice(0, 8)], [255, 255, 255, 255, 0, 0, 0, 40]);
  assert.ok(once[12] > once[13] && once[13] === once[14], "red stays red");
  assert.deepEqual([...turnRound(once)], px);
});

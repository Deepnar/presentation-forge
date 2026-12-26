import { test } from "node:test";
import assert from "node:assert/strict";
import { CM, marginsOf, rulerSteps, settle } from "../app/web/src/lib/guides.js";

test("a guide settles on the middle when near it and on a whole millimetre otherwise", () => {
  assert.equal(settle(6.70, 13.333, 0.05), 13.333 / 2);
  assert.ok(Math.abs(settle(2.001, 13.333, 0.05) * CM - 5.1) < 1e-9);
});

test("the ruler's numbers never crowd each other", () => {
  for (let px = 4; px < 200; px += 3) assert.ok(rulerSteps(px).major * px >= 26, `${px}px a centimetre`);
  assert.deepEqual(rulerSteps(80), { major: 1, minor: 0.1 });
});

test("margins are where most of the text starts, with a plain answer when there is none", () => {
  const text = (x) => ({ kind: "text", x, y: 1, w: 4, h: 1 });
  assert.deepEqual(marginsOf([{ elements: [text(0.9), text(0.9), text(1.4), { kind: "shape", x: 0.4 }] }], 13.333, 7.5).x, [0.9, 13.333 - 0.9]);
  assert.equal(marginsOf([], 13.333, 7.5).x[0], 0.7);
});

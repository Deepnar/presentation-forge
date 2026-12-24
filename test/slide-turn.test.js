import test from "node:test";
import assert from "node:assert/strict";
import { pushes } from "../app/web/src/lib/slideTurn.js";

const clock = () => { let t = 1000; return { now: () => t, wait: (ms) => { t += ms; } }; };

test("one hard push on a trackpad turns one slide, its long tail none", () => {
  const c = clock(), p = pushes(c), got = [];
  for (const d of [4, 18, 60, 140, 180, 150, 120, 90, 70, 50, 34, 20, 12, 6, 3, 1]) { const t = p.take(d); got.push(t); if (t) p.hold(100); c.wait(16); }
  assert.equal(got.filter(Boolean).length, 1);
});

test("a mouse wheel turned on and on moves slide after slide, never two for one notch", () => {
  const c = clock(), p = pushes(c); let turns = 0;
  for (let i = 0; i < 10; i++) { if (p.take(120)) { turns++; p.hold(460); } c.wait(240); }
  assert.ok(turns >= 4 && turns <= 6, String(turns));
});

test("a second push the other way goes back", () => {
  const c = clock(), p = pushes(c);
  assert.equal(p.take(120), 1); p.hold(460); c.wait(700);
  assert.equal(p.take(-120), -1);
});

test("a hand resting on the wheel turns nothing", () => {
  const c = clock(), p = pushes(c);
  for (let i = 0; i < 6; i++) { assert.equal(p.take(i % 2 ? 6 : -6), 0); c.wait(300); }
});

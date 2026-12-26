// A slide with nothing under its heading carries the heading as its block,
// and must not say it twice.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { convertGeneratedDeck } from "../src/projects/legacy-conversion.js";
import { compileSceneDeck } from "../src/v2-compile.js";
import { COVERING_THEMES } from "../src/coverage.js";
import { checkSceneGeometry } from "../packages/core/scene-quality.ts";

const words = (scene) => scene.elements.filter((e) => e.kind === "text").map((e) => (e.paragraphs ?? []).map((p) => p.runs.map((r) => r.text).join("")).join("\n"));

describe("a heading with nothing under it", () => {
  it("is said once, on a cover, a divider and a closing", async () => {
    const { intent } = await convertGeneratedDeck({ title: "Why bridges sway", slides: [
      { type: "title", headline: "Why bridges sway" }, { type: "section", headline: "Wind" }, { type: "closing", headline: "Damp it, or do not march on it" }] });
    for (const theme of COVERING_THEMES) {
      const { scenes } = await compileSceneDeck({ intent, theme, mode: "light" });
      for (const [i, said] of ["Why bridges sway", "Wind", "Damp it, or do not march on it"].entries()) {
        assert.equal(words(scenes[i]).filter((t) => t.trim() === said).length, 1, `${theme}: ${said}`);
        assert.deepEqual(checkSceneGeometry(scenes[i]), []);
      }
    }
  });
  it("is large, in two lines of about one length at most", async () => {
    const { intent } = await convertGeneratedDeck({ title: "T", slides: [{ type: "section", headline: "Wind" }, { type: "section", headline: "Damp it, or do not march on it at all" }] });
    for (const theme of COVERING_THEMES) {
      const { scenes, fitDiagnostics } = await compileSceneDeck({ intent, theme, mode: "light" });
      const [one, two] = scenes.map((s) => s.elements.find((e) => e.id.endsWith(":title:heading")));
      assert.ok(one.paragraphs[0].runs[0].size >= 60, `${theme} ${one.paragraphs[0].runs[0].size}`);
      assert.ok(two.w < one.w && Math.abs(two.x + two.w / 2 - one.x - one.w / 2) < 0.01, `${theme}: narrowed about its middle`);
      assert.deepEqual(fitDiagnostics, []);
    }
  });
  it("keeps what does say more", async () => {
    const { intent } = await convertGeneratedDeck({ title: "Why bridges sway", slides: [{ type: "title", headline: "Why bridges sway", standfirst: "Resonance, wind and people" }, { type: "closing", headline: "Damp it", body: "Or do not march on it." }] });
    const { scenes } = await compileSceneDeck({ intent, theme: "warm-humanist", mode: "light" });
    assert.ok(words(scenes[0]).includes("Resonance, wind and people"));
    assert.ok(words(scenes[1]).some((t) => t.includes("Or do not march on it.")));
  });
});

// A presentation begun blank validates as Layer-C with an id of its own.
import { describe, it } from "node:test";
import assert from "node:assert/strict";

import { buildBlankScenes } from "../app/web/src/lib/v2create.js";
import { validateScene } from "../packages/model/scene.ts";

describe("v2-7a creation builders", () => {
  it("blank scenes are valid, empty, and uniquely identified", async () => {
    const [a] = await buildBlankScenes();
    const [b] = await buildBlankScenes();
    assert.equal((await validateScene(a)).ok, true);
    assert.deepEqual(a.elements, []);
    assert.notEqual(a.id, b.id);
    assert.equal(a.layoutState, "managed");
  });
});

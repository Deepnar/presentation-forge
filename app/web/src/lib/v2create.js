// A presentation begun blank, as validated Layer-C input for
// POST /api/v2/projects. One begun with a kind of slide is compiled by the
// server instead (src/projects/slide-types.js).
import { blankSlide } from "../../../../packages/editor/scene-text.js";
import { validateScene } from "../../../../packages/model/scene.ts";

// One intentionally blank editable slide. Validates vacuously (no
// elements to check) but is still verified before return.
export async function buildBlankScenes() {
  const scene = blankSlide();
  const verdict = await validateScene(scene);
  if (!verdict.ok) throw new Error(`blank scene invalid: ${verdict.errors.join("; ")}`);
  return [scene];
}

export const UNTITLED = "Untitled presentation";

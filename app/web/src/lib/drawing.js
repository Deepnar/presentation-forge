// Drawing a slide needs its checker, its fonts' measurements and its icons:
// more than the rest of a first screen together. Loaded the first time
// something is drawn, never with the page.
export { sceneToSvg } from "../../../../packages/editor/scene-svg.js";
export { validateScene } from "../../../../packages/model/scene.ts";
export { ensureDeckFonts } from "../fonts.js";

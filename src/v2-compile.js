// IO and asset resolution stay outside the deterministic compiler so HTTP and
// headless creation compile the same validated scene document.
import { listStyleNames, listThemeNames, loadStyleDocument, loadThemeDocument } from "./theme-loader.js";
import { validateDeckIntent, normalizeIntent } from "../packages/model/intent.ts";
import { withLook } from "./projects/look.js";
import { validateScene } from "../packages/model/scene.ts";
import { normalizeDesign } from "../packages/core/design.ts";
import { planDeckComposition } from "../packages/compiler/composition.ts";
import { compileDeckDetailed } from "../packages/compiler/compile.js";
import { resolvePlateBackgrounds } from "./v2-plates.js";
import { slideBackgrounds } from "./v2-grounds.js";

// `look` is a token overlay (src/projects/look.js): the person's own colours
// and fonts over the theme's.
export async function compileSceneDeck({ intent, theme = "warm-humanist", style = null, mode = "light", chromeForDeck = null, look = null }) {
  const error = (code, message, details = []) => Object.assign(new Error(message), { code, details });
  if (!(await listThemeNames()).includes(theme)) throw error("bad-theme", `unsupported theme "${theme}"`);
  if (style !== null && !(await listStyleNames()).includes(style)) throw error("bad-style", "unsupported style");
  if (!["light", "dark"].includes(mode)) throw error("bad-mode", "unsupported appearance mode");
  const verdict = await validateDeckIntent(intent);
  if (!verdict.ok) throw error("bad-intent", "deck intent invalid", verdict.errors);
  const clean = normalizeIntent(intent);
  const design = normalizeDesign({ theme: withLook(await loadThemeDocument(theme), look), ...(style ? { style: await loadStyleDocument(style) } : {}), mode });
  const backgrounds = await resolvePlateBackgrounds({ themeName: theme, style, mode, design, look });
  const { plan } = planDeckComposition(clean, design);
  const chrome = chromeForDeck ? chromeForDeck(clean, design, { backgrounds, plan }) : null;
  const detailed = compileDeckDetailed(clean, design, chrome, slideBackgrounds(backgrounds));
  for (const scene of detailed.scenes) {
    const result = await validateScene(scene);
    if (!result.ok) throw error("compile-failed", "compiler produced an invalid scene", result.errors);
  }
  return { ...detailed, design, intent: clean, chrome };
}

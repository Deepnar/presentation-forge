import { surfaceForPlan } from "../../packages/compiler/background.ts";
import { contrastBackground } from "../v2-grounds.js";

// Chrome for a compile, from a recipe: the theme-dependent parts (contrast
// against the slide's ground, muted ink, caption family) come from the
// design being compiled. A slide the recipe does not know is content with
// the fallback presenter.
export function chromeFromRecipe(recipe) {
  return (intent, design, { backgrounds, plan }) => ({ slides: intent.slides.map((slide, index) => {
    const known = recipe.slides[index] ?? { surface: "content", suppressPresenter: false, presenterText: recipe.fallback };
    const ground = surfaceForPlan(plan.slides[index]);
    return {
      slideId: slide.id, surface: known.surface, ...recipe.profile,
      banner: recipe.banner, selectedCrest: recipe.selectedCrest, primaryCrestRatio: recipe.primaryCrestRatio,
      suppressPresenter: known.suppressPresenter,
      presenterText: known.presenterText,
      index: index + 1, total: intent.slides.length,
      background: contrastBackground(backgrounds, ground, design),
      mutedInk: (ground === "content" ? design.palette.inkMuted : design.surfaces[ground].muted).hex, captionFamily: design.roles.caption?.family,
    };
  }) });
}

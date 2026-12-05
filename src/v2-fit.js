// Generation's fit check against the V2 compiler, where decks now live.
// A generated deck is converted as an import converts it and compiled in
// the covering themes, with the footer chrome an imported project gets;
// what the compiler could not seat at the readable floor, and what a
// layout moved off the slide into the notes, is reported per slide of the
// deck. The legacy renderer's measurements (themeMatrix) are not asked.
import { convertGeneratedDeck } from "./projects/legacy-conversion.js";
import { chromeRecipe, chromeFromRecipe } from "./projects/import-source.js";
import { compileSceneDeck } from "./v2-compile.js";
import { COVERING_THEMES } from "./coverage.js";
import { effectiveBranding } from "../packages/core/chrome.ts";
import { FOLDED_NOTES_HEADING } from "../packages/compiler/mechanisms.ts";

// The identity policy's defaults (import-source chromeProfile): footer with
// slide numbers and presenter. No brand marks: a crest's clearance depends
// on the install's artwork, which generation does not choose.
const DEFAULT_PROFILE = { branding: effectiveBranding(undefined), slideNumbers: true, presenterOnSlides: true, crestOnContentSlides: true };

// The converter names slides by position (legacy-s1 is slides[0]).
export function deckIndexOf(slideId) {
  const m = /^legacy-s(\d+)$/.exec(slideId);
  return m ? Number(m[1]) - 1 : null;
}

// What the layout moved into the notes, given the slide's own notes.
export function foldedLines(sceneNotes, ownNotes) {
  if (!sceneNotes) return [];
  const rest = ownNotes ? sceneNotes.slice(ownNotes.length).replace(/^\n\n/, "") : sceneNotes;
  if (!rest.startsWith(`${FOLDED_NOTES_HEADING}\n`)) return [];
  return rest.slice(FOLDED_NOTES_HEADING.length + 1).split("\n").map((l) => l.replace(/^- /, ""));
}

/**
 * @param deck a generated legacy deck object (deck.yaml parsed)
 * @param opts.themes themes to compile in (default: the covering themes)
 * @param opts.identity identity used for the footer's presenter text
 * @returns {{ themes: string[], slides: Array<{ index, type, headline, findings, folded }>, clean: boolean, compiled: boolean }}
 *   findings: { theme, kind, role, elementId, blockId, message } per unfit element,
 *     or kind "intent-cap" (theme null) for text the editor's intent refuses;
 *   folded: { theme, text } per line a layout moved to the notes.
 */
export async function auditDeckFit(deck, { themes = COVERING_THEMES, identity = {}, mode = "light" } = {}) {
  const slides = deck.slides.map((s, index) => ({ index, type: s.type, headline: s.headline ?? (s.type === "title" ? deck.title : ""), findings: [], folded: [] }));
  let intent;
  try {
    ({ intent } = await convertGeneratedDeck(deck));
  } catch (error) {
    // Text longer than the editor's intent accepts refuses the whole
    // import, so nothing compiles: those fields are the findings.
    const over = (error.details ?? []).map((d) => /^slide (\d+): (.*)$/.exec(d.reason ?? "")).filter(Boolean);
    if (error.code !== "unsupported-content" || !over.length) throw error;
    for (const [, n, message] of over) slides[Number(n) - 1]?.findings.push({ theme: null, kind: "intent-cap", role: null, elementId: null, blockId: null, message });
    return { themes: [...themes], slides, clean: false, compiled: false };
  }
  const chromeForDeck = chromeFromRecipe(chromeRecipe(DEFAULT_PROFILE, deck, identity));
  const own = new Map(intent.slides.map((s) => [s.id, s.speakerNotes]));
  for (const theme of themes) {
    const { scenes, fitDiagnostics } = await compileSceneDeck({ intent, theme, mode, chromeForDeck });
    for (const d of fitDiagnostics) {
      const slide = slides[deckIndexOf(d.slideId)];
      if (!slide) continue;
      slide.findings.push({ theme, kind: d.kind, role: d.role, elementId: d.elementId, blockId: d.semanticRef ?? null, message: d.message });
    }
    for (const scene of scenes) {
      const slide = slides[deckIndexOf(scene.id)];
      if (!slide) continue;
      for (const text of foldedLines(scene.notes, own.get(scene.id))) slide.folded.push({ theme, text });
    }
  }
  return { themes: [...themes], slides, clean: slides.every((s) => !s.findings.length && !s.folded.length), compiled: true };
}

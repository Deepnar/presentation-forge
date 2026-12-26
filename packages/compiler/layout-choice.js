// The arrangements a person can pick for a compiled slide, as changes to
// the slide's semantic intent — never coordinates. The compiler still lays
// the slide out; a choice only says how its blocks relate (a sequence, a
// hierarchy, a comparison) and, for some families, how they are arranged.
// A choice is kept on the scene (`layoutChoice`) so that undo, History and
// a theme change all see the same slide the person picked.

export const LAYOUT_CHOICES = [
  { key: "cards", label: "Cards", choice: { relationship: "part-whole" } },
  { key: "compare", label: "Side by side", choice: { relationship: "comparison" } },
  { key: "steps", label: "Steps", choice: { relationship: "sequence", flowDirection: "across" } },
  { key: "steps-down", label: "Steps down", choice: { relationship: "sequence", flowDirection: "down" } },
  { key: "cycle", label: "Cycle", choice: { relationship: "cycle" } },
  { key: "tiers", label: "Tiers", choice: { relationship: "hierarchy", arrangement: "tiers" } },
  { key: "hub", label: "Hub", choice: { relationship: "hierarchy", arrangement: "radial" } },
  { key: "bands", label: "Bands", choice: { relationship: "hierarchy", arrangement: "layers" } },
  { key: "funnel", label: "Funnel", choice: { relationship: "hierarchy", arrangement: "funnel" } },
  { key: "pyramid", label: "Pyramid", choice: { relationship: "hierarchy", arrangement: "pyramid" } },
  { key: "quadrants", label: "Quadrants", choice: { arrangement: "quadrants" } },
  { key: "venn", label: "Overlap", choice: { arrangement: "venn" } },
];

/** A picture that stands next to a slide's own layout instead of leading it. */
export const isBeside = (block) => block.kind === "image" && block.mediaRole === "beside";

// Drawings that need the whole width, whatever they hold.
const WIDE = new Set(["graph", "quadrants", "lanes", "venn", "layers"]);

/**
 * Whether a slide has a layout a picture can stand next to. A table, a chart
 * and a drawn system need all of the slide; whether the words of the rest
 * still fit is measured, not guessed here.
 */
export function takesPicture(slide) {
  const own = slide.blocks.filter((b) => !isBeside(b));
  return own.length > 0 && !own.some((b) => ["table", "chart", "image"].includes(b.kind))
    && !slide.connections?.length && !slide.axes && !WIDE.has(slide.layoutHint?.arrangement);
}

export const PICTURE_CHOICES = [
  { key: "auto", label: "Suggested" },
  { key: "right", label: "Right" },
  { key: "left", label: "Left" },
  { key: "top", label: "Top" },
  { key: "none", label: "None" },
];
export const ASKS_PICTURE = "Put a picture here";

/** Where somebody put the slide's picture, "auto" when the layout chose, or "none". */
export function pictureSide(slide) {
  if (!slide.blocks.some((b) => b.kind === "image")) return "none";
  return slide.layoutHint?.mediaSide ?? "auto";
}

// One picture beside words can change sides, go, or come. A slide that is
// only its pictures has nothing to stand them next to.
function withPictureChoice(slide, side) {
  if (!side) return slide;
  const images = slide.blocks.filter((b) => b.kind === "image"), rest = slide.blocks.filter((b) => b.kind !== "image");
  if (images.length > 1 || !rest.length) return slide;
  if (side === "none") return images.length ? { ...slide, blocks: rest } : slide;
  if (side === "auto" && images.length) {
    const { mediaSide, ...hint } = slide.layoutHint ?? {};
    return mediaSide ? { ...slide, layoutHint: hint } : slide;
  }
  if (!images.length && !takesPicture(slide)) return slide;
  // Only a picture that stands beside a layout can stand across the top of it.
  if (side === "top" && !takesPicture({ ...slide, blocks: rest })) return slide;
  const blocks = images.length ? slide.blocks.map((b) => (b === images[0] && side === "top" ? { ...b, mediaRole: "beside" } : b)) : [...slide.blocks, { id: `${slide.id}-picture`, kind: "image", mediaRole: "beside", src: "", alt: ASKS_PICTURE }];
  return { ...slide, blocks, ...(side === "auto" ? {} : { layoutHint: { ...(slide.layoutHint ?? {}), mediaSide: side } }) };
}

const KEYS = ["relationship", "arrangement", "flowDirection"];

export function sameChoice(a, b) {
  return KEYS.every((k) => (a?.[k] ?? null) === (b?.[k] ?? null));
}

export function choiceKey(choice) {
  if (!choice || KEYS.every((k) => choice[k] === undefined)) return "auto";
  return LAYOUT_CHOICES.find((c) => sameChoice(c.choice, choice))?.key ?? null;
}

// The slide intent with the choice applied. A choice replaces the intent's
// own structural hints outright — a stored recipe or arrangement would
// otherwise outrank the relationship it names.
export function withLayoutChoice(slide, choice) {
  return withPictureChoice(withArrangement(slide, choice), choice?.picture ?? null);
}

// A slide whose content is one bulleted list is one thing to a layout: laid
// out as steps it was the same list, small, under an empty band. Under a
// choice each point is a part of its own, `<list>-i1` onwards.
const context = (b) => b.kind === "callout" && b.emphasis === "context";
export const SPREAD = /^(.+)-i(\d+)$/;
function spreadList(slide) {
  const own = slide.blocks.filter((b) => !context(b) && b.kind !== "image"), [list] = own;
  if (own.length !== 1 || list.kind !== "list" || list.items.length < 2 || list.items.length > 6) return slide;
  const points = list.items.map((text, i) => ({ id: `${list.id}-i${i + 1}`, kind: "text", text }));
  return { ...slide, blocks: slide.blocks.flatMap((b) => (b === list ? points : [b])) };
}

function withArrangement(slide, choice) {
  if (!choice || KEYS.every((k) => choice[k] === undefined)) return slide;
  const out = spreadList(structuredClone(slide));
  const hint = { ...(out.layoutHint ?? {}) };
  delete hint.recipe;
  delete hint.arrangement;
  delete hint.flowDirection;
  if (choice.arrangement !== undefined) hint.arrangement = choice.arrangement;
  if (choice.flowDirection !== undefined) hint.flowDirection = choice.flowDirection;
  if (choice.relationship !== undefined) out.relationship = choice.relationship;
  else delete out.relationship;
  if (Object.keys(hint).length) out.layoutHint = hint; else delete out.layoutHint;
  return out;
}

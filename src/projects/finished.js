/**
 * Whether a generated deck on disk is finished. `ready` is written once every
 * slide exists, so a checkpoint left beside a ready deck is litter from a run
 * that died drawing previews, not a run to wait for. A deck may also be
 * shorter than its outline: a repeated slide is dropped, or a person removed
 * some; it is still finished when it ends the way the outline ends.
 */
export function deckFinished({ meta, deck, plan }) {
  const slides = deck?.slides;
  if (meta?.status !== "ready" || !Array.isArray(slides) || !slides.length) return false;
  if (plan == null) return true;
  if (!Array.isArray(plan.slides) || !plan.slides.length) return false;
  if (slides.length >= (Number.isInteger(meta.finalSlides) ? meta.finalSlides : plan.slides.length)) return true;
  const last = plan.slides.at(-1)?.type;
  return Boolean(last) && slides.at(-1).type === last && plan.slides.filter((s) => s?.type === last).length === 1;
}

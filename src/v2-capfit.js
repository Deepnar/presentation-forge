// How much text each field of each slide type holds in the V2 compiler: the
// measurement the schema's caps are set from. src/capfit.js asks the same of
// the legacy renderer, whose fixed boxes the old caps came from.
//
// A trial is one slide with one field at one length, its neighbours at a
// working length. Trials are packed many to a deck, because the audit costs
// the same for one slide as for fifty.
import { auditDeckFit } from "./v2-fit.js";
import { capInventory, filler, grow, seedShared } from "./capfit.js";
import { specimenDeck } from "./specimens.js";
import { COVERING_THEMES } from "./coverage.js";

const PER_DECK = 50;
// Shared fields at the length a written deck gives them, not at their caps.
const WORKING = { headline: 60, standfirst: 110 };

// Text a layout gives up on, moved to the notes, is a miss like an overflow.
async function missesOf(slides, themes) {
  const out = [];
  for (let i = 0; i < slides.length; i += PER_DECK) {
    const batch = slides.slice(i, i + PER_DECK);
    const report = await auditDeckFit({ title: "Capacity", sections: ["Capacity"], slides: batch }, { themes });
    const refused = new Map(report.skipped.map((s) => [s.index, s.reason]));
    for (const s of report.slides) {
      const where = new Set([...s.findings, ...s.folded].map((f) => f.theme ?? "every theme"));
      out.push({
        misses: refused.has(s.index) ? ["every theme"] : [...where],
        refused: refused.get(s.index) ?? null,
        kinds: [...new Set([...s.findings.map((f) => f.kind), ...(s.folded.length ? ["moved to notes"] : [])])],
      });
    }
  }
  return out;
}

export async function workingSlide(type) {
  const found = (await specimenDeck()).slides.find((s) => s.type === type);
  if (!found) return null;
  const slide = { ...(await seedShared(found)), section: 0 };
  for (const [name, length] of Object.entries(WORKING)) if (typeof slide[name] === "string") slide[name] = filler(length);
  return slide;
}

/**
 * @param opts.types slide types (default: all)
 * @param opts.scales lengths to try, as multiples of today's cap
 * @returns one row per field: { type, path, cap, natural, holds, at, breaks }
 *   natural: the slide's own specimen text already misses;
 *   holds: the longest tried length every theme seats, with `at` its multiple;
 *   breaks: at the next length up, the themes and kinds that miss.
 */
export async function v2CapFit({ types, scales = [0.5, 0.75, 1, 1.25, 1.5, 2, 2.5, 3, 4], themes = COVERING_THEMES } = {}) {
  const all = [...new Set((await specimenDeck()).slides.map((s) => s.type))];
  const trials = [];
  for (const type of types ?? all) {
    const slide = await workingSlide(type);
    if (!slide) continue;
    const inventory = await capInventory(slide);
    trials.push({ type, path: null, slide });
    for (const path of new Set(inventory.map((f) => f.path))) {
      const mine = inventory.filter((f) => f.path === path);
      for (const scale of scales) trials.push({ type, path, cap: mine[0].cap, scale, slide: await grow(slide, scale, mine) });
    }
    for (const scale of scales) trials.push({ type, path: "*", scale, slide: await grow(slide, scale, inventory) });
  }
  const results = await missesOf(trials.map((t) => t.slide), themes);
  const rows = new Map();
  const natural = new Map();
  trials.forEach((t, i) => {
    const r = results[i];
    if (t.path === null) { natural.set(t.type, r); return; }
    const key = `${t.type} ${t.path}`;
    if (!rows.has(key)) rows.set(key, { type: t.type, path: t.path, cap: t.cap ?? null, natural: natural.get(t.type), at: 0, holds: 0, breaks: null });
    const row = rows.get(key);
    if (row.breaks) return;
    if (r.misses.length) row.breaks = { scale: t.scale, ...r };
    else { row.at = t.scale; row.holds = t.cap ? Math.round(t.cap * t.scale) : null; }
  });
  return [...rows.values()];
}

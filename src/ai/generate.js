import { ModelStopError, endsRun } from "./stops.js";
import { chatJSON, authorTransport } from "./ollama.js";
import { buildOpsSchema, applyOps, slideFromOps } from "./ops.js";
import { selectResearch, slideQuery, CALL_RESEARCH_CHARS } from "./retrieve.js";
import { imageSeat } from "./images.js";
import { isDataSlide } from "./quality.js";
import { AUTO_SLIDES, earnDividers, fillTo, partShares, shareSlides, slidesPerPart, talkLength } from "./share.js";
import { subjectTerms } from "./research.js";
import { amountNote, factsWanted, isLevel, levelNote, tooHard } from "../../packages/brief/levels.js";
import { flattenSlide } from "./grounding.js";
import { cutSentences, digestSlide, distinctDividers, headlineEchoes, headWords, jaccard, lostDoubt, nearDuplicateHeadlines, repeatedLines, sameSlide, isOrder, strayLines, unfinishedLines, wholeSentences, withSigns } from "./coherence.js";
import { slideCatalog, catalogForType, deckSchema, familyFor, densityBudget, dataAffinityNote, numericFactCount } from "./catalog.js";
import { validateDeck } from "../validate.js";
import { cutToCaps, cutToWords } from "./trim.js";
import { keepWords } from "./kept.js";
import { figureRefusal, unsourcedInText, withoutUnsourced } from "./chartfacts.js";
import { straighten, titled, withoutEcho } from "./slideshape.js";
import { DIVIDER_TYPES, FRONT_MATTER_TYPES, REFERENCE_TYPES, presentingNames, targetSections, assignPresenters } from "./team.js";
import { placeholderSlides } from "../placeholders.js";
import { slideTypesFor, talkPoints } from "./talk.js";

export function synthesisNote(mode) {
  if (mode !== "full") return "";
  return [
    "",
    "You are writing at full strength — write like a strong writer, not a template:",
    "- Lead with a specific claim, then its evidence: a named mechanism, a dated",
    "  result, a real number from the RESEARCH NOTES. Never paraphrase a section",
    "  heading as a slide.",
    "- Bullets are complete statements (subject + claim + evidence), each with its",
    "  own substance — never three bullets saying the same thing.",
    "- Standfirsts and subtexts carry a real hook or a framing fact, not a",
    "  restatement of the headline.",
    "- Vary sentence structure. No filler openers ('This slide covers…', 'In",
    "  today's world'), no empty hedging, no template-y phrasing.",
    "- Where the notes carry a figure, date or name, say it. Grounding runs after",
    "  you: every number you write must appear in the RESEARCH NOTES.",
    "- Every field has a length it reads best at, given with its name. Write to",
    "  that; the larger number is where the text is cut, not a target. In a",
    "  short label a precise phrase beats a long one; richer prose lives in the",
    "  generous fields.",
  ].join("\n");
}

const MAX_ASKS = 4;
// Letters, because a slide already carries a section number and a small
// model gives the one where the other is meant.
const ASK_LETTERS = ["A", "B", "C", "D"];

const outlineSchema = ({ maxSlides = 24, sectionCap, minSlides = 3, typeMax = 24, asks = 0 } = {}) => ({
  type: "object",
  required: ["title", "sections", "slides"],
  properties: {
    // The deck schema's own title limit. 52 forced a 74-character topic to
    // be cut mid-phrase; a title slide holds 120 characters on four lines in
    // every covering theme, wrapped as the editor wraps.
    title: { type: "string", maxLength: 90 },
    subtitle: { type: "string", maxLength: 140 },
    sections: {
      type: "array",
      minItems: 1,
      maxItems: sectionCap,
      items: { type: "string", maxLength: 40 },
    },
    slides: {
      type: "array",
      minItems: Math.min(minSlides, maxSlides + sectionCap + 2),
      maxItems: maxSlides + sectionCap + 2,
      items: {
        type: "object",
        required: ["type", "purpose", ...(asks ? ["answers"] : [])],
        properties: {
          type: { type: "string", maxLength: typeMax },
          section: { type: "integer", minimum: 0, maximum: Math.max(0, sectionCap - 1) },
          purpose: {
            type: "string",
            maxLength: 180,
            description: "What this slide must convey. One specific sentence.",
          },
          ...(asks ? {
            answers: {
              enum: [...ASK_LETTERS.slice(0, asks), "none"],
              description: "The letter, from THE BRIEF ASKS, of the part this slide answers.",
            },
          } : {}),
        },
      },
    },
  },
});

const ASKING = "how|why|which|what|whether|where|when|who";

/**
 * The separate things a brief asks, in its own words: "how X works, and which
 * ones worked" is two. Read from the sentence rather than asked of a model,
 * which rewords them until the awkward one is gone. Empty when the brief asks
 * one thing, or is too long to be read this way.
 */
export function briefAsks(brief) {
  const text = String(brief ?? "").trim();
  const listed = text.split("\n").map((l) => /^\s*(?:[-*•]|\d+[.)])\s+(.+)/.exec(l)?.[1]?.trim()).filter(Boolean);
  let parts = listed;
  if (parts.length < 2) {
    if (text.length > 300 || text.includes("\n")) return [];
    const asked = text.split(new RegExp(`[?;]\\s+|,?\\s+and\\s+(?=(?:${ASKING})\\b)|,\\s+(?=(?:${ASKING})\\b)`, "i"));
    const rest = text.split(/:\s+/)[1];
    // A list after a colon names its parts, however short: "causes" is one.
    // Carrying the topic with each made "How cities cool: causes" read as the
    // whole question, and the causes were never planned.
    if (rest?.includes(",")) {
      const named = rest.split(/,\s+(?:and\s+)?/), few = (p) => p.trim().split(/\s+/).length <= 4;
      // "batteries, pumped hydro and hydrogen" names three things, not two.
      const pair = /,\s+and\s/.test(rest) ? [] : named.at(-1).split(/\s+and\s+/);
      return tidyAsks(pair.length === 2 && [...named.slice(0, -1), ...pair].every(few) ? [...named.slice(0, -1), ...pair] : named);
    }
    parts = asked;
  }
  return tidyAsks(parts.filter((p) => p.trim().split(/\s+/).length > 1));
}

// The letters are this prompt's bookkeeping. Left in a purpose, "part B of the
// brief" is what the slide's writer puts on the slide.
export function withoutLetters(purpose) {
  const out = purpose
    .replace(/[,\s]*(?:\b(?:as|question|framed|asked(?:\s+about)?|called for)\s+)*\b(?:in|from|for|of|by)\s+(?:the\s+brief[\u2019']s\s+)?part\s+[A-D]\b(?:\s+of\s+the\s+brief)?/gi, "")
    .replace(/^(\s*(?:address|answer|cover)\w*)\s+part\s+[A-D]\b(?:\s+of\s+the\s+brief)?\s*[\u2014\u2013:-]*\s*/i, "")
    .replace(/\s+([.,;])/g, "$1").trim();
  return out && out !== purpose ? out[0].toUpperCase() + out.slice(1) : purpose;
}

function tidyAsks(list) {
  const parts = list.map((p) => p.trim().replace(/[?.;,]+$/, "").slice(0, 120)).filter(Boolean);
  return parts.length > 1 ? parts.slice(0, MAX_ASKS) : [];
}

const answersOne = (s) => !DIVIDER_TYPES.has(s.type) && !FRONT_MATTER_TYPES.has(s.type) && s.type !== "takeaway";

/** How many slides each thing the brief asks is owed: a real share, never a token one. */
const owedPerAsk = (slides, asks) => Math.max(1, Math.floor(slides.filter(answersOne).length / (asks.length * 4)));

/** The asks the outline answers too thinly, as indexes into `asks`. */
export function thinAsks(slides, asks) {
  const owed = owedPerAsk(slides, asks);
  return asks.map((_, i) => i).filter((i) => slides.filter((s) => answersOne(s) && s.answers === i).length < owed);
}

/** A part of the brief that can name a section: "causes", not "why they matter". */
const namesAPart = (ask) => ask.length <= 40 && !new RegExp(`^(?:${ASKING})\\b`, "i").test(ask);

/**
 * An outline that answers every part of the brief. A brief that asks how
 * something works and which ones worked gets twenty slides on the first half
 * when the notes lean that way. What is still missing after a second asking
 * is added where the brief has it, in place of a slide that answers nothing
 * when the outline is full. A part nothing answers at all opens its own
 * section when `sections` may grow: causes do not belong under "Health impact".
 */
export function coverAsks(slides, asks, contentCap, sections = null) {
  let out = [...slides];
  let names = sections;
  for (const ask of thinAsks(out, asks)) {
    if (out.filter((s) => !DIVIDER_TYPES.has(s.type)).length >= contentCap) {
      const idle = out.findLastIndex((s) => answersOne(s) && !Number.isInteger(s.answers));
      if (idle < 0) continue;
      out.splice(idle, 1);
    }
    const spec = { type: "cards", purpose: `Answer this part of the brief directly, with named examples from the research: ${asks[ask]}`.slice(0, 180), answers: ask };
    let earlier = out.findLastIndex((s) => answersOne(s) && s.answers <= ask);
    while (earlier >= 0 && out[earlier + 1] && answersOne(out[earlier + 1]) && !Number.isInteger(out[earlier + 1].answers)) earlier++;
    const later = out.findIndex((s) => answersOne(s) && s.answers > ask);
    const unmet = !out.some((s) => answersOne(s) && s.answers === ask);
    // A part nothing answered gets a second slide while there is room, or one
    // slide stands for a quarter of what was asked.
    const room = contentCap - out.filter((s) => !DIVIDER_TYPES.has(s.type)).length;
    const specs = [spec, ...(unmet && room >= 2 && contentCap >= 10 ? [{ type: "stacked-list", purpose: `Go one step further on the same part of the brief, with different examples or figures from the research: ${asks[ask]}`.slice(0, 180), answers: ask }] : [])];
    if (names && unmet && namesAPart(asks[ask])) {
      const at = later >= 0 ? out[later].section ?? 0 : names.length;
      out = out.map((s) => ((s.section ?? 0) >= at && !["title", "agenda"].includes(s.type) ? { ...s, section: (s.section ?? 0) + 1 } : s));
      names = [...names.slice(0, at), asks[ask][0].toUpperCase() + asks[ask].slice(1), ...names.slice(at)];
      const next = out.findIndex((s) => s.type === "closing" || ((s.section ?? 0) > at && !["title", "agenda"].includes(s.type)));
      out.splice(next < 0 ? out.length : next, 0, ...specs.map((s) => ({ ...s, section: at })));
      out = out.map((s) => (s.type === "closing" ? { ...s, section: names.length - 1 } : s));
      continue;
    }
    const last = out.findLastIndex(answersOne);
    const near = earlier >= 0 ? earlier : later >= 0 ? later : last;
    out.splice(earlier < 0 && later >= 0 ? later : near + 1, 0, ...specs.map((s) => ({ ...s, section: out[near]?.section ?? 0 })));
  }
  return { slides: out, sections: names };
}

const FACT_TYPES = ["cards", "stacked-list", "feature-grid"];

/**
 * One content slide in four may be a chart. Told the notes hold figures, a
 * planner makes most beats charts "showing how effective" something is, and
 * the writer has to find numbers for them. The ones whose purpose names a
 * figure are kept first.
 */
export function spareCharts(slides) {
  const charts = slides.map((s, i) => ({ s, i })).filter(({ s }) => s.type === "chart");
  const most = Math.max(1, Math.floor(slides.filter((s) => !DIVIDER_TYPES.has(s.type)).length / 4));
  if (charts.length <= most) return slides;
  const figured = ({ s }) => (/\d/.test(String(s.purpose)) ? 0 : 1);
  const spare = [...charts].sort((a, b) => figured(a) - figured(b) || a.i - b.i).slice(most).map(({ i }) => i).sort((a, b) => a - b);
  return slides.map((s, i) => (spare.includes(i) ? { ...s, type: FACT_TYPES[spare.indexOf(i) % FACT_TYPES.length] } : s));
}

/** The title and agenda first and the closing last, wherever the outline put them. */
export function inRunningOrder(slides) {
  const place = (s) => (s.type === "title" ? 0 : FRONT_MATTER_TYPES.has(s.type) ? 1 : s.type === "closing" ? 3 : 2);
  return slides.map((s, i) => ({ s, i })).sort((a, b) => place(a.s) - place(b.s) || a.i - b.i).map(({ s }) => s);
}

/**
 * One plain list in four, and never two running. A planner told to vary its
 * types still answers most beats with `bullets`; the rest hold the same facts
 * as cards, a stacked list or a grid.
 */
export function spareLists(slides) {
  const most = Math.max(1, Math.floor(slides.filter((s) => !DIVIDER_TYPES.has(s.type)).length / 4));
  const out = [];
  let kept = 0;
  let turn = 0;
  for (const s of slides) {
    if (s.type !== "bullets" || (kept < most && out.at(-1)?.type !== "bullets")) {
      if (s.type === "bullets") kept++;
      out.push(s);
      continue;
    }
    if (FACT_TYPES[turn % FACT_TYPES.length] === out.at(-1)?.type) turn++;
    out.push({ ...s, type: FACT_TYPES[turn++ % FACT_TYPES.length] });
  }
  return out;
}

const PLAIN_TYPES = new Set(["bullets", "cards", "stacked-list", "feature-grid", "illustrated-points"]);

// Whether a list says fewer things than it was handed to say, for people who
// came for all of them: what to tell its writer, or null.
function leavesOut(slide, point, level) {
  if (!isLevel(level) || !point || !PLAIN_TYPES.has(slide.type)) return null;
  const items = Math.max(0, ...Object.values(slide).filter((v) => Array.isArray(v)).map((v) => (v === slide.cites ? 0 : v.length)));
  const due = Math.min(point.facts.length, factsWanted(level));
  return due > 2 && items < Math.ceil(due * 0.75) ? `it says ${items} thing${items === 1 ? "" : "s"} and was given ${point.facts.length} facts: give each fact its own point, as a whole sentence` : null;
}
const MEASURES = /\b(?:measured|reduc\w+|lower\w*|cuts?|raises?|increas\w+|cost\w*|sav\w+|rates?|share|percent|temperatures?|efficien\w+|results?|most|risk)\b/i;

/**
 * Notes full of figures get a slide that shows them. A planner told so may
 * still plan none; the beat most likely to have been measured becomes `stats`,
 * two of them in a long deck, in different parts. The writer falls back to a
 * list where the notes hold no figure for it.
 */
export function withFigures(slides, research) {
  if (numericFactCount(research) < 5 || slides.some(isDataSlide)) return slides;
  const beats = slides.map((s, i) => ({ s, i })).filter(({ s }) => PLAIN_TYPES.has(s.type) && s.purpose);
  const fit = ({ s }) => (/\d/.test(s.purpose) ? 2 : 0) + (MEASURES.test(s.purpose) ? 1 : 0);
  const chosen = new Map();
  for (const b of [...beats].sort((a, c) => fit(c) - fit(a) || a.i - c.i)) {
    if (chosen.size >= (beats.length >= 10 ? 2 : 1) || !fit(b)) break;
    if (!chosen.has(b.s.section ?? 0)) chosen.set(b.s.section ?? 0, b.i);
  }
  const picked = new Set(chosen.values());
  return slides.map((s, i) => (picked.has(i) ? { ...s, type: "stats", purpose: `${s.purpose} Show it in the figures the research gives.` } : s));
}

const OPENS_A_PART = /^(?:open|introduce|transition|move|start|begin|mark|divide|set the (?:stage|scene)|section|divider|signal)/i;

/**
 * Each section's slides together, in the order the sections are named. An
 * outline can return to a part it has left; the listener cannot. A divider in
 * the middle of its own part opens nothing: one that carries a claim becomes
 * the slide that makes it, the rest go.
 */
export function inSectionOrder(slides) {
  const fixed = (s) => s.type === "title" || s.type === "closing" || FRONT_MATTER_TYPES.has(s.type);
  const body = slides.filter((s) => !fixed(s));
  const last = body.at(-1)?.type === "takeaway" ? [body.pop()] : [];
  const begun = new Set();
  const grouped = body
    .map((s, i) => ({ s, i }))
    .sort((a, b) => (a.s.section ?? 0) - (b.s.section ?? 0) || a.i - b.i)
    .map(({ s }) => {
      const first = !begun.has(s.section ?? 0);
      begun.add(s.section ?? 0);
      if (first || !["section", "chapter"].includes(s.type)) return s;
      return OPENS_A_PART.test(String(s.purpose ?? "")) ? null : { ...s, type: "cards" };
    })
    .filter(Boolean);
  const from = slides.findIndex((s) => !fixed(s));
  if (from < 0) return slides;
  return [...slides.slice(0, from), ...grouped, ...last, ...slides.slice(from).filter(fixed)];
}

/** Sections the outline named and then gave no slide to, taken out. */
export function withoutEmptySections(slides, sections) {
  const used = new Set(slides.filter((s) => !DIVIDER_TYPES.has(s.type) && !FRONT_MATTER_TYPES.has(s.type)).map((s) => s.section ?? 0));
  const keep = sections.map((_, i) => i).filter((i) => used.has(i));
  if (!keep.length || keep.length === sections.length) return { slides, sections };
  const at = (n) => Math.max(0, keep.filter((k) => k <= n).length - 1);
  return {
    sections: keep.map((i) => sections[i]),
    slides: slides
      .filter((s) => !(["section", "chapter"].includes(s.type) && !used.has(s.section ?? 0)))
      .map((s) => (Number.isInteger(s.section) ? { ...s, section: at(s.section) } : s)),
  };
}

const SEATABLE_TYPES = new Set(["bullets", "numbered-list", "stacked-list", "icon-list"]);

const SHOWABLE = /\b(?:bus(?:es)?|vehicle|fleet|charger|charging|depot|station|plant|site|facility|equipment|hardware|device|panel|battery|batteries|cell|module|grid|installation|prototype|machine|sensor|robot|building|campus|laboratory|lab|field|factory|assembly|component|architecture|layout|diagram|map|network|infrastructure)\b/i;

export function seatIllustratedBeats(slides, { max = 3 } = {}) {
  const out = [...slides];
  const seatedSections = new Set();
  let seated = 0;
  for (let i = 0; i < out.length && seated < max; i++) {
    const s = out[i];
    if (!SEATABLE_TYPES.has(s.type)) continue;
    if (!SHOWABLE.test(String(s.purpose ?? ""))) continue;
    const sec = s.section ?? 0;
    if (seatedSections.has(sec)) continue;
    out[i] = { ...s, type: "illustrated-points" };
    seatedSections.add(sec);
    seated++;
  }
  return out;
}

export function planTypeMaxLength(types) {
  return types.reduce((n, t) => Math.max(n, t.length), 0);
}

export async function planDeck({ brief, briefing = "", theme, identity, research = "", maxSlides = AUTO_SLIDES, slidesPerMember = null, sections: fixedSections = null, focuses = [], owners = null, model, signal, chat = chatJSON }) {
  const catalog = await slideCatalog();
  const schema = await deckSchema();
  const types = schema.definitions.slide.properties.type.enum;

  const voice = theme?.voice ?? {};
  const sectionCap = fixedSections?.length || targetSections(identity);
  const presenters = presentingNames(identity);
  const { total: contentCap, exact } = talkLength({ maxSlides, slidesPerMember, people: presenters.length });
  const fullStrength = (await authorTransport({ model })) === "cloud";
  const teamNote = presenters.length
    ? `The team of ${presenters.length} presenting members (${presenters.join(", ")}) presents the deck together — one member per part, each member presenting only content slides, never the dividers.`
    : `Plan the deck as about ${sectionCap} major parts.`;
  const sizingNote = slidesPerMember && presenters.length
    ? `- Size the talk to the team: about ${contentCap} content slides, roughly ${slidesPerMember} per presenting member. The title, section dividers and closing slide are structural and do not count toward that number.`
    : exact
      ? `- Plan about ${contentCap} content slides and never more; the title, section dividers and closing slide are extra and do not count toward that number.`
      : "";

  const planned = (list) => list.filter((s) => !DIVIDER_TYPES.has(s.type)).length;
  const dueParts = (have, total) => partShares(have, { total, owners });

  const asks = briefAsks(brief);
  const system = [
    "You plan presentation decks. You do not write slide content yet.",
    "A strong deck is judged by one thing: after the last slide, the audience",
    "remembers the takeaway and can act on it. Plan for that.",
    "",
    `Available slide types: ${types.join(", ")}.`,
    "",
    catalog,
    "",
    "Rules:",
    "- The first slide is always type `title`.",
    "- `title` is at most 90 characters and must read as a complete title on its",
    "  own. If the topic is longer, rewrite it shorter (keep the subject, drop",
    "  scaffolding like 'How… and why…'); never cut it mid-phrase or end it on a",
    "  word like 'for', 'and' or 'of'. Put what did not fit in `subtitle`.",
    "- Use `section` dividers to open each major part.",
    "- Every slide's `section` is a 0-based index into your `sections` array.",
    ...(asks.length
      ? [
          "- Every lettered part under THE BRIEF ASKS gets its own slides and its fair share",
          "  of them. Set a slide's `answers` to the letter of the part it answers. Notes that",
          "  lean to one part do not excuse skipping another. A `purpose` is about the subject:",
          "  it never mentions the brief, its parts or their letters.",
        ]
      : []),
    "- One divider opens a part: never a `section` and a `chapter` together.",
    "- `purpose` states what that slide must convey — ONE specific sentence, under",
    "  ~140 characters, with a concrete claim when the research carries one. It is",
    "  a private brief for the writer, never slide text, so it must stay brief.",
    "- If the briefing contains a Thesis/takeaway line, it is the deck's central claim — every major part and the closing must prove it; the closing lands that sentence.",
    "- Respect the Evidence / constraints line — never invent figures beyond it, and the research must cover it.",
    "- The audience and emphasis answers are strategy: every slide must serve the",
    "  stated takeaway, and the ideas marked 'most important' must own the most",
    "  slides and the strongest evidence. Cut anything that doesn't.",
    "- The deck must be a complete talk, in presentation flow: it opens on the",
    "  title, then an INTRO beat that frames the topic for THIS audience, then",
    "  the body sections in a sensible story arc, and it CLOSES with a conclusion",
    "  that lands the takeaway. Always include the intro and the closing — do not",
    "  leave the talk to trail off at the last body section, whatever the brief says.",
    ...(fullStrength
      ? [
          "- On this path the `purpose` is the writer's brief at full strength: name the",
          "  specific claim the slide must land, including its key figure when the",
          "  research carries one — still one sentence, still under 180 characters.",
        ]
      : []),
    "- `sections` labels are short — two to four words each — and there is one",
    "  for every section a slide points at.",
    "- The deck is about the BRIEF's subject. A company, product or vendor the",
    "  brief does not name is evidence for one or two slides, never a section and",
    "  never the conclusion, however much of the notes comes from its own site.",
    "- Vary the types across families. A deck of nothing but `bullets` is a failure.",
    "- Think in terms of what each beat needs: a number → data family, a process →",
    "  flow family, a comparison → comparison family, a definition → definition",
    "  type, a key moment → callout family, a stage in time → timeline family.",
    "- `freeform` renders the whole slide from the writer's HTML — use it sparingly",
    "  for a hero moment, never for a whole deck of text.",
    "- Avoid image-REQUIRING types (`image`, `image-text`, `image-grid`, `hero-image`,",
    "  `split-screen`, `side-by-side`) unless the brief actually names image files —",
    "  the writer has no image to draw from and must not invent one.",
    "- `illustrated-points` is NOT one of those and the rule above does not apply",
    "  to it: it is a LIST type whose image field is OPTIONAL, so choosing it",
    "  commits you to nothing. Use it for a beat where a photograph or diagram",
    "  would genuinely help — a physical thing, a place, a piece of equipment.",
    ...(fixedSections?.length
      ? [
          "The talk's parts are FIXED — an approved split the writer must not change:",
          fixedSections.map((s, i) => `${i}. ${s}`).join("\n"),
          "Every slide's `section` is an index into exactly that list. Do not add, merge, split or rename parts.",
          ...(exact ? [`Content slides for each part, dividers not counted: ${dueParts(new Array(fixedSections.length).fill(0), contentCap).map((n, i) => `${i}: ${n}`).join(", ")}.`] : []),
        ]
      : [`- Structure the talk as about ${sectionCap} major parts, each member taking one.`]),
    dataAffinityNote(research),
    voice.prefers?.length ? `- Favour: ${voice.prefers.join("; ")}.` : "",
    voice.density ? `- Density: ${voice.density}.` : "",
    sizingNote,
  ].filter(Boolean).join("\n");

  const contentFloor = slidesPerMember && presenters.length
    ? Math.min(contentCap, presenters.length * slidesPerMember)
    : Math.min(contentCap, Math.max(presenters.length, sectionCap));

  // What each fixed part is due, from what an outline gave it.
  const wanted = (o) => (exact ? contentCap : Math.min(contentCap, Math.max(planned(o.slides), enough)));
  const unevenBy = (o) => {
    if (!fixedSections?.length) return 0;
    const have = slidesPerPart(o.slides, fixedSections.length);
    return dueParts(have, wanted(o)).reduce((n, due, i) => n + Math.max(0, due - have[i]), 0) / Math.max(1, wanted(o));
  };

  const askOutline = async (faults = []) => {
    const res = await chat({
      role: "author",
      model,
      signal,
      schema: outlineSchema({
        maxSlides: contentCap,
        sectionCap,
        minSlides: contentFloor + 2,
        typeMax: planTypeMaxLength(types),
        asks: asks.length,
      }),
      messages: [
        { role: "system", content: system },
        {
          role: "user",
          content: [
            research ? `RESEARCH NOTES\n${research}\n` : "",
            `BRIEF\n${brief}`,
            asks.length ? `\nTHE BRIEF ASKS\n${asks.map((a, i) => `${ASK_LETTERS[i]}. ${a}`).join("\n")}` : "",
            briefing ? `\n${briefing}` : "",
            identity?.academic?.subject ? `\nSubject: ${identity.academic.subject}` : "",
            `\n${teamNote}`,
            faults.length ? `\nWHAT WAS WRONG WITH YOUR LAST OUTLINE\n${faults.map((f) => `- ${f}`).join("\n")}` : "",
          ].filter(Boolean).join("\n"),
        },
      ],
    });
    const plan = res.data ?? {};
    const slides = normalisePlanSections(
      (plan.slides ?? [])
        .map(({ answers, ...s }) => {
          const ask = ASK_LETTERS.indexOf(answers);
          return { ...s, ...(typeof s.purpose === "string" ? { purpose: withoutLetters(s.purpose) } : {}), type: types.includes(s.type) ? s.type : "bullets", ...(ask >= 0 && ask < asks.length ? { answers: ask } : {}) };
        })
        // The source list is built from the pages read, never planned: one the
        // model wrote named papers nobody had opened, in somebody's place.
        .filter((s) => s.purpose && !REFERENCE_TYPES.has(s.type) && !(fixedSections?.length && FRONT_MATTER_TYPES.has(s.type))),
    );
    return { res, plan, slides };
  };

  const missedBy = (o) => (asks.length ? thinAsks(o.slides, asks).map((i) => asks[i]) : []);
  // A length the person chose is one to come near, not only to stay under.
  const enough = exact ? Math.ceil(contentCap * 0.6) : Math.max(Math.ceil(contentFloor * 0.6), Math.min(contentCap, 10));
  const partsOf = (o) => new Set(o.slides.filter((s) => !DIVIDER_TYPES.has(s.type)).map((s) => s.section ?? 0)).size;
  const worth = (o) => Math.min(1, planned(o.slides) / enough) + Math.min(1, partsOf(o) / 3) - missedBy(o).length / Math.max(1, asks.length) - unevenBy(o);

  let outline = await askOutline();
  const missed = missedBy(outline);
  const short = planned(outline.slides) < enough;
  const uneven = unevenBy(outline) > 0.25;
  if (missed.length || short || uneven) {
    const again = await askOutline([
      ...(short ? [`It had ${planned(outline.slides)} content slides. Plan about ${contentCap}, and no fewer than ${enough}, each making its own point.`] : []),
      ...(uneven ? [`Its parts were uneven. Give them this many content slides, dividers not counted: ${dueParts(slidesPerPart(outline.slides, fixedSections.length), wanted(outline)).map((n, i) => `${i} (${fixedSections[i]}): ${n}`).join(", ")}.`] : []),
      ...missed.map((m) => `It all but skipped this part of the brief, which needs its own slides: ${m}`),
    ]).catch((err) => {
      if (signal?.aborted) throw err;
      return null; // the first outline stands; a host that failed once more must not cost it
    });
    if (again && worth(again) > worth(outline)) outline = again;
  }
  let { res, plan, slides } = outline;
  const plannedByModel = planned(slides);

  if (numericFactCount(research) < 2) {
    slides = slides.map((s) => (s.type === "chart" ? { ...s, type: "cards" } : s));
  }

  if (slides.length && slides[0].type !== "title") {
    slides.unshift({ type: "title", purpose: "Open the deck.", section: 0 });
  }
  const opens = (s) => s?.type === "section" || s?.type === "chapter";
  slides = slides.filter((s, i) => !(opens(s) && opens(slides[i - 1])));
  slides = inSectionOrder(inRunningOrder(slides));
  const due = wanted(outline);
  if (!fixedSections?.length) {
    slides = trimContentToBudget(slides, contentCap);
    slides = mintContentSlides(slides, plan.sections ?? [], contentCap, {
      members: presenters.length,
      slidesPerMember,
    });
  }
  if (asks.length) {
    const covered = coverAsks(slides, asks, contentCap, fixedSections?.length ? null : plan.sections ?? []);
    slides = covered.slides;
    if (covered.sections) plan.sections = covered.sections;
  }
  if (fixedSections?.length) {
    // Approved parts are the contract: the model's own labels go, a part it
    // starved is filled, and one it overfilled gives way.
    plan.sections = [...fixedSections];
    slides = shareSlides(slides, { sections: plan.sections, focuses, shares: dueParts(slidesPerPart(slides, plan.sections.length), due), subject: tidyTitle(plan.title) });
  }
  slides = spareCharts(slides).map(({ answers, ...s }) => s);
  if (!fixedSections?.length) ({ slides, sections: plan.sections } = withoutEmptySections(slides, plan.sections ?? []));
  if (exact && !fixedSections?.length) slides = fillTo(slides, { sections: plan.sections ?? [], total: contentCap, subject: tidyTitle(plan.title) });
  slides = ensureStructuralSlides(slides, plan.sections ?? [], { dividers: !fixedSections?.length || earnDividers(planned(slides), fixedSections.length) });
  slides = spareLists(seatIllustratedBeats(withFigures(slides, research)));
  // What a purpose asserts, the writer repeats: a figure the notes do not give
  // is called off here.
  const about = `${subjectTerms(brief).join(" ")} ${plan.title ?? ""}`;
  plan.slides = slides.map((s) => {
    const guessed = unsourcedInText({ purpose: s.purpose }, research ? `${research}\n${brief}\n${briefing}` : "", about);
    return guessed.length ? { ...s, purpose: `${s.purpose} Do not state ${guessed.join(", ")}: the research does not give ${guessed.length > 1 ? "them" : "it"} for this.` } : s;
  });
  plan.title = tidyTitle(plan.title);
  plan = withinFrame(plan, schema);
  if (owners?.length) plan.owners = [...owners];

  return {
    plan,
    stats: {
      model: res.model,
      outputTokens: res.evalCount,
      plannedByModel,
      minted: Math.max(0, planned(slides) - plannedByModel),
    },
  };
}

const FIGURE_SAID = /\d|[½¼¾]|\b(?:zero|one|two|three|four|five|six|seven|eight|nine|ten|half|third|quarter|double|twice|million|billion)\b/i;
const COVER_CHARS = 140;

/**
 * What stands under the title. With no line of its own the cover printed its
 * title twice; the question the talk answers says more, where it fits.
 */
export function coverLine(talk, title) {
  const own = (line) => { const l = String(line ?? "").trim(); return l && l.length <= COVER_CHARS && !/\b(?:talk|presentation|lecture|seminar|slides?|deck)\b/i.test(l) && jaccard(headWords(l), headWords(title)) < 0.8 ? l : null; };
  return own(talk.subtitle) ?? own(talk.question) ?? own(talk.answer);
}

/**
 * The outline of a talk already thought through: one slide a point, in the
 * order the argument needs them, each shown the way its facts ask for.
 */
export async function outlineFromTalk(talk, { total, exact = false, owners = null }) {
  const schema = await deckSchema();
  const sections = talk.parts.map((p) => p.title);
  const subject = tidyTitle(talk.title);
  const points = talkPoints(talk), types = slideTypesFor(points);
  let slides = points.map((p, i) => ({ type: types[i], section: p.part, purpose: p.says, point: p.id }));
  const planned = () => slides.filter((s) => !DIVIDER_TYPES.has(s.type)).length;
  // A length the person chose, or a part somebody has to present, is met even
  // where the research proved fewer points.
  if (owners?.length) slides = shareSlides(slides, { sections, focuses: talk.parts.map((p) => p.answers), shares: partShares(slidesPerPart(slides, sections.length), { total: exact ? total : Math.max(planned(), owners.length), owners }), subject });
  else if (exact) slides = fillTo(slides, { sections, total, subject });
  const count = planned();
  const last = sections.length - 1;
  slides = ensureStructuralSlides([
    // Said as it could stand on the slide: a small model copies a purpose out.
    { type: "title", section: 0, purpose: talk.question },
    ...slides,
    { type: "closing", section: last, purpose: talk.answer },
  ], sections, { dividers: earnDividers(count, sections.length) && slidesPerPart(slides, sections.length).every((n) => n > 1) });
  slides = slides.map((s) => (s.type === "section" && talk.parts[s.section]?.answers ? { ...s, purpose: talk.parts[s.section].answers } : s));
  return withinFrame({
    title: subject, ...(coverLine(talk, subject) ? { subtitle: coverLine(talk, subject) } : {}), sections, slides,
    ...(owners?.length ? { owners: [...owners] } : {}),
    // What the talk argues, for the person approving the outline to read.
    argument: {
      question: talk.question, answer: talk.answer, answers: talk.parts.map((p) => p.answers),
      pictures: Object.fromEntries(talkPoints(talk).filter((p) => p.picture).map((p) => [p.id, frameLabel(p.picture)])),
    },
  }, schema);
}

// A title the model shortened by cutting can end on a word that only leads
// into the rest ("…Why They Matter for"). The cut part is lost either way;
// a title that stops cleanly is better than one that trails off.
const DANGLING = new Set(["a", "an", "and", "as", "at", "by", "for", "from", "how", "in", "into", "of", "on", "or", "the", "to", "via", "vs", "why", "with", "&"]);
export function tidyTitle(title) {
  let words = String(title ?? "").trim().split(/\s+/).filter(Boolean);
  const bare = (w) => w.toLowerCase().replace(/[^a-z&]/g, "");
  while (words.length > 1 && (DANGLING.has(bare(words.at(-1))) || /^[-–—:,;]+$/.test(words.at(-1)))) words = words.slice(0, -1);
  return words.join(" ").replace(/[\s,;:–—-]+$/, "");
}

function shortHeadline(purpose) {
  const clause = String(purpose ?? "").replace(/[.:;,!?][\s\S]*$/, "").trim();
  if (!clause) return "Covered in the full briefing.";
  if (clause.length <= 48) return clause;
  const cut = clause.slice(0, 48);
  const at = cut.lastIndexOf(" ");
  return (at > 20 ? cut.slice(0, at) : cut) + "…";
}

export function placeholderFor(spec) {
  const purpose = String(spec.purpose ?? "").trim() || "Covered in the full briefing.";
  const headline = shortHeadline(spec.purpose);
  if (DIVIDER_TYPES.has(spec.type)) {
    return { ...spec, headline, quote: purpose.slice(0, 120) };
  }
  return {
    ...spec,
    type: "bullets",
    headline,
    bullets: [
      purpose.slice(0, 160),
      "Details in the full briefing.",
      "This slide's generation was cut short and was not re-attempted.",
      "Regenerate this slide to replace the placeholders above.",
    ],
  };
}

export function normalisePlanSections(slides) {
  const out = slides.map((s) => ({ ...s }));
  const previous = (i) => {
    for (let j = i - 1; j >= 0; j--) if (Number.isInteger(out[j].section)) return out[j].section;
    return 0;
  };
  for (let i = 0; i < out.length; i++) {
    if (Number.isInteger(out[i].section)) continue;
    if (DIVIDER_TYPES.has(out[i].type)) {
      const opens = out.slice(i + 1).find((s) => !DIVIDER_TYPES.has(s.type) && Number.isInteger(s.section));
      out[i].section = opens?.section ?? previous(i);
    } else {
      out[i].section = previous(i);
    }
  }
  return out;
}

export function ensureStructuralSlides(slides, sections, { dividers = true } = {}) {
  const out = [...slides];
  if (!out.length) return out;

  if (out[0].type !== "title") {
    out.unshift({ type: "title", purpose: "Open the deck.", section: 0 });
  }

  const isFrontMatter = (s) => FRONT_MATTER_TYPES.has(s.type);
  const isContent = (s) => !DIVIDER_TYPES.has(s.type) && !isFrontMatter(s);

  const used = new Set();
  for (const s of out) if (isContent(s)) used.add(s.section ?? 0);

  for (const sec of dividers ? [...used].sort((a, b) => a - b) : []) {
    const hasOpener = out.some(
      (s) => s.section === sec && DIVIDER_TYPES.has(s.type) && s.type !== "closing" && s.type !== "title",
    );
    if (hasOpener) continue;
    const first = out.findIndex((s) => s.section === sec && isContent(s));
    const divider = {
      type: "section",
      purpose: sections[sec] ? `Open the part on ${sections[sec]}.` : `Open part ${sec + 1}.`,
      section: sec,
    };
    if (first === -1) out.push(divider);
    else out.splice(first, 0, divider);
  }

  if (!out.some((s) => s.type === "closing")) {
    const lastContent = [...out].reverse().find((s) => isContent(s));
    out.push({ type: "closing", purpose: "Close the deck and thank the audience.", section: lastContent?.section ?? 0 });
  }
  return out;
}

export function trimContentToBudget(slides, contentCap) {
  if (!Number.isFinite(contentCap) || contentCap < 0) return slides;
  const out = [...slides];
  let content = out.filter((s) => !DIVIDER_TYPES.has(s.type)).length;
  for (let i = out.length - 1; i >= 0 && content > contentCap; i--) {
    if (DIVIDER_TYPES.has(out[i].type)) continue;
    out.splice(i, 1);
    content--;
  }
  return out;
}

export function mintContentSlides(slides, sections, contentCap, { members = 0, slidesPerMember = null } = {}) {
  const content = slides.filter((s) => !DIVIDER_TYPES.has(s.type));
  const n = Math.max(0, members);
  const desired = slidesPerMember ? n * slidesPerMember : (content.length < n ? n : content.length);
  const target = Number.isFinite(contentCap) ? Math.min(contentCap, desired) : desired;
  const deficit = Math.max(0, target - content.length);
  if (!deficit) return slides;

  const out = [...slides];
  const contentSections = [...new Set(content.map((s) => s.section ?? 0))];
  if (!contentSections.length) {
    for (let i = 0; i < deficit; i++) out.push(mintedSpec(sections, 0));
    return out;
  }
  for (let i = 0; i < deficit; i++) {
    const sec = contentSections[contentSections.length - 1 - (i % contentSections.length)];
    const spec = mintedSpec(sections, sec);
    let at = out.length;
    for (let j = out.length - 1; j >= 0; j--) {
      if (!DIVIDER_TYPES.has(out[j].type) && (out[j].section ?? 0) === sec) { at = j + 1; break; }
    }
    out.splice(at, 0, spec);
  }
  return out;
}

function mintedSpec(sections, sec) {
  const label = sections?.[sec];
  return {
    type: "bullets",
    section: sec,
    purpose: label
      ? `Continue the "${label}" part: one more concrete point developing the section's argument, drawn from the research, extending the slide before it.`
      : "Continue the part: one more concrete point developing the section's argument, drawn from the research, extending the slide before it.",
  };
}

async function writeSlide({ spec, plan, deck, at = deck.slides.length, talk = null, level = null, theme, research, model, signal, chat = chatJSON, refused = [] }) {
  // Its own type alone. The guide to all of them was half of every request.
  const catalog = await catalogForType(spec.type);
  const schema = await deckSchema();
  const buildOps = buildOpsSchema(schema, {
    slideCount: deck.slides.length,
    onlyTypes: [spec.type],
    excludeProps: ["presenter", "cites", "picture"],
  });

  const voice = theme?.voice ?? {};
  const fullStrength = (await authorTransport({ model })) === "cloud";
  const point = pointOf(talk, spec);
  const slideResearch = selectResearch(research, [slideQuery({ spec, plan }), ...(point?.facts ?? []).map((f) => f.text)].join(" "), { budget: CALL_RESEARCH_CHARS });
  const already = deck.slides.slice(0, at)
    .map((s, i) => `[${i}] ${s.type}: ${s.headline ?? s.quote ?? "—"}`)
    .join("\n") || "(none yet)";
  const before = deck.slides.slice(0, at).findLastIndex((s) => !DIVIDER_TYPES.has(s.type));
  const next = plan.slides.slice(at + 1).find((s) => !DIVIDER_TYPES.has(s.type));

  const isFreeform = spec.type === "freeform";

  const imageSeatable = Boolean(await imageSeat(spec.type));

  const system = [
    "You write the content of ONE presentation slide for a live talk — the",
    "audience just heard the previous slide and will remember only the claim",
    "and one number from this one. Be short, specific, and memorable.",
    "",
    ...(isFreeform
      ? [
          "This slide is FREEFORM: you write the ENTIRE slide as HTML/CSS in the `html` field. " +
          "Layout, colour and typography are yours here — this is the one exception to the no-layout rule.",
          "The page is 1280x720 (16:9), full-bleed. Write one self-contained slide:",
          "- Inline CSS only, in a <style> tag or style attributes.",
          "- NO <script> tags, no event handlers, no <iframe>, no <link>, no external images or fonts — " +
            "the renderer's sandbox blocks scripts and every network request.",
          "- Text must be real HTML text (it is rasterised, not editable later). Use legible sizes: " +
            "a 44px+ headline, 18-24px body.",
          "- The institution's crest, footer and slide number are drawn on top after you render, " +
            "so keep important content out of the top-right corner and the bottom ~50px.",
          "- One strong hero moment: a headline, one treatment, minimal copy. Impact over density.",
        ]
      : ["Layout, colour, font and spacing are not yours — never mention them."]),
    `Emit exactly one append_slide operation with type "${spec.type}".`,
    "",
    catalog,
    "",
    dataAffinityNote(research),
    voice.headline_style ? `Headlines: ${voice.headline_style.trim()}` : "",
    voice.body_style ? `Body: ${voice.body_style.trim()}` : "",
    voice.avoid?.length ? `Avoid: ${voice.avoid.join("; ")}` : "",
    "",
    "Be specific and declarative. Every statistic, number or date must come from the",
    "RESEARCH NOTES below — quote figures verbatim, never approximate or invent one.",
    "If the notes carry no figure for this slide's point, state it qualitatively.",
    "NEVER invent an image path or URL — if this slide's type has an image field",
    "and no real image file exists for it, leave the field out entirely.",
    ...(point?.picture
      ? [
          `A picture stands beside this slide's text: ${point.picture.shows}. Leave the image field`,
          "out, there is no file yet, and let the points say what to see in it and why it matters.",
        ]
      : imageSeatable
      ? [
          "This slide's type CAN carry a picture. Leave the image field out — there is",
          "no file yet — and describe what it should show in `notes`, prefixed with",
          "`[image]` (e.g. \"[image] a diagram of the electrolysis cell\"). The picture",
          "is then supplied into the space this layout already keeps for it.",
        ]
      : ["Do not ask for a picture and write no `[image]` note: the plan has settled which slides have one."]),
    "No filler, no invented statistics, no rhetorical hedging. What the notes give as possible, modelled or expected stays so: \"could have saved 240 lives\" is never \"saved 240 lives\".",
    "Do not repeat wording already used on an earlier slide.",
    "This slide makes ONE point, the one in `purpose`. What earlier slides said is known: build on",
    "it, never explain it again. What the next slide will say is left for it to say. Every item",
    "on the slide helps prove the point; one that is only true, or only near the subject, is",
    "left out even if the slide is shorter for it.",
    "",
    "Every slide must SERVE THIS DECK's topic and section. The headline is a claim,",
    "the body is its support, and a presenter must be able to voice the 'so what'",
    "from the slide alone. If a researched fact does not serve THIS deck's argument,",
    "do not use it — even if it is grounded in the notes.",
    synthesisNote(fullStrength ? "full" : "local"),
    levelNote(level, { about: "Every line of this slide" }),
    DIVIDER_TYPES.has(spec.type) || !point ? "" : amountNote(level),
  ].filter(Boolean).join("\n");

  const res = await chat({
    role: "author",
    model,
    signal,
    schema: buildOps,
    messages: [
      { role: "system", content: system },
      {
        role: "user",
        content: [
          `DECK: ${plan.title}`,
          plan.sections?.length ? `SECTIONS: ${plan.sections.map((s, i) => `${i}=${s}`).join(", ")}` : "",
          slideResearch ? `\nRESEARCH NOTES\n${slideResearch}\n` : "",
          talk ? `THE TALK\nIt answers: ${talk.question}\nIts answer: ${talk.answer}\n` : "",
          `SLIDES SO FAR\n${already}`,
          before >= 0 ? `\nTHE SLIDE BEFORE THIS ONE, IN FULL\n${digestSlide(deck.slides[before], before, { full: true })}` : "",
          next && spec.type !== "closing" ? `\nTHE NEXT SLIDE WILL SAY\n${next.purpose}` : "",
          `\nWRITE THIS SLIDE`,
          `type: ${spec.type}`,
          spec.section != null ? `section: ${spec.section}` : "",
          `purpose: ${spec.purpose}`,
          point?.facts?.length ? `what proves it, from the RESEARCH NOTES (use these; add another only if it proves the same point):\n${point.facts.map((f) => `- ${f.text}`).join("\n")}` : "",
          spec.type === "closing" && talk ? `the points the talk made, to bring together and not to list:\n${talk.parts.map((p) => `- ${p.title}: ${p.answers}`).join("\n")}` : "",
          // Without the reason, a second try repeats the first one's mistake.
          refused.length ? `\nYOUR LAST REPLY WAS REFUSED. Fix exactly this:\n${refused.slice(0, 5).map((e) => `- ${e}`).join("\n")}` : "",
        ].filter(Boolean).join("\n"),
      },
    ],
  });

  return appendedSlide(res.data?.ops, spec);
}

const HEADLINE_WORDS = 14;

const pointOf = (talk, spec) => (talk && spec?.point ? talkPoints(talk).find((p) => p.id === spec.point) ?? null : null);

/** What an empty picture frame asks for: which picture, and where the person has it. */
export function frameLabel(picture) {
  if (picture.file) return `Your picture: ${picture.shows}`;
  if (picture.from === "document") return `Put ${picture.figure} from your document here: ${picture.shows}`;
  return picture.from === "person" ? `Put your own picture here: ${picture.shows}` : `Put a picture here: ${picture.shows}`;
}

// A divider says which part begins and the question it answers. Asked to
// write one, a model restates the slide behind it.
const dividerSlide = (spec, plan) => ({ type: spec.type, headline: plan.sections[spec.section], ...(spec.purpose && !OPENS_A_PART.test(spec.purpose) ? { standfirst: endsWithin(spec.purpose, 220) } : {}), section: spec.section });

/**
 * What the plan knows about a slide and its writer need not repeat: the line
 * that carries the room into it, kept with the speaker's notes, and the
 * picture that belongs beside it.
 */
function withPoint(slide, spec, talk, previous) {
  const point = pointOf(talk, spec);
  if (!point) return slide;
  const out = { ...slide };
  const notes = String(slide.notes ?? "").replace(/^[ \t]*\[image\].*$/gim, "").replace(/^[ \t]*speaker(?: notes for slide \d+\.?[ \t]*$|:[ \t]*)/gim, "").trim();
  const link = point.link && point.after === previous && spec.purpose === point.says ? point.link : "";
  // Said twice, the same line would be read aloud twice.
  const lines = [link && !notes.includes(link) ? link : "", notes].filter(Boolean);
  if (point.picture && slide.type !== "illustrated-points") {
    // Beside a slide that shows its point another way. Kept as a request until
    // the image step has looked and the slide's own words are known to fit.
    if (point.picture.from === "web") lines.push(`[image] ${point.picture.shows}`);
  } else if (point.picture) {
    // What only the person has is asked of them; anything else is looked for first.
    if (point.picture.file) out.image = point.picture.file;
    else if (point.picture.from === "web") lines.push(`[image] ${point.picture.shows}`);
    else out.image = `[image] ${frameLabel(point.picture)}`;
  }
  delete out.notes;
  return lines.length ? { ...out, notes: lines.join("\n\n") } : out;
}

// The one slide a reply was asked for. A model with no grammar to hold it
// puts the slide's type beside the slide, names another op, or runs a field
// past its cap; none of that is worth losing the slide over.
async function appendedSlide(ops, spec) {
  const op = (ops ?? []).find((o) => o?.op === "append_slide" && o.slide) ?? (ops ?? []).find((o) => o?.slide && typeof o.slide === "object");
  if (!op) return [];
  const slide = await straighten({ ...op.slide, type: spec.type }, spec.type);
  const capped = await cutToCaps(slide);
  return [{ op: "append_slide", slide: capped.slide, cuts: capped.cuts }];
}

/** A line brought under its cap where it can stop: after a clause, or failing that a word. */
export function endsWithin(text, cap) {
  const line = String(text ?? "").replace(/\s+/g, " ").trim();
  if (line.length <= cap) return line;
  const head = line.slice(0, cap + 1);
  const stop = (marks) => Math.max(...marks.map((m) => head.lastIndexOf(m)));
  // What stands before a colon is whole; stopped at a comma, a list loses its end.
  const whole = stop([". ", "; ", ": ", " \u2014 ", " \u2013 "]), clause = whole >= cap * 0.4 ? whole : stop([", "]);
  return tidyTitle(clause >= cap * 0.4 ? head.slice(0, clause) : head.slice(0, head.lastIndexOf(" ") > 0 ? head.lastIndexOf(" ") : cap));
}

// The deck's own lines are part of every slide's check: a subtitle one word
// over its cap had all thirteen slides of a deck refused, and the deck lost.
function withinFrame(plan, schema) {
  const { title, subtitle, sections } = schema.properties;
  return {
    ...plan,
    ...(plan.title ? { title: endsWithin(plan.title, title.maxLength ?? 90) } : {}),
    ...(plan.subtitle ? { subtitle: endsWithin(plan.subtitle, subtitle.maxLength ?? 140) } : {}),
    ...(plan.sections ? { sections: plan.sections.map((s) => endsWithin(s, sections.items?.maxLength ?? 60)) } : {}),
  };
}

async function sanitizePlan(plan, types) {
  const slides = (plan.slides ?? [])
    .filter((s) => s?.purpose)
    .map((s) => ({
      type: types.includes(s.type) ? s.type : "bullets",
      section: Number.isInteger(s.section) ? s.section : 0,
      purpose: s.purpose,
      ...(typeof s.point === "string" ? { point: s.point } : {}),
    }));
  if (slides.length && slides[0].type !== "title") {
    slides.unshift({ type: "title", purpose: "Open the deck.", section: 0 });
  }
  return withinFrame({ ...plan, slides }, await deckSchema());
}

// An outline sometimes numbers more sections than it names. Each missing name
// is the headline of the slide that opens that section; a slide whose section
// still has none loses the number, which would label nothing.
export function nameSections(deck) {
  const sections = [...(deck.sections ?? [])];
  const last = Math.max(-1, ...deck.slides.map((s) => (Number.isInteger(s.section) ? s.section : -1)));
  for (let k = sections.length; k <= last; k++) {
    const opener = deck.slides.find((s) => s.section === k && DIVIDER_TYPES.has(s.type) && s.headline)
      ?? deck.slides.find((s) => s.section === k && s.headline);
    if (!opener) break;
    sections.push(tidyTitle((cutToWords(opener.headline, 40) ?? opener.headline).replace(/\u2026$/, "")));
  }
  const slides = deck.slides.map((s) => {
    if (s.section === undefined || (Number.isInteger(s.section) && s.section >= 0 && s.section < sections.length)) return s;
    const { section: _none, ...rest } = s;
    return rest;
  });
  return { ...deck, sections, slides };
}

export async function generateDeck({
  brief, briefing = "", theme, identity, research = "", maxSlides = 24, model, signal, onProgress,
  plan: givenPlan, slidesPerMember = null,
  baseDeck = null, fromIndex = 0, onSlide = null, chat = chatJSON, talk = null, level = talk?.level ?? null,
}) {
  const schema = await deckSchema();
  const types = schema.definitions.slide.properties.type.enum;

  let plan = givenPlan ? await sanitizePlan(givenPlan, types) : null;
  let stats = {};

  if (!plan) {
    const planned = await planDeck({ brief, briefing, theme, identity, research, maxSlides, model, signal });
    plan = await sanitizePlan(planned.plan, types);
    stats = planned.stats;
  }

  if (!plan.slides?.length) {
    return { ok: false, errors: ["The model produced no outline."], plan, deck: null };
  }
  onProgress?.({ phase: "planned", slides: plan.slides.length, plan });

  let deck = baseDeck ?? {
    title: plan.title || brief.slice(0, 80),
    ...(plan.subtitle ? { subtitle: plan.subtitle } : {}),
    ...(theme?.name ? { theme: theme.name } : {}),
    sections: plan.sections ?? [],
    slides: [],
  };

  // Anything else wrong with the deck itself is said now, not after every
  // slide has been written and refused for it.
  const frame = await validateDeck({ ...deck, slides: [{ type: "title", headline: "Title" }] });
  if (!baseDeck && !frame.ok) return { ok: false, errors: frame.errors, plan, deck: null };

  let skipped = [];
  let unanswered = 0;
  // What a text said before it was cut to its cap, for the pass that rewrites
  // it: from the cut alone it could only guess the rest.
  const uncut = {};
  // The same, for the person: every line that lost words, whole.
  let kept = [];

  // What the person wrote themselves counts as given.
  const sources = String(research ?? "").trim() ? [research, brief, briefing].filter((x) => typeof x === "string").join("\n") : "";

  const subject = `${subjectTerms(brief ?? "").join(" ")} ${plan.title ?? ""}`;

  const noNumbers = numericFactCount(research) < 2;
  const planSlides = noNumbers
    ? plan.slides.map((s) => (s.type === "chart" ? { ...s, type: "cards" } : s))
    : plan.slides;

  for (const [i, rawSpec] of planSlides.entries()) {
    const spec = rawSpec;
    if (i < fromIndex) continue;
    onProgress?.({ phase: "writing", index: i, total: plan.slides.length, type: spec.type });
    if (talk && ["section", "chapter"].includes(spec.type) && plan.sections?.[spec.section]) {
      const opened = { ...deck, slides: [...deck.slides, dividerSlide(spec, plan)] };
      if ((await validateDeck(opened)).ok) {
        deck = opened;
        await onSlide?.(deck, i + 1, plan.slides.length, uncut);
        continue;
      }
    }
    let res;
    try {
      const before = deck.slides.length;
      const attempt = async (refused, as = spec) => {
        const ops = await writeSlide({ spec: as, plan, deck, talk, level, theme, research, model, signal, chat, refused });
        const a = applyOps(deck, ops.filter((o) => o.op === "append_slide"));
        a.cuts = ops.flatMap((o) => o.cuts ?? []);
        const grew = a.ok && a.deck.slides.length > before;
        if (!grew) return { a, ok: false, errors: a.ok ? ["no usable slide written"] : a.errors };
        const v = await validateDeck(a.deck);
        const invented = figureRefusal(a.deck.slides[before], research, subject);
        const written = a.deck.slides[before];
        const figures = unsourcedInText(written, sources, subject);
        const said = a.deck.slides.slice(0, before).findIndex((s) => !DIVIDER_TYPES.has(s.type) && (nearDuplicateHeadlines([s, written]).length || sameSlide(s, written)));
        const again = headlineEchoes(written);
        const long = !DIVIDER_TYPES.has(as.type) && String(written.headline ?? "").split(/\s+/).length > HEADLINE_WORDS;
        const shared = DIVIDER_TYPES.has(as.type) ? [] : repeatedLines(a.deck.slides).filter((r) => r.index === before);
        const stray = strayLines(written);
        const hard = DIVIDER_TYPES.has(as.type) || as.type === "freeform" ? null : tooHard(flattenSlide(written), level, subject);
        const open = unfinishedLines(written);
        const cut = cutSentences(written), thin = leavesOut(written, pointOf(talk, as), level), sure = DIVIDER_TYPES.has(as.type) ? null : lostDoubt(written, pointOf(talk, as));
        const noFigure = as.type === "big-number" && !FIGURE_SAID.test(written.value ?? "") ? "big-number.value must be the one figure this slide is about, taken from the notes" : null;
        return { a, ok: v.ok && !invented && !noFigure && !stray.some(isOrder), hard, cut, open, thin, sure, figures, again, stray, long, shared, repeats: DIVIDER_TYPES.has(as.type) || said < 0 ? null : said, errors: [...(v.errors ?? []), ...(invented ? [invented] : []), ...(noFigure ? [noFigure] : [])] };
      };
      // A figure in a sentence, or a headline used before, is asked about once
      // and never costs the slide: the second answer is taken only when it is
      // sound and no worse. What it still makes up is cut out below.
      const inventions = (r) => [
        ...(r.figures?.length ? [`the RESEARCH NOTES do not give these figures for this: ${r.figures.slice(0, 6).join(", ")}. State only figures the notes give, or make the point without one`] : []),
        ...(r.repeats != null ? [`slide ${r.repeats + 1} already says "${deck.slides[r.repeats].headline}": make this slide's own point`] : []),
        ...(r.again?.length ? [`"${r.again[0]}" only says the headline again: put a reason, a cause, an example or a consequence from the notes in its place`] : []),
        ...(r.stray?.length ? [`"${r.stray[0]}" is not something to show an audience, or is there twice: put another point from the notes in its place, or leave it out`] : []),
        ...(r.shared?.length ? [`"${r.shared[0].text}" is already on slide ${r.shared[0].earlier + 1}: say something only this slide says`] : []),
        ...(r.hard ? [r.hard] : []),
        ...(r.cut?.length ? [`the card title "${r.cut[0]}" is the first half of the sentence under it: give the card a short name as its title and a whole sentence as its body`] : []),
        ...(r.open?.length ? [`"${r.open[0]}" stops before it has said anything: say it as a whole sentence, in fewer words`] : []),
        ...(r.thin ? [r.thin] : []),
        ...(r.sure ? [`"${r.sure}" is stated as a fact, and the notes give it only as something that could be: say "could", "may" or "is expected to", as they do`] : []),
        ...(r.long ? [`the headline is a whole paragraph: say the claim in ${HEADLINE_WORDS - 4} words or fewer and leave the details to the slide`] : []),
      ];
      const faults = (r) => r.figures.length + (r.repeats != null ? 1 : 0) + r.again.length + r.stray.length + r.shared.length + (r.long ? 1 : 0) + (r.hard ? 1 : 0) + (r.cut.length ? 1 : 0) + r.open.length + (r.thin ? 1 : 0) + (r.sure ? 1 : 0);
      res = await attempt();
      if (!res.ok) res = await attempt([...res.errors, ...inventions(res)]);
      else if (faults(res)) {
        const second = await attempt(inventions(res));
        if (second.ok && faults(second) < faults(res)) res = second;
      }
      // A type the model cannot fill (figures it does not have, a shape it
      // keeps getting wrong) still has a point to make: the same slide as
      // bullets, before giving up on it.
      if (!res.ok && spec.type !== "bullets" && !DIVIDER_TYPES.has(spec.type) && !FRONT_MATTER_TYPES.has(spec.type) && !REFERENCE_TYPES.has(spec.type)) {
        const asBullets = { ...spec, type: "bullets" };
        let plain = await attempt([], asBullets);
        if (!plain.ok) plain = await attempt(plain.errors, asBullets);
        if (plain.ok) res = plain;
      }
      unanswered = 0;
    } catch (err) {
      // One call the service did not answer may be bad luck; the next one
      // too, and it is down. The file still ends at the last slide written.
      if (err.name === "AbortError" || endsRun(err)) throw err;
      if (err.code === "unreachable" && ++unanswered > 1) throw new ModelStopError("unreachable", err.message, err);
      res = { ok: false, errors: [err.message.slice(0, 120)] };
    }
    if (!res.ok) {
      const placeholder = placeholderFor(spec);
      const pApplied = applyOps(deck, [{ op: "append_slide", slide: placeholder }]);
      if (pApplied.ok && (await validateDeck(pApplied.deck)).ok) {
        deck = pApplied.deck;
        skipped.push({ index: i, type: spec.type, reason: `${res.errors.slice(0, 2).join("; ")} — placeholder written` });
        continue;
      }
      // Not every type has a valid placeholder. An empty bullets one holds the
      // slide's place: a slide missing with no trace is worse than one marked.
      const marked = applyOps(deck, [{ op: "append_slide", slide: placeholderFor({ ...spec, type: "bullets" }) }]);
      if (marked.ok) deck = marked.deck;
      skipped.push({ index: i, type: spec.type, reason: `${res.errors.slice(0, 2).join("; ")} — placeholder written` });
      continue;
    }
    deck = res.a.deck;
    for (const c of res.a.cuts) if (/\u2026$/.test(c.after)) uncut[c.after] = c.before;
    kept = keepWords(kept, res.a.cuts.map((c) => ({ ...c, index: deck.slides.length - 1, type: spec.type })));
    if (res.figures.length) {
      const trimmed = { ...deck, slides: [...deck.slides.slice(0, -1), withoutUnsourced(deck.slides.at(-1), sources, subject)] };
      if ((await validateDeck(trimmed)).ok) deck = trimmed;
    }
    const proof = pointOf(talk, spec)?.facts?.map((f) => f.text);
    const whole = withSigns(wholeSentences(deck.slides.at(-1)), proof?.length ? proof : research, research);
    const mended = { ...deck, slides: [...deck.slides.slice(0, -1), whole] };
    if ((await validateDeck(mended)).ok) deck = mended;
    const written = deck.slides[deck.slides.length - 1];
    if (written && spec.section != null) written.section = spec.section;
    if (written) deck.slides[deck.slides.length - 1] = withPoint(written, spec, talk, planSlides.slice(0, i).findLast((s) => s.point)?.point ?? null);
    await onSlide?.(deck, i + 1, plan.slides.length, uncut, kept);
  }

  const { ok, errors } = await validateDeck(deck);
  onProgress?.({ phase: "done", slides: deck.slides.length, skipped: skipped.length });

  const recovered = [];
  for (const ph of placeholderSlides(deck)) {
    const spec = plan.slides[ph.index];
    if (!spec) continue;
    try {
      const ops = await writeSlide({ spec, plan, deck, at: ph.index, talk, level, theme, research, model, signal, chat });
      const op = ops.find((o) => o.op === "append_slide"), said = op?.slide;
      if (!said) continue;
      const rep = withPoint(said, spec, talk, plan.slides.slice(0, ph.index).findLast((s) => s.point)?.point ?? null);
      const candidate = structuredClone(deck);
      candidate.slides[ph.index] = rep;
      if (spec.section != null) candidate.slides[ph.index].section = spec.section;
      if ((await validateDeck(candidate)).ok && !figureRefusal(rep, research, subject)) {
        deck = candidate;
        recovered.push(ph.index);
        kept = keepWords(kept, (op.cuts ?? []).map((c) => ({ ...c, index: ph.index, type: spec.type })));
      }
    } catch (err) {
      if (err.name === "AbortError") throw err;
    }
  }
  if (recovered.length) {
    skipped = skipped.filter((s) => !recovered.includes(s.index));
  }

  const placeholderProblems = placeholderSlides(deck).map(
    (s) => `slide ${s.index + 1} (${s.type}) is a PLACEHOLDER — its generation failed and it must be regenerated before this deck is presented`,
  );

  deck = distinctDividers(nameSections(deck));
  const plainer = titled({ ...deck, slides: deck.slides.map(withoutEcho) });
  if (!ok || (await validateDeck(plainer)).ok) deck = plainer;
  assignPresenters(deck, identity, slidesPerMember, plan.owners ?? null);

  return { ok, deck, plan, skipped, errors, stats, uncut, kept, problems: placeholderProblems };
}

export async function sweepDeck({
  deck, density = "balanced", theme, research = "", model, signal, onProgress, chat = chatJSON,
}) {
  if (!["sparse", "balanced", "dense"].includes(density)) {
    throw new Error(`density must be one of sparse|balanced|dense, got "${density}"`);
  }
  const schema = await deckSchema();
  const voice = theme?.voice ?? {};
  let out = structuredClone(deck);
  const problems = [];
  const swept = [];

  for (let i = 0; i < deck.slides.length; i++) {
    const slide = deck.slides[i];
    if (DIVIDER_TYPES.has(slide.type)) continue; // dividers carry no body content
    if (REFERENCE_TYPES.has(slide.type)) continue; // the source map is rebuilt, not rewritten

    onProgress?.({ status: "sweeping", index: i, total: deck.slides.length, type: slide.type });
    const budget = densityBudget(density, slide.type, familyFor(slide.type));
    const buildOps = buildOpsSchema(schema, { slideCount: deck.slides.length, onlyTypes: [slide.type], excludeProps: ["cites", "picture"] });
    const typeCatalog = await catalogForType(slide.type);
    const fullStrength = (await authorTransport({ model })) === "cloud";

    const current = Object.entries(slide)
      .map(([k, v]) => {
        if (k === "notes" || k === "presenter") return null;
        const val = Array.isArray(v) ? v.map((x) => (typeof x === "string" ? x : JSON.stringify(x))).join(" | ") : String(v ?? "");
        return val ? `  ${k}: ${val}` : null;
      })
      .filter(Boolean)
      .join("\n");

    const system = [
      "You rewrite the CONTENT of ONE existing slide of a presentation, keeping its type,",
      "presenter and meaning exactly. Layout, colour and font are not yours.",
      `The slide type is "${slide.type}" and it stays "${slide.type}". The presenter stays the same.`,
      "",
      `TARGET DENSITY: ${density}. Content budget for this slide: ${budget}.`,
      density === "sparse"
        ? "You are making the slide LIGHTER: fewer items, shorter phrasing. Trim, do not pad."
        : density === "dense"
          ? "You are making the slide DENSER: more items, fuller sentences. Add real substance."
          : "You are balancing the slide: a normal number of items, each a complete point.",
      "",
      "This is the ONLY slide you see and the ONLY slide you touch. Do not copy or carry",
      "content from any other slide — rewrite THIS slide's content against the research",
      "alone, so each slide stays distinct and nothing from a neighbouring slide leaks in.",
      "",
      "Emit exactly one update_slide op patching ONLY the content fields — the headline",
      "may be refined, but the type, presenter and section must not change. Do not invent",
      "statistics: every figure must come from the RESEARCH NOTES below, quoted verbatim.",
      typeCatalog,
      "",
      voice.body_style ? `Body: ${voice.body_style.trim()}` : "",
      voice.avoid?.length ? `Avoid: ${voice.avoid.join("; ")}` : "",
      synthesisNote(fullStrength ? "full" : "local"),
    ].filter(Boolean).join("\n");

    const notes = selectResearch(research, current, { budget: CALL_RESEARCH_CHARS });
    let res;
    try {
      res = await chat({
        role: "author",
        model,
        signal,
        schema: buildOps,
        messages: [
          { role: "system", content: system },
          {
            role: "user",
            content: [
              notes ? `RESEARCH NOTES\n${notes}\n` : "",
              `CURRENT SLIDE [index ${i}]\n${current}`,
              `\nRewrite this slide's content at ${density} density.`,
            ].filter(Boolean).join("\n"),
          },
        ],
      });
    } catch (err) {
      problems.push(`slide ${i + 1} (${slide.type}): ${err.message.slice(0, 120)} — kept original`);
      swept.push({ index: i, type: slide.type, kept: true });
      continue;
    }

    const got = slideFromOps(res.data?.ops, i);
    if (!got) {
      problems.push(`slide ${i + 1} (${slide.type}): no usable rewrite — kept original`);
      swept.push({ index: i, type: slide.type, kept: true });
      continue;
    }
    const next = structuredClone(out);
    if (got.kind === "patch") {
      next.slides[i] = { ...next.slides[i], ...got.patch };
    } else {
      next.slides[i] = got.slide;
    }
    next.slides[i] = { ...next.slides[i], type: slide.type, presenter: slide.presenter, section: slide.section };
    const { ok } = await validateDeck(next);
    if (!ok) {
      problems.push(`slide ${i + 1} (${slide.type}): density rewrite failed — kept original`);
      swept.push({ index: i, type: slide.type, kept: true });
      continue;
    }
    out = next;
    const sweptImage = out.slides[i].image;
    if (sweptImage && /^[a-z][a-z0-9+.-]*:\/\//i.test(sweptImage)) {
      const s = out.slides[i];
      delete s.image;
      const hint = `[image] ${sweptImage}`;
      s.notes = s.notes ? `${s.notes}\n${hint}` : hint;
    }
    swept.push({ index: i, type: slide.type });
  }

  return { deck: out, problems, swept };
}

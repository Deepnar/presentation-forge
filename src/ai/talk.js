import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { factsWanted, isLevel, levelNote, shapeNote } from "../../packages/brief/levels.js";
import YAML from "yaml";
import { chatJSON } from "./ollama.js";
import { passagesFor, shareOfNotes } from "./retrieve.js";
import { endsRun } from "./stops.js";
import { creditedSources } from "./document-refs.js";
import { withoutCopiedMarks } from "./grounding.js";
import { readPages, sourceOf, standsOn } from "./standing.js";
import { publisherNames, namesOneOf } from "./publishers.js";
import { headWords, jaccard } from "./coherence.js";
import { measured, unsourcedInText } from "./chartfacts.js";
import { subjectTerms, topicTerms, topicalHits } from "./research.js";
import { partShares } from "./share.js";
import { documentHeadings } from "./subtopics.js";
import { captionIn, namesFigure } from "../../packages/brief/captions.js";

// The whole talk, thought through once. Every call to a model starts blank:
// an outline that passes on one line a slide loses what was worked out from
// the research, and slides written from those lines repeat each other and
// lead nowhere. So the argument is made here, with all of the research in
// view, checked against it, and kept. The deck, the report and the script are
// built from what is kept.

export const TALK_FILE = "talk.yaml";

const FACTS_MOST = 5;
const figured = (facts) => facts.filter((f) => /\d/.test(f.text)).length;

/** The slide for a claim that numbers prove, whatever the plan called it. A
 * claim about one number shows that number; several findings each with their
 * own are shown side by side. Otherwise the numbers are only details. */
function proof(facts, says) {
  const each = facts.map((f) => measured(f.text)), claimed = measured(says);
  if (claimed.length === 1 && each.some((m) => m.includes(claimed[0]))) return "big-number";
  const own = each.filter((m) => m.length);
  return own.length >= 2 && own.length === facts.length && new Set(own.map((m) => m[0])).size === own.length ? "stats" : null;
}

// One fact is one statement. As a list it was padded until it was long enough.
const oneOr = (facts, type) => (facts.length === 1 ? "emphasis" : type);

const CHANGED = /\b(?:used to|no longer|formerly|previously|originally|turned into|replac(?:ed|es)|rose|fell|grew|dropped|increased|decreased|reduced|improved|from\s+\D{0,12}\d\S*\s+(?:\S+\s+){0,3}to\s+\D{0,12}\d)/i;
const YEARS = /\b(?:1[5-9]|20)\d\d\b/g;
/** Whether facts hold two sides of a before and after. "Follow up after the event" does not. */
export function tellsChange(facts) {
  const all = facts.map((f) => f.text).join("\n");
  if (/\bfrom\s+\D{0,12}\d\S*\s+(?:\S+\s+){0,3}to\s+\D{0,12}\d/i.test(all)) return true;
  if (facts.length < 2) return false;
  return CHANGED.test(all) || (/\bbefore\b/i.test(all) && /\bafter\b/i.test(all)) || new Set(all.match(YEARS)).size > 1;
}

/**
 * What a point's facts are, which is what decides how it is shown. The model
 * says which; the slide type follows, the same one for the same kind all
 * through a deck, so slides differ where their content does.
 */
export const KINDS = {
  reasons: ["separate reasons, findings or examples that each support the claim", (f, says) => proof(f, says) ?? oneOr(f, "cards")],
  explain: ["how something works or why it happens, when none of the others below fits", (f, says) => proof(f, says) ?? oneOr(f, "bullets")],
  define: ["one term the audience must have before going on", () => "definition"],
  figures: ["two to four measured figures that prove it", (f) => (figured(f) >= 2 ? "stats" : figured(f) ? "big-number" : "cards")],
  trend: ["one measure over years, or across the same kind of thing, with a figure for each", (f) => (figured(f) >= 2 ? "chart" : figured(f) ? "big-number" : "bullets")],
  compare: ["two things, or two cases of one thing, set against each other", (f) => (f.length > 1 ? "compare" : "bullets")],
  table: ["three or more things against the same few criteria", () => "table"],
  tradeoff: ["what speaks for one choice and what against it", () => "pros-cons"],
  change: ["how things were and how they are after", (f) => (tellsChange(f) ? "before-after" : f.length > 1 ? "cards" : "bullets")],
  steps: ["what happens first, then next, then last: a protocol, a procedure, a chain of causes", () => "flow"],
  dates: ["events in time", () => "timeline"],
  system: ["components and what passes between them", () => "diagram"],
  layers: ["a structure built in levels", () => "layered-architecture"],
  parts: ["one idea made of several parts, or one rule with its few conditions", () => "framework"],
  warning: ["a risk and what it costs", () => "warning"],
  conclusion: ["what follows from the points before it", () => "takeaway"],
};

const PICTURE_TYPE = "illustrated-points";
const TELLS = new Set(["reasons", "explain", "define", "conclusion", "warning"]);

export function slideTypeFor(point) {
  const kind = KINDS[point.kind] ? point.kind : "reasons";
  // A figure out of their own document is the point of its slide; a picture
  // found somewhere sits beside words, never in place of a drawing.
  if (point.picture && (point.picture.from !== "web" || TELLS.has(kind))) return PICTURE_TYPE;
  return KINDS[kind][1](point.facts ?? [], point.says ?? "");
}

// Sentences side by side say what sentences one under another do.
const OTHERWISE = { bullets: ["cards", 2], cards: ["bullets", 2], takeaway: ["bullets", 1] };

/** The slide types of a talk's points in order. Two lists may follow each other; a third looks like the deck has stopped. What it all comes to is said once at a time. */
export function slideTypesFor(points) {
  const types = [];
  for (const p of points) {
    const type = slideTypeFor(p), [other, most] = OTHERWISE[type] ?? [];
    types.push(other && (p.facts?.length ?? 0) > 1 && types.length >= most && types.slice(-most).every((t) => t === type) ? other : type);
  }
  return types;
}

/** The figures a person's document captions, by number. A list of figures and the caption itself name one twice. */
export function documentFigures(text) {
  const found = new Map();
  const lines = String(text ?? "").split("\n");
  // Where the section around a line begins: the words before its heading are
  // about something else.
  const opens = lines.map((l) => /^\s*(?:#{1,4}\s+\S|(?:chapter\s+)?\d+(?:\.\d+)*[.):]?\s+[A-Z].{0,78}$)/i.test(l) && !namesFigure(l) && !/[.;,]\s*$/.test(l));
  for (const [at, raw] of lines.entries()) {
    const figure = captionIn(raw);
    if (!figure) continue;
    // The words it stands among say which point it belongs to. In a list of
    // figures those are other captions, so the last place it is named counts.
    const from = Math.max(0, at - 6, opens.lastIndexOf(true, at));
    const near = lines.slice(from, at + 1).filter((l) => l === raw || !namesFigure(l)).join(" ").slice(-900);
    found.set(figure.name, { ...figure, near });
  }
  return [...found.values()].slice(0, 40);
}

// Kinds shown by a drawing made from the facts themselves; a figure of the
// document that is a chart of the same numbers would be the lesser one.
const DRAWN = new Set(["figures", "trend", "change", "compare", "table", "tradeoff", "dates", "conclusion"]);
const CHARTED = /\b(?:before and after|comparison|versus|vs|graph|chart|plot|accuracy|daily|monthly|yearly|curve)\b/i;
const HOW_BUILT = /\b(?:architecture|block|flow|system|circuit|design|structure|layout|model|diagram)\b/i;

// A picture somebody attached is there to be shown: once, where the point
// speaks of what it shows, and before any picture the plan only wished for.
function placeGiven(points, given) {
  const shown = new Set();
  for (const p of points) if (p.picture?.file) { if (shown.has(p.picture.file)) delete p.picture; else shown.add(p.picture.file); }
  for (const g of given) {
    if (shown.has(g.file)) continue;
    const named = [...headWords(g.caption)];
    const share = (p) => { const own = headWords(`${p.says} ${p.facts.map((f) => f.text).join(" ")}`); return named.filter((w) => own.has(w)).length / Math.max(1, named.length); };
    const best = points.filter((p) => !p.picture?.file).map((p) => ({ p, score: share(p) - (DRAWN.has(p.kind) ? 0.2 : 0) })).sort((a, b) => b.score - a.score)[0];
    if (best?.score >= 0.3) { best.p.picture = pictured(g); shown.add(g.file); }
  }
}

/**
 * The document's own figures, asked for where they belong: how the thing is
 * built is drawn there already, and only the person can put it in. Placed by
 * the text a figure stands in, since a model offered the list passes it over.
 */
export function placeFigures(parts, figures) {
  const points = parts.flatMap((p) => p.points);
  placeGiven(points, figures.filter((f) => f.file));
  figures = figures.filter((f) => !f.file);
  const taken = new Set(points.map((p) => p.picture?.figure).filter(Boolean));
  let room = Math.max(1, Math.ceil(points.length / 4)) - points.filter((p) => p.picture).length;
  const wanted = figures.filter((f) => !taken.has(f.name) && !CHARTED.test(f.caption)).sort((a, b) => HOW_BUILT.test(b.caption) - HOW_BUILT.test(a.caption));
  for (const figure of wanted) {
    if (room <= 0) break;
    const near = headWords(`${figure.caption} ${figure.near ?? ""}`);
    const share = (p) => {
      const own = headWords(`${p.says} ${p.facts.map((f) => f.text).join(" ")}`);
      return own.size ? [...own].filter((w) => near.has(w)).length / own.size : 0;
    };
    const named = [...headWords(figure.caption)];
    // A caption that names nothing its point speaks of is on the wrong slide.
    const speaks = (p) => { const own = headWords(`${p.says} ${p.facts.map((f) => f.text).join(" ")}`); return HOW_BUILT.test(figure.caption) || named.some((w) => own.has(w)); };
    const best = points.filter((p) => !p.picture && speaks(p) && !DRAWN.has(p.kind)).map((p) => ({ p, score: share(p) })).sort((a, b) => b.score - a.score)[0];
    if (!best || best.score < 0.5) continue;
    best.p.picture = pictured(figure);
    room--;
  }
}

const pointSchema = ({ labels, figures }) => ({
  type: "object",
  required: ["says", "link", "kind", "facts"],
  properties: {
    says: { type: "string", maxLength: 170, description: "The one claim this slide makes, as a full sentence" },
    link: { type: "string", maxLength: 180, description: "What the presenter says to come here from the point before" },
    kind: { enum: Object.keys(KINDS) },
    facts: {
      type: "array",
      minItems: 2,
      maxItems: FACTS_MOST,
      items: {
        type: "object",
        required: ["fact", "source"],
        properties: {
          fact: { type: "string", maxLength: 260 },
          source: { enum: [...labels, "none"] },
        },
      },
    },
    picture: {
      type: "object",
      required: ["from", "shows"],
      properties: {
        from: { enum: [...(figures.length ? ["document"] : []), "person", "web", "none"] },
        ...(figures.length ? { figure: { enum: figures.map((f) => f.name) } } : {}),
        shows: { type: "string", maxLength: 110 },
      },
    },
  },
});

/** The story alone: what is claimed, and in which order. The proof is looked up claim by claim. */
const storySchema = ({ least, most, perPart, asks }) => ({
  type: "object",
  required: ["title", "question", "answer", "parts"],
  properties: {
    title: { type: "string", maxLength: 90 },
    subtitle: { type: "string", maxLength: 140 },
    question: { type: "string", maxLength: 180, description: "The one question the talk answers" },
    answer: { type: "string", maxLength: 220, description: "Its answer, in one sentence" },
    parts: {
      type: "array",
      minItems: least,
      maxItems: most,
      items: {
        type: "object",
        required: ["title", "answers", "leads", ...(asks ? ["covers"] : []), "points"],
        properties: {
          title: { type: "string", maxLength: 40 },
          answers: { type: "string", maxLength: 170, description: "What the room knows once this part is over, as a statement" },
          leads: { type: "string", maxLength: 180 },
          ...(asks ? { covers: { type: "array", items: { enum: letters.slice(0, asks) } } } : {}),
          points: { type: "array", minItems: 1, maxItems: perPart, items: { type: "string", maxLength: 170 } },
        },
      },
    },
  },
});

/** The story looked at again: what is wrong with it, then the story put right. */
const secondLook = (schema) => ({
  ...schema,
  required: ["faults", ...schema.required],
  properties: { faults: { type: "array", maxItems: 8, items: { type: "string", maxLength: 200 } }, ...schema.properties },
});

const FAULTS = [
  "Here is the plan of a talk. Before anything is proved or written, look at it as the person",
  "who has to sit through it. List in `faults` what is wrong, naming the points:",
  "- two points, in the same part or in different parts, that tell the room the same thing or",
  "  give the same advice, however differently they are worded;",
  "- two parts that cover the same ground;",
  "- something the BRIEF names that no part is about;",
  "- a point that uses what is only explained later, or that does not help its part's answer.",
  "Then give the whole plan again with those put right and everything sound left as it was:",
  "in place of a repeated point, a different claim the notes can prove. With no fault, `faults`",
  "is empty and the plan stays as it is.",
];

const proofSchema = ({ labels, figures, ids }) => {
  const point = pointSchema({ labels, figures });
  return {
    type: "object",
    required: ["points"],
    properties: {
      points: {
        type: "array",
        minItems: ids.length,
        maxItems: ids.length,
        items: { ...point, required: ["id", ...point.required], properties: { id: { enum: ids }, ...point.properties } },
      },
    },
  };
};

const moreSchema = ({ labels, figures, parts, count }) => {
  const point = pointSchema({ labels, figures });
  return {
    type: "object",
    required: ["points"],
    properties: {
      points: {
        type: "array",
        minItems: 1,
        maxItems: count,
        items: { ...point, required: ["part", ...point.required], properties: { part: { type: "integer", minimum: 0, maximum: parts - 1 }, ...point.properties } },
      },
    },
  };
};

const STORY = [
  "- A point is ONE claim the audience did not have before it, in one sentence of at most 25",
  "  words. It says what is true and why it matters here; it is not a fact copied from the",
  "  notes, which only prove it. Good: \"Shade cools a street more than a lighter road does\".",
  "  Bad: \"Trees provide shade and have many benefits\". Bad: \"Trees cover 20% of the city\".",
  "- Two points that the same facts would prove are one point. Never say a thing again in other",
  "  words.",
  "- Order the points so each needs only what came before: what a thing is, then how it works,",
  "  then how well; every option on its own before any comparison of them; a problem before",
  "  what answers it.",
  "- When the parts are options, or answers to one problem, a point after the last of them sets",
  "  them against each other on the same terms and says which one is for what.",
  "- Every point has to be one the NOTES can prove.",
  "- No point introduces, outlines or sums up the talk: the opening, the part dividers and the",
  "  closing are added afterwards and do not count.",
  "- A company the brief does not name is at most the evidence for a point, never its subject.",
];

const PROOF = [
  "- `facts`: two to five things the NOTES give that prove the claim: named cases, mechanisms,",
  "  results, in full sentences, figures exactly as given, each with the label of the source it",
  "  stands in. A true fact that does not prove the claim is left out.",
  "- `says`: the claim, as it was if the facts bear it out. If they show something else or",
  "  narrower, claim that instead. It stays one sentence of at most 25 words.",
  "- `link`: the sentence that carries the room from the point before to this one: what that one",
  "  leaves open, that this one takes up. It is spoken to the room and is about the subject: it",
  "  never mentions a claim, a point, a slide or the talk itself. Good: \"Shade works, but only",
  "  where there is room for trees.\"",
  "- `kind` is what the facts are:",
  ...Object.entries(KINDS).map(([name, [means]]) => `    ${name}: ${means}`),
  "  Choose by what the facts are. Most facts about how a thing works have a shape of their own:",
  "  an order (steps), parts that act on each other (system), two cases (compare). `explain` is",
  "  for what is left, never for more than a third of the points.",
];

// How many of the points may ask for a picture, by what the person chose.
const HOW_MANY = {
  none: "Give no point one that would have to be found: they want no pictures looked for.",
  few: "Most points have none (`none`). At most one point in six, the ones that need it most.",
  auto: "The rest have none (`none`). At most one point in three.",
  all: "They want one on every slide: give every point one, the most concrete thing it speaks of.",
};

const PICTURES = (figures, amount) => [
  "- `picture` only where seeing the thing explains it better than words: a machine, a place, a",
  `  layout, an animal, a material. ${HOW_MANY[amount] ?? HOW_MANY.auto}`,
  "    web: a photograph anyone could have taken; `shows` names the object and its setting.",
  "    person: something only they can have: their prototype, their screen, their results.",
  ...(figures.length
    ? [...(figures.some((f) => f.file) ? ["    document, `Picture 1` and so on: a picture THEY GAVE to be shown. Put each one on the point", "    it shows, before asking for any other picture."] : []),
       "    document: a figure of THEIR DOCUMENT, by its number. When it has a figure of how the thing",
       "    is built or works (an architecture, a block diagram, a flow), the point that explains",
       "    this carries it."]
    : []),
];

const letters = ["A", "B", "C", "D", "E", "F"];

const CAME_OUT = /\b(?:results?|findings?|evaluation|outcomes?|performance)\b/i;
const WAS_BUILT = /\b(?:design|architecture|implementation|methodology|methods?|proposed system)\b/i;

/**
 * What a report of their own cannot be told without: how the thing was built
 * and what came out of it, as the sections that say so. A plan made of its
 * opening pages leaves out the result the whole project was for.
 */
export function mustTell(document) {
  const lines = String(document ?? "").split("\n");
  const level = (l) => { const m = /^(#{1,4})\s+\S/.exec(l) ?? /^(?:chapter\s+)?(\d+(?:\.\d+)*)[.):]?\s+[A-Z][^.;,]{2,78}$/i.exec(l.trim()); return m ? (m[1][0] === "#" ? m[1].length : m[1].split(".").length) : 0; };
  const section = (named) => {
    const at = lines.findIndex((l) => level(l) && named.test(l));
    if (at < 0) return null;
    const end = lines.findIndex((l, i) => i > at && level(l) && level(l) <= level(lines[at]));
    const text = lines.slice(at + 1, end < 0 ? undefined : end).join("\n").trim();
    return text.length > 80 ? { title: clean(lines[at].replace(/^#+\s*/, "")), text: text.slice(0, 12_000) } : null;
  };
  const [built, out] = [section(WAS_BUILT), section(CAME_OUT)];
  return [
    built && { ...built, ask: `How it was built or done (their section "${built.title}")` },
    out && { ...out, ask: `What came out of it, with its figures (their section "${out.title}")` },
  ].filter(Boolean);
}
const MORE_FACTS = [
  "You find facts for a talk. Each claim below has a fact or more told already. From the NOTES only, give",
  "two or three MORE facts that prove or explain that same claim: another case, the mechanism, a",
  "measured result, a condition. Each is one plain sentence of at most 30 words, with the label of",
  "the source it stands in, figures exactly as given. Say it as a fact about the subject, never as",
  "\"we found\". Do not say a told fact again in other words. If the NOTES hold no more for a",
  "claim, give it an empty list.",
].join("\n");

const factsSchema = ({ labels, ids }) => ({
  type: "object",
  required: ["claims"],
  properties: {
    claims: {
      type: "array",
      minItems: ids.length,
      maxItems: ids.length,
      items: {
        type: "object",
        required: ["id", "facts"],
        properties: {
          id: { enum: ids },
          facts: { type: "array", maxItems: 3, items: pointSchema({ labels, figures: [] }).properties.facts.items },
        },
      },
    },
  },
});

/** Whether two sentences tell one thing: most of the shorter one's words are in the other. */
function sameFact(a, b) {
  const [p, q] = [headWords(a), headWords(b)], shared = [...p].filter((w) => q.has(w)).length;
  return shared >= Math.max(3, Math.min(p.size, q.size) * 0.7);
}

const PROOF_CHARS = 18_000;
const PROVE_AT_ONCE = 4;
const clean = (text) => String(text ?? "").replace(/\s+/g, " ").trim();

/** The points of one part as a model is shown them. */
const listed = (points) => points.map((p) => `  - ${p.says}`).join("\n");

const ABOUT_ITSELF = /\b(?:claims?|(?:previous|next|last|first|this|these|that) (?:points?|parts?|sections?|slides?)|slides?|audience|(?:the|our) (?:discussion|talk)|moving on|we (?:now )?look at)\b/i;

const pictured = (f) => ({ from: "document", figure: f.name, shows: f.caption, ...(f.file ? { file: f.file } : {}) });

// A line of a program proves nothing said aloud: "args.Term < rf.Term return false".
const CODE = /\b\w+\.\w+\s*(?:[<>]=?|[!=]==?|:=|=)\s*\S|\breturn (?:true|false|null|nil)\b|[{};]\s*$/;

function readPoint(raw, { labels, figures, read }) {
  const says = clean(withoutCopiedMarks(raw?.says)).replace(/[\s,;:]+$/, "");
  if (says.split(" ").length < 3) return null;
  const facts = [];
  for (const f of Array.isArray(raw.facts) ? raw.facts : []) {
    // The report's own numbers count its list, not this talk's.
    const text = clean(withoutCopiedMarks(typeof f === "string" ? f : f?.fact));
    if (text.split(" ").length < 3 || CODE.test(text) || /:$/.test(text) || facts.some((x) => x.text === text)) continue;
    const named = labels.indexOf(f?.source);
    const source = read ? sourceOf(text, read, { prefer: named >= 0 ? [named] : [] }) : null;
    facts.push({ text, ...(source != null ? { source } : {}) });
  }
  const from = raw.picture?.from, shows = clean(raw.picture?.shows);
  const figure = from === "document" ? figures.find((f) => f.name === raw.picture.figure) : null;
  const picture = figure ? pictured(figure)
    : (from === "web" || from === "person") && shows.length > 5 ? { from, shows } : null;
  // A link about the plan ("the previous claim establishes") is not something to say aloud.
  const link = clean(raw.link);
  return { says, link: ABOUT_ITSELF.test(link) || EXAMPLE_LINK.test(link) ? "" : link, kind: KINDS[raw.kind] ? raw.kind : "reasons", facts: facts.slice(0, FACTS_MOST), ...(picture ? { picture } : {}) };
}

const numbersIn = (text) => (String(text).match(/\d[\d,.]*%?/g) ?? []).map((n) => n.replace(/[.,]$/, "")).sort();

const DANGLES = /\b(?:of|the|a|an|and|or|for|to|in|on|with|your|first)$/i;

/** A name stopped short of its noun ("The Power of First") ends as the brief says it. */
export function wholeName(title, brief) {
  // "Why First Matter": the noun of "first impressions" left out in the middle.
  const noun = /\bfirst\s+([\p{L}-]{4,})/iu.exec(brief)?.[1];
  if (noun && !new RegExp(`\\b${noun}\\b`, "i").test(title)) {
    const whole = title.replace(/\b(first)\s+(?=(?:matters?|counts?|lasts?|stick|form|work)\b)/i, (_, first) => `${first} ${/^[A-Z]/.test(first) ? noun[0].toUpperCase() + noun.slice(1) : noun.toLowerCase()} `);
    if (whole !== title) return whole;
  }
  if (!DANGLES.test(title)) return title;
  const last = title.split(" ").at(-1).toLowerCase(), words = clean(brief).split(" ");
  const at = words.findIndex((w) => w.toLowerCase() === last);
  const next = at < 0 ? "" : (words[at + 1] ?? "").replace(/[^\p{L}\p{N}-]+$/u, "");
  if (next.length > 3) return `${title} ${next[0].toUpperCase()}${next.slice(1)}`;
  return title.replace(/(?:\s+(?:of|the|a|an|and|or|for|to|in|on|with|your))+$/i, "") || title;
}

// The rules show one good link; a small model hands it back as its own.
const EXAMPLE_LINK = /^shade works, but only/i;

/** Whether two points are one: the same claim, or the same proof under two claims. */
export function samePoint(a, b) {
  const [x, y] = [headWords(a.says), headWords(b.says)];
  if (Math.min(x.size, y.size) >= 3 && jaccard(x, y) >= 0.5) return true;
  const [p, q] = [a, b].map((s) => s.facts.map((f) => ({ words: headWords(f.text), figures: numbersIn(f.text) })));
  if (!p.length || !q.length) return false;
  // "30% more views" and "30% more engagement" for the same photo are one finding.
  const same = (f, g) => jaccard(f.words, g.words) >= 0.6
    || (f.figures.length > 0 && f.figures.join() === g.figures.join() && [...f.words].filter((w) => g.words.has(w)).length >= 3);
  const shared = p.filter((f) => q.some((g) => same(f, g))).length;
  const fewer = Math.min(p.length, q.length);
  return shared === fewer || (shared >= 2 && shared * 2 > fewer);
}

const proved = (point) => point.facts.filter((f) => f.source != null).length;

/**
 * The points that stand, in their order: one that repeats an earlier point
 * goes, one about a seller the brief never named goes, a figure no page gives
 * goes with its sentence, and so does a point the research proves nothing of.
 * What went for want of proof is kept aside: a length the person chose may
 * still need it.
 */
export function soundPoints(points, { read = null, companies = [], given = "", subject = "", before = [] } = {}) {
  const kept = [], spare = [];
  for (const point of points) {
    if (namesOneOf(point.says, companies)) continue;
    const facts = point.facts.filter((f) => f.source != null || !given || !unsourcedInText({ text: f.text }, given, subject).length);
    const next = { ...point, facts };
    if ([...before, ...kept].some((k) => samePoint(k, next))) continue;
    if (read && !proved(next)) { spare.push(next); continue; }
    kept.push(next);
  }
  return { kept, spare };
}

const LEANS = 0.6;

/** The one source most of a plan was taken from, where there were several to take from. */
export function leansOn(claims, read) {
  const from = claims.map((c) => sourceOf(c, read)).filter((s) => s != null), count = new Map();
  for (const s of from) count.set(s, (count.get(s) ?? 0) + 1);
  const [most, n] = [...count].sort((a, b) => b[1] - a[1])[0] ?? [];
  return read.pages.length >= 4 && from.length >= 4 && n / claims.length >= LEANS ? most : null;
}

/**
 * What the brief speaks of and nothing said does, as it words it. Two of its
 * words side by side make a subject: a talk on how "replicated logs" stay
 * "consistent" was planned, twice, as one on elections. A single word missing
 * is only another way to say it.
 */
export function unsaid(brief, said, least = 2) {
  const text = said.join(" "), runs = [[]];
  for (const word of String(brief ?? "").split("\n")[0].replace(/\s+for\s+[^:;,]*$/i, "").split(/\s+/)) { // "for" whom is not what of
    const [term] = topicTerms(word);
    if (!term || topicalHits(text, [term]).hits || headed(text, term)) { runs.push([]); continue; }
    runs.at(-1).push(term);
    if (/[,;:.?!]$/.test(word)) runs.push([]);
  }
  return runs.filter((r) => r.length >= least).map((r) => r.join(" "));
}

/**
 * What a brief names in a word or two ("trees, white roofs and water"), looked
 * for in the claims themselves. A model says a part covers all three, and the
 * roofs are never spoken of.
 */
const thingNamed = (ask) => { const words = String(ask).trim().split(/\s+/); return words.length <= 4 && !/^(?:how|why|what|which|who|when|where|whether)\b/i.test(ask) ? [...headWords(ask)].at(-1) ?? null : null; };
const speaksOf = (point, ask) => headWords(point.says).has(thingNamed(ask));

const headed = (text, term) => [...headWords(term)].some((w) => headWords(text).has(w));

/** The room each part has, against the points it holds. */
function missing(parts, shares, total, exact) {
  if (shares) return shares.map((due, part) => ({ part, count: Math.max(0, due - parts[part].points.length) })).filter((n) => n.count);
  // A part the argument needs is not left out because its proof is hard to find.
  const empty = parts.flatMap((p, part) => (p.points.length ? [] : [{ part, count: 2 }]));
  if (empty.length) return empty;
  const have = parts.reduce((n, p) => n + p.points.length, 0);
  const wanted = exact ? total : Math.min(total, Math.max(6, parts.length * 2));
  return have < wanted ? [{ part: null, count: wanted - have }] : [];
}

function trimmed(parts, shares, total) {
  const worth = (p) => proved(p) + (p.needed ? FACTS_MOST : 0);
  const weakest = (points) => points.reduce((at, p, i) => (worth(p) <= worth(points[at]) ? i : at), 0);
  const out = parts.map((p, i) => {
    const points = [...p.points];
    while (shares && points.length > shares[i]) points.splice(weakest(points), 1);
    return { ...p, points };
  });
  while (out.reduce((n, p) => n + p.points.length, 0) > total) {
    const fullest = out.reduce((at, p, i) => (p.points.length > out[at].points.length ? i : at), 0);
    out[fullest].points.splice(weakest(out[fullest].points), 1);
  }
  return out;
}

/**
 * Thinks the talk through. `parts` are fixed ones somebody owns or asked for;
 * `total` counts content slides. Null when no usable plan came back, and the
 * caller plans the outline the plain way.
 */
export async function thinkTalk({
  brief, briefing = "", pages = [], document = null, given: attached = [], identity, asks = [], parts: fixed = null, searched = [], owners = null,
  total, exact = false, partsMost = 5, cap, level = null, amount = "auto", model, signal, chat = chatJSON, onProgress, seek = null,
}) {
  let read = pages.length ? readPages(pages) : null;
  const told = mustTell(document).map((t) => ({ ...t, read: readPages([{ text: t.text }]) }));
  asks = [...asks.slice(0, letters.length - told.length), ...told.map((t) => t.ask)];
  const labels = pages.map((_, i) => `S${i + 1}`);
  // A picture nothing is said about cannot be placed by a reader of words.
  const figures = [...attached.filter((g) => g.caption), ...(document ? documentFigures(document) : [])];
  const shown = shareOfNotes(pages.map((p) => ({ text: String(p.text ?? "") })), `${brief}\n${briefing}`, cap ?? 80_000);
  const notes = pages.map((p, i) => `[${labels[i]}] ${clean(p.title) || p.url || "Notes"}\n${shown[i]}`).join("\n\n");
  const headings = document ? documentHeadings(document) : "";
  const shares = fixed?.length ? partShares(new Array(fixed.length).fill(0), { total: Math.max(total, fixed.length), owners }) : null;
  const most = fixed?.length ?? Math.max(1, Math.min(partsMost, Math.ceil(total / 2)));
  const least = fixed?.length ?? Math.max(1, Math.min(most, total >= 8 ? 3 : total >= 4 ? 2 : 1));
  const perPart = shares ? Math.max(...shares) : Math.max(2, Math.ceil(total / least) + 1);
  const said = `${brief}\n${briefing}`;
  const given = pages.length ? `${pages.map((p) => p.text).join("\n")}\n${said}` : "";
  const companies = publisherNames(pages, given, said);
  const subject = subjectTerms(brief).join(" ");

  const count = shares
    ? `Give each part exactly this many points: ${fixed.map((p, i) => `${i} (${p.title}): ${shares[i]}`).join(", ")}.`
    : exact
      ? `The talk has exactly ${total} points, one slide each, over all its parts together.`
      : `As many points as the notes prove and the talk needs, and no more than ${total}.`;
  const opening = [
    "You think a whole talk through before any of it is written. The slides, the written report",
    "and what the speakers say are all built from what you decide here.",
    "",
    "The talk is about the BRIEF. The NOTES are what a search brought back: some may be about",
    "something else, and those are passed over however much of them there is.",
  ];
  // What a talk is about is settled here, so who hears it has to be known here.
  const pitched = levelNote(level, { about: "The question, the points chosen and the facts that prove them" });
  const unread = "- There are no notes: state only what is well established, without figures, and use `none` as the source.";
  const storySystem = [
    ...opening,
    "",
    "First find the one `question` this talk answers for the people who will hear it, and its",
    "`answer`: the sentence they should leave with. Then the parts: the few steps that take",
    "somebody from not knowing to that answer. Each part `answers` one smaller question, and",
    "`leads` says why, once it is answered, the next part has to come. Then the points of each",
    "part, each one slide. Together they are one argument: take any point out and what follows",
    "it no longer stands.",
    "",
    "Rules:",
    ...STORY,
    asks.length ? "- Every lettered part under THE BRIEF ASKS is answered by a part of the talk, which lists it in `covers`, with its fair share of the points." : "",
    fixed?.length ? `- There are exactly ${fixed.length} parts${owners?.length ? ", one for each presenter" : ""}. Their names under THE PARTS were a first guess, made before anything was read: keep one the BRIEF itself names, and rename or replace any other, so that together the parts carry the whole argument from the problem to what came of it.` : `- Between ${least} and ${most} parts. A part's title is two to four words.`,
    `- ${count}`,
    pages.length ? "" : unread,
    pitched,
    shapeNote(level),
  ].filter(Boolean).join("\n");
  const proofSystem = [
    ...opening,
    "",
    "The claims are made. Now each is proved: you are given some of them, and the passages of the",
    "notes that speak of them.",
    "",
    "Rules:",
    ...PROOF,
    ...PICTURES(figures, amount),
    pages.length ? "" : unread,
    pitched,
  ].filter(Boolean).join("\n");

  const about = [
    `BRIEF\n${brief}`,
    asks.length ? `\nTHE BRIEF ASKS\n${asks.map((a, i) => `${letters[i]}. ${a}`).join("\n")}` : "",
    pages.some((p) => p.chosen) ? `\nTHEY ASKED FOR THESE TO BE READ, and the talk is built on them first; the other notes fill in what they leave out: ${pages.flatMap((p, i) => (p.chosen ? [`${labels[i]} (${clean(p.title).slice(0, 90)})`] : [])).join(", ")}` : "",
    briefing ? `\n${briefing}` : "",
    identity?.academic?.subject ? `\nSubject: ${identity.academic.subject}` : "",
    fixed?.length ? `\nTHE PARTS\n${fixed.map((p, i) => `${i}. ${p.title}${owners?.[i] ? `, presented by ${owners[i]}` : ""}${p.focus ? `: ${p.focus}` : ""}`).join("\n")}` : "",
    !fixed?.length && searched.length ? `\nThe research was gathered under these headings, which need not be the parts: ${searched.map((s) => s.title).join(", ")}` : "",
  ].filter(Boolean).join("\n");
  const theirs = [
    headings ? `THEIR DOCUMENT'S HEADINGS\n${headings}\n` : "",
    figures.length ? `THE PICTURES AND FIGURES THEY GAVE\n${figures.map((f) => `${f.name}: ${f.caption}`).join("\n")}\n` : "",
  ].filter(Boolean).join("\n");

  let calls = 0, usedModel = null, tokens = 0;
  const ask = async (system, schema, user) => {
    calls++;
    const res = await chat({ role: "author", model, signal, schema, messages: [{ role: "system", content: system }, { role: "user", content: user }] });
    usedModel = res.model ?? usedModel;
    tokens += res.evalCount ?? 0;
    return res.data ?? {};
  };
  const halts = (err) => signal?.aborted || endsRun(err);
  const sound = (points, before) => soundPoints(points, { read, companies, given, subject, before });

  const named = subjectTerms(brief);
  // Notes that lean elsewhere take a small model with them: a talk on first
  // impressions came back as one on the number seven.
  const onSubject = (data) => !named.length || named.some((t) => headed(`${data.title} ${data.question} ${data.answer}`, t));
  let first = null, fault = "";
  for (let attempt = 0; attempt < 2 && !first; attempt++) {
    onProgress?.({ status: "thinking" });
    const data = await ask(storySystem, storySchema({ least, most, perPart, asks: asks.length }), [
      notes ? `NOTES\n${notes}\n` : "", theirs, about, fault,
      `\nPlan the talk on this, and nothing else: ${String(brief).split("\n")[0].slice(0, 200)}`,
    ].filter(Boolean).join("\n"));
    if (!(data.parts ?? []).some((p) => p?.points?.length)) continue;
    if (onSubject(data)) first = data;
    else fault = `\nYour last plan, "${clean(data.title)}", was about something else than the brief. Pass over the notes that led there.`;
  }
  if (!first) return null;
  onProgress?.({ status: "thinking", again: true });
  const claimed = (data) => (data.parts ?? []).flatMap((p) => p?.points ?? []).map((x) => (typeof x === "string" ? x : x?.says ?? ""));
  const silent = unsaid(brief, claimed(first)), leans = read && !document ? leansOn(claimed(first), read) : null, leaned = leans != null && !pages[leans].chosen ? leans : null;
  const better = await ask([...FAULTS, "", "Rules for the plan:", ...storySystem.split("\n").slice(storySystem.split("\n").indexOf("Rules:") + 1)].join("\n"), secondLook(storySchema({ least, most, perPart, asks: asks.length })), [
    notes ? `NOTES\n${notes}\n` : "", theirs, about, `\nTHE PLAN\n${JSON.stringify(first)}`,
    silent.length ? `\nThe BRIEF speaks of ${silent.map((s) => `"${s}"`).join(" and ")} and no point of this plan does. That is a fault: give it its share of the points.` : "",
    leaned != null ? `\nMost points of this plan come out of one source, ${labels[leaned]} (${clean(pages[leaned].title).slice(0, 90)}). That is a fault: the talk is about the BRIEF's whole subject, and what one source studied is at most the proof of a point or two. Build on at least three sources.` : "",
  ].filter(Boolean).join("\n")).catch((err) => { if (halts(err)) throw err; return {}; });
  const pointsIn = (data) => (data.parts ?? []).reduce((n, p) => n + (p?.points?.length ?? 0), 0);
  if (better.faults?.length && onSubject(better) && pointsIn(better) >= pointsIn(first) * 0.75 && (!fixed || better.parts.length === first.parts.length)) first = better;

  const claims = (first.parts ?? []).slice(0, most).map((p) => (Array.isArray(p?.points) ? p.points : []).map((x) => clean(typeof x === "string" ? x : x?.says)).filter((x) => x.split(" ").length >= 3));
  const story = (first.parts ?? []).slice(0, most).map((p, i) => `${i + 1}. ${clean(p?.title)}: ${clean(p?.answers)}\n${claims[i].map((c) => `  - ${c}`).join("\n")}`).join("\n");
  const passages = (query) => (pages.length ? `NOTES\n${passagesFor(pages, labels, query, { budget: PROOF_CHARS }) || notes.slice(0, PROOF_CHARS)}\n` : "");
  // Each claim against the passages that speak of it, a part at a time: with
  // all of the notes in view a small model proves everything by one sentence.
  const proofs = async (lists) => {
    const batches = lists.flatMap((list, part) => {
      const out = [];
      for (let at = 0; at < list.length; at += PROVE_AT_ONCE) out.push(list.slice(at, at + PROVE_AT_ONCE).map((says, i) => ({ part, says, id: `c${part + 1}-${at + i + 1}` })));
      return out;
    });
    let done = 0, next = 0;
    const provedPoints = new Array(batches.length);
    const prove = async () => {
      while (next < batches.length) {
        const at = next++, batch = batches[at];
        const data = await ask(proofSystem, proofSchema({ labels, figures, ids: batch.map((c) => c.id) }), [
          passages(`${batch.map((c) => c.says).join(" ")} ${clean(first.parts[batch[0].part]?.title)}`), theirs, about,
          `\nTHE WHOLE TALK\nQuestion: ${first.question}\nAnswer: ${first.answer}\n${story}`,
          `\nPROVE THESE CLAIMS, each under its own id\n${batch.map((c) => `${c.id}: ${c.says}`).join("\n")}`,
        ].filter(Boolean).join("\n")).catch((err) => { if (halts(err)) throw err; return {}; });
        provedPoints[at] = batch.map((c) => {
          const raw = (data.points ?? []).find((p) => p?.id === c.id);
          return { part: c.part, point: readPoint(raw ?? { says: c.says, facts: [] }, { labels, figures, read }) ?? readPoint({ says: c.says, facts: [] }, { labels, figures, read }) };
        }).filter((p) => p.point);
        onProgress?.({ status: "proving", done: Math.min(++done, batches.length), total: batches.length });
      }
    };
    await Promise.all(Array.from({ length: Math.min(3, batches.length) }, prove));
    return provedPoints.flat();
  };
  let proven = await proofs(claims);
  // A part the first search found little for is searched for by what it claims,
  // so half a brief is not dropped because the other half is easier to find.
  const unproven = claims.map((_, part) => (seek ? proven.filter((p) => p.part === part && !proved(p.point)).map((p) => p.point.says) : []));
  const thin = unproven.map((list, part) => (list.length * 2 >= Math.max(1, claims[part].length) && list.length ? list : []));
  if (thin.some((l) => l.length)) {
    const more = await seek(thin.flatMap((list, part) => (list.length ? [{ title: clean(first.parts[part]?.title), claims: list }] : [])).slice(0, 3)).catch((err) => { if (halts(err)) throw err; return []; });
    if (more.length) {
      pages = [...pages, ...more];
      while (labels.length < pages.length) labels.push(`S${labels.length + 1}`);
      read = readPages(pages);
      const again = await proofs(thin);
      const redone = thin.map((_, part) => again.filter((p) => p.part === part));
      proven = claims.flatMap((_, part) => (thin[part].length
        ? [...proven.filter((p) => p.part === part && proved(p.point)), ...redone[part]]
        : proven.filter((p) => p.part === part)));
    }
  }

  // Asked for several facts a small model often gives one, and one is a slide
  // with a sentence on it. How many are enough depends on who will hear it. The notes usually hold more: they are asked again, for
  // that and nothing else.
  const wanted = factsWanted(level);
  const lean = read ? proven.filter((p) => proved(p.point) && p.point.facts.length < wanted) : [];
  const batchesOfLean = [];
  for (let at = 0; at < lean.length; at += PROVE_AT_ONCE) batchesOfLean.push(lean.slice(at, at + PROVE_AT_ONCE));
  await Promise.all(batchesOfLean.map(async (batch) => {
    const data = await ask(MORE_FACTS, factsSchema({ labels, ids: batch.map((_, i) => `c${i + 1}`) }), [
      passages(batch.map((p) => p.point.says).join(" ")),
      `\nTHE CLAIMS\n${batch.map((p, i) => `c${i + 1}: ${p.point.says}\n    already told: ${p.point.facts.map((f) => f.text).join(" ")}`).join("\n")}`,
    ].join("\n")).catch((err) => { if (halts(err)) throw err; return {}; });
    batch.forEach((p, i) => {
      const more = readPoint({ says: p.point.says, facts: (data.claims ?? []).find((c) => c?.id === `c${i + 1}`)?.facts }, { labels, figures, read })?.facts ?? [];
      for (const fact of more) {
        if (p.point.facts.length >= FACTS_MOST) break;
        if (fact.source != null && !proven.some((q) => q.point.facts.some((f) => sameFact(f.text, fact.text)))) p.point.facts.push(fact);
      }
    });
  }));

  // A part the brief names is somebody's, in their words.
  const inBrief = (title) => { const words = [...headWords(title)], theirs = headWords(`${brief} ${briefing}`); return words.length > 0 && words.every((w) => theirs.has(w)); };
  const spare = [];
  let parts = [];
  for (const [i, raw] of (first.parts ?? []).slice(0, most).entries()) {
    const { kept, spare: aside } = sound(proven.filter((p) => p.part === i).map((p) => p.point), parts.flatMap((p) => p.points));
    spare.push(...aside.map((p) => ({ ...p, part: i })));
    parts.push({
      title: (fixed?.[i] && inBrief(fixed[i].title) ? fixed[i].title : "") || wholeName(clean(raw?.title).replace(/^(?:part\s+)?\d+[.):]\s*/i, ""), brief) || fixed?.[i]?.title || `Part ${i + 1}`,
      answers: clean(raw?.answers),
      leads: clean(raw?.leads),
      covers: (Array.isArray(raw?.covers) ? raw.covers : []).map((l) => letters.indexOf(l)).filter((n) => n >= 0 && n < asks.length),
      points: kept,
    });
  }
  while (fixed && parts.length < fixed.length) parts.push({ title: fixed[parts.length].title, answers: fixed[parts.length].focus ?? "", leads: "", covers: [], points: [] });

  // What is missing is asked for by itself. Asked for the whole plan again, a
  // small model gives up what it had right.
  for (let round = 0; round < 2; round++) {
    const short = missing(parts, shares, total, exact);
    // Their own sections are looked for in what the points say, not in what the plan claims to cover.
    const from = (x, t) => [x.says, ...x.facts.map((f) => f.text)].some((line) => standsOn(line, t.read, 0) >= 0.55);
    const tells = (t) => parts.some((p) => p.points.some((x) => from(x, t)));
    const unanswered = asks.map((_, i) => i).filter((i) => (i >= asks.length - told.length ? !tells(told[i - (asks.length - told.length)]) : thingNamed(asks[i]) ? !parts.some((p) => p.points.some((x) => speaksOf(x, asks[i]))) : !parts.some((p) => p.covers.includes(i) && p.points.length)));
    const missed = round ? [] : unsaid(brief, parts.flatMap((p) => p.points.flatMap((x) => [x.says, ...x.facts.map((f) => f.text)])), 3);
    if (!short.length && !unanswered.length && !missed.length) break;
    const count = Math.max(unanswered.length + missed.length * 2, short.reduce((n, s) => n + s.count, 0));
    const have = parts.map((p, i) => `${i}. ${p.title}: ${p.answers}\n${listed(p.points)}`).join("\n");
    const wantedOn = [...short.filter((s) => s.part != null).map((s) => `${parts[s.part].title} ${parts[s.part].answers}`), ...unanswered.map((i) => asks[i]), ...missed.map((m) => `${m} ${brief}`)].join(" ") || `${brief} ${first.question}`;
    const data = await ask(proofSystem, moreSchema({ labels, figures, parts: parts.length, count: count + 1 }), [
      passages(wantedOn),
      theirs,
      about,
      `\nTHE TALK SO FAR\nQuestion: ${first.question}\nAnswer: ${first.answer}\n${have}`,
      `\nGive ${count} more point${count > 1 ? "s" : ""}, each a claim none of those makes, proved by facts none of them uses.`,
      ...short.filter((s) => s.part != null).map((s) => `- ${s.count} for part ${s.part}, ${parts[s.part].title}`),
      ...missed.map((m) => `- two on what the brief calls "${m}", which the talk so far leaves out`),
      ...unanswered.map((i) => `- one that answers this part of the brief: ${asks[i]}`),
      "Give the points only, each with the number of the part it belongs to.",
    ].filter(Boolean).join("\n")).catch((err) => {
      if (halts(err)) throw err;
      return {}; // what there is stands
    });
    const { kept, spare: aside } = sound((data.points ?? []).map((p) => readPoint(p, { labels, figures, read })).filter(Boolean), parts.flatMap((p) => p.points));
    // `sound` drops some, so each is matched back to the part it was given for.
    const partOf = (point) => {
      const raw = (data.points ?? []).find((r) => clean(r?.says).startsWith(point.says));
      return Math.min(Math.max(Number.isInteger(raw?.part) ? raw.part : parts.length - 1, 0), parts.length - 1);
    };
    for (const point of kept) parts[partOf(point)].points.push({ ...point, ...(told.some((t) => from(point, t)) || missed.some((m) => unsaid(m, [point.says]).length === 0) ? { needed: true } : {}) });
    spare.push(...aside.map((p) => ({ ...p, part: partOf(p) })));
    for (const i of unanswered) {
      const wanted = headWords(asks[i]);
      const at = parts.findIndex((p) => p.points.some((x) => kept.some((k) => k.says === x.says) && [...headWords(x.says)].some((w) => wanted.has(w))));
      if (at >= 0) parts[at].covers.push(i);
    }
    if (!kept.length) break;
  }
  // A length somebody chose is met with what proved least before it is missed.
  for (const { part, count } of exact || shares ? missing(parts, shares, total, exact) : []) {
    const fits = spare.filter((p) => (part == null || p.part === part) && !parts.some((q) => q.points.some((x) => samePoint(x, p))));
    for (const { part: home, ...point } of fits.slice(0, count)) parts[home].points.push(point);
  }
  for (const thing of asks.slice(0, asks.length - told.length).filter(thingNamed)) {
    const on = parts.flatMap((p) => p.points).filter((x) => speaksOf(x, thing)).sort((a, b) => proved(b) - proved(a))[0];
    if (on) on.needed = true;
  }
  parts = trimmed(parts, shares, total);
  if (!fixed) parts = parts.filter((p) => p.points.length);
  if (!parts.some((p) => p.points.length)) return null;

  // One term or two are worth a slide of their own. A model calls everything a
  // definition.
  let terms = 0;
  for (const p of parts) for (const point of p.points) if (point.kind === "define" && ++terms > 1) point.kind = "explain";

  placeFigures(parts, figures);

  return { talk: { ...(isLevel(level) ? { level } : {}), ...settled({ first, parts, asks: asks.slice(0, asks.length - told.length), claims: claims.flat() }) }, stats: { model: usedModel, outputTokens: tokens, calls } };
}

/** The plan as it is kept: points numbered, each fact with the page it stands on. */
function settled({ first, parts, asks, claims = [] }) {
  // A link that only says some claim of the talk again leads nowhere.
  const said = [...claims, ...parts.flatMap((p) => [p.answers, ...p.points.map((x) => x.says)]), first.answer].map(headWords);
  const leads = (link) => {
    const words = headWords(link);
    if (!link || said.some((s) => jaccard(words, s) >= 0.55)) return false;
    said.push(words);
    return true;
  };
  let id = 0, last = null;
  return {
    title: clean(first.title), ...(clean(first.subtitle) ? { subtitle: clean(first.subtitle) } : {}),
    question: clean(first.question), answer: clean(first.answer),
    ...(asks.length ? { asks } : {}),
    parts: parts.map((p) => ({
      title: p.title, answers: p.answers, ...(p.leads ? { leads: p.leads } : {}),
      points: p.points.map((x) => {
        const point = { id: `p${++id}`, says: x.says, kind: x.kind, ...(last && leads(x.link) ? { link: x.link, after: last } : {}), facts: x.facts, ...(x.picture ? { picture: x.picture } : {}) };
        last = point.id;
        return point;
      }),
    })),
  };
}

export const talkPoints = (talk) => (talk?.parts ?? []).flatMap((p, part) => p.points.map((x) => ({ ...x, part })));

/** The argument in a page, for whoever writes from it. */
export function talkDigest(talk, { facts = false, points = true } = {}) {
  if (!talk) return "";
  return [
    `Question: ${talk.question}`,
    `Answer: ${talk.answer}`,
    ...(points ? talk.parts : []).flatMap((p, i) => [
      `${i + 1}. ${p.title}${p.answers ? `: ${p.answers}` : ""}`,
      ...p.points.flatMap((x) => [`   - ${x.says}`, ...(facts ? x.facts.map((f) => `       · ${f.text}`) : [])]),
      ...(p.leads && i < talk.parts.length - 1 ? [`   (${p.leads})`] : []),
    ]),
  ].join("\n");
}

export async function readTalk(dir) {
  try {
    const talk = YAML.parse(await readFile(path.join(dir, TALK_FILE), "utf8"));
    return talk?.parts?.length ? talk : null;
  } catch {
    return null;
  }
}

export const keepTalk = (dir, talk) => writeFile(path.join(dir, TALK_FILE), YAML.stringify(talk), "utf8");

/**
 * The talk with its sources written into it, for a project to keep: a
 * project has no research folder. Only pages a fact stands on are named, and
 * nothing of them is kept but the facts.
 */
export function withSources(talk, pages) {
  const at = new Map(), credited = creditedSources(pages ?? []);
  const place = (text, source) => {
    if (!pages?.[source]) return {};
    // A fact of their own report that the report owes to somebody is kept under that name.
    const key = credited.of(text, source)[0] ?? source;
    if (!at.has(key)) at.set(key, at.size);
    return { source: at.get(key) };
  };
  const parts = talk.parts.map((p) => ({ ...p, points: p.points.map((x) => ({ ...x, facts: x.facts.map(({ text, source }) => ({ text, ...place(text, source) })) })) }));
  return { ...talk, parts, sources: [...at.keys()].map((key) => credited.get(key) ?? pages[key]).map((p) => ({ title: p.title ?? "", ...(p.url ? { url: p.url } : {}) })) };
}

/** A kept talk's facts as pages read, each under the source that gave them. */
export function factPages(talk) {
  const pages = (talk?.sources ?? []).map((s) => ({ ...s, text: "" }));
  for (const f of talkPoints(talk).flatMap((p) => p.facts)) if (pages[f.source]) pages[f.source].text += `${f.text}\n`;
  return pages;
}

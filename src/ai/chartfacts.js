import { stems } from "./grounding.js";

// A figure slide states numbers with more authority than a sentence does. A model
// asked for one it has no figures for makes a scale up ("Score (0-100)",
// "Risk level, 1 = high") and fills it in. Nothing downstream can repair that:
// a drawn bar carries no trace of being a guess. So a chart is only accepted
// when its values are the sources' own.
const NUMBER = /\d[\d,]*(?:\.\d+)?/g;
const SCALE_WORD = /\b(score|scores|rating|ratings|index|level|levels|relative|rank|points?|stars?|qualitative|illustrative|arbitrary|normali[sz]ed)\b/i;
// A key that defines its own scale ("1 = high", "0-100", "out of 10").
const SCALE_KEY = /\b\d+\s*=\s*[a-z]+|\b0\s*[-\u2013]\s*\d+|\bout of \d+/i;

// A page's own footnote marks are not figures: "[114]" vouched for 114 GW.
let cleaned = { from: null, text: "" };
function evidence(research) {
  const from = String(research ?? "");
  if (cleaned.from !== from) cleaned = { from, text: from.replace(/\\?\[\s?\d{1,4}(?:\s?[,\u2013-]\s?\d{1,4})*\s?\\?\]/g, " ") };
  return cleaned.text;
}

const numbersIn = (text) => new Set((String(text).match(NUMBER) ?? []).map((n) => Number(n.replace(/,/g, ""))));

// Where each figure slide keeps its numbers. Scores a slide gives its own
// options (scorecard, decision matrix) and a journey's mood are the author's
// judgement, labelled as such, and are not here.
const FIGURES = {
  "progress-bars": (s) => (s.bars ?? []).flatMap((b) => [b.value, b.target]),
  sparklines: (s) => (s.items ?? []).flatMap((i) => [...(i.values ?? []), i.value]),
  stats: (s) => (s.stats ?? []).map((x) => x.value),
  "kpi-dashboard": (s) => (s.kpis ?? []).map((x) => x.value),
  "data-cards": (s) => (s.cards ?? []).map((x) => x.value),
  "ranking-list": (s) => (s.items ?? []).map((x) => x.value),
  funnel: (s) => (s.stages ?? []).map((x) => x.value),
  "big-number": (s) => [s.value],
  "metric-comparison": (s) => [s.left?.value, s.right?.value],
};

// Units a figure is measured in, and the ones written a thousand apart.
const UNIT = "(?:[kMGT]Wh?|Wh|km|kg|tonnes?|tons?|hectares?|acres?|lit(?:re|er)s?|ms|min(?:ute)?s?|hours?|hrs?)";
const THOUSANDS = /^\s?[kMGT]Wh?\b/;

// A figure stated in a sentence: a share, a multiple, an amount of money, a
// measured quantity, a decimal or a count in the thousands. Bare whole numbers, years and list positions are left
// alone: they are often counts of what the slide itself shows.
const STATED = new RegExp(String.raw`(?:[$\u20ac\u00a3\u20b9]\s?)\d[\d,]*(?:\.\d+)?|\d[\d,]*(?:\.\d+)?(?=\s?(?:%|percent\b|per cent\b|\u00b0|degrees?\b|[x\u00d7](?![a-z0-9])|times\b|(?:million|billion|trillion|crore|lakh)\b|${UNIT}\b))|\d[\d,]*\.\d+|\d{1,3}(?:,\d{2,3})+`, "gi");
// How long to wait or speak is advice, not a finding.
const ADVICE = /\b(?:within|under|every|for|after|up to|at least|at most|less than|more than|no more than)\s+(?:the first\s+)?(?:\d+\s?[-\u2013]\s?)?\d+\s?(?:minutes?|mins?|hours?|hrs?)\b/gi;

/** What a sentence measures: the numbers it states as a share, a multiple, money or a quantity. */
export const measured = (text) => [...new Set((String(text).replace(ADVICE, " ").match(STATED) ?? []).map((n) => Number(n.replace(/[^\d.]/g, ""))))];

const SKIP = new Set(["type", "notes", "section", "cites", "presenter", "image", "icon", "url", "href", "id"]);
const REFERENCE = new Set(["references", "sources", "bibliography"]);

// Each text with what says what it is about: itself, but for a card's bare
// value, which the card's other words name.
function* strings(node, key = "", around = null) {
  if (SKIP.has(key)) return;
  if (typeof node === "string") yield [node, key === "value" && around ? around : node];
  else if (Array.isArray(node)) for (const v of node) yield* strings(v);
  else if (node && typeof node === "object") {
    const beside = Object.entries(node).filter(([k, v]) => typeof v === "string" && !SKIP.has(k)).map(([, v]) => v).join(" ");
    for (const [k, v] of Object.entries(node)) yield* strings(v, k, beside);
  }
}

// The same quantity written another way: a ratio as a percentage, or rounded
// to fewer places than the notes give it.
const sameAs = (k, thousands) => (thousands ? [k, k * 1000, k / 1000] : [k, k * 100, k / 100]);

function isKnown(n, places, known, thousands = false) {
  if (known.has(n)) return true;
  for (const k of known) {
    for (const v of sameAs(k, thousands)) if (Number(v.toFixed(places)) === n) return true;
  }
  return false;
}

// The shares the notes give: percentages, both ends of a range, and ratios. A
// share has to be one there too, or any 78 in long notes vouches for "78%".
function sharesIn(text) {
  const out = new Set();
  const add = (n) => out.add(Number(String(n).replace(/,/g, "")));
  for (const m of String(text).matchAll(/(?:(\d[\d,]*(?:\.\d+)?)\s?%?\s?(?:[-\u2013\u2014~]|to|and|or|vs\.?|,|\/)\s?)?(\d[\d,]*(?:\.\d+)?)[\s\u00a0\u202f-]?(?:%|\uff05|percent|per cent|pct|percentage)/gi)) {
    if (m[1]) add(m[1]);
    add(m[2]);
  }
  for (const n of numbersIn(text)) if (n > 0 && n < 1) out.add(n);
  return out;
}

// The temperatures the notes give, in the scale they give them in: a 2 in
// "2\u20135\u00b0F" does not vouch for 2\u00b0C.
const DEGREES = /^\s?(?:\u00b0|degrees?\b)\s?(c|f)?/i;
function degreesIn(text) {
  const out = new Set();
  for (const m of String(text).matchAll(/(?:(\d[\d,]*(?:\.\d+)?)\s?(?:\u00b0\s?[cf]?)?\s?(?:[-\u2013\u2014~]|to|and|or)\s?)?(\d[\d,]*(?:\.\d+)?)\s?(?:\u00b0|\u00ba|degrees?\b)\s?(c|f)?/gi)) {
    for (const n of [m[1], m[2]]) if (n) out.add(`${Number(n.replace(/,/g, ""))}${(m[3] ?? "").toLowerCase()}`);
  }
  return out;
}

// Words any measurement is described with: they do not say what was measured.
const MEASURED = stems("study studies found shows research analysis measured measurement field result increase decrease increased reduce reduced reduction rise raise rising drop fall lower higher cuts percent degrees value average annual year years city cities country people data figure rate total number level compared versus across during every each around nearly only between india indian peak summer");
const NEAR = 220;

// The notes' figures by where they stand, kept for the notes last asked about.
let placed = { text: null, at: new Map(), words: new Map() };
function placesIn(research) {
  const text = String(research);
  if (placed.text === text) return placed;
  const at = new Map();
  for (const m of text.matchAll(NUMBER)) {
    const n = Number(m[0].replace(/,/g, ""));
    if (!at.has(n)) at.set(n, []);
    at.get(n).push(m.index);
  }
  placed = { text, at, words: new Map() };
  return placed;
}

// What a figure measures, where the words around it say: "8.5% from November"
// vouched for "8.5 GW" of batteries. Null when they do not, as in a table.
const KINDS = [
  [/^(?:%|\uff05|per ?cent\b|pct\b)/i, "share"], [/^[kMGT]?Wh\b/, "energy"], [/^[kMGT]Wp?\b/, "power"],
  [/^(?:km|kilomet(?:re|er)s?)\b(?!\s?\/|\s?per|\u00b2)/i, "length"], [/^(?:kg|tonnes?|tons?)\b/i, "mass"],
  [/^(?:ms|min(?:ute)?s?|hours?|hrs?)\b/i, "time"], [/^(?:\u00b0|degrees?\b)/i, "temperature"],
];
function kindAt(text, i) {
  const said = text.slice(i, i + 60).replace(/^\d[\d,]*(?:\.\d+)?\+?/, "").replace(/^\s?(?:[-\u2013\u2014~]|to|and|or)\s?\d[\d,]*(?:\.\d+)?/, "").replace(/^[\s*_\u00a0\u202f-]+/, "");
  const kind = KINDS.find(([re]) => re.test(said))?.[1];
  if (kind) return kind;
  return /(?:[$\u20ac\u00a3\u20b9]|\bRs\.?|\bUSD|\bINR)\s?$/.test(text.slice(Math.max(0, i - 5), i)) ? "money" : null;
}

/**
 * Whether the notes give the figure for what the sentence is about. Long
 * notes hold every small number somewhere: "15% more deaths" was vouched for
 * by a 0.15 in a regression. Something the sentence names, other than the
 * deck's own subject, has to stand near it there.
 */
function givenFor(n, digits, sentence, research, subject, thousands = false, kind = null) {
  const common = new Set([...MEASURED, ...stems(subject)]);
  const about = [...stems(sentence)].filter((w) => !common.has(w));
  const { text, at, words } = placesIn(research);
  const other = (i) => { const there = kind && kindAt(text, i); return there && there !== kind; };
  if (!about.length && !kind) return true;
  for (const [k, places] of at) {
    if (!sameAs(k, thousands).some((v) => v === n || Number(v.toFixed(digits)) === n)) continue;
    for (const i of places) {
      if (other(i)) continue;
      if (!about.length) return true;
      if (!words.has(i)) words.set(i, stems(text.slice(Math.max(0, i - NEAR), i + NEAR)));
      if (about.some((w) => words.get(i).has(w))) return true;
      // Deep in a table the words are at its head, long before the row. Only a
      // figure exact enough not to be there by chance may look that far.
      // It has to be that figure, not one that rounds to it: a state's
      // 8,500.54 MW of wind vouched for 8.5 GW of batteries.
      const exact = (digits > 0 || n >= 1000) && sameAs(k, thousands).includes(n);
      if (exact && (text.slice(Math.max(0, i - 60), i + 60).match(NUMBER)?.length ?? 0) >= 8) {
        const head = stems(text.slice(Math.max(0, i - 2000), i));
        if (about.some((w) => head.has(w))) return true;
      }
    }
  }
  return false;
}

const SENTENCE_END = /[.!?]["\u201d\u2019)\]]?\s+(?=["\u201c\u2018([]?[A-Z0-9])/g;
function sentenceAt(text, i) {
  const ends = [...text.matchAll(SENTENCE_END)].map((m) => m.index + m[0].length);
  return text.slice(ends.filter((e) => e <= i).at(-1) ?? 0, ends.find((e) => e > i) ?? text.length);
}

/** Figures a slide's words state that the notes do not give for it, as written. */
export function unsourcedInText(slide, research, subject = "") {
  if (!slide || REFERENCE.has(slide.type) || !String(research ?? "").trim()) return [];
  research = evidence(research);
  const known = numbersIn(research);
  const shares = sharesIn(research);
  const degrees = degreesIn(research);
  const out = [];
  for (const [text, around] of strings(slide)) {
    for (const m of text.matchAll(STATED)) {
      // Its own sentence: the one before, about wind, vouched for batteries.
      const sentence = around === text ? sentenceAt(text, m.index) : around;
      const raw = m[0].replace(/^[^\d]+/, "").replace(/,/g, "");
      const n = Number(raw);
      const digits = raw.split(".")[1]?.length ?? 0;
      const rest = text.slice(m.index + m[0].length);
      const scale = DEGREES.exec(rest);
      if (scale) {
        const c = (scale[1] ?? "").toLowerCase();
        if (![`${n}${c}`, String(n)].some((d) => degrees.has(d)) && (c || !["c", "f"].some((d) => degrees.has(`${n}${d}`))) || !givenFor(n, digits, sentence, research, subject)) out.push(`${m[0]}${scale[0].trimEnd()}`);
        continue;
      }
      const share = /^\s?(?:%|per ?cent\b)/i.test(rest);
      // All and half are how people speak, not measurements.
      if (n <= 1 || (share && (n === 100 || n === 50))) continue;
      const thousands = THOUSANDS.test(rest);
      const kind = kindAt(text, m.index + m[0].search(/\d/));
      if (!isKnown(n, digits, share ? shares : known, thousands) || !givenFor(n, digits, sentence, research, subject, thousands, kind)) out.push(share ? `${m[0]}%` : m[0]);
    }
  }
  return [...new Set(out)];
}

/** A passage without the sentences that state such a figure; "" if none is left. */
export function withoutUnsourcedSentences(text, research, subject = "") {
  return String(text).split(/(?<=[.!?]["”’')\]]?)\s+(?=["“‘(\[]?[A-Z0-9])/)
    .filter((s) => !unsourcedInText({ text: s }, research, subject).length).join(" ").trim();
}

const AMOUNT = "[$\\u20ac\\u00a3\\u20b9]?\\s?\\d[\\d,.]*(?:\\s?(?:[-\\u2013\\u2014]|to)\\s?\\d[\\d,.]*)?\\s?(?:%|percent\\b|per cent\\b|\\u00b0\\s?[CF]?|degrees?\\b|times\\b|[x\\u00d7]\\b|million\\b|billion\\b|crore\\b|lakh\\b|[KMB]\\b|"+ `${UNIT}\\b)?`;
const BY_AMOUNT = new RegExp(`\\s+(?:by|of|at|up to|to|hit|reached|passed|topped)\\s+(?:(?:up to|about|around|nearly|over|as much as)\\s+)?${AMOUNT}(?=[\\s.,;:!?]|$)`, "gi");

/** A line without the amount it adds at its end or in passing: "cools streets by 5\u00b0C" still says what it does. */
export function withoutAmounts(line) {
  return String(line).replace(BY_AMOUNT, "").replace(/\s+([.,;:])/g, "$1").trim();
}

/**
 * The slide without what still states such a figure: the list points and
 * cards a list can spare, the sentences of its other texts, and the amount at
 * the end of a headline. A sentence goes whole, since one with its subject's
 * number cut out would say something nobody wrote. What cannot go without
 * breaking the slide stays, for the caller to weigh.
 */
export function withoutUnsourced(slide, research, subject = "") {
  const bad = (node) => unsourcedInText(typeof node === "string" ? { text: node } : node, research, subject).length > 0;
  return prune(slide, bad, (text) => {
    const kept = withoutUnsourcedSentences(text, research, subject);
    if (kept) return kept;
    const plain = withoutAmounts(text);
    return plain.split(/\s+/).length >= 3 && !bad(plain) ? plain : "";
  });
}

const ASKS_YOU_TO = /^(?:please\s+)?(?:contact|call|e-?mail|message|reach out to|get in touch with|talk to|speak to|order from|buy from|partner with)\s+(?:the\s+|our\s+)?(\p{Lu}[\p{L}\d&.-]*)/iu;

/**
 * The slide without its invitations to get in touch with somebody the person
 * never named: a page read for its facts ends "Contact EWAY for a quote", and
 * a deck on storage ended the same way.
 */
export function withoutInvitations(slide, asked) {
  const named = String(asked ?? "").toLowerCase();
  const invites = (line) => {
    const who = ASKS_YOU_TO.exec(line.trim())?.[1];
    return Boolean(who) && /^\p{Lu}/u.test(who) && !named.includes(who.toLowerCase().replace(/\.$/, ""));
  };
  const lines = (text) => String(text).split(/(?<=[.!?])\s+/);
  const bad = (node) => strings(typeof node === "string" ? { text: node } : node).some(([text]) => lines(text).some(invites));
  return bad(slide) ? prune(slide, bad, (text) => lines(text).filter((l) => !invites(l)).join(" ").trim()) : slide;
}

// What a closing says when it has nothing to ask for.
const FILLER_CTA = /^(?:let['’]?s\s+|please\s+)?(?:keep|continue|carry on|stay|open)\b.{0,24}\b(?:conversation|discussion|exploring|asking|learning|curious|going|talking|questions?|tuned|floor|connected|touch)\b|^(?:any\s+)?questions?\b[\s?!.]*$|^(?:thank(?:s| you)|learn more|find out more|stay tuned|ask (?:me|us|audience|the audience))\b/i;
const NO_LABEL = /^key (?:point|idea|message|fact)s?$/i;

/** The slide without the words that say nothing: a label every slide could carry, a farewell for a call to action, a card's scrap of a sentence. */
export function withoutFiller(slide) {
  const out = { ...slide };
  if (FILLER_CTA.test(String(out.cta ?? "").trim())) delete out.cta;
  if (NO_LABEL.test(String(out.label ?? "").trim())) delete out.label;
  if (Array.isArray(out.cards)) {
    const kickers = out.cards.map((c) => String(c?.kicker ?? "").trim());
    const same = kickers.length > 1 && kickers.every((k) => k && k === kickers[0]);
    out.cards = out.cards.map((c, i) => {
      if (!kickers[i] || !(same || /^\p{Ll}+\s/u.test(kickers[i]))) return c;
      const { kicker, ...rest } = c;
      return rest;
    });
  }
  return out;
}

function prune(slide, bad, lighter) {
  const out = structuredClone(slide);
  for (const [key, value] of Object.entries(out)) {
    if (SKIP.has(key) || !value || !bad({ [key]: value })) continue;
    if (typeof value === "string") {
      const kept = lighter(value);
      if (kept) out[key] = kept;
      else if (key !== "headline") delete out[key];
      // The line under a headline often makes its point without the figure.
      else if (typeof slide.standfirst === "string" && slide.standfirst.length <= 75 && !bad(slide.standfirst)) {
        out.headline = slide.standfirst.replace(/\.$/, "");
        delete out.standfirst;
      }
    } else if (Array.isArray(value)) {
      const eased = value.map((x) => {
        if (typeof x === "string") return bad(x) ? lighter(x) : x;
        if (!x || typeof x !== "object" || Array.isArray(x)) return x;
        return Object.fromEntries(Object.entries(x).map(([k, v]) => [k, typeof v === "string" && !SKIP.has(k) && bad(v) ? lighter(v) : v]).filter(([k, v]) => v !== "" || x[k] === ""));
      });
      const whole = (x, i) => x !== "" && (typeof x === "string" || !value[i]?.title || x.title) && !bad(typeof x === "string" ? x : { x });
      const kept = eased.filter(whole);
      if (kept.length >= 2) out[key] = kept;
    }
  }
  return out;
}

const QUOTES = new Set(["quote", "pull-quote", "testimonial"]);

// Words in quotation marks are somebody's. Runs of four are compared, so a
// source's odd spacing or a trimmed end does not count against a real one.
function isQuoted(text, research) {
  const plain = (t) => ` ${String(t).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim()} `;
  const words = plain(text ?? "").trim().split(" ").filter(Boolean);
  if (words.length < 4) return true;
  const notes = plain(research);
  let found = 0;
  for (let i = 0; i + 4 <= words.length; i++) if (notes.includes(` ${words.slice(i, i + 4).join(" ")} `)) found++;
  return found >= (words.length - 3) * 0.8;
}

const quote = (values) => [...new Set(values)].slice(0, 6).join(", ");

/**
 * Why a slide's figures cannot stand, as one line for the writer, or null.
 * With no notes at all there is nothing to hold them to: a brief alone may
 * carry its own figures, and the grounding pass reports those.
 */
export function figureRefusal(slide, research, subject = "") {
  if (!slide || !String(research ?? "").trim()) return null;
  research = evidence(research);
  if (slide.type === "chart") return chartRefusal(slide, research, subject);
  if (QUOTES.has(slide.type) && !isQuoted(slide.quote, research)) {
    return "the quotation is not in the RESEARCH NOTES: quote a sentence of theirs word for word, or none";
  }
  const values = (FIGURES[slide.type]?.(slide) ?? []).filter((v) => v !== undefined && v !== null);
  if (!values.length) return null;
  const known = numbersIn(research);
  // A value in words ("Low", "On track") claims no figure.
  const numeric = values.filter((v) => [...numbersIn(v)].some((n) => n !== 0));
  const missing = numeric.filter((v) => [...numbersIn(v)].some((n) => n !== 0 && !known.has(n)));
  if (missing.length * 4 <= numeric.length) return null;
  return `the figures ${quote(missing)} are not in the RESEARCH NOTES: give only figures the notes give, as they give them`;
}

const YEAR = /\b(?:19|20)\d\d\b/;
const YEARS = /\b(?:19|20)\d\d\b/g;

/**
 * Whether the notes give a value for its year: the last year named before it,
 * as in a sentence or a table's row, or, where years stand side by side as
 * the heads of columns, a neighbour's value beside it.
 */
function givenForYear(v, year, beside, research) {
  const { text, at } = placesIn(research);
  const columns = new RegExp(`\\b(?:${year}\\D{1,12}${Number(year) + 1}|${Number(year) - 1}\\D{1,12}${year})\\b`).test(text);
  const neighbours = columns ? beside.flatMap((n) => at.get(n) ?? []) : [];
  return (at.get(v) ?? []).some((i) => {
    if (text.slice(Math.max(0, i - NEAR), i).match(YEARS)?.at(-1) === year) return true;
    if (/^[\d.,]+\s?\S{0,12}\s(?:in|by|during)\s/.test(text.slice(i, i + 40)) && text.slice(i, i + 60).match(YEARS)?.[0] === year) return true;
    return neighbours.some((j) => j !== i && Math.abs(i - j) <= 24);
  });
}

function chartRefusal(slide, research, subject) {
  const chart = slide.chart;
  if (!chart) return null;
  const said = `${chart.unit ?? ""} ${(chart.series ?? []).map((s) => s.name).join(" ")}`;
  const scale = SCALE_KEY.exec(said) ?? SCALE_WORD.exec(said);
  // A real index or rating is in the notes by name.
  if (scale && !String(research).toLowerCase().includes(scale[0].toLowerCase())) {
    return `the chart's scale ("${(chart.unit ?? scale[0]).slice(0, 40)}") is not in the RESEARCH NOTES: chart only figures the notes give, in their own unit`;
  }
  // One axis measures one thing: kilometres beside minutes draws the smaller
  // as nothing and compares what cannot be compared.
  const units = new Set((chart.series ?? []).map((x) => /\(([^()]+)\)\s*$/.exec(x.name ?? "")?.[1]?.trim().toLowerCase()).filter(Boolean));
  if (units.size > 1) return `the series are in different units (${[...units].join(", ")}): chart one measure, in one unit`;
  const known = numbersIn(research);
  // Zero is an absence, which notes seldom write as a figure.
  const values = (chart.series ?? []).flatMap((s) => s.values ?? []).filter((v) => typeof v === "number" && v !== 0);
  const missing = values.filter((v) => !known.has(v));
  if (values.length && missing.length * 4 > values.length) {
    return `chart values ${quote(missing)} are not in the RESEARCH NOTES: chart only figures the notes give`;
  }
  // Whole numbers are all somewhere in long notes. Four cities "measured" at
  // 60, 58, 55 and 59 were, and none of them had been: a bar's figure has to
  // stand near what the bar is called, and a year's near its year: the years
  // between two known ones are where a model draws a smooth line.
  const bars = (chart.series ?? []).flatMap((s) => (s.values ?? []).map((v, i, all) => ({ v, name: String(chart.categories?.[i] ?? ""), beside: [all[i - 1], all[i + 1]].filter((x) => typeof x === "number" && x !== v) })))
    .filter(({ v, name }) => typeof v === "number" && Math.abs(v) > 1 && (stems(name).size || YEAR.test(name)));
  const stray = bars.filter(({ v, name, beside }) => !(YEAR.test(name) ? givenForYear(v, YEAR.exec(name)[0], beside, research) : givenFor(v, String(v).split(".")[1]?.length ?? 0, name, research, subject)));
  // A short chart's labels are often reworded, so it is given more slack.
  if (stray.length >= 2 && stray.length * (bars.length > 4 ? 3 : 2) > bars.length) {
    return `the RESEARCH NOTES do not give ${stray.slice(0, 4).map((b) => `${b.v} for "${b.name}"`).join(", ")}: chart only figures the notes give, for what they give them for`;
  }
  return null;
}

// A figure slide states numbers with more authority than a sentence does. A model
// asked for one it has no figures for makes a scale up ("Score (0-100)",
// "Risk level, 1 = high") and fills it in. Nothing downstream can repair that:
// a drawn bar carries no trace of being a guess. So a chart is only accepted
// when its values are the sources' own.
const NUMBER = /\d[\d,]*(?:\.\d+)?/g;
const SCALE_WORD = /\b(score|scores|rating|ratings|index|level|levels|relative|rank|points?|stars?|qualitative|illustrative|arbitrary|normali[sz]ed)\b/i;
// A key that defines its own scale ("1 = high", "0-100", "out of 10").
const SCALE_KEY = /\b\d+\s*=\s*[a-z]+|\b0\s*[-\u2013]\s*\d+|\bout of \d+/i;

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

// A figure stated in a sentence: a share, a multiple, an amount of money or a
// measured decimal. Bare whole numbers, years and list positions are left
// alone: they are often counts of what the slide itself shows.
const STATED = /(?:[$\u20ac\u00a3\u20b9]\s?)\d[\d,]*(?:\.\d+)?|\d[\d,]*(?:\.\d+)?(?=\s?(?:%|percent\b|per cent\b|\u00b0|degrees?\b|[x\u00d7](?![a-z0-9])|times\b|(?:million|billion|trillion|crore|lakh)\b))|\d[\d,]*\.\d+/gi;
const SKIP = new Set(["type", "notes", "section", "cites", "presenter", "image", "icon", "url", "href", "id"]);
const REFERENCE = new Set(["references", "sources", "bibliography"]);

function* strings(node, key = "") {
  if (SKIP.has(key)) return;
  if (typeof node === "string") yield node;
  else if (Array.isArray(node)) for (const v of node) yield* strings(v);
  else if (node && typeof node === "object") for (const [k, v] of Object.entries(node)) yield* strings(v, k);
}

// The same quantity written another way: a ratio as a percentage, or rounded
// to fewer places than the notes give it.
function isKnown(n, places, known) {
  if (known.has(n)) return true;
  for (const k of known) {
    for (const v of [k, k * 100, k / 100]) if (Number(v.toFixed(places)) === n) return true;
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

/** Figures a slide's words state that the notes do not hold, as written. */
export function unsourcedInText(slide, research) {
  if (!slide || REFERENCE.has(slide.type) || !String(research ?? "").trim()) return [];
  const known = numbersIn(research);
  const shares = sharesIn(research);
  const degrees = degreesIn(research);
  const out = [];
  for (const text of strings(slide)) {
    for (const m of text.matchAll(STATED)) {
      const raw = m[0].replace(/^[^\d]+/, "").replace(/,/g, "");
      const n = Number(raw);
      const rest = text.slice(m.index + m[0].length);
      const scale = DEGREES.exec(rest);
      if (scale) {
        const c = (scale[1] ?? "").toLowerCase();
        if (![`${n}${c}`, String(n)].some((d) => degrees.has(d)) && (c || !["c", "f"].some((d) => degrees.has(`${n}${d}`)))) out.push(`${m[0]}${scale[0].trimEnd()}`);
        continue;
      }
      const share = /^\s?(?:%|per ?cent\b)/i.test(rest);
      // All and half are how people speak, not measurements.
      if (n <= 1 || (share && (n === 100 || n === 50))) continue;
      if (!isKnown(n, raw.split(".")[1]?.length ?? 0, share ? shares : known)) out.push(share ? `${m[0]}%` : m[0]);
    }
  }
  return [...new Set(out)];
}

/** A passage without the sentences that state such a figure; "" if none is left. */
export function withoutUnsourcedSentences(text, research) {
  return String(text).split(/(?<=[.!?]["”’')\]]?)\s+(?=["“‘(\[]?[A-Z0-9])/)
    .filter((s) => !unsourcedInText({ text: s }, research).length).join(" ").trim();
}

/**
 * The slide without the list points that still state such a figure, when the
 * list can spare them. A point is a whole claim, so it goes whole: a sentence
 * with its number cut out would say something nobody wrote.
 */
export function withoutUnsourced(slide, research) {
  const out = structuredClone(slide);
  for (const [key, list] of Object.entries(out)) {
    if (SKIP.has(key) || !Array.isArray(list) || !list.every((x) => typeof x === "string")) continue;
    const kept = list.filter((x) => !unsourcedInText({ text: x }, research).length);
    if (kept.length >= 2) out[key] = kept;
  }
  return out;
}

const quote = (values) => [...new Set(values)].slice(0, 6).join(", ");

/**
 * Why a slide's figures cannot stand, as one line for the writer, or null.
 * With no notes at all there is nothing to hold them to: a brief alone may
 * carry its own figures, and the grounding pass reports those.
 */
export function figureRefusal(slide, research) {
  if (!slide || !String(research ?? "").trim()) return null;
  if (slide.type === "chart") return chartRefusal(slide, research);
  const values = (FIGURES[slide.type]?.(slide) ?? []).filter((v) => v !== undefined && v !== null);
  if (!values.length) return null;
  const known = numbersIn(research);
  // A value in words ("Low", "On track") claims no figure.
  const numeric = values.filter((v) => [...numbersIn(v)].some((n) => n !== 0));
  const missing = numeric.filter((v) => [...numbersIn(v)].some((n) => n !== 0 && !known.has(n)));
  if (missing.length * 4 <= numeric.length) return null;
  return `the figures ${quote(missing)} are not in the RESEARCH NOTES: give only figures the notes give, as they give them`;
}

function chartRefusal(slide, research) {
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
  return null;
}

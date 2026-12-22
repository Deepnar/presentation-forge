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

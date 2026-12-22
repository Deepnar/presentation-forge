// A chart states numbers with more authority than a sentence does, and a model
// asked for one it has no figures for makes a scale up ("Score (0-100)",
// "Risk level, 1 = high") and fills it in. Nothing downstream can repair that:
// a drawn bar carries no trace of being a guess. So a chart is only accepted
// when its values are the sources' own.
const NUMBER = /\d[\d,]*(?:\.\d+)?/g;
const SCALE_WORD = /\b(score|scores|rating|ratings|index|level|levels|relative|rank|points?|stars?|qualitative|illustrative|arbitrary|normali[sz]ed)\b/i;
// A key that defines its own scale ("1 = high", "0-100", "out of 10").
const SCALE_KEY = /\b\d+\s*=\s*[a-z]+|\b0\s*[-\u2013]\s*\d+|\bout of \d+/i;

const numbersIn = (text) => new Set((String(text).match(NUMBER) ?? []).map((n) => Number(n.replace(/,/g, ""))));

/**
 * Why a chart slide cannot stand, as one line for the writer, or null.
 * With no notes at all there is nothing to hold it to: a brief alone may
 * carry its own figures, and the grounding pass reports those.
 */
export function chartRefusal(slide, research) {
  const chart = slide?.chart;
  if (slide?.type !== "chart" || !chart || !String(research ?? "").trim()) return null;
  const said = `${chart.unit ?? ""} ${(chart.series ?? []).map((s) => s.name).join(" ")}`;
  const scale = SCALE_KEY.exec(said) ?? SCALE_WORD.exec(said);
  // A real index or rating is in the notes by name.
  if (scale && !String(research).toLowerCase().includes(scale[0].toLowerCase())) {
    return `the chart's scale ("${(chart.unit ?? scale[0]).slice(0, 40)}") is not in the RESEARCH NOTES: chart only figures the notes give, in their own unit`;
  }
  const known = numbersIn(research);
  // Zero is an absence, which notes seldom write as a figure.
  const values = (chart.series ?? []).flatMap((s) => s.values ?? []).filter((v) => typeof v === "number" && v !== 0);
  const missing = values.filter((v) => !known.has(v));
  if (values.length && missing.length * 4 > values.length) {
    return `chart values ${[...new Set(missing)].slice(0, 6).join(", ")} are not in the RESEARCH NOTES: chart only figures the notes give`;
  }
  return null;
}

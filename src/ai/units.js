// A number shown large must carry its unit. A small model writes "90" over
// "Fresh snow reflects sunlight" with "90%" in the fact beneath it: what it is
// ninety of is then left to the room. Code puts back only what the slide or the
// facts of its point say of that very number.

const UNITS = [
  [/^(?:%|per\s?cent\b)/i, "%"],
  [/^(?:°\s?C|degrees\s+(?:Celsius|C))\b/, "°C"], [/^(?:°\s?F|degrees\s+(?:Fahrenheit|F))\b/, "°F"],
  [/^(?:million|billion|trillion|crore|lakh)\b/i, (m) => ` ${m.toLowerCase()}`],
  [/^(?:metres?|meters?)\b/i, " m"], [/^(?:kilomet(?:re|er)s?)\b/i, " km"],
  [/^(?:kWh|MWh|GWh|TWh|kW|MW|GW|km|cm|mm|kg|mg|m|GB|TB|MB|GHz|MHz|ms)\b/, (m) => ` ${m}`],
];
// The longest figure the deck schema takes.
const CAP = 10;
const BARE = /^([~≈<>]?)\s*(-?\d[\d.,]*(?:\s?[-–]\s?\d[\d.,]*)?)\s*(\+?)$/;
const plain = (n) => n.replace(/\s+/g, "").replace(/–/g, "-").replace(/[.,]+$/, "");

/** The one unit these words give this number, or null: none, or more than one. */
export function unitSaid(number, words) {
  const want = plain(number), found = new Set();
  for (const text of words) {
    for (const m of String(text ?? "").matchAll(/(?<![\d.,–-])([$₹€£]\s?)?(-?\d[\d.,]*(?:\s?[-–]\s?\d[\d.,]*)?)\s?/g)) {
      if (plain(m[2]) !== want) continue;
      const after = text.slice(m.index + m[0].length);
      const unit = UNITS.map(([re, as]) => { const u = re.exec(after); return u && (typeof as === "string" ? as : as(u[0])); }).find(Boolean) ?? "";
      if (m[1] || unit) found.add(JSON.stringify([m[1]?.trim() ?? "", unit]));
    }
  }
  return found.size === 1 ? JSON.parse([...found][0]) : null;
}

// The unit at the head of the words under the number: "3" over "°C lower".
const LEADS = [
  [/^(?:°\s?C|degrees\s+Celsius)(?=\s)[\s,:-]*/, (n) => `${n}°C`], [/^(?:°\s?F|degrees\s+Fahrenheit)(?=\s)[\s,:-]*/, (n) => `${n}°F`],
  [/^(?:%|per\s?cent)(?=\s)[\s,:-]*/i, (n) => `${n}%`],
  [/^(million|billion|trillion)\s+(?:US\s+)?dollars(?=\s)[\s,:-]*/i, (n, u) => `$${n}${u[0].toUpperCase()}`],
  [/^(million|billion|trillion|crore|lakh)(?=\s)[\s,:-]*/i, (n, u) => `${n} ${u.toLowerCase()}`],
];
function leading(item, [, before, number, after], cap) {
  const label = String(item.label ?? "").trim();
  for (const [re, as] of LEADS) {
    const m = re.exec(label), left = m ? label.slice(m[0].length) : "";
    const value = m ? `${before}${as(spaced(number), m[1])}${after}` : "";
    if (left && value.length <= cap) return { ...item, value, label: left.replace(/^\p{Ll}/u, (c) => c.toUpperCase()) };
  }
  return null;
}
// Five figures or more are read with their commas; four may be a year.
const spaced = (n) => (/^-?\d{5,}$/.test(n) ? n.replace(/\B(?=(?:\d{3})+$)/g, ",") : n);

function withUnit(given, near, far, cap) {
  const m = BARE.exec(String(given.value ?? "").trim());
  if (!m) return given;
  const led = leading(given, m, cap);
  if (led) return led;
  const item = spaced(m[2]) === m[2] ? given : { ...given, value: `${m[1]}${spaced(m[2])}${m[3]}` };
  const own = [item.label, item.sub, item.body];
  const said = unitSaid(m[2], own) ?? unitSaid(m[2], near) ?? unitSaid(m[2], far);
  if (!said) return item;
  const [before, after] = said, words = own.join(" ");
  // The label already says what it counts ("Cost (₹ crore)").
  if ([before, after.trim()].some((u) => u && new RegExp(`(?:^|[\\s(])${u.replace(/[$]/g, "\\$&")}(?:$|[\\s).,])`, "i").test(words))) return item;
  const value = `${m[1]}${before}${spaced(m[2])}${after}${m[3]}`;
  return value.length > cap ? item : { ...item, value };
}

/** Every large number of a deck with the unit its own slide or its point's facts give it. */
export function withUnits(deck, { talk = null, plan = null } = {}) {
  const facts = new Map((talk?.parts ?? []).flatMap((p) => p.points ?? []).map((p) => [p.id, [p.says, ...(p.facts ?? []).map((f) => f.text)]]));
  const all = [...facts.values()].flat();
  return { ...deck, slides: deck.slides.map((slide, i) => {
    if (slide.type !== "stats" && slide.type !== "big-number") return slide;
    const near = [slide.headline, slide.standfirst, slide.speaker_note, slide.notes];
    // Review can move a slide, so its plan entry counts only while the type agrees.
    const far = (plan?.slides?.[i]?.type === slide.type && facts.get(plan.slides[i].point)) || all;
    if (slide.type === "big-number") return withUnit(slide, near, far, CAP);
    return { ...slide, stats: (slide.stats ?? []).map((s) => withUnit(s, near, far, CAP)) };
  }) };
}

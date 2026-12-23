
import { deckSchema } from "./catalog.js";
import { validateDeck } from "../validate.js";
import { auditDeckFit, auditThemes, fitTargets, setValueAt, valueAt } from "../v2-fit.js";
import { REFERENCE_TYPES } from "./team.js";

export function parseFloorProblems(problems) {
  const re = /^slide (\d+) \(([^)]+)\): (.+?) would need [\d.]+pt — floor \d+pt/;
  const map = new Map();
  for (const p of problems ?? []) {
    const m = String(p).match(re);
    if (!m) continue;
    const idx = Number(m[1]) - 1;
    if (!map.has(idx)) map.set(idx, new Set());
    map.get(idx).add(m[3]);
  }
  return map;
}

function resolveRef(ref, schema) {
  return ref.replace(/^#\//, "").split("/").reduce((o, k) => o?.[k], schema) ?? {};
}

const _meta = new Map();

export async function slideFieldMeta(type) {
  return metaFor(type);
}

async function metaFor(type) {
  if (_meta.has(type)) return _meta.get(type);
  const schema = await deckSchema();
  const rule = schema.definitions.slide.allOf?.find(
    (r) => r.if?.properties?.type?.const === type,
  );
  const arrays = [];
  const strings = [];
  const walk = (props, prefix) => {
    for (const [name, spec] of Object.entries(props ?? {})) {
      const resolved = spec.$ref ? resolveRef(spec.$ref, schema) : spec;
      const path = prefix ? `${prefix}${name}` : name;
      if (resolved.type === "string") {
        if (name !== "image") strings.push(path);
      } else if (resolved.type === "array") {
        arrays.push({ path, minItems: resolved.minItems ?? 0 });
        const item = resolved.items?.$ref ? resolveRef(resolved.items.$ref, schema) : resolved.items;
        if (item?.type === "object") walk(item.properties, `${path}[].`);
        else if (item?.type === "string") strings.push(path);
      } else if (resolved.type === "object") {
        walk(resolved.properties, `${path}.`);
      }
    }
  };
  const NOT_TRIMMABLE = new Set(["notes", "speaker_note", "presenter", "cites"]);
  const shared = Object.fromEntries(
    Object.entries(schema.definitions.slide.properties ?? {})
      .filter(([name]) => !NOT_TRIMMABLE.has(name) && !(rule?.then?.properties ?? {})[name]),
  );
  walk(shared, "");
  walk(rule?.then?.properties ?? {}, "");
  const meta = { arrays, strings };
  _meta.set(type, meta);
  return meta;
}

export function walkStrings(slide, path) {
  const segs = path.split(".");
  let nodes = [{ val: slide, path: [] }];
  for (let i = 0; i < segs.length; i++) {
    const seg = segs[i];
    const next = [];
    for (const n of nodes) {
      if (seg.endsWith("[]")) {
        const key = seg.slice(0, -2);
        const arr = n.val?.[key];
        if (Array.isArray(arr)) arr.forEach((item, idx) => next.push({ val: item, path: [...n.path, { key, idx }] }));
      } else if (i === segs.length - 1 && Array.isArray(n.val?.[seg])) {
        n.val[seg].forEach((item, idx) => next.push({ val: item, path: [...n.path, { key: seg, idx }] }));
      } else {
        next.push({ val: n.val?.[seg], path: [...n.path, { key: seg }] });
      }
    }
    nodes = next.filter((n) => n.val !== undefined && n.val !== null);
  }
  return nodes
    .filter((n) => typeof n.val === "string")
    .map((n) => ({
      value: n.val,
      // The concrete path, "items[1].body", as the V2 fit audit names fields.
      at: n.path.map((seg) => (seg.idx != null ? `${seg.key}[${seg.idx}]` : seg.key)).join("."),
      set: (v) => {
        let cur = slide;
        for (const seg of n.path.slice(0, -1)) {
          cur = seg.idx != null ? cur[seg.key][seg.idx] : cur[seg.key];
        }
        const last = n.path[n.path.length - 1];
        if (last.idx != null) cur[last.key][last.idx] = v;
        else cur[last.key] = v;
      },
    }));
}

// The longest run of whole sentences within `target` characters; if even the
// first is longer, the shortest cut there is. Null when the text is one
// sentence: half a sentence is worse than a line too many.
export function shortenTo(text, target) {
  const t = String(text).trim();
  if (t.length <= target) return null;
  // A stop after a short word is usually an abbreviation ("vs. ", "e.g. ").
  const ends = [...t.matchAll(/[\p{L}\p{N}%)"\u201d]{3,}[.!?]["\u201d)]?(?=\s+["\u201c(]?[\p{Lu}\p{N}])/gu)]
    .map((m) => m.index + m[0].length);
  const end = ends.filter((e) => e <= target).at(-1) ?? ends[0];
  return end ? t.slice(0, end) : null;
}

// The last resort for text past the editor's hard cap, which would refuse
// the whole deck: whole words, marked as cut.
export function cutToWords(text, max) {
  const t = String(text).trim();
  if (t.length <= max) return null;
  const room = t.slice(0, max - 1);
  const words = /[\s.,;:]/.test(t[max - 1]) ? room : room.replace(/\s+\S*$/, "");
  return `${words.replace(/[\s.,;:\u2014\u2013-]+$/, "")}\u2026`;
}

const SHORT_UNITS = [
  [/^(?:about|around|approximately|approx\.?|nearly|roughly)\s+/i, "~"],
  [/^(?:over|more than|above)\s+(.*)$/i, "$1+"],
  [/\bUS\s?\$|\bUSD\s?/, "$"], [/\bRs\.?\s*|\bINR\s*/, "\u20b9"],
  [/\s*(?:per\s?cent|percent)\b/i, "%"],
  [/\s*million\b/i, "M"], [/\s*billion\b/i, "B"], [/\s*trillion\b/i, "T"],
];

/**
 * A figure too long for its box, written shorter without changing it:
 * "~US$1.4 billion" is "~$1.4B", and "\u20b990,000 crore" is "90,000" under a
 * label that ends "(\u20b9 crore)". Null when neither fits; a figure is never cut,
 * since "\u20b990,0\u2026" is a different number.
 */
export function shortFigure(value, cap, { label = null, labelCap = null } = {}) {
  let text = String(value).trim();
  for (const [long, short] of SHORT_UNITS) {
    if (text.length <= cap) break;
    text = text.replace(long, short);
  }
  if (text.length <= cap) return { value: text };
  const m = text.match(/^([~<>\u2248]?)\s*([^\d\s.,~<>-]{0,3})\s*(-?\d[\d.,]*(?:\s?[-\u2013]\s?\d[\d.,]*)?[%+MBT]?)\s*(.*)$/u);
  // "1.2 to 1.5M" is one figure in two numbers: its half says something else.
  if (!m || !label || /\d/.test(m[4])) return null;
  const [, about, sign, number, unit] = m;
  for (const [figure, rest] of [[`${about}${sign}${number}`, unit], [`${about}${number}`, `${sign} ${unit}`.trim()], [number, `${about ? "about, " : ""}${sign} ${unit}`.trim()]]) {
    const named = rest ? `${label} (${rest})` : label;
    if (figure.length <= cap && named.length <= (labelCap ?? Infinity)) return { value: figure, label: named };
  }
  return null;
}

// A slide just written, with every field over its schema cap brought under
// it: whole sentences where there are any, else whole words marked as cut,
// which the field-length pass then has rewritten. A model with no grammar to
// hold it runs over by a clause, and the slide is worth more than the clause.
export async function cutToCaps(slide) {
  const schema = await deckSchema();
  const { strings } = await metaFor(slide.type);
  const out = structuredClone(slide);
  const cuts = [];
  for (const path of strings) {
    const cap = capOf(schema, slide.type, path);
    if (!cap) continue;
    for (const w of walkStrings(out, path)) {
      if (w.value.length <= cap) continue;
      if (/(?:^|\.)value$/.test(path) && /\d/.test(w.value)) {
        const at = w.at.replace(/value$/, "label"), label = valueAt(out, at);
        const short = shortFigure(w.value, cap, { label: typeof label === "string" ? label : null, labelCap: capOf(schema, slide.type, path.replace(/value$/, "label")) });
        // Left whole when it cannot be shortened: the slide is refused and the
        // model told why, instead of showing half a number.
        if (!short) continue;
        w.set(short.value);
        if (short.label) setValueAt(out, at, short.label);
        continue;
      }
      const whole = shortenTo(w.value, cap);
      const next = whole && whole.length <= cap ? whole : cutToWords(w.value, cap);
      w.set(next);
      cuts.push({ path: w.at, before: w.value, after: next });
    }
  }
  return { slide: out, cuts };
}

export function capOf(schema, type, path) {
  const rule = schema.definitions.slide.allOf?.find((r) => r.if?.properties?.type?.const === type);
  const deref = (n) => (n?.$ref ? resolveRef(n.$ref, schema) : n);
  for (const properties of [rule?.then?.properties, schema.definitions.slide.properties]) {
    let node = { properties: properties ?? {} };
    for (const seg of path.split(".")) {
      node = deref(deref(node)?.properties?.[seg.replace("[]", "")]);
      if (seg.endsWith("[]")) node = deref(node?.items);
    }
    if (node?.type === "array") node = deref(node.items);
    if (node?.type === "string") return node.maxLength ?? null;
  }
  return null;
}

// The list a field sits in, innermost first: "phases[0].items[2].body" is
// in phases[0].items, then phases.
function listsAround(at) {
  return [...at.matchAll(/\[\d+\]/g)].map((m) => at.slice(0, m.index)).reverse();
}

// Without its last item, the list that overflows; null when it is at its
// minimum or other parts of the slide point into it by id.
async function dropFrom(slide, at) {
  const { arrays } = await metaFor(slide.type);
  for (const list of listsAround(at)) {
    const meta = arrays.find((a) => a.path === list.replace(/\[\d+\]/g, "[]"));
    const items = valueAt(slide, list);
    if (!meta || !Array.isArray(items) || items.length <= Math.max(1, meta.minItems)) continue;
    if (items.some((item) => item?.id !== undefined)) return null;
    const out = structuredClone(slide);
    const [removed] = valueAt(out, list).splice(-1);
    return { slide: out, path: `${list}[${items.length - 1}]`, removed };
  }
  return null;
}

// One round on one slide: every field the audit names is brought to its
// target where a sentence ends; only if none can be, and the deck's own
// theme is what overflows, the overflowing list gives up its last item.
export async function trimSlide(slide, fields, { themeName = null } = {}) {
  const out = structuredClone(slide);
  const cuts = [];
  const reference = REFERENCE_TYPES.has(slide.type);
  for (const [at, t] of fields) {
    const text = valueAt(out, at);
    if (typeof text !== "string") continue;
    const hard = t.kinds.has("intent-cap");
    // A shortened citation is a wrong citation.
    if (reference && !hard) continue;
    let next = shortenTo(text, t.target);
    if (hard && (!next || next.length > t.target)) next = cutToWords(text, t.target);
    if (!next || !setValueAt(out, at, next)) continue;
    cuts.push({ path: at, action: "shortened", before: text, after: next });
  }
  if (cuts.length) return { slide: out, cuts };
  if (reference) return null;
  for (const [at, t] of fields) {
    if (!t.themes.has(themeName)) continue;
    if (!t.kinds.has("floor-hit") && !t.kinds.has("table-cell-overflow")) continue;
    const dropped = await dropFrom(slide, at);
    if (dropped) return { slide: dropped.slide, cuts: [{ path: dropped.path, action: "dropped", before: dropped.removed }] };
  }
  return null;
}

/**
 * Brings a generated deck's text to what the V2 editor can seat, without a
 * model: what the field-length pass left over. `trimmed` lists every cut
 * with the text it removed. A slide that cannot be cut honestly is left, and
 * `problems` names it; the editor opens it with a fit warning.
 */
export async function trimDeckToFit({ deck, themeName, maxRounds = 24, signal, onlySlides = null, audit = auditDeckFit }) {
  const scope = Array.isArray(onlySlides) && onlySlides.length ? new Set(onlySlides) : null;
  const themes = auditThemes(themeName);
  let cur = structuredClone(deck);
  const trimmed = [];
  let left = new Map();

  for (let round = 0; ; round++) {
    signal?.throwIfAborted?.();
    let report;
    try { report = await audit(cur, { themes }); } catch (err) {
      return { deck: cur, trimmed, converged: false, problems: [`V2 fit audit failed (${String(err.message).slice(0, 90)})`] };
    }
    left = new Map([...fitTargets(report)].filter(([i]) => !scope || scope.has(i)));
    if (!left.size || round >= maxRounds) break;
    const next = structuredClone(cur);
    const cuts = [];
    for (const [index, fields] of left) {
      const t = await trimSlide(next.slides[index], fields, { themeName });
      if (!t) continue;
      next.slides[index] = t.slide;
      for (const c of t.cuts) cuts.push({ index, type: t.slide.type, ...c });
    }
    if (!cuts.length) break;
    if (!(await validateDeck(next)).ok && (await validateDeck(cur)).ok) break;
    cur = next;
    trimmed.push(...cuts);
  }

  const problems = [...left].flatMap(([index, fields]) => [...fields].map(([at, t]) =>
    `slide ${index + 1} (${cur.slides[index].type}): ${at} is ${t.length} characters, about ${t.target} fit${t.themes.size ? ` (${[...t.themes].join(", ")})` : ""}`));
  return { deck: cur, trimmed, converged: !left.size, problems };
}

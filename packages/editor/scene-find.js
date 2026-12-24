// @forge/editor — scene-find. Finding words anywhere a slide can hold them
// (text boxes, tables, charts, speaker notes) and writing others in their
// place without touching how they look. Pure: it reads scenes and answers
// with matches or with commands, and never changes either.

const walk = (els, visit, locked = false) => {
  for (const el of els ?? []) {
    const held = locked || el.locked === true;
    visit(el, held);
    if (el.group?.children) walk(el.group.children, visit, held);
  }
};

/** What to look for, as an expression; null when there is nothing to find. */
export function findPattern(query, { matchCase = false, wholeWord = false } = {}) {
  const words = String(query ?? "");
  if (!words.trim()) return null;
  // Typed quotes and dashes find the printed ones a deck is set with.
  const body = words.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&").replace(/['‘’]/g, "['‘’]").replace(/["“”]/g, '["“”]').replace(/[-–—]/g, "[-–—]").replace(/\s+/g, "\\s+");
  return new RegExp(wholeWord ? `(?<![\\p{L}\\p{N}_])${body}(?![\\p{L}\\p{N}_])` : body, matchCase ? "gu" : "giu");
}

const spans = (pattern, text) => [...String(text ?? "").matchAll(pattern)].map((m) => ({ start: m.index, end: m.index + m[0].length }));
const lineOf = (paragraph) => (paragraph.runs ?? []).map((r) => r.text ?? "").join("");

/** Every place the words stand, in reading order: { slideId, slideIndex, id,
 *  where: "text" | "table" | "chart" | "notes", at, start, end, nth, locked }. */
export function findText(scenes, query, options = {}) {
  const pattern = findPattern(query, options), found = [];
  if (!pattern) return found;
  (scenes ?? []).forEach((scene, slideIndex) => {
    const add = (id, where, at, text, locked = false) => {
      for (const span of spans(pattern, text)) found.push({ slideId: scene.id, slideIndex, id, where, at, ...span, nth: found.filter((m) => m.slideId === scene.id && m.id === id).length, locked });
    };
    walk(scene.elements, (el, locked) => {
      if (el.hidden) return;
      if (el.kind === "text") (el.paragraphs ?? []).forEach((p, i) => add(el.id, "text", i, lineOf(p), locked));
      if (el.kind === "table") (el.table?.rows ?? []).forEach((row, r) => row.forEach((cell, c) => add(el.id, "table", [r, c], cell, locked)));
      if (el.kind === "chart") {
        (el.chart?.categories ?? []).forEach((name, i) => add(el.id, "chart", ["categories", i], name, locked));
        (el.chart?.series ?? []).forEach((s, i) => add(el.id, "chart", ["series", i], s.name, locked));
      }
    });
    if (scene.notes) add(null, "notes", 0, scene.notes);
  });
  return found;
}

const swap = (text, places, words) => places.toSorted((a, b) => b.start - a.start).reduce((line, { start, end }) => line.slice(0, start) + words + line.slice(end), String(text));

// New words wear what the first of the old ones wore; the rest of the line
// keeps every style it had.
function swapRuns(paragraph, places, words) {
  let runs = paragraph.runs.map((r) => ({ ...r }));
  for (const { start, end } of places.toSorted((a, b) => b.start - a.start)) {
    let at = 0, given = false;
    runs = runs.map((run) => {
      const text = run.text ?? "", from = Math.max(0, start - at), to = Math.min(text.length, end - at);
      at += text.length;
      if (from >= to) return run;
      const next = text.slice(0, from) + (given ? "" : words) + text.slice(to);
      given = true;
      return { ...run, text: next };
    });
  }
  const kept = runs.filter((r) => r.text !== "");
  return { ...paragraph, runs: kept.length ? kept : [{ ...runs[0], text: "" }] };
}

/** The commands that put `words` in place of `matches`: [{ slideId, op, el }],
 *  one per thing changed. What is locked is left as it is. */
export function replaceOps(scenes, matches, words) {
  const groups = new Map();
  for (const m of matches) if (!m.locked) { const key = `${m.slideId} ${m.id}`; groups.set(key, [...(groups.get(key) ?? []), m]); }
  return [...groups.values()].map((places) => {
    const { slideId, id, where } = places[0], scene = scenes.find((s) => s.id === slideId);
    if (where === "notes") return { slideId: null, op: { type: "slide.setNotes", id: slideId, notes: swap(scene.notes, places, words) } };
    const named = [];
    walk(scene.elements, (e) => { if (e.id === id) named.push(e); });
    const [el] = named;
    const at = (key) => places.filter((p) => String(p.at) === String(key));
    if (where === "text") return { slideId, el, op: { type: "element.updateText", id, paragraphs: el.paragraphs.map((p, i) => (at(i).length ? swapRuns(p, at(i), words) : p)) } };
    if (where === "table") return { slideId, el, op: { type: "element.setTableData", id, table: { rows: el.table.rows.map((row, r) => row.map((cell, c) => swap(cell, at([r, c]), words))) } } };
    return { slideId, el, op: { type: "element.setChartData", id, chart: {
      categories: el.chart.categories.map((name, i) => swap(name, at(["categories", i]), words)),
      series: el.chart.series.map((s, i) => ({ ...s, name: swap(s.name, at(["series", i]), words) })),
    } } };
  });
}

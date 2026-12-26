// Generation's fit check against the V2 compiler, where decks now live.
// A generated deck is converted as an import converts it and compiled in
// the covering themes, with the footer chrome an imported project gets;
// what the compiler could not seat at the readable floor, and what a
// layout moved off the slide into the notes, is reported per slide of the
// deck. The legacy renderer's measurements (themeMatrix) are not asked.
import { convertGeneratedDeck } from "./projects/legacy-conversion.js";
import { chromeRecipe, chromeFromRecipe } from "./projects/import-source.js";
import { compileSceneDeck } from "./v2-compile.js";
import { COVERING_THEMES } from "./coverage.js";
import { placeholderSlides } from "./placeholders.js";
import { effectiveBranding } from "../packages/core/chrome.ts";
import { FOLDED_NOTES_HEADING } from "../packages/compiler/mechanisms.ts";

// The identity policy's defaults (import-source chromeProfile): footer with
// slide numbers and presenter. No brand marks: a crest's clearance depends
// on the install's artwork, which generation does not choose.
const DEFAULT_PROFILE = { branding: effectiveBranding(undefined), slideNumbers: true, presenterOnSlides: true, crestOnContentSlides: true };

// The themes a generation pass checks: the deck's own and the covering set,
// since the person can switch theme in the editor.
export const auditThemes = (theme) => [...new Set([...(theme ? [theme] : []), ...COVERING_THEMES])];

// The converter names slides by position (legacy-s1 is slides[0]).
export function deckIndexOf(slideId) {
  const m = /^legacy-s(\d+)$/.exec(slideId);
  return m ? Number(m[1]) - 1 : null;
}

// What the layout moved into the notes, given the slide's own notes.
export function foldedLines(sceneNotes, ownNotes) {
  if (!sceneNotes) return [];
  const rest = ownNotes ? sceneNotes.slice(ownNotes.length).replace(/^\n\n/, "") : sceneNotes;
  if (!rest.startsWith(`${FOLDED_NOTES_HEADING}\n`)) return [];
  return rest.slice(FOLDED_NOTES_HEADING.length + 1).split("\n").map((l) => l.replace(/^- /, ""));
}

// Keys whose values are never drawn as text, or are not the model's words.
const NOT_TEXT = new Set(["id", "from", "to", "type", "icon", "image", "src", "fit", "side", "url", "accessed", "presenter", "notes", "speaker_note", "cites", "before_image", "after_image", "picture"]);
const BLOCK_NOT_TEXT = new Set(["id", "kind", "emphasis", "mediaRole", "icon", "src", "fit", "status", "alt", "find"]);
const norm = (t) => String(t).replace(/\s+/g, " ").trim();

// Every text field of a generated slide, in document order, with its path.
// The deck's title, subtitle and section names are drawn on slides too.
export function textFields(deck, index) {
  const out = [];
  const walk = (value, path, key) => {
    if (NOT_TEXT.has(key)) return;
    if (typeof value === "string") { if (norm(value)) out.push({ path, value: norm(value) }); return; }
    if (Array.isArray(value)) value.forEach((v, i) => walk(v, `${path}[${i}]`, key));
    else if (value && typeof value === "object") for (const [k, v] of Object.entries(value)) walk(v, `${path}.${k}`, k);
  };
  walk(deck.slides[index], `slides[${index}]`, null);
  walk(deck.title, "title", "title");
  walk(deck.subtitle, "subtitle", "subtitle");
  (deck.sections ?? []).forEach((name, i) => walk(name, `sections[${i}]`, "sections"));
  return out;
}

// Whether `needle` stands in `hay` as whole words, not inside a longer one.
function containsWords(hay, needle) {
  const edge = /[\p{L}\p{N}]/u;
  for (let at = hay.indexOf(needle); at >= 0; at = hay.indexOf(needle, at + 1)) {
    if (!edge.test(hay[at - 1] ?? "") && !edge.test(hay[at + needle.length] ?? "")) return true;
  }
  return false;
}

// The converter merges fields into blocks (a card's kicker and body, a
// stat's label and sub) and prefixes some ("1. ", "[x] "), so a block is
// traced back by the fields whose text it holds: exact matches first,
// then fields its text contains. Fields with the same text go to blocks
// in order, since the converter walks fields in order, and a field another
// block already holds is not lent to a block that merely mentions it.
export function blockFields(intentSlide, fields) {
  const claimed = new Set();
  const order = new Map(fields.map((f, i) => [f.path, i]));
  const strings = (value, key, out = []) => {
    if (BLOCK_NOT_TEXT.has(key)) return out;
    if (typeof value === "string") out.push(norm(value));
    else if (Array.isArray(value)) value.forEach((v) => strings(v, key, out));
    else if (value && typeof value === "object") for (const [k, v] of Object.entries(value)) strings(v, k, out);
    return out;
  };
  const parts = new Map(intentSlide.blocks.map((b) => [b.id, strings(b, null)]));
  const map = new Map(intentSlide.blocks.map((b) => [b.id, []]));
  const pass = (matches, reuse) => {
    for (const block of intentSlide.blocks) {
      for (const part of parts.get(block.id)) {
        const byValue = new Map();
        for (const f of fields) if (matches(part, f.value)) byValue.set(f.value, [...(byValue.get(f.value) ?? []), f]);
        for (const same of byValue.values()) {
          const pick = same.find((f) => !claimed.has(f.path)) ?? (reuse ? same[0] : null);
          if (!pick) continue;
          claimed.add(pick.path);
          if (!map.get(block.id).includes(pick.path)) map.get(block.id).push(pick.path);
        }
      }
    }
  };
  pass((part, value) => part === value, true);
  pass(containsWords, false);
  for (const paths of map.values()) paths.sort((a, b) => order.get(a) - order.get(b));
  return map;
}

// The deck fields behind one drawn element: those of its block (or, for a
// slide-level element such as the title, of its slide) whose text it draws.
function fieldsFor(text, candidates, fields) {
  const t = norm(text);
  const byPath = new Map(fields.map((f) => [f.path, f]));
  const drawn = candidates.map((p) => byPath.get(p)).filter((f) => f && containsWords(t, f.value));
  // A field drawn only as words inside a longer one is not drawn itself.
  return drawn.filter((f) => !drawn.some((g) => g !== f && g.value.length > f.value.length && containsWords(g.value, f.value)))
    .map((f) => ({ path: f.path, length: f.value.length }));
}

// The text an element draws: its runs, or for a table the one cell a
// diagnostic names ("table cell r2c3", 1-based), else every cell.
function elementText(el, message) {
  if (!el) return "";
  if (el.table?.rows) {
    const cell = /cell r(\d+)c(\d+)/.exec(message ?? "");
    const at = cell ? el.table.rows[Number(cell[1]) - 1]?.[Number(cell[2]) - 1] : undefined;
    return at !== undefined ? String(at) : el.table.rows.flat().join("\n");
  }
  return (el.paragraphs ?? []).map((p) => (p.runs ?? []).map((r) => r.text).join("")).join("\n");
}

// An intent cap names an intent path: a slide's title is its headline (the
// deck title on a cover); a block's text is one of the slide's other
// fields, so the ones over that cap are the ones that produced it.
function overCap(deck, index, message) {
  const limit = Number(/more than (\d+) characters/.exec(message)?.[1]);
  if (!Number.isFinite(limit)) return [];
  const heading = deck.slides[index]?.headline ? `slides[${index}].headline` : "title";
  const fields = textFields(deck, index).filter((f) => f.value.length > limit);
  const title = /^\/slides\/\d+\/title\b/.test(message);
  return fields.filter((f) => (f.path === heading) === title).map((f) => ({ path: f.path, length: f.value.length }));
}

// The editor refuses a whole deck over one slide it cannot take: one never
// written, or one holding text past an intent cap. The audit still has to
// measure the others, so a refused slide is swapped for an empty divider,
// which keeps every other slide at its position. Text past a cap is that
// slide's finding; any refusal that names no slide is thrown.
async function convertAround(deck, slides) {
  const source = { ...deck, slides: [...deck.slides] };
  const skipped = new Map();
  const skip = (index, reason) => {
    if (!source.slides[index] || skipped.has(index)) return false;
    skipped.set(index, reason);
    source.slides[index] = { type: "section", headline: "Not measured" };
    return true;
  };
  for (const { index } of placeholderSlides(deck)) skip(index, "not written yet");
  for (;;) {
    try {
      return { intent: (await convertGeneratedDeck(source)).intent, source, skipped };
    } catch (error) {
      let progress = false;
      for (const d of error.details ?? []) {
        const reason = typeof d === "string" ? d : d.reason ?? "";
        const named = /^slide (\d+)\b(?:: (.*))?/.exec(reason);
        const at = /^slides\[(\d+)\]/.exec(d.path ?? "");
        const index = named ? Number(named[1]) - 1 : at ? Number(at[1]) : null;
        if (index === null) continue;
        if (named?.[2] && /more than \d+ characters/.test(reason)) {
          slides[index]?.findings.push({ theme: null, kind: "intent-cap", role: null, elementId: null, blockId: null, message: named[2], fields: overCap(deck, index, named[2]) });
          progress = skip(index, "text longer than the editor accepts") || progress;
        } else progress = skip(index, reason) || progress;
      }
      if (!progress) throw error;
    }
  }
}

/**
 * @param deck a generated legacy deck object (deck.yaml parsed)
 * @param opts.themes themes to compile in (default: the covering themes)
 * @param opts.identity identity used for the footer's presenter text
 * @returns {{ themes: string[], slides: Array<{ index, type, headline, findings, folded }>, clean: boolean, compiled: boolean, skipped: Array<{ index, reason }> }}
 *   compiled: false when the editor would refuse the deck as it stands; the
 *     slides it refuses are in `skipped`, and the others are still measured;
 *   findings: { theme, kind, role, elementId, blockId, message, fields } per unfit element,
 *     or kind "intent-cap" (theme null) for text the editor's intent refuses;
 *   folded: { theme, text, fields } per line a layout moved to the notes;
 *   fields: [{ path, length }], the deck fields that element draws, e.g.
 *     { path: "slides[3].bullets[1]", length: 182 }.
 */
export async function auditDeckFit(deck, { themes = COVERING_THEMES, identity = {}, mode = "light" } = {}) {
  const slides = deck.slides.map((s, index) => ({ index, type: s.type, headline: s.headline ?? (s.type === "title" ? deck.title : ""), findings: [], folded: [] }));
  const { intent, source, skipped } = await convertAround(deck, slides);
  const chromeForDeck = chromeFromRecipe(chromeRecipe(DEFAULT_PROFILE, source, identity));
  const own = new Map(intent.slides.map((s) => [s.id, s.speakerNotes]));
  const fields = deck.slides.map((_, i) => textFields(deck, i));
  const blocks = intent.slides.map((s, i) => blockFields(s, fields[i]));
  for (const theme of themes) {
    const { scenes, fitDiagnostics } = await compileSceneDeck({ intent, theme, mode, chromeForDeck });
    const byId = new Map(scenes.flatMap((sc) => sc.elements.map((el) => [el.id, el])));
    for (const d of fitDiagnostics) {
      const index = deckIndexOf(d.slideId);
      const slide = slides[index];
      if (!slide || skipped.has(index)) continue;
      const candidates = blocks[index].get(d.semanticRef) ?? fields[index].map((f) => f.path);
      slide.findings.push({
        theme, kind: d.kind, role: d.role, elementId: d.elementId, blockId: d.semanticRef ?? null, message: d.message,
        fields: fieldsFor(elementText(byId.get(d.elementId), d.message), candidates, fields[index]),
      });
    }
    for (const scene of scenes) {
      const index = deckIndexOf(scene.id);
      const slide = slides[index];
      if (!slide || skipped.has(index)) continue;
      // A folded line is "label: text"; the label stays on the slide.
      const drawn = intent.slides[index].blocks;
      for (const text of foldedLines(scene.notes, own.get(scene.id))) {
        const block = drawn.find((b) => b.label && b.text && `${b.label}: ${b.text}` === text);
        const moved = block ? fieldsFor(block.text, blocks[index].get(block.id), fields[index]) : fieldsFor(text, [...blocks[index].values()].flat(), fields[index]);
        slide.folded.push({ theme, text, fields: moved });
      }
    }
  }
  return {
    themes: [...themes], slides,
    clean: !skipped.size && slides.every((s) => !s.findings.length && !s.folded.length),
    compiled: !skipped.size,
    skipped: [...skipped].map(([index, reason]) => ({ index, reason })),
  };
}

// How much shorter a finding says its text must get: text area scales with
// the square of the type size, a table row with its lines.
function shrinkOf(finding) {
  const pt = /would need ([\d.]+)pt — floor ([\d.]+)pt/.exec(finding.message);
  if (pt) return (Number(pt[1]) / Number(pt[2])) ** 2;
  const cell = /needs ([\d.]+)in for \d+ lines?, row has ([\d.]+)in/.exec(finding.message);
  if (cell) return Number(cell[2]) / Number(cell[1]);
  return 0.75;
}

const MIN_TARGET = 12;

// The one length that, applied to every field above it, brings an element's
// text to `ratio` of its total. The long body pays; the short title beside
// it, or the short bullets around it, are left alone.
export function levelFor(lengths, ratio) {
  const budget = lengths.reduce((a, b) => a + b, 0) * ratio;
  const sorted = [...lengths].sort((a, b) => a - b);
  let spent = 0;
  for (let i = 0; i < sorted.length; i++) {
    const level = (budget - spent) / (sorted.length - i);
    if (level <= sorted[i]) return Math.floor(level);
    spent += sorted[i];
  }
  return sorted.at(-1) ?? 0;
}

/**
 * Per deck slide, the slide's own fields the audit wants shorter and a
 * target length for each: the tightest over every theme and finding.
 * Paths are relative to the slide ("items[1].body"); deck-level text
 * (title, sections) is not a slide's to rewrite. Text a layout moved to the
 * notes is not here: it is not lost, and a stingy layout is the compiler's
 * to fix, not the writer's.
 * @returns {Map<number, Map<string, { length, target, kinds: Set<string>, themes: Set<string> }>>}
 */
export function fitTargets(report) {
  const out = new Map();
  for (const slide of report.slides) {
    const prefix = `slides[${slide.index}].`;
    for (const f of slide.findings) {
      if (f.kind === "chart-fallback-table") continue;
      const own = f.fields.filter((x) => x.path.startsWith(prefix));
      if (!own.length) continue;
      const limit = f.kind === "intent-cap"
        ? Number(/more than (\d+) characters/.exec(f.message)?.[1])
        : levelFor(own.map((x) => x.length), shrinkOf(f) * 0.95);
      for (const x of own) {
        const target = Math.max(MIN_TARGET, limit);
        if (target >= x.length) continue;
        const at = x.path.slice(prefix.length);
        if (!out.has(slide.index)) out.set(slide.index, new Map());
        const cur = out.get(slide.index).get(at) ?? { length: x.length, target, kinds: new Set(), themes: new Set() };
        cur.target = Math.min(cur.target, target);
        cur.kinds.add(f.kind);
        if (f.theme) cur.themes.add(f.theme);
        out.get(slide.index).set(at, cur);
      }
    }
  }
  return out;
}

// The value at a slide-relative path such as "rows[1][2]" or "items[0].body".
export function valueAt(node, at) {
  for (const seg of at.match(/[^.[\]]+|\[\d+\]/g) ?? []) {
    if (node == null) return undefined;
    node = seg.startsWith("[") ? node[Number(seg.slice(1, -1))] : node[seg];
  }
  return node;
}

export function setValueAt(node, at, value) {
  const segs = at.match(/[^.[\]]+|\[\d+\]/g) ?? [];
  const key = (seg) => (seg.startsWith("[") ? Number(seg.slice(1, -1)) : seg);
  for (const seg of segs.slice(0, -1)) node = node?.[key(seg)];
  if (node == null) return false;
  node[key(segs.at(-1))] = value;
  return true;
}

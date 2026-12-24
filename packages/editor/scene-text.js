// @forge/editor — scene-text. Framework-free, DOM-free text-editing
// and element-insertion helpers for V2-5D. Pure functions over the
// Layer-C Paragraph/TextRun contract; the interaction adapter
// (scene-edit.js) owns sessions and the engine owns commits.
//
// The critical correctness rule lives here: editing must never
// silently discard authored structure. Only SIMPLE text — exactly
// one paragraph holding exactly one run — is directly editable.
// Anything richer (multiple paragraphs, multiple runs) is reported
// as structured and blocked from plain-text editing until rich-run
// editing exists. Plain-text flattening is never presented as a
// fidelity-preserving transformation.
import { lineCount, measure } from "../core/fit.ts";
import { SHAPE_FORMS } from "../core/shapes.ts";
import { ICON_NAMES, iconLabel } from "../core/icons.ts";
import { runBold } from "../core/text-run.ts";
import { SCENE_W, SCENE_H } from "../model/scene-constants.ts";

// Default geometry for human-inserted elements, in scene inches.
// Text default is a comfortable single-line body box; shape default
// is a modest card. Both sit well inside the 13.333x7.5 canvas.
export const NEW_TEXT_W = 4;
export const NEW_TEXT_H = 1;
export const NEW_SHAPE_W = 2;
export const NEW_SHAPE_H = 1.2;

export function mintHumanId() {
  // Same `h-` + 12 hex shape as model/scene.ts humanId, re-implemented
  // here so the browser edit path mints ids without importing the
  // AJV validator (which the engine already bundles separately).
  const bytes = new Uint8Array(6);
  globalThis.crypto.getRandomValues(bytes);
  return `h-${[...bytes].map((b) => b.toString(16).padStart(2, "0")).join("")}`;
}

// Collision-safe slide ids in the same shape. Uniqueness against
// the live deck is enforced by the engine (duplicate slide ids
// reject); callers retry with a fresh mint on the rare collision.
export function mintSlideId() {
  const bytes = new Uint8Array(6);
  globalThis.crypto.getRandomValues(bytes);
  return `s-${[...bytes].map((b) => b.toString(16).padStart(2, "0")).join("")}`;
}

// A genuinely blank editable slide: valid dimensions, the sibling
// slide's background as the theme baseline (never a white guess),
// zero elements, managed layout state. No placeholder title, no
// copied chrome — locked institutional marks belong to compiler
// emission, and freezing stale marks into a human slide would lie
// about what regeneration owns. The renderer draws background-only
// slides and the preflight accepts them; an empty elements array
// is an intentional blank, not a malformed scene (which would be
// missing required fields and fail validation).
export function blankSlide(sibling) {
  return {
    id: mintSlideId(),
    width: SCENE_W,
    height: SCENE_H,
    background: structuredClone(sibling?.background ?? { fill: "FFFFFF" }),
    elements: [],
    layoutState: "managed",
  };
}

// Editable iff one paragraph with one run. Zero-run paragraphs,
// multi-run paragraphs, and multi-paragraph elements are all
// structured: an honest boundary, not a flattening.
export function isSimpleText(paragraphs) {
  return (
    Array.isArray(paragraphs) &&
    paragraphs.length === 1 &&
    Array.isArray(paragraphs[0]?.runs) &&
    paragraphs[0].runs.length === 1
  );
}

// Editable iff every paragraph holds exactly one run (one or more
// paragraphs). Single-paragraph elements keep working exactly as
// before; multi-paragraph single-run bodies (lists, comparisons,
// process steps — the measured 46/129 fixture case) become
// editable with per-paragraph styling. Anything with a multi-run
// (or zero-run) paragraph stays structured and refused: formatting
// addresses whole runs only, never substrings.
export function isEditableText(paragraphs) {
  return (
    Array.isArray(paragraphs) &&
    paragraphs.length > 0 &&
    paragraphs.every((p) => Array.isArray(p?.runs) && p.runs.length === 1)
  );
}

export function describeStructure(paragraphs) {
  const ps = Array.isArray(paragraphs) ? paragraphs : [];
  const runs = ps.reduce((n, p) => n + (Array.isArray(p?.runs) ? p.runs.length : 0), 0);
  const multiRun = ps.some((p) => !Array.isArray(p?.runs) || p.runs.length !== 1);
  return { simple: isSimpleText(paragraphs), editable: isEditableText(paragraphs), paragraphs: ps.length, runs, multiRun };
}

// Draft text for the editing surface: each paragraph's runs joined,
// paragraphs joined by newlines. For simple text this is the run text.
export function paragraphsToDraft(paragraphs) {
  return (paragraphs ?? []).map((p) => (p.runs ?? []).map((r) => r.text ?? "").join("")).join("\n");
}

// Build the committed paragraphs from an edited draft WITHOUT
// touching per-paragraph styling: each draft line takes the style,
// alignment, and bullet of its template SLOT (same index), and only
// the text changes. Styles stick to slots, never to words:
//
// - Same line count: wording-only edit, each line keeps its style.
// - Appended lines: clone the LAST slot's style (adding a bullet
//   copies the bullet style — the common list case, always right
//   for uniformly styled bodies).
// - Inserted lines: the new line takes the pushed-down slot's
//   style; following lines keep their slots by index.
// - Removed lines: their slots vanish with their style; the rest
//   keep theirs by index.
// - Empty lines: empty-text runs (schema-valid); trailing newlines
//   round-trip back to trailing empty paragraphs.
//
// The rule is deterministic, order-preserving, and undo-exact —
// but it IS positional: for mixed-style bodies a mid-list insert
// reassigns which words sit in which styled slot. Uniform bodies
// (the measured majority) cannot observe any difference. Callers
// gate on isEditableText first; multi-run input stays refused.
export function buildUpdatedParagraphs(template, draftText) {
  const lines = String(draftText ?? "").split("\n");
  return lines.map((line, i) => {
    const src = template[Math.min(i, template.length - 1)] ?? { runs: [{ text: "" }] };
    const style = { ...(src.runs[0] ?? { text: "" }) };
    const para = { runs: [{ ...style, text: line }] };
    if (src.align !== undefined) para.align = src.align;
    if (src.bullet !== undefined) para.bullet = src.bullet;
    if (src.numbered !== undefined) para.numbered = src.numbered;
    if (src.spaceBefore !== undefined) para.spaceBefore = src.spaceBefore;
    return para;
  });
}

// Build the committed paragraphs from an edited draft of RICH text —
// paragraphs whose runs differ — without losing that styling. The old and
// new text are compared as one string: characters before and after the
// edited stretch keep the run they had; typed characters take the run of
// the character just before them in the same paragraph (so typing on from
// a bold word stays bold, as in a word processor), or the one just after
// at a paragraph's start. Each resulting paragraph keeps the alignment and
// bullet of the paragraph its text came from; runs left identical merge.
export function buildRichParagraphs(template, draftText) {
  const tpl = Array.isArray(template) && template.length ? template : [{ runs: [{ text: "" }] }];
  const styleOf = (run) => { const { text: _t, ...rest } = run ?? {}; return rest; };
  // The old text, one entry per character, each pointing at its run's style.
  const old = [];
  tpl.forEach((para, pi) => {
    const runs = para.runs?.length ? para.runs : [{ text: "" }];
    for (const run of runs) {
      const st = styleOf(run);
      for (const ch of String(run.text ?? "")) old.push({ ch, st, pi });
    }
    // An empty paragraph still has a style to give what is typed into it.
    if (!runs.some((r) => (r.text ?? "") !== "")) old.push({ ch: "", st: styleOf(runs[0]), pi, empty: true });
    if (pi < tpl.length - 1) old.push({ ch: "\n", pi });
  });
  const oldChars = old.filter((c) => !c.empty);
  const next = [...String(draftText ?? "")];
  let pre = 0;
  while (pre < oldChars.length && pre < next.length && oldChars[pre].ch === next[pre]) pre++;
  let suf = 0;
  while (suf < oldChars.length - pre && suf < next.length - pre && oldChars[oldChars.length - 1 - suf].ch === next[next.length - 1 - suf]) suf++;
  // What typed characters inherit: the character before in the same
  // paragraph, else the one after, else the paragraph's own first style.
  const before = pre > 0 && oldChars[pre - 1].ch !== "\n" ? oldChars[pre - 1] : null;
  const after = oldChars[oldChars.length - suf];
  const firstOf = (pi) => old.find((c) => c.pi === pi && c.st) ?? old.find((c) => c.st);
  const paraAt = before?.pi ?? (after && after.ch !== "\n" ? after.pi : null) ?? (pre > 0 ? oldChars[pre - 1].pi + (oldChars[pre - 1].ch === "\n" ? 1 : 0) : 0);
  const inherit = before ?? (after && after.ch !== "\n" ? after : null) ?? firstOf(Math.min(paraAt, tpl.length - 1));
  const marked = next.map((ch, i) => {
    if (i < pre) return { ch, st: oldChars[i].st, pi: oldChars[i].pi };
    if (i >= next.length - suf) { const o = oldChars[oldChars.length - (next.length - i)]; return { ch, st: o.st, pi: o.pi }; }
    return { ch, st: inherit.st, pi: inherit.pi };
  });
  // Split into paragraphs at newlines and regroup characters into runs.
  const paras = [];
  let cur = [];
  const close = (endPi) => {
    const pi = Math.min(cur.find((c) => c.st)?.pi ?? endPi ?? inherit.pi ?? 0, tpl.length - 1);
    const src = tpl[pi];
    const runs = [];
    for (const c of cur) {
      const last = runs[runs.length - 1];
      if (last && last.st === c.st) last.text += c.ch;
      else runs.push({ st: c.st, text: c.ch });
    }
    const merged = runs.reduce((out, r) => {
      const prev = out[out.length - 1];
      if (prev && JSON.stringify(prev.st) === JSON.stringify(r.st)) prev.text += r.text;
      else out.push({ ...r });
      return out;
    }, []);
    const para = { runs: merged.length ? merged.map((r) => ({ ...r.st, text: r.text })) : [{ ...(firstOf(pi)?.st ?? {}), text: "" }] };
    if (src?.align !== undefined) para.align = src.align;
    if (src?.bullet !== undefined) para.bullet = src.bullet;
    if (src?.numbered !== undefined) para.numbered = src.numbered;
    if (src?.spaceBefore !== undefined) para.spaceBefore = src.spaceBefore;
    paras.push(para);
    cur = [];
  };
  for (const c of marked) {
    if (c.ch === "\n") close(c.pi);
    else cur.push(c);
  }
  // The last paragraph: where its text came from, else the paragraph after
  // the newline before it, else what typed text would inherit.
  const last = marked[marked.length - 1];
  close(!last ? inherit.pi : last.ch === "\n" ? last.pi + 1 : last.pi);
  return paras;
}

// True when paragraphs carry visibly different styling — the
// inspector's cue to show per-paragraph rows instead of a false
// uniform display. Compares the appearance keys a user can change
// plus the structural ones they can see.
export function paragraphStylesDiffer(paragraphs) {
  const ps = Array.isArray(paragraphs) ? paragraphs : [];
  if (ps.length < 2) return false;
  const sig = (p) => {
    const r = p?.runs?.[0] ?? {};
    return JSON.stringify({
      align: p?.align ?? null,
      bullet: p?.bullet ?? null,
      color: r.color ?? null,
      size: r.size ?? null,
      bold: r.bold ?? null,
      italic: r.italic ?? null,
      family: r.family ?? null,
      weight: r.weight ?? null,
    });
  };
  return new Set(ps.map(sig)).size > 1;
}

// Readable layer labels. Text leads with its role and opening
// words; shapes name their form; charts name their first series;
// tables name their dimensions; groups count their objects.
// Unnamed content degrades to its kind, never to a blank row.
export function elementLabel(el) {
  const kids = el?.group?.children ?? [];
  switch (el?.kind) {
    case "text": {
      const runs = el.paragraphs ?? [];
      const first = runs[0]?.runs?.[0] ?? {};
      const words = runs.map((p) => (p.runs ?? []).map((r) => r.text ?? "").join("")).join(" ").trim().replace(/\s+/g, " ");
      const role = first.role ?? "";
      const kind = role === "heading" || role === "display" ? "Heading" : role === "subhead" ? "Subhead" : "Text";
      return words ? `${kind} — ${words.slice(0, 32)}${words.length > 32 ? "…" : ""}` : kind;
    }
    case "shape": {
      if (el.shape?.icon) return `Icon — ${iconLabel(el.shape.icon)}`;
      return SHAPE_FORMS[el.shape?.form ?? "rect"]?.label ?? "Shape";
    }
    case "chart":
      return `${el.chart?.series?.[0]?.name ?? "Chart"} chart`;
    case "table": {
      const rows = el.table?.rows ?? [];
      const cols = rows.reduce((n, r) => Math.max(n, (r ?? []).length), 0);
      return `Table ${cols}×${rows.length}`;
    }
    case "image":
      return el.image?.alt ? `Image — ${String(el.image.alt).slice(0, 28)}` : "Image";
    case "line":
      return "Line";
    case "group":
      return `Group — ${kids.length} object${kids.length === 1 ? "" : "s"}`;
    default:
      return el?.kind ?? "Object";
  }
}

// Visible-row filter over flattened layers: drops every row with
// a collapsed ancestor. Pure, so the collapse contract is
// unit-testable without a browser; the panel only holds the id
// set. Collapsed groups themselves stay visible.
export function applyCollapse(rows, collapsed) {
  const hidden = new Set(Array.isArray(collapsed) ? collapsed : [...(collapsed ?? [])]);
  return (rows ?? []).filter((row) => {
    let p = row.parentId;
    while (p) {
      if (hidden.has(p)) return false;
      p = (rows ?? []).find((r) => r.id === p)?.parentId ?? null;
    }
    return true;
  });
}
// Flat layer rows for the panel, parents before children, in draw
// order (z rank), or with what lies in front first. Each row carries its depth and parent id; the
// panel renders indentation and expand/collapse from that. No
// parallel ids — every row IS the authoritative element id.
export function flattenLayers(elements, depth = 0, parentId = null, out = [], frontFirst = false) {
  const ordered = [...(elements ?? [])].sort((a, b) => (a.z ?? 0) - (b.z ?? 0));
  if (frontFirst) ordered.reverse();
  for (const el of ordered) {
    out.push({ id: el.id, kind: el.kind, depth, parentId, locked: el.locked === true, hidden: el.hidden === true, label: elementLabel(el) });
    if (el.kind === "group") flattenLayers(el.group?.children, depth + 1, el.id, out, frontFirst);
  }
  return out;
}
// Draft colors for inserted text sampled from the slide when a
// sibling text run exists, else contrasted against the slide ground.
// Gap (documented in V2-5D-EVAL): scenes carry resolved runs but no
// design system, so there is no exact theme default to reuse — this
// narrow deterministic fallback (sibling style, else ink by
// luminance) is the whole policy, and no second theme resolver or
// text-fitting compiler lives in the UI.
export function contrastInk(bgFill) {
  const hex = String(bgFill ?? "FFFFFF").replace(/^#/, "");
  const r = parseInt(hex.slice(0, 2), 16) || 0;
  const g = parseInt(hex.slice(2, 4), 16) || 0;
  const b = parseInt(hex.slice(4, 6), 16) || 0;
  const lum = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
  return lum < 0.45 ? "FFFFFF" : "1A1A1A";
}

function sampleRun(slide) {
  const walk = (els) => {
    for (const el of els ?? []) {
      if (el.kind === "text") {
        const run = el.paragraphs?.[0]?.runs?.[0];
        if (run) return run;
      }
      const kid = walk(el.group?.children);
      if (kid) return kid;
    }
    return null;
  };
  return walk(slide?.elements);
}

function sampleShapeFill(slide) {
  const walk = (els) => {
    for (const el of els ?? []) {
      if (el.kind === "shape" && el.shape?.fill) return el.shape.fill;
      const kid = walk(el.group?.children);
      if (kid) return kid;
    }
    return null;
  };
  return walk(slide?.elements);
}

function centerBox(w, h) {
  const x = Math.round(((SCENE_W - w) / 2) * 1000) / 1000;
  const y = Math.round(((SCENE_H - h) / 2) * 1000) / 1000;
  return { x, y, w, h };
}

export function defaultTextBox() {
  return centerBox(NEW_TEXT_W, NEW_TEXT_H);
}

export function defaultShapeBox() {
  return centerBox(NEW_SHAPE_W, NEW_SHAPE_H);
}

// Deterministic bounded cascade for repeated inserts (V2-5E): the
// nth human element on a slide steps 0.4in right and down from
// center, cycling every 6, clamped back on-canvas. Scene inches,
// zoom-independent, no composition planner — and undo/redo preserve
// the exact committed geometry, so the cascade never fights history.
export const CASCADE_STEP = 0.4;
export const CASCADE_CYCLE = 6;

export function cascadeBox(box, n) {
  const k = ((Math.floor(n) % CASCADE_CYCLE) + CASCADE_CYCLE) % CASCADE_CYCLE;
  let x = box.x + CASCADE_STEP * k;
  let y = box.y + CASCADE_STEP * k;
  if (x + box.w > SCENE_W) x = Math.max(0, SCENE_W - box.w);
  if (y + box.h > SCENE_H) y = Math.max(0, SCENE_H - box.h);
  return {
    x: Math.round(x * 1000) / 1000,
    y: Math.round(y * 1000) / 1000,
    w: box.w,
    h: box.h,
  };
}

// Cascade index derived from content, not session state: the count
// of human-provenance top-level elements on the slide. Stable across
// zoom, reload, and Edit toggles; deletions may reuse a step, which
// is harmless (positions are suggestions, identity is exact).
export function cascadeIndex(slide) {
  return (slide?.elements ?? []).filter((e) => e.provenance === "human").length;
}

// A heading looks like the slide's own largest words, a subheading stands
// between those and its plain text.
function titleRun(slide, kind) {
  const plain = sampleRun(slide), runs = (slide?.elements ?? []).flatMap((e) => (e.paragraphs ?? []).flatMap((p) => p.runs ?? []));
  const top = runs.reduce((a, r) => ((r.size ?? 0) > (a?.size ?? 0) ? r : a), null) ?? plain, low = plain?.size ?? 18;
  const size = Math.max(kind === "heading" ? low * 1.6 : low * 1.2, kind === "heading" ? top?.size ?? 0 : (low + (top?.size ?? low)) / 2);
  return { ...top, size: Math.min(60, Math.round(size)), ...(top?.weight === undefined && top?.bold === undefined ? { bold: true } : {}) };
}

// Canonical text-element input for `element.add`: kind text,
// valid geometry, human provenance (the engine stamps provenance
// and z), wrap policy, and theme-aware-by-sampling styling.
export function defaultTextElement(slide, opts = {}) {
  // Explicit boxes win; default placement cascades so repeated
  // inserts stop stacking directly atop each other (§9).
  const box = opts.box ?? (opts.center ? placedBox(slide, defaultTextBox(), opts.center) : cascadeBox(defaultTextBox(), cascadeIndex(slide)));
  const run = opts.kind ? titleRun(slide, opts.kind) : sampleRun(slide);
  const bg = slide?.background?.fill;
  const first = {
    text: opts.text ?? { heading: "Heading", subheading: "Subheading" }[opts.kind] ?? "New text",
    role: run?.role ?? "body",
    size: run?.size ?? 18,
    color: (run?.color ?? contrastInk(bg)).replace(/^#/, ""),
  };
  if (run?.family !== undefined) first.family = run.family;
  if (run?.weight !== undefined) first.weight = run.weight;
  if (run?.italic !== undefined) first.italic = run.italic;
  if (run?.bold !== undefined) first.bold = run.bold;
  if (run?.tracking !== undefined) first.tracking = run.tracking;
  if (run?.line !== undefined) first.line = run.line;
  return {
    id: opts.id ?? mintHumanId(),
    kind: "text",
    ...box,
    valign: "top",
    provenance: "human",
    fitPolicy: "wrap",
    paragraphs: [{ runs: [first], align: "left" }],
  };
}

// Canonical shape-element input for `element.add`, restricted to the
// forms the Layer-C contract defines (rect, roundRect, ellipse).
// Fill samples a sibling shape when one exists, else a deterministic
// mid blue readable on light and dark grounds.
// Where a new thing goes: about the point it was dropped on, wholly on the
// slide, or stepped from the middle so repeated inserts never stack exactly.
export function placedBox(slide, { w, h }, center = null) {
  const r3 = (n) => Math.round(n * 1000) / 1000, W = slide?.width ?? SCENE_W, H = slide?.height ?? SCENE_H;
  if (!center) return cascadeBox({ x: r3((W - w) / 2), y: r3((H - h) / 2), w, h }, cascadeIndex(slide));
  const inside = (v, hi) => r3(Math.min(Math.max(v, 0), Math.max(0, hi)));
  return { x: inside(center.x - w / 2, W - w), y: inside(center.y - h / 2, H - h), w, h };
}

export function defaultShapeElement(slide, form = "rect", opts = {}) {
  const known = SHAPE_FORMS[form];
  if (!known) {
    throw new Error(`scene-text: unsupported shape form ${form}`);
  }
  const usual = defaultShapeBox();
  const size = known.stroke ? { w: 3.6, h: 0.3 } : known.aspect ? { w: Math.round(2 * known.aspect * 1000) / 1000, h: 2 } : usual;
  const box = opts.box ?? placedBox(slide, known.stroke || known.aspect ? size : usual, opts.center);
  const ink = (opts.fill ?? sampleShapeFill(slide) ?? "3B82C4").replace(/^#/, "");
  return {
    id: opts.id ?? mintHumanId(),
    kind: "shape",
    ...box,
    provenance: "human",
    shape: known.stroke ? { form, stroke: ink, strokeWidth: 2.5 } : { form, fill: ink },
  };
}

// A picture the author inserts: its own aspect, at most 6in x 4in, cascaded
// like shapes so repeated inserts never stack exactly.
// An icon is lines in the slide's own ink, so it reads on any theme.
export function defaultIconElement(slide, name, { id, center } = {}) {
  if (!ICON_NAMES.includes(name)) throw new Error(`scene-text: no icon is called ${name}`);
  const ink = (slide?.elements ?? []).flatMap((e) => e.paragraphs ?? []).flatMap((p) => p.runs ?? []).find((r) => r.color)?.color ?? "111111";
  return { id: id ?? mintHumanId(), kind: "shape", ...placedBox(slide, { w: 1, h: 1 }, center), provenance: "human", shape: { icon: name, stroke: ink } };
}

// `center`, in scene inches, places the picture where it was dropped —
// kept wholly on the slide; otherwise it cascades from the middle.
export function defaultImageElement(slide, { src, width, height, alt = "", id, box, center } = {}) {
  if (typeof src !== "string" || !src) throw new Error("scene-text: an image needs a source");
  const ratio = width > 0 && height > 0 ? width / height : 4 / 3;
  const w = Math.min(6, 4 * ratio), h = w / ratio;
  const W = slide?.width ?? SCENE_W, H = slide?.height ?? SCENE_H;
  const clamp = (v, lo, hi) => Math.min(Math.max(v, lo), Math.max(lo, hi));
  const r3 = (n) => Math.round(n * 1000) / 1000;
  const at = box ?? (center
    ? { x: r3(clamp(center.x - w / 2, 0, W - w)), y: r3(clamp(center.y - h / 2, 0, H - h)), w: r3(w), h: r3(h) }
    : cascadeBox({ x: (SCENE_W - w) / 2, y: (SCENE_H - h) / 2, w, h }, cascadeIndex(slide)));
  return {
    id: id ?? mintHumanId(),
    kind: "image",
    ...at,
    provenance: "human",
    image: { src, alt, fit: "contain" },
  };
}

// Honest density visibility for tables WITHOUT a layout engine:
// reuse the compiler's own lineCount heuristic against the
// element's resolved column widths and row heights. Advisory only
// — authored rows are always kept; geometry never changes here.
// Column widths and row heights resolve exactly like both
// renderers (declared layout entry, else even split), so the
// estimate agrees with what the projections draw.
export function tableOverflowEstimate(el) {
  const table = el?.table;
  if (!el || el.kind !== "table" || !table) return null;
  const rows = table.rows ?? [];
  if (rows.length === 0) return null;
  const layout = table.layout ?? {};
  const cols = rows.reduce((n, r) => Math.max(n, (r ?? []).length), 0);
  if (cols === 0) return null;
  const colWidths = layout.colWidths?.length === cols
    ? layout.colWidths
    : Array.from({ length: cols }, () => el.w / cols);
  const pad = layout.padding ?? 0.05;
  const header = table.header === true;
  const messages = [];
  rows.forEach((row, ri) => {
    const isHeader = header && ri === 0;
    const size = isHeader ? (layout.headerSize ?? 10) : (layout.bodySize ?? 10);
    const style = {
      family: layout.fontFamily || undefined,
      size,
      weight: isHeader && layout.headerBold !== false ? 700 : 400,
    };
    const rowH = layout.rowHeights?.[ri] ?? el.h / rows.length;
    (row ?? []).forEach((cell, ci) => {
      const cw = Math.max(0.1, (colWidths[ci] ?? el.w / cols) - 2 * pad);
      let lines = 0;
      for (const segment of String(cell ?? "").split("\n")) {
        lines += Math.max(1, lineCount(segment, cw, style));
      }
      const needH = lines * ((size / 72) * 1.35) + 2 * pad;
      if (needH > rowH + 1e-9) {
        messages.push(`row ${ri + 1} needs ~${needH.toFixed(2)}in, has ${rowH.toFixed(2)}in — widen the table or cut cell copy (geometry unchanged)`);
      }
    });
  });
  return {
    fits: messages.length === 0,
    rows: rows.length,
    cols,
    message: messages.length === 0 ? null : messages[0] + (messages.length > 1 ? ` (+${messages.length - 1} more)` : ""),
  };
}
// The lines a text element's paragraphs take at width `w`, by the
// compiler's own lineCount heuristic, and the height those lines need.
// The resize clamp, the grow-to-fit after an edit and the overflow
// estimate all read this one measure, so the box the editor allows is
// the box the estimate calls fitting.
const LOOK = ["family", "size", "bold", "weight", "italic", "tracking", "transform"];
const styleOf = (r) => ({
  family: r.family || undefined,
  size: r.size ?? 12,
  // A run made bold from the toolbar carries bold, not a weight; it is
  // still wider than regular text.
  weight: runBold(r) ? Math.max(700, r.weight ?? 0) : (r.weight ?? 400),
  tracking: r.tracking ?? 0,
  ...(r.transform ? { transform: r.transform } : {}),
});

// Lines a paragraph of differently styled runs takes at width w, each word
// measured in its own run's type and broken greedily — the same layout the
// editor's SVG draws (mixedLines in scene-svg.js).
function mixedLineCount(p, w) {
  let lines = 0, lineW = 0, started = false;
  for (const r of p.runs ?? []) {
    const text = r.transform === "upper" ? String(r.text ?? "").toUpperCase() : String(r.text ?? "");
    text.split("\n").forEach((part, pi) => {
      if (pi > 0) { lines += 1; lineW = 0; started = false; }
      for (const token of part.split(/(\s+)/).filter((t) => t !== "")) {
        if (/^\s+$/.test(token)) { if (started) lineW += measure(" ", styleOf(r)); continue; }
        const tw = measure(token, styleOf(r));
        if (started && lineW + tw > w) { lines += 1; lineW = 0; }
        lineW += tw;
        started = true;
      }
    });
  }
  return lines + 1;
}

// The height a text box's paragraphs need at width w. A paragraph whose
// runs all look alike is counted the compiler's way (lineCount), so the
// editor breaks where the compiler counted; one with styled words is laid
// out run by run. Each paragraph takes its own line pitch from its
// largest run — 12pt only when no run says.
export function measureText(el, w = el?.w, paragraphs = el?.paragraphs) {
  if (!el || el.kind !== "text" || !Array.isArray(paragraphs) || !w) return null;
  let lines = 0, height = 0, pitch = 0, letters = 0;
  for (const p of paragraphs) {
    const runs = p.runs ?? [];
    if (!runs.length) continue;
    const best = runs.reduce((b, r) => ((r.size ?? 0) > (b.size ?? 0) ? r : b), runs[0]);
    const lineH = ((best.size ?? 12) / 72) * (best.line ?? 1.35);
    const uniform = runs.every((r) => LOOK.every((k) => r[k] === runs[0][k]));
    let n = 0;
    if (uniform) {
      for (const segment of runs.map((r) => r.text ?? "").join("").split("\n")) {
        n += Math.max(1, lineCount(segment, Math.max(0.1, w), styleOf(best)));
      }
    } else {
      n = mixedLineCount(p, Math.max(0.1, w));
    }
    lines += n;
    height += n * lineH;
    pitch = Math.max(pitch, lineH);
    letters = Math.max(letters, (best.size ?? 12) / 72);
  }
  return { lines, lineH: pitch || (12 / 72) * 1.35, height, letters };
}

// Whether committed paragraphs still fit their box. Advisory: text is
// never truncated and fonts never shrunk here; the editor uses it to
// say so plainly when a box cannot grow any further.
export function overflowEstimate(el, paragraphs = el?.paragraphs) {
  if (!el || el.kind !== "text" || !el.h) return null;
  const m = measureText(el, el.w, paragraphs);
  if (!m) return null;
  if (m.lines === 0) return { lines: 0, capacity: 0, fits: true, message: null };
  const capacity = Math.max(1, Math.floor(el.h / m.lineH + 1e-6));
  const empty = !paragraphs.some((p) => p.runs?.some((r) => r.text?.trim()));
  // Paragraphs can differ in pitch, so the height decides, not a count. The
  // room above and below a single line is not ink: a number in its circle fits
  // when its letters do.
  const fits = empty || (m.lines === 1 ? Math.min(m.height, m.letters) : m.height) <= el.h + 1e-6;
  return {
    lines: m.lines,
    capacity,
    fits,
    message: fits ? null : "The text is longer than its box. Make the box bigger or the text smaller.",
  };
}

// Empty picture frames in even columns and rows, below the slide's heading.
export const FRAME_GRIDS = { one: [1, 1], two: [2, 1], three: [3, 1], four: [2, 2], six: [3, 2] };
export function frameGrid(slide, name, center = null) {
  const [cols, rows] = FRAME_GRIDS[name], gap = 0.25;
  const w = cols === 1 ? 4.8 : 11.3, h = rows === 1 ? (cols === 1 ? 3.2 : 3.6) : 4.6, box = placedBox(slide, { w, h }, center);
  const cw = (w - gap * (cols - 1)) / cols, ch = (h - gap * (rows - 1)) / rows, r3 = (n) => Math.round(n * 1000) / 1000;
  return Array.from({ length: cols * rows }, (_, i) => ({
    id: mintHumanId(), kind: "image", x: r3(box.x + (i % cols) * (cw + gap)), y: r3(box.y + Math.floor(i / cols) * (ch + gap)), w: r3(cw), h: r3(ch),
    provenance: "human", image: { src: "", alt: "", fit: "cover" },
  }));
}

// The editable elements on a slide whose content does not fit their box —
// text by overflowEstimate, tables by tableOverflowEstimate — walking into
// groups, skipping hidden and locked ones (nothing the person can fix).
// Live over the current scene, so a fix clears its own warning.
export function sceneOverflow(scene) {
  const out = [];
  const walk = (els, hidden = false, locked = false) => {
    for (const el of els ?? []) {
      const h = hidden || el.hidden === true, l = locked || el.locked === true;
      if (el.kind === "group") { walk(el.group?.children, h, l); continue; }
      if (h || l) continue;
      const est = el.kind === "text" ? overflowEstimate(el) : el.kind === "table" ? tableOverflowEstimate(el) : null;
      if (est && est.fits === false) out.push(el.id);
    }
  };
  walk(scene?.elements);
  return out;
}

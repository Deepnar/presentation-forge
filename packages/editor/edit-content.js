// Edits to what an element holds and how it looks: its style, its text style, chart data and table rows.

import { ICON_NAMES } from "../core/icons.ts";
import { CHART_KINDS, styleParagraphs, textStyleError } from "../model/commands.ts";
import { tableOverflowEstimate } from "./scene-text.js";
import { findIn } from "./edit-parts.js";

/** Each call is checked, then submitted as one step to undo. */
export function contentEdits(ed, now) {
  const { api, doc, newEditId, noticeOverflow, onError, report, submitOps, sync, track, withGrowToFit } = ed;

  // ——— Shape styling ———
  //
  // Small explicit appearance edits through element.setStyle: fill,
  // stroke, and stroke width with hex validation up front. Partial
  // patches touch only mentioned keys; null clears a key. Genuine
  // no-ops return without contacting the engine.

  function setElementStyle(id, patch) {
    if (now.textSession) {
      return report({ ok: false, code: "op-rejected", message: "commit or cancel the open text edit first" });
    }
    if (now.resize) {
      return report({ ok: false, code: "op-rejected", message: "finish resizing first" });
    }
    const snap = api.snapshot();
    const el = findIn(doc.snapshot().scenes, snap.slideId, id);
    if (!el) return report({ ok: false, code: "unknown-element", message: `unknown element ${id}` });
    if (el.locked) return report({ ok: false, code: "locked", message: `element ${id} is locked` });
    if (el.kind !== "shape") return report({ ok: false, code: "op-rejected", message: `element ${id} is not a shape` });
    if (!patch || typeof patch !== "object") {
      return report({ ok: false, code: "bad-envelope", message: "element.setStyle needs a style patch" });
    }
    const style = {};
    const hex = /^[0-9A-Fa-f]{6}$/;
    for (const k of ["fill", "stroke", "strokeWidth"]) {
      let v = patch[k];
      if (v === undefined) continue;
      if (v === null) {
        style[k] = null;
        continue;
      }
      if (k === "strokeWidth") {
        const n = typeof v === "string" ? Number(v) : v;
        if (typeof n !== "number" || !Number.isFinite(n) || n < 0 || n > 24) {
          return report({ ok: false, code: "bad-envelope", message: "strokeWidth must be a number from 0 to 24" });
        }
        style[k] = n;
        continue;
      }
      const s = String(v).replace(/^#/, "");
      if (!hex.test(s)) {
        return report({ ok: false, code: "bad-envelope", message: `${k} must be a 6-digit hex color` });
      }
      style[k] = s.toUpperCase();
    }
    if (patch.icon !== undefined) {
      if (!el.shape?.icon || !ICON_NAMES.includes(patch.icon)) return report({ ok: false, code: "bad-envelope", message: `no icon is called ${patch.icon}` });
      style.icon = patch.icon;
    }
    if (Object.keys(style).length === 0) {
      return report({ ok: false, code: "bad-envelope", message: "element.setStyle needs at least one changed key" });
    }
    const cur = el.shape ?? {};
    const norm = (k) => (style[k] === null ? null : (style[k] ?? null));
    const same = Object.keys(style).every((k) => {
      const have = cur[k] === undefined ? null : cur[k];
      const want = norm(k);
      return k === "strokeWidth" ? have === want : String(have ?? "").toUpperCase() === String(want ?? "").toUpperCase();
    });
    if (same) return track(Promise.resolve({ ok: true, revision: doc.snapshot().revision, noop: true }));
    return track((async () => {
      const result = await doc.apply({
        id: newEditId(),
        slideId: snap.slideId,
        op: { type: "element.setStyle", id, style },
        baseRevision: doc.snapshot().revision,
        actor: "human",
      });
      if (result.ok) sync();
      return report(result);
    })());
  }

  // ——— Text formatting ———
  //
  // The text toolbar's one write: the whole box, a paragraph, or a range of
  // characters in one paragraph (`range` { start, end }). Only the keys given
  // change, and null takes one away. Alignment and lists take whole paragraphs.
  function setTextStyle(id, paragraphIndex, patch, range = null) {
    if (now.textSession) {
      return report({ ok: false, code: "op-rejected", message: "commit or cancel the open text edit first" });
    }
    if (now.resize) {
      return report({ ok: false, code: "op-rejected", message: "finish resizing first" });
    }
    const snap = api.snapshot();
    const el = findIn(doc.snapshot().scenes, snap.slideId, id);
    if (!el) return report({ ok: false, code: "unknown-element", message: `unknown element ${id}` });
    if (el.locked) return report({ ok: false, code: "locked", message: `element ${id} is locked` });
    if (el.kind !== "text") return report({ ok: false, code: "op-rejected", message: `element ${id} is not text` });
    if (!patch || typeof patch !== "object") {
      return report({ ok: false, code: "bad-envelope", message: "element.setTextStyle needs a style patch" });
    }
    const paras = el.paragraphs ?? [];
    const whole = paragraphIndex === undefined || paragraphIndex === null;
    if (!whole && (!Number.isInteger(paragraphIndex) || paragraphIndex < 0 || paragraphIndex >= paras.length)) {
      return report({ ok: false, code: "bad-envelope", message: `paragraph ${paragraphIndex} out of range for element ${id}` });
    }
    if (range && (whole || !Number.isInteger(range.start) || !Number.isInteger(range.end) || range.start < 0 || range.end <= range.start)) {
      return report({ ok: false, code: "bad-envelope", message: "a range needs a paragraph and integer start < end" });
    }
    const style = Object.fromEntries(Object.entries(patch).filter(([, v]) => v !== undefined));
    if (typeof style.color === "string") style.color = style.color.replace(/^#/, "").toUpperCase();
    if (typeof style.size === "string") style.size = Number(style.size);
    const wrong = style.size !== undefined && style.size !== null && !(style.size >= 6 && style.size <= 144) ? "size must be a number from 6 to 144" : textStyleError(style);
    if (wrong) return report({ ok: false, code: "bad-envelope", message: wrong });
    if (range && (style.align !== undefined || style.list !== undefined)) return report({ ok: false, code: "bad-envelope", message: "alignment and lists apply to whole paragraphs" });
    const op = { type: "element.setTextStyle", id, style };
    if (!whole) op.paragraphIndex = paragraphIndex;
    if (range) op.range = { start: range.start, end: range.end };
    let styled;
    try { styled = styleParagraphs(paras, op); }
    catch (err) { return report({ ok: false, code: "bad-envelope", message: String(err?.message ?? err) }); }
    if (JSON.stringify(styled) === JSON.stringify(paras)) return track(Promise.resolve({ ok: true, revision: doc.snapshot().revision, noop: true }));
    // The size a restyle leaves the runs at decides whether the box must
    // grow, so measure the paragraphs as they will be, not as they are.
    const measured = styled.map((p) => ({ ...p, runs: p.runs.map((r) => (r.bold === undefined ? r : { ...r, weight: r.bold ? 700 : 400 })) }));
    return track((async () => {
      const result = await submitOps(withGrowToFit(snap.slideId, el, measured, op), doc.snapshot().revision);
      if (result.ok) {
        sync();
        noticeOverflow(snap.slideId, id);
      }
      return report(result);
    })());
  }

  // ——— Chart data ———
  //
  // One Apply is one command. Every series needs a value for every category: a
  // missing one is refused, never filled with zero. So is a pie with several
  // series, which PowerPoint cannot hold.

  function setChartData(id, payload) {
    if (now.textSession) {
      return report({ ok: false, code: "op-rejected", message: "commit or cancel the open text edit first" });
    }
    if (now.resize) {
      return report({ ok: false, code: "op-rejected", message: "finish resizing first" });
    }
    const snap = api.snapshot();
    const el = findIn(doc.snapshot().scenes, snap.slideId, id);
    if (!el) return report({ ok: false, code: "unknown-element", message: `unknown element ${id}` });
    if (el.locked) return report({ ok: false, code: "locked", message: `element ${id} is locked` });
    if (el.kind !== "chart") return report({ ok: false, code: "op-rejected", message: `element ${id} is not a chart` });
    if (!payload || typeof payload !== "object") {
      return report({ ok: false, code: "bad-envelope", message: "element.setChartData needs a chart payload" });
    }
    const cur = el.chart ?? {};
    const nextKind = payload.chartKind ?? cur.chartKind ?? "bar";
    const nextCats = payload.categories ?? [...(cur.categories ?? [])];
    const nextSeries = (payload.series ?? cur.series ?? []).map((s) => ({ name: s.name, values: [...s.values] }));
    if (payload.chartKind !== undefined && !CHART_KINDS.includes(payload.chartKind)) {
      return report({ ok: false, code: "bad-envelope", message: "chartKind must be a supported kind" });
    }
    if (payload.chartKind === undefined && payload.categories === undefined && payload.series === undefined) {
      return report({ ok: false, code: "bad-envelope", message: "element.setChartData needs at least one of chartKind, categories, series" });
    }
    if (nextCats.length === 0) {
      return report({ ok: false, code: "op-rejected", message: "a chart needs at least one category — deletion of the last one is refused" });
    }
    if (nextSeries.length === 0) {
      return report({ ok: false, code: "op-rejected", message: "a chart needs at least one series — deletion of the last one is refused" });
    }
    for (const c of nextCats) {
      if (typeof c !== "string") {
        return report({ ok: false, code: "bad-envelope", message: "every category must be a string" });
      }
    }
    for (const s of nextSeries) {
      if (!s || typeof s.name !== "string" || s.name.trim().length === 0) {
        return report({ ok: false, code: "bad-envelope", message: "every series needs a non-empty name" });
      }
      if (!Array.isArray(s.values) || s.values.length !== nextCats.length) {
        return report({ ok: false, code: "op-rejected", message: `series "${s.name}" holds ${s.values?.length ?? 0} values for ${nextCats.length} categories — supply the full matrix` });
      }
      for (const v of s.values) {
        if (typeof v !== "number" || !Number.isFinite(v)) {
          return report({ ok: false, code: "bad-envelope", message: `series "${s.name}" carries a non-numeric value — nothing was coerced` });
        }
      }
    }
    if ((nextKind === "pie" || nextKind === "doughnut") && nextSeries.length > 1) {
      return report({ ok: false, code: "op-rejected", message: `${nextKind} cannot keep ${nextSeries.length} series in native PowerPoint output — remove series first or pick a bar, line, or area kind` });
    }
    const sameKind = (cur.chartKind ?? "bar") === nextKind;
    const sameCats = JSON.stringify(cur.categories ?? []) === JSON.stringify(nextCats);
    const sameSeries = JSON.stringify(cur.series ?? []) === JSON.stringify(nextSeries);
    if (sameKind && sameCats && sameSeries) {
      return track(Promise.resolve({ ok: true, revision: doc.snapshot().revision, noop: true }));
    }
    return track((async () => {
      const result = await doc.apply({
        id: newEditId(),
        slideId: snap.slideId,
        op: { type: "element.setChartData", id, chart: { chartKind: nextKind, categories: nextCats, series: nextSeries } },
        baseRevision: doc.snapshot().revision,
        actor: "human",
      });
      if (result.ok) sync();
      return report(result);
    })());
  }

  // ——— Table data ———
  //
  // The whole table at once, as text. A row that is too short is refused, never
  // padded, so no cell can vanish.
  function setTableData(id, rows) {
    if (now.textSession) {
      return report({ ok: false, code: "op-rejected", message: "commit or cancel the open text edit first" });
    }
    if (now.resize) {
      return report({ ok: false, code: "op-rejected", message: "finish resizing first" });
    }
    const snap = api.snapshot();
    const el = findIn(doc.snapshot().scenes, snap.slideId, id);
    if (!el) return report({ ok: false, code: "unknown-element", message: `unknown element ${id}` });
    if (el.locked) return report({ ok: false, code: "locked", message: `element ${id} is locked` });
    if (el.kind !== "table") return report({ ok: false, code: "op-rejected", message: `element ${id} is not a table` });
    if (!Array.isArray(rows) || rows.length === 0) {
      return report({ ok: false, code: "bad-envelope", message: "element.setTableData needs a non-empty rows array" });
    }
    const width = Array.isArray(rows[0]) ? rows[0].length : 0;
    if (width === 0) {
      return report({ ok: false, code: "bad-envelope", message: "a table needs at least one column" });
    }
    for (let ri = 0; ri < rows.length; ri++) {
      const row = rows[ri];
      if (!Array.isArray(row) || row.length !== width) {
        return report({ ok: false, code: "op-rejected", message: `row ${ri + 1} holds ${Array.isArray(row) ? row.length : 0} cells for a ${width}-column table — supply the full matrix` });
      }
      for (let ci = 0; ci < row.length; ci++) {
        if (typeof row[ci] !== "string") {
          return report({ ok: false, code: "bad-envelope", message: `cell r${ri + 1}c${ci + 1} must be a string — nothing is coerced` });
        }
      }
    }
    const cur = el.table?.rows ?? null;
    if (JSON.stringify(cur) === JSON.stringify(rows)) {
      return track(Promise.resolve({ ok: true, revision: doc.snapshot().revision, noop: true }));
    }
    const matrix = rows.map((r) => [...r]);
    return track((async () => {
      const result = await doc.apply({
        id: newEditId(),
        slideId: snap.slideId,
        op: { type: "element.setTableData", id, table: { rows: matrix } },
        baseRevision: doc.snapshot().revision,
        actor: "human",
      });
      if (result.ok) {
        sync();
        const fresh = findIn(doc.snapshot().scenes, snap.slideId, id);
        if (fresh?.kind === "table") {
          const overflow = tableOverflowEstimate(fresh);
          if (overflow && !overflow.fits && onError) {
            onError({ ok: false, code: "op-rejected", message: `overflow: ${overflow.message}` });
          }
        }
      }
      return report(result);
    })());
  }

  return { setElementStyle, setTextStyle, setChartData, setTableData };
}

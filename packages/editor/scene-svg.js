// @forge/editor — sceneToSvg. The browser-consumable projection of a
// SlideScene: the same object the PPTX exporter reads, rendered as SVG for
// inspection, thumbnails, and tests. The interactive canvas (demo.html)
// binds the same elements to DOM nodes for direct manipulation.
//
// Emphasis and uppercase handling share packages/core/text-run.ts with
// the PPTX renderer, so the two projections cannot disagree on those
// semantics. Point→pixel mapping is canonical (96px per inch,
// pt * 96/72); V2-4B calibrated it against PPTX rasters.
import { cssFamily, runBold, visibleText } from "../core/text-run.ts";
import { measure } from "../core/fit.ts";
import { CORNER_RADIUS } from "../model/scene-constants.ts";
import { listMark } from "../model/commands.ts";
import { SHAPE_FORMS } from "../core/shapes.ts";
import { iconPath, iconSquare, iconWeight } from "../core/icons.ts";
import { cropWindow, seenAt } from "../model/picture.ts";
import { maxColumns, padTableRows } from "../core/table.ts";
import { chartInner } from "./scene-chart.js";

function esc(s) {
  return String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

const IN = 96; // svg px per scene inch

// Canonical unit contract: scene geometry is inches, scene type is
// points, and the browser paints at 96 CSS px per inch — so points
// convert at 96/72, the same factor tracking already uses below.
// (The pre-4B 1.1 preview scale understated type ~17% against both
// geometry and PPTX; V2-4B calibrates all three type paths here.)
const PT = 96 / 72; // css px per scene point
// The words in a frame still waiting for its picture.
const FRAME_PT = 14;
const pt2px = (pt) => (pt ?? 13) * PT;

// PPTX text boxes carry a 0.05in inset (see renderer-pptx); the
// first baseline sits margin + one ascent below the box top, so
// display type stays inside its geometry instead of overshooting
// it. Ascent 0.8em is the measured approximation for the theme
// faces (validated by V2-4B before/after rasters).
export const TEXT_INSET_PX = 0.05 * IN;
export const ASCENT = 0.8;

// Greedy cell-text wrap mirroring core lineCount: same word order,
// same break rule, so the preview breaks where the compiler
// counted. Widths arrive in SVG pixels; measure works in inches at
// the contract size. Over-wide words keep their own line
// and visibly overflow, exactly when the word diagnostic fires.
function wrapCell(text, widthPx, style) {
  const widthIn = widthPx / IN;
  const space = measure(" ", style);
  const out = [];
  for (const segment of String(text ?? "").split("\n")) {
    const words = segment.split(/\s+/).filter(Boolean);
    if (!words.length) {
      out.push("");
      continue;
    }
    let cur = "";
    let curW = 0;
    for (const word of words) {
      const ww = measure(word, style);
      if (curW > 0 && curW + space + ww > widthIn) {
        out.push(cur);
        cur = word;
        curW = ww;
      } else {
        curW += (curW > 0 ? space : 0) + ww;
        cur = cur === "" ? word : `${cur} ${word}`;
      }
    }
    out.push(cur);
  }
  return out;
}

// What makes two runs look different on the page. Runs equal on all of
// these draw as one.
const LOOK_KEYS = ["family", "size", "bold", "weight", "italic", "underline", "strike", "link", "color", "tracking", "transform", "line"];
const uniform = (runs) => runs.every((r) => LOOK_KEYS.every((k) => r[k] === runs[0][k]));

const decoration = (r) => {
  const lines = [(r.underline || r.link) && "underline", r.strike && "line-through"].filter(Boolean);
  return lines.length ? ` text-decoration="${lines.join(" ")}"` : "";
};
// A link opens only where someone is looking, not where they are editing.
const linked = (r, drawn, opts) => (r?.link && opts.links ? `<a href="${esc(r.link)}" target="_blank" rel="noopener noreferrer">${drawn}</a>` : drawn);

function runAttrs(r) {
  const a = [` font-size="${pt2px(r.size).toFixed(1)}"`, ` fill="#${r.color ?? "111111"}"`];
  if (r.family) a.push(` font-family="${esc(cssFamily(r.family))}"`);
  if (runBold(r)) a.push(' font-weight="bold"');
  else if (r.weight != null) a.push(` font-weight="${r.weight}"`);
  if (r.italic) a.push(' font-style="italic"');
  a.push(decoration(r));
  if (r.tracking) a.push(` letter-spacing="${((r.tracking * 96) / 72).toFixed(2)}"`);
  return a.join("");
}

// A paragraph whose runs differ — words someone styled — laid out run by
// run: each word measured in its own run's type, lines broken greedily
// the way wrapCell does, each line drawn as one <text> of <tspan>s.
function mixedLines(p, widthPx, wrap, opts = {}) {
  const widthIn = widthPx / IN;
  // Measured in the style it is drawn in: tracking and an uppercase
  // transform change a line's width, and the fitter counted them.
  const styleOf = (r) => ({ family: r.family || undefined, size: r.size ?? 13, weight: runBold(r) ? 700 : (r.weight ?? 400), tracking: r.tracking ?? 0, transform: r.transform });
  const lines = [];
  let line = [], lineW = 0;
  const flush = () => { lines.push(line); line = []; lineW = 0; };
  const push = (run, text) => {
    const last = line[line.length - 1];
    if (last && last.run === run) last.text += text;
    else line.push({ run, text });
  };
  for (const run of p.runs) {
    const parts = visibleText(run).split("\n");
    parts.forEach((part, pi) => {
      if (pi > 0) flush();
      for (const token of part.split(/(\s+)/).filter((t) => t !== "")) {
        const isSpace = /^\s+$/.test(token);
        const w = measure(isSpace ? " " : token, styleOf(run));
        if (isSpace) {
          if (line.length) { push(run, " "); lineW += w; }
          continue;
        }
        if (wrap && line.length && lineW + w > widthIn) {
          // A space left at the end of the line does not take room.
          const last = line[line.length - 1];
          if (last) last.text = last.text.replace(/\s+$/, "");
          flush();
        }
        push(run, token);
        lineW += w;
      }
    });
  }
  if (line.length || !lines.length) flush();
  return lines.map((segs) => {
    const runs = segs.length ? segs.map((g) => g.run) : [p.runs[0] ?? {}];
    const big = runs.reduce((m, r) => ((r.size ?? 13) > (m.size ?? 13) ? r : m), runs[0]);
    return {
      size: pt2px(big.size),
      advance: pt2px(big.size) * (big.line ?? 1.35),
      tspans: segs.map((g) => linked(g.run, `<tspan${runAttrs(g.run)}>${esc(g.text)}</tspan>`, opts)).join(""),
    };
  });
}

function textSvg(el, opts = {}) {
  const valign = el.valign ?? "top";
  const chunks = [], from = [];
  for (const [pi, p] of (el.paragraphs ?? []).entries()) {
    const before = chunks.length && p.spaceBefore ? pt2px(p.spaceBefore) : 0, start = chunks.length;
    from.push(start);
    const open = () => { if (before && chunks.length > start) chunks[start].before = before; };
    const anchor = p.align === "center" ? "middle" : p.align === "right" ? "end" : "start";
    const tx = (p.align === "center" ? el.x + el.w / 2 : p.align === "right" ? el.x + el.w : el.x) * IN;
    if ((p.runs ?? []).length > 1 && !uniform(p.runs)) {
      // The fitter's width: the full box, as PowerPoint wraps it (its text
      // margin is 0.05pt). Eight pixels narrower broke a line the fitter
      // had planned to fit onto a third, which ran into the line below.
      const lines = mixedLines(p, Math.max(8, el.w * IN), !!opts.wrapText, opts), mark = listMark(el.paragraphs, pi);
      lines.forEach((ln, li) => {
        const bullet = mark && li === 0 ? `<tspan${runAttrs(p.runs[0])}>${mark}</tspan>` : "";
        chunks.push({ tx, anchor, size: ln.size, attrs: [], tspans: bullet + ln.tspans, color: p.runs[0].color ?? "111111", advance: ln.advance });
      });
      open();
      continue;
    }
    const words = p.runs.map((r) => visibleText(r)).join("");
    const first = p.runs[0] ?? {};
    const size = pt2px(first.size);
    const attrs = [];
    if (first.family) attrs.push(` font-family="${esc(cssFamily(first.family))}"`);
    const bold = runBold(first);
    if (bold) attrs.push(' font-weight="bold"');
    else if (first.weight != null) attrs.push(` font-weight="${first.weight}"`);
    if (first.italic) attrs.push(' font-style="italic"');
    attrs.push(decoration(first));
    if (first.tracking) attrs.push(` letter-spacing="${((first.tracking * 96) / 72).toFixed(2)}"`);
    // Interactive viewers need wrapped lines: split long chunks at
    // the contract width with the same heuristic the compiler
    // counted, so breaks match intent. The default string path is
    // unchanged (one line per newline chunk). Bullet prefixes lead
    // the first wrapped line only.
    // Measured in the style the line is drawn in. Without the tracking a
    // headline with negative tracking (drawn narrower than it measured)
    // broke onto a third line the fitter never planned, and ran into the
    // context line below its box.
    const wrapStyle = {
      family: first.family || undefined,
      size: first.size ?? 13,
      weight: bold ? 700 : (first.weight ?? 400),
      tracking: first.tracking ?? 0,
      transform: first.transform,
    };
    for (const chunk of words.split("\n")) {
      const lines = opts.wrapText
        ? wrapCell(chunk, Math.max(8, el.w * IN), wrapStyle)
        : [chunk];
      lines.forEach((ln, li) => {
        const prefix = li === 0 ? listMark(el.paragraphs, pi) : "";
        chunks.push({
          tx, anchor, size, attrs, text: prefix + ln,
          color: first.color ?? "111111", link: first,
          advance: size * (first.line ?? 1.35),
        });
      });
    }
    open();
  }
  // Top grounds the first baseline at margin + ascent below the
  // box top, mirroring the PPTX text-box anchor. Middle/bottom
  // center or ground the block in its box — enough for chrome
  // inspection; V2-4 owns exact visual parity.
  let y;
  const total = chunks.reduce((n, c) => n + c.advance + (c.before ?? 0), 0);
  // A line's baseline sits about 0.35em below the middle of its own line
  // box, so the first baseline is half a line plus that below the block top.
  const firstBaseline = chunks.length ? chunks[0].advance / 2 + chunks[0].size * 0.35 : 0;
  if (valign === "middle" && chunks.length) {
    y = (el.y + el.h / 2) * IN - total / 2 + firstBaseline;
  } else if (valign === "bottom" && chunks.length) {
    y = (el.y + el.h) * IN - total + firstBaseline;
  } else if (chunks.length) {
    y = el.y * IN + TEXT_INSET_PX + chunks[0].size * ASCENT;
  } else {
    y = el.y * IN + TEXT_INSET_PX;
  }
  // Only the presenter tells paragraphs apart.
  const at = (i) => (opts.paragraphs ? ` data-p="${from.findLastIndex((n) => n <= i)}"` : "");
  const lines = chunks.map((c, i) => {
    y += c.before ?? 0;
    const s = c.tspans !== undefined
      // Spaces at a style boundary sit at a span's edge, where XML
      // whitespace handling drops them; the layout already made every gap
      // one space, so keep them as written (SVG 1.1 and SVG 2 ways).
      ? `<text${at(i)} x="${c.tx.toFixed(1)}" y="${y.toFixed(1)}" text-anchor="${c.anchor}" font-size="${c.size.toFixed(1)}" fill="#${c.color}" xml:space="preserve" style="white-space:pre">${c.tspans}</text>`
      : `<text${at(i)} x="${c.tx.toFixed(1)}" y="${y.toFixed(1)}" text-anchor="${c.anchor}" font-size="${c.size.toFixed(1)}" fill="#${c.color}"${c.attrs.join("")}>${linked(c.link, esc(c.text), opts)}</text>`;
    y += c.advance;
    return s;
  });
  const opacity = el.opacity !== undefined && el.opacity < 1 ? ` opacity="${el.opacity}"` : "";
  // Text catches the pointer only on its letters' strokes; an invisible box
  // over the whole text box makes it selectable anywhere inside, as a slide
  // editor's text box is.
  const hit = `<rect data-hit="" x="${(el.x * IN).toFixed(1)}" y="${(el.y * IN).toFixed(1)}" width="${Math.max(0, el.w * IN).toFixed(1)}" height="${Math.max(0, el.h * IN).toFixed(1)}" fill="none" pointer-events="all"/>`;
  return `<g data-el="${esc(el.id)}"${lockedAttr(el)}${refAttr(el)}${opacity}>${hit}${lines.join("")}</g>`;
}

function lockedAttr(el) {
  return el.locked ? ' data-locked="true"' : "";
}

function refAttr(el) {
  return el.semanticRef !== undefined ? ` data-semantic-ref="${esc(el.semanticRef)}"` : "";
}

// Rotation turns the drawn element about its centre; the scene box (and
// so hit-testing and the selection frame) stays the upright one.
function elementSvg(el, opts = {}) {
  if (el.hidden === true) return "";
  let body = elementBodySvg(el, opts);
  // Text and charts carry their own opacity.
  const seen = el.opacity !== undefined && el.opacity < 1 && !["text", "chart"].includes(el.kind) ? ` opacity="${el.opacity}"` : "";
  if (body && (seen || el.shadow)) body = `<g${seen}${el.shadow ? ' style="filter:drop-shadow(0 4px 7px rgb(0 0 0 / .32))"' : ""}>${body}</g>`;
  if (!el.rotation || !body) return body;
  const cx = (el.x + el.w / 2) * IN, cy = (el.y + el.h / 2) * IN;
  return `<g transform="rotate(${el.rotation} ${cx.toFixed(1)} ${cy.toFixed(1)})">${body}</g>`;
}

function elementBodySvg(el, opts = {}) {
  // Hidden elements are preserved in the scene and omitted from
  // every projection path — top level and group children alike.
  if (el.hidden === true) return "";
  const x = el.x * IN;
  const y = el.y * IN;
  const w = el.w * IN;
  const h = el.h * IN;
  switch (el.kind) {
    case "text":
      return textSvg(el, opts);
    case "shape": {
      if (el.shape?.icon) {
        const at = iconSquare(w, h), seen = el.shape.strokeAlpha ?? 1;
        return `<g data-el="${esc(el.id)}"${lockedAttr(el)}${refAttr(el)} transform="translate(${x.toFixed(1)} ${y.toFixed(1)})"><rect data-hit="" width="${w.toFixed(1)}" height="${h.toFixed(1)}" fill="none" pointer-events="all"/><path d="${iconPath(el.shape.icon)}" transform="translate(${at.x.toFixed(2)} ${at.y.toFixed(2)}) scale(${(at.side / 24).toFixed(4)})" fill="none" stroke="#${el.shape.stroke ?? "888888"}" stroke-width="${((pt2px(iconWeight(el.w, el.h, el.shape.strokeWidth)) * 24) / at.side).toFixed(3)}" stroke-linecap="round" stroke-linejoin="round"${seen < 1 ? ` stroke-opacity="${seen}"` : ""}/></g>`;
      }
      const fill = `#${el.shape?.fill ?? "FFFFFF"}`;
      const fillOp = el.shape?.fillAlpha !== undefined && el.shape.fillAlpha < 1
        ? ` fill-opacity="${el.shape.fillAlpha}"`
        : "";
      // Strokes project verbatim: status marks rely on an ink
      // outline over a transparent fill, which needs the stroke to
      // survive projection rather than render as a filled box.
      const stroke = el.shape?.stroke ? ` stroke="#${el.shape.stroke}" stroke-width="${el.shape.strokeWidth ?? 1}"` : "";
      const strokeOp = el.shape?.strokeAlpha !== undefined && el.shape.strokeAlpha < 1
        ? ` stroke-opacity="${el.shape.strokeAlpha}"`
        : "";
      const outline = SHAPE_FORMS[el.shape?.form];
      const own = `data-el="${esc(el.id)}"${lockedAttr(el)}${refAttr(el)}`, moved = `transform="translate(${x.toFixed(1)} ${y.toFixed(1)})"`;
      if (outline?.stroke) {
        const ink = `#${el.shape.stroke ?? el.shape.fill ?? "888888"}`, thick = pt2px(el.shape.strokeWidth ?? 2), mid = h / 2;
        // PowerPoint's own middle-sized triangle head: three strokes long and wide.
        const head = thick * 3, from = outline.heads === 2 ? head : 0, to = outline.heads ? w - head : w;
        const tip = (at, back) => `<path d="M${at.toFixed(1)},${mid.toFixed(1)}L${back.toFixed(1)},${(mid - head / 2).toFixed(1)}V${(mid + head / 2).toFixed(1)}Z" fill="${ink}"${strokeOp.replace("stroke", "fill")}/>`;
        return `<g ${own} ${moved}><rect data-hit="" width="${w.toFixed(1)}" height="${h.toFixed(1)}" fill="none" pointer-events="all"/><path d="M${from.toFixed(1)},${mid.toFixed(1)}H${Math.max(from, to).toFixed(1)}" fill="none" stroke="${ink}" stroke-width="${thick.toFixed(2)}"${strokeOp}/>${outline.heads ? tip(w, w - head) : ""}${outline.heads === 2 ? tip(0, head) : ""}</g>`;
      }
      if (el.shape?.form === "callout") return `<g ${own} ${moved}><path d="${outline.path(w, h)}" fill="${fill}"${fillOp}${stroke}${strokeOp} stroke-linejoin="round"/><rect data-box="" width="${w.toFixed(1)}" height="${h.toFixed(1)}" fill="none" pointer-events="none"/></g>`;
      if (outline?.path) return `<path ${own} ${moved} d="${outline.path(w, h)}" fill="${fill}"${fillOp}${stroke}${strokeOp} stroke-linejoin="round"/>`;
      if (el.shape?.form === "ellipse") {
        return `<ellipse data-el="${esc(el.id)}"${lockedAttr(el)}${refAttr(el)} cx="${(x + w / 2).toFixed(1)}" cy="${(y + h / 2).toFixed(1)}" rx="${(w / 2).toFixed(1)}" ry="${(h / 2).toFixed(1)}" fill="${fill}"${fillOp}${stroke}${strokeOp}/>`;
      }
      const rx = el.shape?.form === "roundRect" ? CORNER_RADIUS * IN : 0;
      return `<rect data-el="${esc(el.id)}"${lockedAttr(el)}${refAttr(el)} x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" rx="${rx}" fill="${fill}"${fillOp}${stroke}${strokeOp}/>`;
    }
    case "image": {
      const src = imageSrc(el.image?.src ?? "", opts);
      // Embedded and remote images project; anything else (empty,
      // local paths a browser cannot resolve) keeps the historical
      // gray seat so missing assets read as missing, never broken.
      if (/^(data:|https?:|blob:)/i.test(src) || src.startsWith(ASSET_ROUTE)) {
        const pic = el.image;
        if (pic.crop || pic.radius || pic.stroke || pic.flipH || pic.flipV) return `<g data-el="${esc(el.id)}"${lockedAttr(el)}${refAttr(el)}>${dressedPicture(pic, src, x, y, w, h)}</g>`;
        return `<g data-el="${esc(el.id)}"${lockedAttr(el)}${refAttr(el)}><image x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" preserveAspectRatio="xMidYMid ${el.image?.fit === "contain" ? "meet" : "slice"}" href="${esc(src)}"><title>${esc(el.image?.alt || "image")}</title></image></g>`;
      }
      const size = FRAME_PT * PT, step = size * 1.3;
      const lines = wrapCell(el.image?.alt || "Put a picture here", w - 48, { family: "Inter", size: FRAME_PT, weight: 400 }).slice(0, Math.max(1, Math.floor((h - 16) / step)));
      // Where such a picture can be seen, when there is one and room to say so.
      const where = el.image?.find ? wrapCell(seenAt(el.image.find), w - 48, { family: "Inter", size: FRAME_PT, weight: 400 }) : [];
      const see = where.length === 1 && (lines.length + 2) * step < h ? where[0] : null;
      const top = y + h / 2 - ((lines.length + (see ? 1.4 : 0)) * step) / 2 + size;
      const label = lines.map((line, i) => `<tspan x="${(x + w / 2).toFixed(1)}" y="${(top + i * step).toFixed(1)}">${esc(line)}</tspan>`).join("");
      return `<g data-el="${esc(el.id)}"${lockedAttr(el)}${refAttr(el)} data-empty-frame=""><rect x="${(x + 1).toFixed(1)}" y="${(y + 1).toFixed(1)}" width="${(w - 2).toFixed(1)}" height="${(h - 2).toFixed(1)}" fill="#E9E9E4" stroke="#8A8A84" stroke-width="2" stroke-dasharray="8 6"/><text text-anchor="middle" font-family="Inter, Arial, sans-serif" font-size="${size.toFixed(2)}" fill="#4A4A47">${label}${see ? `<tspan x="${(x + w / 2).toFixed(1)}" y="${(top + (lines.length + 0.4) * step).toFixed(1)}" text-decoration="underline">${esc(see)}</tspan>` : ""}</text></g>`;
    }
    case "line":
    {
      // A thin line is hard to hit; an invisible wide stroke along it takes
      // the pointer, the visible one stays as drawn.
      const x2 = ((el.line?.x2 ?? el.x) * IN).toFixed(1), y2 = ((el.line?.y2 ?? el.y) * IN).toFixed(1);
      return `<g data-el="${esc(el.id)}"${lockedAttr(el)}${refAttr(el)}><line data-hit="" x1="${x.toFixed(1)}" y1="${y.toFixed(1)}" x2="${x2}" y2="${y2}" stroke="transparent" stroke-width="12" pointer-events="stroke"/><line x1="${x.toFixed(1)}" y1="${y.toFixed(1)}" x2="${x2}" y2="${y2}" stroke="#${el.line?.stroke ?? "888888"}" stroke-width="${el.line?.strokeWidth ?? 1.5}"/></g>`;
    }
    case "chart": {
      // Per-kind deterministic geometry lives in scene-chart.js
      // (all six scene kinds, shared with the viewer); this branch
      // keeps element wiring only: identity, lock, ref, opacity.
      const labels = el.chart?.labels ?? {};
      const sizePt = labels.size ?? 10;
      const inner = chartInner(el, { x, y, w, h }, {
        family: labels.family, sizePt, sizePx: pt2px(sizePt), color: labels.color ?? "5C5C59",
      });
      const opacity = el.opacity !== undefined && el.opacity < 1 ? ` opacity="${el.opacity}"` : "";
      return `<g data-el="${esc(el.id)}"${lockedAttr(el)}${refAttr(el)}${opacity}>${inner}</g>`;
    }
    case "table": {
      const rows = el.table?.rows ?? [];
      const layout = el.table?.layout;
      if (!layout) {
        // Pre-contract scenes keep their historical rendering exactly.
        const rh = h / Math.max(1, rows.length);
        const cw = w / Math.max(1, rows[0]?.length ?? 1);
        const cells = rows.map((row, ri) =>
          row.map((cell, ci) => `<rect x="${(x + ci * cw).toFixed(1)}" y="${(y + ri * rh).toFixed(1)}" width="${cw.toFixed(1)}" height="${rh.toFixed(1)}" fill="none" stroke="#999"/><text x="${(x + ci * cw + 4).toFixed(1)}" y="${(y + ri * rh + 14).toFixed(1)}" font-size="12">${esc(cell)}</text>`).join(""),
        ).join("");
        return `<g data-el="${esc(el.id)}"${lockedAttr(el)}${refAttr(el)}>${cells}</g>`;
      }
      const maxCols = maxColumns(rows);
      const widths = layout.colWidths?.length === maxCols
        ? layout.colWidths.map((cw) => cw * IN)
        : Array.from({ length: maxCols }, () => w / maxCols);
      const xs = [];
      {
        let cx = x;
        for (const cw of widths) {
          xs.push(cx);
          cx += cw;
        }
      }
      const padPx = (layout.padding ?? 0.05) * 96;
      const grid = `#${layout.gridColor ?? "999999"}`;
      let cy = y;
      // Ragged rows pad with empty cells at projection time (as in
      // PPTX); authored data is untouched. Cell text wraps with the
      // shared measure heuristic at the contract column width, so
      // crowded cells read crowded here exactly when the capacity
      // diagnostic fires — never silently comfortable.
      const cells = padTableRows(rows, maxCols).map((row, ri) => {
        const isHeader = !!el.table?.header && ri === 0;
        const rh = layout.rowHeights?.[ri] ?? h / Math.max(1, rows.length);
        const size = pt2px((isHeader ? layout.headerSize : layout.bodySize) ?? 10);
        const fill = isHeader && layout.headerFill ? ` fill="#${layout.headerFill}"` : ` fill="none"`;
        const weight = isHeader && layout.headerBold !== false ? ' font-weight="bold"' : "";
        const family = layout.fontFamily ? ` font-family="${esc(cssFamily(layout.fontFamily))}"` : "";
        const color = isHeader ? (layout.headerColor ?? "000000") : (layout.bodyColor ?? "000000");
        const style = {
          family: layout.fontFamily || undefined,
          size: (isHeader ? layout.headerSize : layout.bodySize) ?? 10,
          weight: isHeader && layout.headerBold !== false ? 700 : 400,
        };
        const out = row.map((cell, ci) => {
          const cw = widths[ci] - 2 * padPx;
          const lines = wrapCell(String(cell ?? ""), Math.max(8, cw), style);
          const align = el.table?.columnAlign?.[ci] ?? "left";
          const tx = align === "right" ? xs[ci] + widths[ci] - padPx : align === "center" ? xs[ci] + widths[ci] / 2 : xs[ci] + padPx;
          const anchor = align === "right" ? ' text-anchor="end"' : align === "center" ? ' text-anchor="middle"' : "";
          const texts = lines.map((ln, li) =>
            `<text x="${tx.toFixed(1)}" y="${(cy + padPx + size * (li + 1)).toFixed(1)}"${anchor} font-size="${size.toFixed(1)}" fill="#${color}"${family}${weight}>${esc(ln)}</text>`).join("");
          return `<rect x="${xs[ci].toFixed(1)}" y="${cy.toFixed(1)}" width="${widths[ci].toFixed(1)}" height="${(rh * 96).toFixed(1)}"${fill} stroke="${grid}"/>${texts}`;
        }).join("");
        // An emphasised row carries an accent bar at its left edge.
        const bar = el.table?.emphasisRows?.includes(ri) && layout.emphasisColor
          ? `<rect x="${x.toFixed(1)}" y="${(cy + 2).toFixed(1)}" width="${(0.06 * 96).toFixed(1)}" height="${Math.max(1, rh * 96 - 4).toFixed(1)}" fill="#${layout.emphasisColor}"/>`
          : "";
        cy += rh * 96;
        return out + bar;
      }).join("");
      return `<g data-el="${esc(el.id)}"${lockedAttr(el)}${refAttr(el)}>${cells}</g>`;
    }
    case "group":
      return `<g data-el="${esc(el.id)}"${lockedAttr(el)}${refAttr(el)}>${(el.group?.children ?? []).map((c) => elementSvg({ ...c, x: c.x + el.x, y: c.y + el.y }, opts)).join("")}</g>`;
    default:
      return "";
  }
}

// A picture someone cropped, turned over, rounded or outlined.
function dressedPicture(pic, src, x, y, w, h) {
  const n = (v) => v.toFixed(1), r = ((pic.radius ?? 0) * Math.min(w, h)) / 2;
  let at = { x, y, w, h }, keep = `xMidYMid ${pic.fit === "contain" ? "meet" : "slice"}`;
  if (pic.crop) {
    const win = cropWindow(pic.crop, w, h);
    at = { w: w / win.w, h: h / win.h };
    at.x = x - win.x * at.w; at.y = y - win.y * at.h; keep = "none";
  }
  // The name says what the clip is, so the same picture drawn twice on a
  // page (the slide and its thumbnail) shares it and two never clash.
  const id = `clip-${[x, y, w, h, r].map((v) => Math.round(v * 10)).join("-")}`;
  const flip = pic.flipH || pic.flipV ? ` transform="translate(${n(pic.flipH ? 2 * x + w : 0)} ${n(pic.flipV ? 2 * y + h : 0)}) scale(${pic.flipH ? -1 : 1} ${pic.flipV ? -1 : 1})"` : "";
  const box = `x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" rx="${n(r)}"`;
  return `<clipPath id="${id}"><rect ${box}/></clipPath><g clip-path="url(#${id})"><image${flip} x="${n(at.x)}" y="${n(at.y)}" width="${n(at.w)}" height="${n(at.h)}" preserveAspectRatio="${keep}" href="${esc(src)}"><title>${esc(pic.alt || "image")}</title></image></g><rect data-box="" ${box} fill="none" pointer-events="none"/>${pic.stroke ? `<rect ${box} fill="none" stroke="#${pic.stroke}" stroke-width="${pt2px(pic.strokeWidth ?? 2).toFixed(1)}"/>` : ""}`;
}

function backgroundSvg(scene, opts = {}) {
  // Canonical background layering, shared with the PPTX renderer:
  // flat fallback fill, then the plate asset, then native decor in
  // declared order. Decor sits above the image on both projections so
  // a scene carrying both can never hide its dressing in one of them.
  const parts = [`<rect width="100%" height="100%" fill="#${scene.background.fill}"/>`];
  // Adapter-resolved plate asset above the flat ground (which stays
  // as the paint for transparent pixels and for viewers that cannot
  // load the image) and below decor and content.
  if (scene.background.image) {
    parts.push(`<image x="0" y="0" width="${(scene.width * IN).toFixed(0)}" height="${(scene.height * IN).toFixed(0)}" preserveAspectRatio="xMidYMid slice" href="${esc(imageSrc(scene.background.image.src, opts))}"/>`);
  }
  for (const d of scene.background.decor ?? []) {
    const fill = `#${d.fill}`;
    const op = d.fillAlpha !== undefined && d.fillAlpha < 1 ? ` fill-opacity="${d.fillAlpha}"` : "";
    const x = d.x * IN;
    const y = d.y * IN;
    const w = d.w * IN;
    const h = d.h * IN;
    if (d.shape === "ellipse") {
      parts.push(`<ellipse cx="${(x + w / 2).toFixed(1)}" cy="${(y + h / 2).toFixed(1)}" rx="${(w / 2).toFixed(1)}" ry="${(h / 2).toFixed(1)}" fill="${fill}"${op}/>`);
    } else {
      parts.push(`<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" fill="${fill}"${op}/>`);
    }
  }
  return parts.join("");
}

// Project images are stored once and referenced as `asset:<sha256>`; the
// browser fetches them from the asset route, which checks ownership.
// Server-side callers that rasterize pass their own resolver.
export const ASSET_ROUTE = "/api/v2/assets/";
let placed = (hash) => `${ASSET_ROUTE}${hash}`;
/** For a page that keeps its pictures somewhere else. */
export const placeAssets = (address) => { placed = address; };
/** Where a browser finds a picture: a stored one by its address, any other as it is. */
export const pictureAddress = (src) => String(src ?? "").replace(/^asset:([0-9a-f]{64})$/, (_all, hash) => placed(hash));
function imageSrc(src, opts) {
  const match = /^asset:([0-9a-f]{64})$/.exec(src);
  if (!match) return src;
  return opts.assetUrl ? opts.assetUrl(match[1]) ?? "" : placed(match[1]);
}

export function sceneToSvg(scene, opts = {}) {
  // Hidden elements are preserved in the scene and omitted from
  // the projection — never deleted, never rasterized.
  const els = [...scene.elements].filter((el) => el.hidden !== true).sort((a, b) => a.z - b.z).map((el) => elementSvg(el, opts)).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${(scene.width * IN).toFixed(0)}" height="${(scene.height * IN).toFixed(0)}" viewBox="0 0 ${(scene.width * IN).toFixed(0)} ${(scene.height * IN).toFixed(0)}">${backgroundSvg(scene, opts)}${els}</svg>`;
}

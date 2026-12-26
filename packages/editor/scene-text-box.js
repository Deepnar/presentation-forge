// The box words are typed into when a textarea cannot show them: lines of
// different sizes or colours, bullets, a bold word. Each paragraph is a line in
// its own style, so nothing on the slide jumps when it is opened. It answers to
// `value` and `select()` like a textarea, which is all the edit session asks.
import { paragraphStylesDiffer, paragraphsToDraft } from "./scene-text.js";
import { listMark } from "../model/commands.ts";
import { ASCENT, TEXT_INSET_PX } from "./scene-svg.js";
import { cssFamily } from "../core/text-run.ts";

const px = (pt) => (pt * 96) / 72;
const several = (p) => (p.runs ?? []).length > 1;

export const needsStyledBox = (paragraphs) => paragraphStylesDiffer(paragraphs)
  || paragraphs.some((p) => p.bullet || p.numbered || several(p));

function dress(node, run, scale) {
  node.style.fontSize = `${(px(run.size ?? 13) * scale).toFixed(2)}px`;
  node.style.color = `#${String(run.color ?? "111111").replace(/^#/, "")}`;
  node.style.fontFamily = run.family ? cssFamily(run.family) : "";
  node.style.fontWeight = run.bold || (run.weight ?? 400) >= 600 ? "bold" : String(run.weight ?? 400);
  node.style.fontStyle = run.italic ? "italic" : "normal";
  node.style.letterSpacing = run.tracking ? `${(px(run.tracking) * scale).toFixed(2)}px` : "normal";
}

// What a line says. A lone <br> only holds an empty line open.
function lineText(line) {
  let text = "";
  const walk = (node) => {
    if (node.nodeType === 3) text += node.data;
    else if (node.nodeName === "BR") text += "\n";
    else node.childNodes.forEach(walk);
  };
  walk(line);
  return text.replace(/\n$/, "").replace(/\u00a0/g, " ");
}

export function styledTextBox(doc, paragraphs, { scale = 1, valign = "top" } = {}) {
  const rich = paragraphs.some(several);
  const box = doc.createElement("div");
  box.setAttribute("contenteditable", "true");
  box.setAttribute("role", "textbox");
  box.setAttribute("aria-multiline", "true");
  box.setAttribute("aria-label", "Text");
  Object.assign(box.style, { display: "flex", flexDirection: "column", whiteSpace: "pre-wrap", overflowWrap: "break-word", overflow: "visible", cursor: "text",
    justifyContent: valign === "middle" ? "center" : valign === "bottom" ? "flex-end" : "flex-start" });

  const slot = (i) => paragraphs[Math.min(i, paragraphs.length - 1)];
  const lines = () => [...box.childNodes].filter((n) => n.nodeName === "DIV");
  // A line takes the style of its place, as the saved text will
  // (buildUpdatedParagraphs). Words of several styles keep their own.
  function dressLines() {
    const all = lines();
    all.forEach((line, i) => {
      const p = slot(i), run = p.runs?.[0] ?? {};
      if (!rich || !line.style.fontSize) dress(line, run, scale);
      line.style.lineHeight = String(run.line ?? 1.35);
      line.style.textAlign = p.align ?? "left";
      line.style.flex = "none";
      line.style.margin = "0";
      // The slide steps down by the height of the line above; a page shares the
      // difference between two sizes. Without this the words under a large
      // number move up when they are opened.
      const size = px(run.size ?? 13), tall = size * (run.line ?? 1.35);
      const above = slot(i - 1)?.runs?.[0], was = px(above?.size ?? 13), wasTall = was * (above?.line ?? 1.35);
      const step = i ? (wasTall - tall) / 2 + 0.35 * (was - size) + (p.spaceBefore ? px(p.spaceBefore) : 0)
        : valign === "top" ? TEXT_INSET_PX + size * ASCENT - tall / 2 - 0.35 * size : 0;
      line.style.marginTop = `${(step * scale).toFixed(2)}px`;
      const mark = listMark(all.map((_, k) => slot(k)), i);
      line.style.display = mark ? "list-item" : "block";
      line.style.listStyle = mark ? `inside ${JSON.stringify(mark)}` : "none";
      // Two lines joined by Backspace: the browser gives the second its old look.
      if (!rich) line.querySelectorAll("span,font").forEach((n) => n.removeAttribute("style"));
    });
  }
  function fill(text) {
    const same = text === paragraphsToDraft(paragraphs);
    box.replaceChildren(...text.split("\n").map((words, i) => {
      const line = doc.createElement("div");
      if (same && rich) {
        for (const run of slot(i).runs) {
          if (!run.text) continue;
          const span = doc.createElement("span");
          dress(span, run, scale);
          span.textContent = run.text;
          line.append(span);
        }
      } else if (words) line.append(doc.createTextNode(words));
      if (!line.childNodes.length) line.append(doc.createElement("br"));
      return line;
    }));
    dressLines();
  }
  function caretToEnd() {
    const at = doc.getSelection?.(), last = lines().at(-1);
    if (!at || !last) return;
    at.selectAllChildren(last);
    at.collapseToEnd();
  }

  Object.defineProperty(box, "value", {
    get: () => lines().map(lineText).join("\n"),
    set: (text) => fill(String(text ?? "")),
  });
  // The place in the box that stands at this character of `value`.
  function placeOf(offset) {
    let left = Math.max(0, offset);
    const all = lines();
    for (const [i, line] of all.entries()) {
      const words = lineText(line).length;
      if (left > words && i < all.length - 1) { left -= words + 1; continue; }
      const walk = doc.createTreeWalker(line, 4);
      let node = null;
      while (walk.nextNode()) {
        node = walk.currentNode;
        if (left <= node.data.length) return [node, left];
        left -= node.data.length;
      }
      return node ? [node, node.data.length] : [line, 0];
    }
    return [box, 0];
  }
  box.setSelectionRange = (start, end = start) => doc.getSelection?.()?.setBaseAndExtent(...placeOf(start), ...placeOf(end));
  box.select = () => doc.getSelection?.()?.selectAllChildren(box);
  box.addEventListener("input", () => {
    // Everything deleted, a browser drops the last line with it.
    if ([...box.childNodes].some((n) => n.nodeName !== "DIV") || !box.childNodes.length) {
      fill([...box.childNodes].map(lineText).filter((t, i, all) => t || all.length === 1).join("\n"));
      caretToEnd();
    } else dressLines();
  });
  // Looks are changed with the toolbar, never by a browser's own shortcut.
  box.addEventListener("beforeinput", (ev) => { if (String(ev.inputType).startsWith("format")) ev.preventDefault(); });
  for (const kind of ["paste", "drop"]) {
    box.addEventListener(kind, (ev) => {
      const words = (ev.clipboardData ?? ev.dataTransfer)?.getData("text/plain");
      ev.preventDefault();
      if (words) doc.execCommand("insertText", false, words.replace(/\r\n?/g, "\n"));
    });
  }
  fill(paragraphsToDraft(paragraphs));
  return box;
}

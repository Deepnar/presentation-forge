// The right-click menu on the slide: what PowerPoint, Slides and Canva put
// under the pointer, each with its picture and its keys, so none of it needs
// a toolbar button to be found. On an empty part it is about the slide.
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { MOD } from "../lib/shortcuts.js";
import { BackwardIcon, BrushIcon, CopyIcon, DownloadIcon, DuplicateIcon, EyeIcon, EyeOffIcon, ForwardIcon, GroupIcon, LayoutIcon, LockIcon, NotesIcon, PasteIcon, PlusIcon, ImageIcon, SelectIcon, ShrinkIcon, ToBackIcon, ToFrontIcon, TrashIcon, CutIcon } from "./icons.jsx";

// 16px glyphs: a bar for the line being aligned to, blocks for the boxes.
const G = {
  left: <><path d="M2 1v14" /><rect x="4" y="3" width="9" height="4" /><rect x="4" y="9" width="6" height="4" /></>,
  center: <><path d="M8 1v14" /><rect x="3" y="3" width="10" height="4" /><rect x="5" y="9" width="6" height="4" /></>,
  right: <><path d="M14 1v14" /><rect x="3" y="3" width="9" height="4" /><rect x="6" y="9" width="6" height="4" /></>,
  top: <><path d="M1 2h14" /><rect x="3" y="4" width="4" height="9" /><rect x="9" y="4" width="4" height="6" /></>,
  middle: <><path d="M1 8h14" /><rect x="3" y="3" width="4" height="10" /><rect x="9" y="5" width="4" height="6" /></>,
  bottom: <><path d="M1 14h14" /><rect x="3" y="3" width="4" height="9" /><rect x="9" y="6" width="4" height="6" /></>,
  x: <><path d="M1 2v12M15 2v12" /><rect x="3" y="5" width="3" height="6" /><rect x="10" y="5" width="3" height="6" /></>,
  y: <><path d="M2 1h12M2 15h12" /><rect x="5" y="3" width="6" height="3" /><rect x="5" y="10" width="6" height="3" /></>,
};
const ALIGN = [["left", "Align left"], ["center", "Align centre"], ["right", "Align right"], ["top", "Align top"], ["middle", "Align middle"], ["bottom", "Align bottom"]];

function Glyph({ name }) {
  return (
    <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden="true">{G[name]}</svg>
  );
}

export default function StageMenu({ at, count, locked = false, kind = null, hidden = false, lastSlide = false, held = false, canDownload = false, overflowing, grouped, canPaste, canPasteStyle = false, onAction, onClose }) {
  const ref = useRef(null);
  // Kept on screen: near an edge it opens up or left of the pointer.
  const [place, setPlace] = useState({ left: at.x, top: at.y });
  useLayoutEffect(() => {
    const { offsetWidth: w, offsetHeight: h } = ref.current;
    setPlace({ left: Math.max(8, Math.min(at.x, innerWidth - w - 8)), top: Math.max(8, at.y + h + 8 > innerHeight ? Math.min(at.y - h, innerHeight - h - 8) : at.y) });
  }, [at.x, at.y]);
  useEffect(() => {
    const away = (e) => { if (!ref.current?.contains(e.target)) onClose(); };
    const key = (e) => {
      if (e.key === "Escape") { e.stopPropagation(); onClose(); return; }
      const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
      if (!step || !ref.current) return;
      e.preventDefault(); e.stopPropagation();
      const list = [...ref.current.querySelectorAll("button:not(:disabled)")];
      list[(list.indexOf(document.activeElement) + step + list.length) % list.length]?.focus();
    };
    document.addEventListener("pointerdown", away, true);
    document.addEventListener("keydown", key, true);
    window.addEventListener("blur", onClose);
    ref.current?.querySelector("button:not(:disabled)")?.focus();
    return () => {
      document.removeEventListener("pointerdown", away, true);
      document.removeEventListener("keydown", key, true);
      window.removeEventListener("blur", onClose);
    };
  }, [onClose]);

  const run = (type, arg) => { onAction(type, arg); onClose(); };
  const item = (label, type, Icon, hint = null, { disabled = false, danger = false } = {}) => (
    <button type="button" role="menuitem" data-stage-action={type} disabled={disabled} onClick={() => run(type)} className={`stage-item ${danger ? "text-danger" : ""}`}>
      <Icon className="h-4 w-4 flex-none" /><span className="flex-1">{label}</span>{hint && <kbd>{hint}</kbd>}
    </button>
  );
  const rule = <div role="separator" className="my-1 h-px bg-line" />;
  const glyph = (name, label, type) => (
    <button key={name} type="button" role="menuitem" title={label} aria-label={label} data-stage-action={`${type}:${name}`} onClick={() => run(type, name)}
      className="grid h-8 w-8 place-items-center rounded-md text-fg-muted transition-colors hover:bg-hover hover:text-fg focus:bg-hover focus:outline-none">
      <Glyph name={name} />
    </button>
  );
  const styled = count === 1 && (kind === "text" || kind === "shape");

  return (
    <div ref={ref} role="menu" aria-label={count > 0 ? "What is selected" : "This slide"} data-stage-menu
      style={{ position: "fixed", ...place, zIndex: 60 }}
      className="pop-menu max-h-[calc(100dvh-1rem)] w-64 overflow-y-auto"
      onContextMenu={(e) => e.preventDefault()}>
      {locked ? item("Unlock", "unlock", LockIcon) : count > 0 ? (
        <>
          {item("Cut", "cut", CutIcon, `${MOD}X`)}
          {item("Copy", "copy", CopyIcon, `${MOD}C`)}
          {styled && item("Copy style", "copyStyle", BrushIcon, `${MOD}Shift+C`)}
          {item("Paste", "paste", PasteIcon, `${MOD}V`, { disabled: !canPaste })}
          {canPasteStyle && item("Paste style", "pasteStyle", BrushIcon, `${MOD}Shift+V`)}
          {item("Duplicate", "duplicate", DuplicateIcon, `${MOD}D`)}
          {item("Delete", "delete", TrashIcon, "Del")}
          {overflowing && <>{rule}{item("Shrink text to fit", "shrink", ShrinkIcon)}</>}
          {kind === "image" && <>{rule}{item("Describe the picture", "describe", ImageIcon)}{item("Make it the background", "pictureBehind", ToBackIcon)}</>}
          {(count >= 2 || grouped) && rule}
          {count >= 2 && item("Group", "group", GroupIcon, `${MOD}G`)}
          {grouped && item("Ungroup", "ungroup", GroupIcon, `${MOD}Shift+G`)}
          {rule}
          {item("Bring to front", "front", ToFrontIcon)}
          {count === 1 && item("One step forward", "forward", ForwardIcon)}
          {count === 1 && item("One step back", "backward", BackwardIcon)}
          {item("Send to back", "back", ToBackIcon)}
          {rule}
          <div role="group" aria-label="Align" className="flex flex-wrap px-1">
            {ALIGN.map(([name, label]) => glyph(name, label, "align"))}
            {count >= 3 && glyph("x", "Distribute across", "distribute")}
            {count >= 3 && glyph("y", "Distribute down", "distribute")}
          </div>
          {rule}
          {item("Lock in place", "lock", LockIcon)}
        </>
      ) : (
        <>
          {item("Paste", "paste", PasteIcon, `${MOD}V`, { disabled: !canPaste })}
          {item("Select all", "selectAll", SelectIcon, `${MOD}A`)}
          {rule}
          {item("Add a slide after this", "slideNew", PlusIcon)}
          {item("Copy this slide", "slideCopy", CopyIcon)}
          {item("Duplicate this slide", "slideDuplicate", DuplicateIcon)}
          {item("Change the layout", "slideLayout", LayoutIcon)}
          {item("Speaker notes", "slideNotes", NotesIcon)}
          {item(hidden ? "Show when presenting" : "Hide when presenting", "slideHide", hidden ? EyeIcon : EyeOffIcon)}
          {item(held ? "Unlock everything here" : "Lock everything here", "slideLock", LockIcon)}
          {canDownload && item("Save as a picture", "slidePicture", DownloadIcon)}
          {rule}
          {item("Delete this slide", "slideDelete", TrashIcon, null, { disabled: lastSlide, danger: true })}
        </>
      )}
    </div>
  );
}

// One slide in the strip beside the stage, and the menu of what can be done with it.

import { IconButton } from "./ui.jsx";
import * as I from "./icons.jsx";
import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { sceneToSvg } from "../../../../packages/editor/scene-svg.js";

// The rail's mark for a slide with text that does not fit: a small amber
// triangle on the thumbnail, its count in the tooltip — a glance, not a
// sentence.
function OverflowMark({ count, cut }) {
  const label = [count && `Text doesn't fit in ${count} ${count === 1 ? "box" : "boxes"}`, cut && `Words were left out in ${cut} ${cut === 1 ? "place" : "places"}`].filter(Boolean).join(". ");
  return (
    <span data-overflow-mark={count || undefined} data-held-thumb={cut || undefined} title={label} aria-label={label} role="img"
      style={{ position: "absolute", top: 4, right: 4, zIndex: 1, display: "grid", placeItems: "center", width: 18, height: 18, borderRadius: 9, background: "var(--color-panel)", boxShadow: "0 1px 2px rgba(0,0,0,0.35)", pointerEvents: "auto" }}>
      <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true"><path d="M8 1.5 15 14H1z" fill="#d97706" /><path d="M8 6v4" stroke="#fff" strokeWidth="1.6" strokeLinecap="round" /><circle cx="8" cy="12" r="0.9" fill="#fff" /></svg>
    </span>
  );
}

export function Thumb({ scene, number, displayLabel, active, selected, fresh = false, overflow = 0, cut = 0, onPick, onMenu, onDragStart, onDragOver, onDrop, onDragEnd, onMoveKey, menu }) {
  // The drawing is remade only when its slide changes, not on every zoom.
  const svg = useMemo(() => ({ __html: sceneToSvg(scene, { wrapText: true }) }), [scene]);
  const node = useRef(null);
  useEffect(() => { if (active) node.current?.scrollIntoView({ block: "nearest" }); }, [active]);
  return (
    <div ref={node} data-row className={`film-row ${fresh ? "film-new" : ""}`}>
      <span aria-hidden="true" className={`w-6 shrink-0 pt-0.5 text-right text-caption tabular-nums transition-colors ${active ? "font-semibold text-fg" : "text-fg-faint"}`}>{number}</span>
      <div className="relative min-w-0 flex-1">
        {overflow + cut > 0 && <OverflowMark count={overflow} cut={cut} />}
        {scene.hidden && <span title="Hidden when presenting" data-hidden-slide className="absolute left-1.5 top-1.5 z-10 grid h-6 w-6 place-items-center rounded-full bg-fg text-panel"><I.EyeOffIcon className="h-3.5 w-3.5" /></span>}
        <button type="button" draggable={onDragStart ? true : undefined}
          onClick={onPick} onContextMenu={(e) => { e.preventDefault(); onMenu?.(); }}
          onDragStart={onDragStart} onDragOver={onDragOver} onDrop={onDrop} onDragEnd={onDragEnd} onKeyDown={onMoveKey}
          aria-current={active ? "true" : undefined}
          aria-label={`${displayLabel ?? `Slide ${scene.id}`}${active ? " (active)" : ""}${selected ? " (selected)" : ""}`}
          data-thumb={scene.id} data-thumb-selected={selected ? "true" : undefined}
          className={`film-thumb ${scene.hidden ? "film-hidden" : ""}`} dangerouslySetInnerHTML={svg} />
        {onMenu && (
          <IconButton size="sm" label={`${displayLabel ?? `Slide ${scene.id}`} menu`} title="More" icon={I.MoreIcon} data-thumb-menu={scene.id} aria-expanded={Boolean(menu)}
            onClick={(e) => { e.stopPropagation(); onMenu(); }} className="reveal absolute! bottom-1.5 right-1.5 h-7! w-7! bg-panel! shadow-[var(--shadow-card)]" />
        )}
        {menu}
      </div>
    </div>
  );
}

// What can be done with one slide. Deleting asks nothing: Undo brings the
// slide back, and says so.
export function SlideMenu({ scene, up = false, isLast, canPaste = false, onCopy, onPaste, onPicture = null, onDuplicate, onSaveLayout, onDelete, onDetach, onHide, onClose }) {
  const node = useRef(null);
  useEffect(() => {
    const away = (e) => { if (!node.current?.contains(e.target) && !e.target.closest?.("[data-thumb-menu]")) onClose(); };
    const key = (e) => { if (e.key === "Escape") { e.stopPropagation(); onClose(); } };
    document.addEventListener("pointerdown", away, true); document.addEventListener("keydown", key, true);
    if (!up) node.current?.scrollIntoView({ block: "nearest" });
    return () => { document.removeEventListener("pointerdown", away, true); document.removeEventListener("keydown", key, true); };
  }, [onClose, up]);
  // The strip along the bottom scrolls, so its menu stands above it, free of it.
  useLayoutEffect(() => {
    const n = node.current;
    if (!up || !n.showPopover) return;
    const at = n.parentElement.getBoundingClientRect();
    n.showPopover();
    n.style.left = `${Math.max(8, Math.min(at.left, innerWidth - n.offsetWidth - 8))}px`;
    n.style.bottom = `${innerHeight - at.top + 8}px`;
  }, [up]);
  const item = "flex w-full items-center rounded-sm px-2.5 py-2 text-left text-sm text-fg transition-colors hover:bg-hover disabled:opacity-40";
  return (
    <div ref={node} data-slide-menu={scene.id} popover={up ? "manual" : undefined} className={`pop-menu ${up ? "slide-menu-up" : "absolute -left-6 right-0 top-full z-10 mt-1"}`} onClick={(e) => e.stopPropagation()}>
      <button type="button" data-copy-slide onClick={onCopy} className={item}>Copy slide</button>
      {canPaste && <button type="button" data-paste-slide onClick={onPaste} className={item}>Paste after it</button>}
      <button type="button" onClick={onDuplicate} className={item}>Duplicate slide</button>
      {onPicture && <button type="button" data-slide-picture onClick={onPicture} className={item}>Save as a picture</button>}
      {onSaveLayout && <button type="button" data-save-layout onClick={onSaveLayout} className={item}>Save as layout</button>}
      {scene.layoutState !== "detached" && <button type="button" data-detach onClick={onDetach} title="New layouts and themes leave it as you made it" className={item}>Keep as I made it</button>}
      <button type="button" data-hide-slide onClick={() => onHide(!scene.hidden)} className={item}>{scene.hidden ? "Show when presenting" : "Hide when presenting"}</button>
      <button type="button" data-delete-slide disabled={isLast} title={isLast ? "A presentation needs one slide" : undefined} onClick={onDelete} className={`${item} text-danger!`}>Delete slide</button>
    </div>
  );
}

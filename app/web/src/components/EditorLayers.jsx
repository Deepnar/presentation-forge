// Everything on the slide as a list, front to back. Every row is the
// authoritative element, selection is the viewer's own, and a group's
// children select their group. Hidden rows have to be shown again before they
// can be selected.
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { applyCollapse, elementLabel, flattenLayers } from "../../../../packages/editor/scene-text.js";
import { sceneToSvg } from "../../../../packages/editor/scene-svg.js";
import { ChevronIcon, EyeIcon, EyeOffIcon, LockIcon, UnlockIcon } from "./icons.jsx";
import { IconButton } from "./ui.jsx";

// The thing itself, small, on the colour of its slide.
function Picture({ element: el, fill }) {
  const svg = useMemo(() => {
    if (![el.x, el.y, el.w, el.h].every(Number.isFinite)) return null;
    // A line has no height of its own, and a wide box is all edge without some.
    const pad = 0.15, w = Math.max(el.w, 0.1) + pad * 2, h = Math.max(el.h, 0.1) + pad * 2;
    try {
      const page = { width: 13.333, height: 7.5, background: { fill }, elements: [{ ...el, hidden: false }] };
      return sceneToSvg(page, { wrapText: true }).replace(/viewBox="[^"]*"/, `viewBox="${(el.x - pad) * 96} ${(el.y - pad) * 96} ${w * 96} ${h * 96}"`);
    } catch { return null; }
  }, [el, fill]);
  return <span aria-hidden="true" className="layer-picture" style={{ background: `#${fill}` }} dangerouslySetInnerHTML={{ __html: svg ?? "" }} />;
}

export default function EditorLayers({ slide, selectedIds, onSelect, onToggle, onRange, onReorder, onMove, onLock, onHide, diagnostics = true }) {
  const [collapsed, setCollapsed] = useState(() => new Set());
  const rowRefs = useRef(new Map()), held = useRef(null), tops = useRef(new Map());
  // { id, side } of the row the held one would land beside.
  const [drop, setDrop] = useState(null);
  const byId = useMemo(() => {
    const map = new Map();
    const walk = (els) => { for (const el of els ?? []) { map.set(el.id, el); walk(el.group?.children); } };
    walk(slide?.elements);
    return map;
  }, [slide]);
  const rows = useMemo(() => applyCollapse(flattenLayers(slide?.elements, 0, null, [], true), collapsed), [slide, collapsed]);
  const selectedSet = useMemo(() => new Set(selectedIds ?? []), [selectedIds]);
  useLayoutEffect(() => {
    if (selectedIds?.length) rowRefs.current.get(selectedIds[0])?.scrollIntoView?.({ block: "nearest" });
  }, [selectedIds, slide?.id]);
  // A row that changed its place glides there instead of jumping.
  useLayoutEffect(() => {
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches, now = new Map();
    for (const [id, n] of rowRefs.current) {
      now.set(id, n.offsetTop);
      const from = tops.current.get(id);
      if (!calm && from !== undefined && from !== n.offsetTop) n.animate([{ translate: `0 ${from - n.offsetTop}px` }, { translate: "0 0" }], { duration: 220, easing: "cubic-bezier(.2,.8,.2,1)" });
    }
    tops.current = now;
  }, [rows]);
  const side = (e) => { const r = e.currentTarget.getBoundingClientRect(); return e.clientY - r.top < r.height / 2 ? "above" : "below"; };
  function land(e, id) {
    const moved = held.current; held.current = null; setDrop(null);
    if (!moved) return;
    e.preventDefault();
    if (moved === id) return;
    const order = slide.elements.map((el) => el.id).filter((x) => x !== moved), at = order.indexOf(id);
    if (at >= 0) onMove?.(moved, at + (side(e) === "above" ? 1 : 0));
  }
  if (!slide?.elements?.length) return <p data-layers-empty className="text-sm text-fg-muted">This slide is empty.</p>;
  const fold = (id, shut) => setCollapsed((prev) => { const next = new Set(prev); if (shut ?? !next.has(id)) next.add(id); else next.delete(id); return next; });
  return (
    <div data-layers role="listbox" aria-label="Layers" aria-multiselectable="true" className="-mx-2 space-y-0.5">
      {rows.map((row) => {
        if (!byId.has(row.id)) return null;
        const parent = row.parentId ? byId.get(row.parentId) : null;
        const label = diagnostics ? row.id : row.label;
        const parentLabel = diagnostics ? parent?.id : parent ? elementLabel(parent) : null;
        const selected = selectedSet.has(row.id), under = parent && selectedSet.has(parent.id);
        const shut = collapsed.has(row.id);
        return (
          <div key={row.id} ref={(n) => { if (n) rowRefs.current.set(row.id, n); else rowRefs.current.delete(row.id); }}
            draggable={row.depth === 0 && Boolean(onMove)} data-layer-drop={drop?.id === row.id ? drop.side : undefined} data-layer-held={held.current === row.id && drop ? "" : undefined}
            onDragStart={(e) => { held.current = row.id; e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", row.label); }}
            onDragOver={(e) => { if (!held.current || row.depth !== 0) return; e.preventDefault(); const to = side(e); if (drop?.id !== row.id || drop.side !== to) setDrop({ id: row.id, side: to }); }}
            onDrop={(e) => land(e, row.id)} onDragEnd={() => { held.current = null; setDrop(null); }}
            role="option" aria-selected={selected} data-row data-layer={row.id} data-layer-selected={selected ? "true" : undefined} data-layer-kind={row.kind}
            onKeyDown={(e) => {
              if (e.altKey && (e.key === "ArrowUp" || e.key === "ArrowDown")) { e.preventDefault(); onReorder?.(row.id, e.key === "ArrowUp" ? 1 : -1); }
              else if ((e.key === "ArrowLeft" || e.key === "ArrowRight") && row.kind === "group") { e.preventDefault(); fold(row.id, e.key === "ArrowLeft"); }
            }}
            style={{ paddingLeft: 4 + row.depth * 16 }}
            className={`relative flex min-h-9 items-center rounded-md pr-1 ${selected ? "bg-hover" : under ? "bg-sunken" : "hover:bg-hover"} ${row.hidden ? "text-fg-faint" : "text-fg"}`}>
            {row.kind === "group" && (
              <button type="button" aria-label={shut ? `Expand ${label}` : `Collapse ${label}`} aria-expanded={!shut} onClick={() => fold(row.id)} className="grid h-7 w-6 place-items-center text-fg-muted">
                <ChevronIcon className={`h-3.5 w-3.5 transition-transform ${shut ? "" : "rotate-90"}`} />
              </button>
            )}
            <button type="button" title={row.hidden ? "Hidden: show it to select it" : parent ? `In group ${parentLabel}: selects the group` : `Select ${label}`}
              onClick={(e) => { if (row.hidden) return; if (e.shiftKey) onRange?.(row.id); else if (e.ctrlKey || e.metaKey) onToggle?.(row.id); else onSelect?.(row.id); }}
              className={`flex min-w-0 flex-1 items-center gap-2.5 px-1.5 py-1.5 text-left text-sm ${selected ? "font-medium" : ""}`}>
              <Picture element={byId.get(row.id)} fill={slide.background?.fill ?? "FFFFFF"} />
              <span className="min-w-0 truncate">{row.label}{row.locked ? " · locked" : ""}{row.hidden ? " · hidden" : ""}</span>
            </button>
            <span className="layer-tools">
            {row.depth === 0 && (
              <span className="reveal flex">
                <IconButton size="sm" label={`Bring ${label} forward`} icon={ChevronIcon} className="w-6! [&>svg]:-rotate-90" onClick={() => onReorder?.(row.id, 1)} />
                <IconButton size="sm" label={`Send ${label} backward`} icon={ChevronIcon} className="w-6! [&>svg]:rotate-90" onClick={() => onReorder?.(row.id, -1)} />
              </span>
            )}
            <IconButton size="sm" label={row.locked ? `Unlock ${label}` : `Lock ${label}`} title={row.locked ? "Unlock" : "Lock"} icon={row.locked ? LockIcon : UnlockIcon} className={`w-7! ${row.locked ? "" : "reveal"}`} onClick={() => onLock?.(row.id, !row.locked)} />
            <IconButton size="sm" label={row.hidden ? `Show ${label}` : `Hide ${label}`} title={row.hidden ? "Show" : "Hide"} icon={row.hidden ? EyeOffIcon : EyeIcon} className={`w-7! ${row.hidden ? "" : "reveal"}`} onClick={() => onHide?.(row.id, !row.hidden)} />
            </span>
          </div>
        );
      })}
    </div>
  );
}

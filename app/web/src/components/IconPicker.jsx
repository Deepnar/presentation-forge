// Every line icon a slide can hold, found by looking or by word.
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ICON_DATA } from "../../../../packages/core/icons.generated.ts";
import { SearchField } from "./ui.jsx";

export const LineIcon = ({ name, className = "h-6 w-6" }) => <svg viewBox="0 0 24 24" aria-hidden="true" className={className} fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round"><path d={ICON_DATA[name].d} /></svg>;
export const ICON_LIST = Object.entries(ICON_DATA).map(([name, icon]) => ({ name, ...icon }));
const GROUPS = [...new Set(ICON_LIST.map((i) => i.group))];

// `at` is the opening button's rect: the picker is placed against the
// window, because the toolbar scrolls sideways and would clip it.
export default function IconPicker({ at, label = "Insert an icon", chosen, onPick, onClose }) {
  const ref = useRef(null), [query, setQuery] = useState("");
  useEffect(() => {
    const away = (e) => { if (!ref.current?.contains(e.target)) onClose(); };
    const key = (e) => { if (e.key === "Escape") { e.stopPropagation(); onClose(); } };
    document.addEventListener("pointerdown", away, true);
    document.addEventListener("keydown", key, true);
    ref.current?.querySelector("input")?.focus();
    return () => { document.removeEventListener("pointerdown", away, true); document.removeEventListener("keydown", key, true); };
  }, [onClose]);
  const found = useMemo(() => {
    const want = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    return ICON_LIST.filter((i) => { const said = `${i.label} ${i.words}`.toLowerCase(); return want.every((w) => said.includes(w)); });
  }, [query]);
  const wide = 344, high = 420, view = typeof window === "undefined" ? { innerWidth: 1e4, innerHeight: 1e4 } : window;
  // Rendered into the body: an ancestor's transform (the page transition)
  // would otherwise make "fixed" relative to it.
  return createPortal(
    <div ref={ref} role="dialog" aria-label={label} data-icon-picker
      style={{ position: "fixed", left: Math.max(8, Math.min(at?.left ?? 8, view.innerWidth - wide - 8)), top: Math.max(8, Math.min((at?.bottom ?? 48) + 6, view.innerHeight - high - 8)), width: `min(${wide}px, calc(100vw - 1rem))`, maxHeight: high, zIndex: 60 }}
      className="pop-menu flex flex-col p-0!">
      <div className="p-2"><SearchField label="Search icons" value={query} onChange={setQuery} /></div>
      <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-2">
        {GROUPS.map((group) => {
          const some = found.filter((i) => i.group === group);
          return some.length > 0 && (
            <section key={group} aria-label={group}>
              <h3 className="px-1.5 pb-1 pt-2 text-caption text-fg-faint">{group}</h3>
              <div className="grid grid-cols-7">
                {some.map((i) => <button key={i.name} type="button" title={i.label} aria-label={i.label} aria-pressed={chosen ? chosen === i.name : undefined} data-icon={i.name} onClick={() => { onPick(i.name); onClose(); }} className="icon-pick"><LineIcon name={i.name} className="h-5 w-5" /></button>)}
              </div>
            </section>
          );
        })}
        {!found.length && <p className="py-8 text-center text-ui text-fg-muted">Nothing by that name</p>}
      </div>
    </div>,
    document.body,
  );
}

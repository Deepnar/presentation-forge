// Other ways to lay out the current slide, drawn as thumbnails. The
// server compiles them from the slide's intent with the person's work
// carried across; picking one replaces the slide in one undoable step.
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Skeleton } from "./ui.jsx";
import { sceneToSvg } from "../../../../packages/editor/scene-svg.js";

const WHY = {
  detached: "This slide is your own, so it has no other layouts.",
  "no-intent": "This slide was not made from the deck's content, so it has no other layouts.",
  fixed: "This kind of slide has one layout.",
};

function Choices({ options, kind, columns, onPick, onClose }) {
  return (
    <div className={`settle grid ${columns}`}>
      {options.map((o) => (
        <button key={o.key} type="button" {...{ [`data-${kind}-option`]: o.key }} aria-pressed={o.current ? "true" : "false"}
          onClick={() => { if (!o.current) onPick(o); onClose(); }}
          className="lift theme-card text-left text-ui">
          <span aria-hidden="true" className="thumb block bg-white" dangerouslySetInnerHTML={{ __html: sceneToSvg(o.scene, { wrapText: true }) }} />
          <span className={`mt-1.5 block ${o.current ? "font-semibold text-fg" : "text-fg-muted"}`}>{o.label}{o.current && <span className="sr-only"> · current</span>}</span>
        </button>
      ))}
    </div>
  );
}

// `at` is the opening button's rect (the toolbar scrolls sideways and
// would clip a child). `load` returns { options, pictures, reason }.
export default function LayoutPicker({ at, load, onPick, onClose }) {
  const ref = useRef(null);
  const [state, setState] = useState({ busy: true, options: [], pictures: [], reason: null, error: null });
  useEffect(() => {
    let live = true;
    load().then((out) => { if (live) setState({ busy: false, options: out.options ?? [], pictures: out.pictures ?? [], reason: out.reason ?? null, error: null }); })
      .catch((err) => { if (live) setState({ busy: false, options: [], pictures: [], reason: null, error: err.message }); });
    return () => { live = false; };
  }, [load]);
  useEffect(() => {
    const away = (e) => { if (!ref.current?.contains(e.target)) onClose(); };
    const key = (e) => { if (e.key === "Escape") { e.stopPropagation(); onClose(); } };
    document.addEventListener("pointerdown", away, true);
    document.addEventListener("keydown", key, true);
    return () => { document.removeEventListener("pointerdown", away, true); document.removeEventListener("keydown", key, true); };
  }, [onClose]);
  useEffect(() => { if (!state.busy) ref.current?.querySelector("button[aria-pressed=false]")?.focus(); }, [state.busy]);
  const width = Math.min(440, window.innerWidth - 16);
  const left = Math.max(8, Math.min(at?.left ?? 8, (typeof window !== "undefined" ? window.innerWidth : 1e4) - width - 8));
  const only = !state.busy && !state.error && state.options.length <= 1 && state.pictures.length <= 1;
  return createPortal(
    <div ref={ref} role="dialog" aria-label="Slide layout" data-layout-picker
      style={{ position: "fixed", left, top: (at?.bottom ?? 48) + 4, width, zIndex: 60 }}
      className="pop-menu max-h-[70vh] overflow-y-auto p-3!">
      {state.busy && <div role="status" aria-label="Laying out" className="grid grid-cols-2 gap-3">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="aspect-video" />)}</div>}
      {state.error && <div role="alert" className="p-2 text-ui text-danger">{state.error}</div>}
      {only && <div className="p-2 text-sm text-fg-muted">{WHY[state.reason] ?? "No other layout fits this slide's content."}</div>}
      {!state.busy && state.pictures.length > 1 && (
        <section aria-labelledby="layout-picture">
          <h3 id="layout-picture" className="mb-2 text-ui font-semibold">Picture</h3>
          <Choices options={state.pictures} kind="picture" columns="grid-cols-5 gap-2" onPick={onPick} onClose={onClose} />
        </section>
      )}
      {!state.busy && state.options.length > 1 && (
        <section aria-label="Layouts" className={state.pictures.length > 1 ? "mt-4 border-t border-line pt-4" : ""}>
          <Choices options={state.options} kind="layout" columns="grid-cols-2 gap-3" onPick={onPick} onClose={onClose} />
        </section>
      )}
    </div>,
    document.body,
  );
}

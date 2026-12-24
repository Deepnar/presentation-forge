// Rulers on the slide's top and left edges, the guides pulled out of them, and
// the margins. What is drawn here is also what a moved thing catches on.
import { useEffect, useMemo, useRef, useState } from "react";
import { CM, rulerSteps, settle } from "../lib/guides.js";

const IN = 96;
export const RULER = 20;
const cm = (inches) => (inches * CM).toFixed(1);

function Ruler({ axis, length, scale, span, onPull }) {
  const long = length * IN * scale, px = (IN / CM) * scale, { major, minor } = rulerSteps(px);
  const { path, marks } = useMemo(() => {
    let path = ""; const marks = [];
    for (let i = 0; i * minor * px <= long + 0.5; i++) {
      const at = i * minor, p = (at * px).toFixed(1), whole = Math.abs(at / major - Math.round(at / major)) < 1e-6;
      const from = whole ? RULER - 8 : RULER - 4;
      path += axis === "x" ? `M${p} ${from}V${RULER}` : `M${from} ${p}H${RULER}`;
      if (whole && at > 0 && at * px < long - 8) marks.push(Math.round(at));
    }
    return { path, marks };
  }, [axis, long, px, major, minor]);
  const size = axis === "x" ? { width: long, height: RULER } : { width: RULER, height: long };
  return (
    <svg data-ruler={axis} className={`ruler ruler-${axis}`} {...size} onPointerDown={(e) => onPull(e, axis === "x" ? "y" : "x", null)}>
      <title>{axis === "x" ? "Drag down for a guide" : "Drag across for a guide"}</title>
      {span && <rect className="ruler-span" {...(axis === "x" ? { x: span[0] * IN * scale, width: (span[1] - span[0]) * IN * scale, height: RULER } : { y: span[0] * IN * scale, height: (span[1] - span[0]) * IN * scale, width: RULER })} />}
      <path d={path} />
      {marks.map((n) => axis === "x"
        ? <text key={n} x={n * px} y={9} textAnchor="middle">{n}</text>
        : <text key={n} transform={`translate(9 ${n * px}) rotate(-90)`} textAnchor="middle">{n}</text>)}
    </svg>
  );
}

export default function EditorGuides({ width, height, scale, rulers, margins = null, guides, onGuides, span }) {
  const layer = useRef(null);
  const [held, setHeld] = useState(null); // { axis, index, at }: index null while it is new
  const now = useRef(held); now.current = held;
  const long = { x: width, y: height };

  function pull(event, axis, index) {
    if (event.button !== 0) return;
    event.preventDefault(); event.stopPropagation();
    setHeld({ axis, index, at: index === null ? -1 : guides[axis][index] });
  }
  useEffect(() => {
    if (!held) return undefined;
    const move = (e) => {
      const r = layer.current.getBoundingClientRect(), raw = (held.axis === "x" ? e.clientX - r.left : e.clientY - r.top) / (IN * scale);
      setHeld((h) => h && { ...h, at: e.altKey ? raw : settle(raw, long[h.axis], 6 / (IN * scale)) });
    };
    const drop = () => {
      const { axis, index, at } = now.current, list = guides[axis].filter((_, i) => i !== index);
      // Let go off the slide, a guide is gone: the way back out is the way in.
      if (at >= 0 && at <= long[axis] && !list.some((n) => Math.abs(n - at) < 0.01)) list.push(at);
      setHeld(null); onGuides({ ...guides, [axis]: list });
    };
    const key = (e) => { if (e.key === "Escape") { e.stopPropagation(); setHeld(null); } };
    addEventListener("pointermove", move); addEventListener("pointerup", drop); addEventListener("pointercancel", drop); addEventListener("keydown", key, true);
    return () => { removeEventListener("pointermove", move); removeEventListener("pointerup", drop); removeEventListener("pointercancel", drop); removeEventListener("keydown", key, true); };
  }, [Boolean(held), scale, guides]);

  function nudge(event, axis, index) {
    const by = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[event.key];
    const gone = event.key === "Delete" || event.key === "Backspace";
    if (!by && !gone) return;
    event.preventDefault(); event.stopPropagation();
    const at = Math.min(long[axis], Math.max(0, guides[axis][index] + (by ?? 0) * (event.shiftKey ? 1 : 0.1) / CM));
    onGuides({ ...guides, [axis]: gone ? guides[axis].filter((_, i) => i !== index) : guides[axis].map((n, i) => (i === index ? at : n)) });
  }
  const place = (axis, at) => (axis === "x" ? { left: at * IN * scale } : { top: at * IN * scale });
  const shown = ["x", "y"].flatMap((axis) => guides[axis].map((at, index) => ({ axis, index, at: held?.axis === axis && held.index === index ? held.at : at })));
  if (held?.index === null) shown.push(held);

  return (
    <>
      {rulers && <div className="rulers" style={{ inset: `-${RULER}px 0 0 -${RULER}px` }}>
        <Ruler axis="x" length={width} scale={scale} span={span && [span.x, span.x + span.w]} onPull={pull} />
        <Ruler axis="y" length={height} scale={scale} span={span && [span.y, span.y + span.h]} onPull={pull} />
      </div>}
      <div ref={layer} data-guides className="guide-layer">
        {margins && <div data-margins className="slide-margins" style={{ left: margins.x[0] * IN * scale, top: margins.y[0] * IN * scale, width: (margins.x[1] - margins.x[0]) * IN * scale, height: (margins.y[1] - margins.y[0]) * IN * scale }} />}
        {shown.map(({ axis, index, at }) => (
          <div key={`${axis}${index ?? "new"}`} data-guide={axis} role="slider" tabIndex={0} aria-orientation={axis === "x" ? "horizontal" : "vertical"} aria-label={axis === "x" ? "Guide, from the left" : "Guide, from the top"}
            aria-valuemin={0} aria-valuemax={Number(cm(long[axis]))} aria-valuenow={Number(cm(at))} aria-valuetext={`${cm(at)} centimetres`}
            className={`guide guide-${axis}`} style={{ ...place(axis, at), opacity: at < 0 || at > long[axis] ? 0.35 : undefined }}
            onPointerDown={(e) => pull(e, axis, index)} onKeyDown={(e) => nudge(e, axis, index)}>
            {held && held.axis === axis && held.index === index && <span className="guide-at">{at < 0 || at > long[axis] ? "Let go to remove" : `${cm(at)} cm`}</span>}
          </div>
        ))}
      </div>
    </>
  );
}

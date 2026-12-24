// Something being made, shown being made: a page, a slide, notes or sources
// drawing themselves, with the step it is on and how long it has run. The
// drawing only says "at work"; the steps beside it are the real ones.
import { useEffect, useRef, useState } from "react";
import { CheckIcon } from "./icons.jsx";
import { Button, Elapsed } from "./ui.jsx";

const Lines = ({ widths, from = 0 }) => widths.map((w, i) => <i key={i} style={{ width: `${w}%`, "--n": from + i }} />);
const Bars = ({ from }) => <span className="scene-bars" style={{ "--n": from }}>{[45, 80, 60, 100].map((h, i) => <b key={i} style={{ height: `${h}%`, "--n": from + i }} />)}</span>;

const SCENES = {
  page: (turn, words) => <>
    <p className="scene-words">{words}</p>
    <Lines from={1} widths={[[100, 96, 99, 62], [97, 100, 94, 71], [99, 95, 100, 48]][turn % 3]} />
    {turn % 3 === 1 && <Bars from={5} />}
    <i className="scene-sub" style={{ width: "38%", "--n": 5 }} /><Lines from={6} widths={[98, 93, 100, 96, 55]} />
    <i className="scene-sub" style={{ width: "46%", "--n": 11 }} /><Lines from={12} widths={[95, 100, 68]} />
  </>,
  slide: (turn, words) => <>
    <p className="scene-words">{words}</p>
    <div className="scene-body">
      <div>{turn % 3 === 1 ? [0, 1, 2].map((i) => <u key={i} style={{ "--n": 1 + i }} />) : <Lines from={1} widths={[92, 78, 86, 60]} />}</div>
      {turn % 3 === 2 ? <u style={{ "--n": 4 }} /> : turn % 3 === 0 && <Bars from={3} />}
    </div>
  </>,
  notes: (turn, words) => <>
    <u style={{ "--n": 0 }} /><p className="scene-words">{words}</p>
    <Lines from={1} widths={[[100, 94, 97, 58], [96, 100, 73, 40]][turn % 2]} />
  </>,
  sources: () => [0, 1, 2].map((i) => <div key={i} className="scene-row" style={{ "--n": i * 2 }}><u style={{ "--n": i * 2 }} /><div><Lines from={i * 2} widths={[[64, 92], [48, 84], [72, 66]][i]} /></div></div>),
};

/** The drawing alone. `words` are written at its top; a list takes turns. */
export function Scene({ kind = "page", words = "", className = "" }) {
  const [turn, setTurn] = useState(0), all = [words].flat().filter(Boolean);
  const next = useRef(null);
  useEffect(() => () => clearTimeout(next.current), []);
  // The next sheet comes once this one is full, however slowly it is drawn.
  function drawn(e) {
    if (e.currentTarget.getAnimations({ subtree: true }).some((a) => a.playState === "running")) return;
    clearTimeout(next.current); next.current = setTimeout(() => setTurn((n) => n + 1), 900);
  }
  const now = all.length ? all[turn % all.length] : "";
  return <div aria-hidden="true" className={`scene scene-${kind} ${className}`}><div key={`${turn}:${now}`} className="scene-sheet" onAnimationEnd={drawn}>{SCENES[kind](turn, now)}</div></div>;
}

/** `steps` are named in order and `at` is the one under way; `share` is how
 *  far along it is, from 0 to 1, when that is known. */
export default function Making({ kind = "page", label, words, steps = null, at = 0, share = null, large = false, onStop = null }) {
  return (
    <section data-making={kind} aria-label="Work under way" className={`making arrive ${large ? "making-large" : ""}`}>
      <Scene kind={kind} words={words} />
      <div className="making-said">
        <div className="flex min-h-8 items-center gap-3">
          <p role="status" key={label} className="arrive min-w-0 flex-1 text-sm font-medium text-fg">{label}</p>
          <Elapsed />
          {onStop && <Button size="sm" variant="outline" onClick={onStop}>Stop</Button>}
        </div>
        {steps ? (
          <ol className="run-slides">{steps.map((name, i) => <li key={name} data-now={i === at || undefined} data-done={i < at || undefined}><span className="run-mark">{i < at ? <CheckIcon className="h-3.5 w-3.5" /> : i + 1}</span>{name}</li>)}</ol>
        ) : <div aria-hidden="true" className={`run-bar ${share === null ? "run-bar-open" : ""}`}><span style={share === null ? undefined : { transform: `scaleX(${share})` }} /></div>}
      </div>
    </section>
  );
}

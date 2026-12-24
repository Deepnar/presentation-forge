// The deck on the whole screen: things come in on their turn, slides follow
// with their movement, and what helps while speaking — a pointer, a pen, a
// clock, and a second window with the notes and what is next.
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { sceneToSvg } from "../../../../packages/editor/scene-svg.js";
import { ENTRANCE_MS, TRANSITION_MS, buildSteps } from "../../../../packages/model/motion.ts";
import * as I from "./icons.jsx";
import { IconButton } from "./ui.jsx";

const still = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const FROM = { fade: { opacity: 0 }, rise: { opacity: 0, translate: "0 5%" }, wipe: { clipPath: "inset(0 100% 0 0)" } };
const TO = { fade: {}, rise: {}, wipe: { clipPath: "inset(0 0 0 0)" } };
const PEN = "#ff4d1c";

const speakerRoot = (node) => { node?.focus(); };

// One slide, its moving parts shown up to `step`.
const Picture = memo(function Picture({ scene, step, plays = true, late = 0 }) {
  const root = useRef(null), before = useRef(null);
  const html = useMemo(() => ({ __html: sceneToSvg(scene, { wrapText: true, links: true, paragraphs: true }) }), [scene]);
  const steps = useMemo(() => buildSteps(scene.elements), [scene]);
  useLayoutEffect(() => {
    const was = before.current; before.current = step;
    const all = [steps.arrival, ...steps.clicks], running = [];
    const now = was === null ? 0 : step === was + 1 ? step : -1;
    all.forEach((cues, n) => cues.forEach(({ id, effect, delay, line }) => {
      const nodes = [...(root.current?.querySelectorAll(`[data-el="${CSS.escape(id)}"]${line === undefined ? "" : ` [data-p="${line}"]`}`) ?? [])];
      for (const node of nodes) node.style.visibility = n <= step ? "" : "hidden";
      if (!plays || n !== now || n > step || still()) return;
      for (const node of nodes) running.push(node.animate([FROM[effect], TO[effect]], { duration: ENTRANCE_MS, delay: delay + (was === null ? late : 0), easing: "cubic-bezier(0.22, 1, 0.36, 1)", fill: "backwards" }));
    }));
    return () => running.forEach((a) => a.cancel());
  }, [steps, step, plays, late, html]);
  return <div ref={root} className="present-picture" dangerouslySetInnerHTML={html} />;
});

const path = (line) => line.map(([x, y], i) => `${i ? "L" : "M"}${(x * 1600).toFixed(1)} ${(y * 900).toFixed(1)}`).join("") + (line.length === 1 ? "h.1" : "");
const Ink = ({ lines }) => (
  <svg data-present-ink viewBox="0 0 1600 900" aria-hidden="true" className="present-ink">
    {lines.map((line, i) => <path key={i} d={path(line)} fill="none" stroke={PEN} strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />)}
  </svg>
);

const clock = (ms) => { const s = Math.max(0, Math.floor(ms / 1000)), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60; return `${h ? `${h}:${String(m).padStart(2, "0")}` : m}:${String(s % 60).padStart(2, "0")}`; };

// How long the talk has run; a press starts it over.
function Clock({ from, onRestart, className = "" }) {
  const [, tick] = useState(0);
  useEffect(() => { const t = setInterval(() => tick((n) => n + 1), 1000); return () => clearInterval(t); }, []);
  return <button type="button" title="Time so far. Press to start again" aria-label="Start the clock again" data-present-clock onClick={onRestart} className={`press rounded-full px-2 tabular-nums ${className}`}>{clock(Date.now() - from)}</button>;
}

// A window of its own for the person speaking, dressed like this one.
function openSpeakerWindow() {
  const win = window.open("", "forge-speaker", "popup,width=1100,height=700");
  if (!win) return null;
  const doc = win.document;
  doc.title = "Speaker view";
  doc.head.querySelectorAll("style, link").forEach((n) => n.remove());
  for (const sheet of document.querySelectorAll('style, link[rel="stylesheet"]')) {
    const copy = doc.importNode(sheet, true);
    if (sheet.href) copy.href = sheet.href;
    doc.head.append(copy);
  }
  doc.documentElement.lang = "en";
  doc.documentElement.dataset.theme = "dark";
  doc.body.replaceChildren();
  doc.body.className = "speaker-body";
  return win;
}

export default function PresentView({ scenes, start, arriving = false, shownFrom, onFullScreen, onClose }) {
  const count = (i) => buildSteps(scenes[i].elements).clicks.length;
  const [at, setAt] = useState(() => {
    const from = shownFrom(start, -1), turn = arriving && from !== start && !still() ? scenes[start].transition ?? null : null;
    return { index: start, step: 0, turn, from: turn ? from : null };
  });
  const [notes, setNotes] = useState(false), [dark, setDark] = useState(false), [tool, setTool] = useState(null);
  const [ink, setInk] = useState({}), [since, setSince] = useState(() => Date.now());
  const [speaker, setSpeaker] = useState(null), [refused, setRefused] = useState(false), [size, setSize] = useState(1.25);
  const [idle, setIdle] = useState(false);
  const root = useRef(null), dots = useRef(new Set()), drawing = useRef(false), touch = useRef(null), waiting = useRef(0);
  const scene = scenes[at.index], lines = ink[scene.id] ?? [];

  const goTo = useCallback((index, step = 0) => { setDark(false); setAt((a) => (index === a.index ? { ...a, step, turn: null, from: null } : { index, step, turn: null, from: null })); }, []);
  const next = () => {
    setDark(false);
    if (at.step < count(at.index)) return setAt({ ...at, step: at.step + 1 });
    const index = shownFrom(at.index, 1);
    if (index !== at.index) setAt({ index, step: 0, turn: still() ? null : scenes[index].transition ?? null, from: at.index });
  };
  const back = () => {
    setDark(false);
    if (at.step > 0) return setAt({ ...at, step: at.step - 1 });
    const index = shownFrom(at.index, -1);
    if (index !== at.index) goTo(index, count(index));
  };
  // The slide that is leaving stays only while it moves.
  useEffect(() => {
    if (!at.turn) return undefined;
    const t = setTimeout(() => setAt((a) => (a.turn ? { ...a, turn: null, from: null } : a)), TRANSITION_MS + 60);
    return () => clearTimeout(t);
  }, [at.turn, at.index]);

  const wake = () => { setIdle(false); clearTimeout(waiting.current); waiting.current = setTimeout(() => setIdle(true), 2600); };
  useEffect(() => { root.current?.focus({ preventScroll: true }); wake(); return () => clearTimeout(waiting.current); }, []);
  const win = useRef(null);
  useEffect(() => () => win.current?.close(), []);
  useEffect(() => {
    if (!speaker) return undefined;
    const gone = () => { win.current = null; setSpeaker(null); };
    speaker.addEventListener("pagehide", gone);
    return () => speaker.removeEventListener("pagehide", gone);
  }, [speaker]);
  const toggleSpeaker = () => {
    if (win.current) { win.current.close(); win.current = null; setSpeaker(null); return; }
    const opened = openSpeakerWindow();
    setRefused(!opened);
    win.current = opened; setSpeaker(opened);
    opened?.focus();
  };

  const pick = (name) => { setTool((t) => (t === name ? null : name)); };
  const clear = () => setInk((all) => ({ ...all, [scene.id]: [] }));
  const close = () => onClose(at.index);
  const onKey = (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.target.closest?.("input")) return;
    const pressing = e.target.closest?.("button, a") && [" ", "Enter"].includes(e.key);
    const act = {
      Escape: () => (tool ? setTool(null) : close()), ArrowRight: next, ArrowDown: next, PageDown: next, " ": next, Enter: next, ArrowLeft: back, ArrowUp: back, PageUp: back, Backspace: back,
      Home: () => goTo(shownFrom(-1, 1)), End: () => goTo(shownFrom(scenes.length, -1)),
      n: () => setNotes((v) => !v), f: onFullScreen, b: () => setDark((v) => !v), l: () => pick("pointer"), p: () => pick("pen"), e: clear, s: toggleSpeaker,
    }[e.key.length === 1 ? e.key.toLowerCase() : e.key];
    if (!act || pressing) return;
    e.preventDefault(); act();
  };

  // The pointer and the pen work on the slide in either window.
  const place = (e) => { const b = e.currentTarget.getBoundingClientRect(); return [(e.clientX - b.left) / b.width, (e.clientY - b.top) / b.height]; };
  const point = (spot) => { for (const d of dots.current) { d.style.opacity = spot ? 1 : 0; if (spot) { d.style.left = `${spot[0] * 100}%`; d.style.top = `${spot[1] * 100}%`; } } };
  const dot = (node) => { if (!node) return undefined; dots.current.add(node); return () => dots.current.delete(node); };
  const surface = {
    onPointerDown: (e) => {
      if (e.button !== 0) return;
      if (tool === "pen") { e.currentTarget.setPointerCapture(e.pointerId); drawing.current = true; const spot = place(e); setInk((all) => ({ ...all, [scene.id]: [...(all[scene.id] ?? []), [spot]] })); }
      else touch.current = e.pointerType === "mouse" ? null : [e.clientX, e.clientY];
    },
    onPointerMove: (e) => {
      const spot = place(e);
      if (tool === "pointer") point(spot);
      else if (drawing.current) setInk((all) => { const own = all[scene.id] ?? []; return { ...all, [scene.id]: [...own.slice(0, -1), [...(own.at(-1) ?? []), spot]] }; });
    },
    onPointerUp: () => { drawing.current = false; }, onPointerCancel: () => { drawing.current = false; touch.current = null; }, onPointerLeave: () => point(null),
    onClick: (e) => {
      if (tool === "pen" || e.target.closest("a")) return;
      const from = touch.current; touch.current = null;
      if (from && e.clientX - from[0] > 40) back(); else next();
    },
    onTouchEnd: (e) => {
      const from = touch.current, end = e.changedTouches[0];
      if (tool || !from || Math.abs(end.clientX - from[0]) < 40) return;
      e.preventDefault(); touch.current = null;
      if (end.clientX > from[0]) back(); else next();
    },
  };
  const tools = (
    <>
      <IconButton label="Pointer" title="Pointer (L)" icon={I.PointerIcon} on={tool === "pointer"} onClick={() => pick("pointer")} />
      <IconButton label="Pen" title="Pen (P)" icon={I.PencilIcon} on={tool === "pen"} onClick={() => pick("pen")} />
      {lines.length > 0 && <IconButton label="Clear the drawing" title="Clear the drawing (E)" icon={I.EraserIcon} onClick={clear} />}
    </>
  );
  const steppers = (
    <>
      <IconButton label="Previous slide" icon={I.ChevronIcon} className="[&>svg]:rotate-180" onClick={back} />
      <span aria-live="polite" data-present-count className="min-w-14 text-center text-sm tabular-nums">{at.index + 1} / {scenes.length}</span>
      <IconButton label="Next slide" icon={I.ChevronIcon} onClick={next} />
    </>
  );
  const after = shownFrom(at.index, 1);
  const words = scene.notes || <span className="opacity-55">No notes for this slide.</span>;

  return (
    <div data-present role="dialog" aria-modal="true" aria-label={`Presenting slide ${at.index + 1} of ${scenes.length}`} tabIndex={-1} ref={root}
      data-idle={idle && !notes ? "" : undefined} data-tool={tool ?? undefined} onKeyDown={onKey} onPointerMove={wake} onPointerDown={wake} onFocus={wake} className="present">
      <div className="present-stage" {...surface}>
        {at.turn && at.from !== null && <div key={scenes[at.from].id} data-leave={at.turn} className="present-slide"><Picture scene={scenes[at.from]} step={Infinity} plays={false} /></div>}
        <div key={scene.id} data-present-slide data-enter={at.turn ?? undefined} className="present-slide"><Picture scene={scene} step={at.step} late={at.turn ? TRANSITION_MS : 0} /></div>
        <Ink lines={lines} />
        {tool === "pointer" && <i ref={dot} aria-hidden="true" className="present-dot" />}
      </div>
      {dark && <button type="button" data-present-dark aria-label="Show the slide again" onClick={() => setDark(false)} className="absolute inset-0 bg-black" />}
      {notes && <div data-present-notes aria-label="Speaker notes" className="present-notes arrive">{words}</div>}
      {refused && <p role="alert" className="present-word arrive">The browser stopped the second window. Allow pop-ups for this site, then try again.</p>}
      <div className="present-bar">
        {steppers}
        <span className="tool-rule" />
        {tools}
        <IconButton label={notes ? "Hide notes" : "Show notes"} title={`${notes ? "Hide notes" : "Show notes"} (N)`} icon={I.NotesIcon} on={notes} onClick={() => setNotes((v) => !v)} />
        <IconButton label="Speaker view" title="Speaker view in a second window (S)" icon={I.ScreenIcon} on={Boolean(speaker)} className="max-sm:hidden" onClick={toggleSpeaker} />
        <Clock from={since} onRestart={() => setSince(Date.now())} className="text-sm" />
        <IconButton label="Full screen" title="Full screen (F)" icon={I.FullScreenIcon} onClick={onFullScreen} />
        <IconButton label="Exit presentation" title="Exit (Esc)" icon={I.CloseIcon} onClick={close} />
      </div>
      {speaker && createPortal(
        <div data-speaker className="speaker" data-tool={tool ?? undefined} tabIndex={-1} ref={speakerRoot}>
          <div className="speaker-now">
            <div className="present-stage" {...surface}>
              <div key={scene.id} className="present-slide"><Picture scene={scene} step={at.step} plays={false} /></div>
              <Ink lines={lines} />
              {tool === "pointer" && <i ref={dot} aria-hidden="true" className="present-dot" />}
            </div>
            <div className="speaker-foot">
              <div className="present-bar">{steppers}<span className="tool-rule" />{tools}</div>
              <Clock from={since} onRestart={() => setSince(Date.now())} className="text-2xl font-medium" />
            </div>
          </div>
          <div className="speaker-side">
            <p className="text-sm opacity-60">{at.step < count(at.index) ? `${count(at.index) - at.step} more to come on this slide` : after === at.index ? "This is the last slide" : "Next"}</p>
            {after !== at.index && <div data-speaker-next className="present-slide"><Picture key={scenes[after].id} scene={scenes[after]} step={Infinity} plays={false} /></div>}
            <div className="flex items-center justify-between text-sm"><span className="opacity-60">Notes</span>
              <span className="flex"><IconButton label="Smaller notes" icon={I.MinusIcon} onClick={() => setSize((s) => Math.max(0.875, s - 0.125))} /><IconButton label="Larger notes" icon={I.PlusIcon} onClick={() => setSize((s) => Math.min(2.5, s + 0.125))} /></span></div>
            <div data-speaker-notes className="speaker-notes" style={{ fontSize: `${size}rem` }}>{words}</div>
          </div>
        </div>, speaker.document.body)}
    </div>
  );
}

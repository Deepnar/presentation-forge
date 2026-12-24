// The one place a colour is chosen: the theme's, the deck's, its pictures', a
// plain set, any other by eye, by name or by code.
import { createContext, useContext, useEffect, useId, useRef, useState } from "react";
import { fromHsv, hexFrom, named, pictureColours, PLAIN, toHsv } from "../lib/colours.js";
import { DropperIcon } from "./icons.jsx";
import { IconButton, SearchField } from "./ui.jsx";

// { theme: [hex], deck: [hex], pictures: [address] }, for whatever is open.
export const ColourSources = createContext({ theme: [], deck: [], pictures: [] });

const Swatches = ({ title, colours, value, onPick }) => (
  <section aria-label={title} className="mt-4">
    <h4 className="mb-2 text-ui font-medium text-fg-muted">{title}</h4>
    <div className="colour-swatches">
      {colours.map((c) => {
        const { hex, name = `#${hex}` } = typeof c === "string" ? { hex: c } : c;
        return <button key={hex} type="button" data-colour={hex} aria-label={name} title={name} aria-pressed={hex === value} onClick={() => onPick(hex)} style={{ background: `#${hex}` }} className="colour-dot" />;
      })}
    </div>
  </section>
);

// Left to right the colour gets fuller, bottom to top lighter.
function Any({ value, onPick }) {
  const [hsv, setHsv] = useState(() => toHsv(value)), held = useRef(false), at = useRef(hsv);
  useEffect(() => { if (fromHsv(at.current) !== value) { at.current = toHsv(value); setHsv(at.current); } }, [value]);
  const move = (next) => { at.current = { ...at.current, ...next }; setHsv(at.current); };
  const send = () => onPick(fromHsv(at.current));
  const point = (e) => {
    const r = e.currentTarget.getBoundingClientRect(), part = (n) => Math.min(1, Math.max(0, n));
    move({ s: part((e.clientX - r.left) / r.width), v: 1 - part((e.clientY - r.top) / r.height) });
  };
  return (
    <div className="mt-4">
      <div role="slider" tabIndex={0} aria-label="Strength and lightness" aria-valuenow={Math.round(hsv.s * 100)} aria-valuetext={`#${fromHsv(hsv)}`} data-colour-field className="colour-field" style={{ "--hue": `hsl(${hsv.h} 100% 50%)` }}
        onPointerDown={(e) => { held.current = true; e.currentTarget.setPointerCapture(e.pointerId); point(e); }} onPointerMove={(e) => { if (held.current) point(e); }}
        onPointerUp={() => { held.current = false; send(); }} onPointerCancel={() => { held.current = false; }}
        onKeyDown={(e) => {
          const by = { ArrowLeft: { s: -0.02 }, ArrowRight: { s: 0.02 }, ArrowUp: { v: 0.02 }, ArrowDown: { v: -0.02 } }[e.key];
          if (!by) return;
          e.preventDefault();
          move(Object.fromEntries(Object.entries(by).map(([k, d]) => [k, Math.min(1, Math.max(0, at.current[k] + d))])));
        }} onKeyUp={(e) => { if (e.key.startsWith("Arrow")) send(); }}>
        <span style={{ left: `${hsv.s * 100}%`, top: `${100 - hsv.v * 100}%`, background: `#${fromHsv(hsv)}` }} />
      </div>
      <input type="range" aria-label="Colour" min={0} max={359} value={Math.round(hsv.h)} onChange={(e) => move({ h: Number(e.target.value) })} onPointerUp={send} onKeyUp={send} className="hue-slide" />
    </div>
  );
}

function Panel({ value, onPick, children }) {
  const { theme, deck, pictures } = useContext(ColourSources);
  const [typed, setTyped] = useState(""), [taken, setTaken] = useState([]);
  useEffect(() => { let live = true; Promise.all(pictures.slice(0, 4).map(pictureColours)).then((all) => { if (live) setTaken([...new Set(all.flat())].slice(0, 14)); }); return () => { live = false; }; }, [pictures.join()]);
  const code = hexFrom(typed), found = code ? [{ hex: code }] : named(typed), set = { value, onPick };
  const rest = deck.filter((hex) => !theme.includes(hex));
  return (
    <>
      <div className="flex items-center gap-1.5">
        <SearchField value={typed} onChange={setTyped} label="Colour name or code" placeholder={`#${value}`} data-colour-code onKeyDown={(e) => { if (e.key === "Enter" && found[0]) { e.preventDefault(); onPick(found[0].hex); setTyped(""); } }} />
        {typeof EyeDropper !== "undefined" && <IconButton label="Take a colour from the screen" icon={DropperIcon} onClick={() => new EyeDropper().open().then((r) => { const hex = hexFrom(r.sRGBHex); if (hex) onPick(hex); }).catch(() => {})} />}
      </div>
      {typed.trim() ? (found.length ? <Swatches title={code ? "This colour" : "By name"} colours={found.slice(0, 28)} {...set} /> : <p className="py-6 text-center text-sm text-fg-muted">No colour by that name. Try “blue” or “#1E88E5”.</p>) : (
        <>
          {children}
          {theme.length > 0 && <Swatches title="Theme" colours={theme} {...set} />}
          {rest.length > 0 && <Swatches title="In this deck" colours={rest} {...set} />}
          {taken.length > 0 && <Swatches title="From your pictures" colours={taken} {...set} />}
          <Any {...set} />
          <Swatches title="Plain colours" colours={PLAIN} {...set} />
        </>
      )}
    </>
  );
}

// The round button that shows a colour and opens the panel. `children` go at
// the panel's top: what else can be said of this one colour.
export default function ColourInput({ label, value, onCommit, className = "", children = null }) {
  const id = useId(), panel = useRef(null), [open, setOpen] = useState(false), now = value.replace("#", "").toUpperCase();
  useEffect(() => { const n = panel.current, on = (e) => setOpen(e.newState === "open"); n.addEventListener("beforetoggle", on); return () => n.removeEventListener("beforetoggle", on); }, []);
  return (
    <>
      <button type="button" popoverTarget={id} aria-haspopup="dialog" aria-label={label} title={label} data-colour-value={now} style={{ background: `#${now}` }} className={`swatch-input ${className}`} />
      <div ref={panel} id={id} popover="auto" role="dialog" aria-label={label} data-colour-panel className="colour-panel" onKeyDown={(e) => { if (e.key !== "Escape") e.stopPropagation(); }}>
        {open && <Panel value={now} onPick={(hex) => { if (hex !== now) onCommit(hex); }}>{children}</Panel>}
      </div>
    </>
  );
}

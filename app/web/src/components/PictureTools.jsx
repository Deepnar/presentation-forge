// What a chosen picture looks like on its slide, and the window it is
// cropped in.
import { useEffect, useRef, useState } from "react";
import { pictureAddress as address } from "../../../../packages/editor/scene-svg.js";
import ColourInput from "./ColourPanel.jsx";
import { NumberInput, Row, Slide } from "./EditorFormat.jsx";
import { CropIcon, FlipHIcon, FlipVIcon, SwapTonesIcon } from "./icons.jsx";
import { Button, Dialog, IconButton, Segmented, Toggle } from "./ui.jsx";

const cell = "h-8 rounded-sm border border-line-strong bg-field px-2 text-ui text-fg outline-none";

export function PicturePanel({ element, onChange, onCrop, onReplace, onDescribe, onTurn, busy }) {
  const pic = element.image ?? {}, has = Boolean(pic.src);
  return (
    <section data-picture-panel={element.id} aria-label="Picture">
      <h3 className="text-sm font-semibold text-fg">Picture</h3>
      <div className="mb-2 mt-2 flex flex-wrap gap-1.5">
        <Button size="sm" variant="outline" onClick={onReplace}>{has ? "Replace" : "Choose a picture"}</Button>
        {has && <Button size="sm" variant="outline" data-crop onClick={onCrop}><CropIcon className="h-4 w-4" />Crop</Button>}
        {has && <Button size="sm" variant="outline" onClick={onDescribe}>Describe</Button>}
      </div>
      {has && <Row label="Flip">
        <IconButton size="sm" label="Flip left to right" icon={FlipHIcon} on={pic.flipH === true} onClick={() => onChange({ flipH: pic.flipH ? null : true })} />
        <IconButton size="sm" label="Flip upside down" icon={FlipVIcon} on={pic.flipV === true} onClick={() => onChange({ flipV: pic.flipV ? null : true })} />
      </Row>}
      {has && <Row label="Swap black and white"><Button size="sm" variant="outline" data-turn-colours loading={busy} onClick={onTurn}><SwapTonesIcon className="h-4 w-4" />Swap</Button></Row>}
      <Slide label="Round corners" value={Math.round((pic.radius ?? 0) * 100)} min={0} max={100} step={1} shown={(v) => `${v}%`} onCommit={(v) => onChange({ radius: v ? v / 100 : null })} />
      <Row label="Outline"><Toggle label="Picture outline" checked={Boolean(pic.stroke)} onChange={(on) => onChange(on ? { stroke: "333333", strokeWidth: 2 } : { stroke: null, strokeWidth: null })} /></Row>
      {pic.stroke && <Row label="Colour and width">
        <ColourInput label="Picture outline colour" value={`#${pic.stroke}`} onCommit={(c) => onChange({ stroke: c.replace(/^#/, "").toUpperCase() })} />
        <NumberInput label="Picture outline width" value={pic.strokeWidth ?? 2} min={0.5} max={40} onCommit={(strokeWidth) => onChange({ strokeWidth })} className={`${cell} w-14`} />
      </Row>}
    </section>
  );
}

const SHAPES = [["free", "Free"], ["own", "Original"], ["1", "Square"], [String(16 / 9), "16:9"], [String(4 / 3), "4:3"], [String(3 / 4), "3:4"]];
const HANDLES = ["nw", "n", "ne", "e", "se", "s", "sw", "w"];
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

export function CropDialog({ element, onApply, onClose }) {
  const pic = element.image, [size, setSize] = useState(null), [box, setBox] = useState(null), [shape, setShape] = useState("free");
  const stage = useRef(null), hold = useRef(null);
  const ratio = size ? size.w / size.h : 1;
  // How wide the kept part is against how tall, in the picture's own shares.
  const want = shape === "free" ? null : (shape === "own" ? ratio : Number(shape)) / ratio;
  useEffect(() => {
    if (!want || !size) return;
    setBox((b) => {
      const cx = b.x + b.w / 2, cy = b.y + b.h / 2; let w = b.w, h = w / want;
      if (h > 1) { h = 1; w = h * want; }
      if (w > 1) { w = 1; h = w / want; }
      return { x: clamp(cx - w / 2, 0, 1 - w), y: clamp(cy - h / 2, 0, 1 - h), w, h };
    });
  }, [want, size]);
  function change(from, kind, dx, dy) {
    if (kind === "move") return { ...from, x: clamp(from.x + dx, 0, 1 - from.w), y: clamp(from.y + dy, 0, 1 - from.h) };
    const min = 0.05; let l = from.x, t = from.y, r = l + from.w, b = t + from.h;
    if (kind.includes("w")) l = clamp(l + dx, 0, r - min);
    if (kind.includes("e")) r = clamp(r + dx, l + min, 1);
    if (kind.includes("n")) t = clamp(t + dy, 0, b - min);
    if (kind.includes("s")) b = clamp(b + dy, t + min, 1);
    if (want) {
      const sideways = /[ew]/.test(kind), roomW = kind.includes("w") ? r : 1 - l, roomH = kind.includes("n") ? b : 1 - t;
      let w = sideways ? r - l : (b - t) * want; w = Math.min(w, roomW, roomH * want);
      const h = w / want;
      if (kind.includes("w")) l = r - w; else r = l + w;
      if (kind.includes("n")) t = b - h; else b = t + h;
    }
    return { x: l, y: t, w: r - l, h: b - t };
  }
  const down = (kind) => (e) => { e.preventDefault(); e.stopPropagation(); e.currentTarget.setPointerCapture(e.pointerId); hold.current = { kind, box, x: e.clientX, y: e.clientY }; };
  const move = (e) => {
    const h = hold.current; if (!h) return;
    const r = stage.current.getBoundingClientRect();
    setBox(change(h.box, h.kind, (e.clientX - h.x) / r.width, (e.clientY - h.y) / r.height));
  };
  const drop = () => { hold.current = null; };
  const key = (kind) => (e) => {
    const by = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (!by) return;
    e.preventDefault(); const step = e.shiftKey ? 0.05 : 0.01;
    setBox((b) => change(b, kind, by[0] * step, by[1] * step));
  };
  const pct = (n) => `${n * 100}%`, whole = box && box.w > 0.999 && box.h > 0.999;
  return (
    <Dialog title="Crop the picture" onClose={onClose} width="52rem" data-crop-dialog footer={<>
      {pic.crop && <Button variant="ghost" className="mr-auto" onClick={() => onApply(null)}>Undo the crop</Button>}
      <Button variant="ghost" onClick={onClose}>Cancel</Button>
      <Button variant="ink" data-crop-apply disabled={!box} onClick={() => onApply(whole ? null : { ...box, ratio })}>Crop</Button></>}>
      <Segmented label="Shape" value={shape} options={SHAPES.map(([value, label]) => ({ value, label }))} onChange={setShape} className="mb-4" />
      <div className="grid place-items-center rounded-lg bg-sunken p-5">
        <div ref={stage} className="crop-stage" onPointerMove={move} onPointerUp={drop} onPointerCancel={drop}>
          <img src={address(pic.src)} alt="" draggable={false} onLoad={(e) => { const n = e.currentTarget; setSize({ w: n.naturalWidth || 1, h: n.naturalHeight || 1 }); setBox(pic.crop ? { x: pic.crop.x, y: pic.crop.y, w: pic.crop.w, h: pic.crop.h } : { x: 0, y: 0, w: 1, h: 1 }); }} />
          {box && <div aria-hidden="true" className="crop-shade"><div style={{ left: pct(box.x), top: pct(box.y), width: pct(box.w), height: pct(box.h) }} /></div>}
          {box && <div className="crop-keep" tabIndex={0} role="group" aria-label="The part to keep. Arrow keys move it." onKeyDown={key("move")} onPointerDown={down("move")} style={{ left: pct(box.x), top: pct(box.y), width: pct(box.w), height: pct(box.h) }}>
            {HANDLES.map((k) => <button key={k} type="button" data-crop-handle={k} aria-label={`Edge ${k}`} onPointerDown={down(k)} onKeyDown={(e) => { e.stopPropagation(); if (e.key === "Escape") onClose(); key(k)(e); }} className={`crop-handle crop-${k}`} />)}
          </div>}
        </div>
      </div>
    </Dialog>
  );
}

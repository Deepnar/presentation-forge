// What floats over the slide: the few things done most to whatever is
// selected, beside it, and every slide at once.
import { memo, useEffect, useMemo, useRef, useState } from "react";
import { sceneToSvg } from "../../../../packages/editor/scene-svg.js";
import { CheckIcon, ChevronIcon, CloseIcon, CopyIcon, EyeIcon, EyeOffIcon, LayoutIcon, LockIcon, MoreIcon, PlusIcon, SparkleIcon, TrashIcon } from "./icons.jsx";
import { Button, IconButton } from "./ui.jsx";
import ActionMenu from "./ActionMenu.jsx";

const PX = 96, BAR = 44, GAP = 12;
// The turning handle stands above the box, so below it is the calm side.
const HANDLE = 34;

// Asked of the Assistant about what is selected; it answers with a change to
// approve. What a person writes themself starts with `write`.
const KEEP = "Keep the meaning, the facts and the numbers.";
const REWRITES = [
  { key: "shorter", label: "Shorter", text: `Make this shorter. ${KEEP}` },
  { key: "longer", label: "Longer", text: "Say a little more here, using only what this presentation already says. Add no new facts or numbers." },
  { key: "simpler", label: "Simpler words", text: `Say this in simpler words. ${KEEP}` },
  { key: "formal", label: "More formal", text: `Make this more formal. ${KEEP}` },
  { key: "spelling", label: "Fix the spelling and grammar", text: "Fix the spelling and grammar here. Change nothing else." },
  { key: "r-lang", rule: true },
  { key: "h-lang", heading: "In another language" },
  ...["English", "Hindi", "Marathi"].map((name) => ({ key: name, label: name, text: `Translate this into ${name}. Keep names and numbers as they are.` })),
  { key: "other", label: "Another language…", write: "Translate this into " },
];
const holdsWords = (el) => (el.kind === "text" && el.paragraphs?.some((p) => p.runs?.some((r) => r.text?.trim()))) || el.kind === "table" || Boolean(el.group?.children?.some(holdsWords));

export function SelectionBar({ slide, selectedIds, scale, onAsk = null, onAction, onLock, onMore }) {
  const chosen = slide?.elements.filter((e) => selectedIds.includes(e.id)) ?? [];
  if (!chosen.length || chosen.some((e) => [e.x, e.y, e.w, e.h].some((n) => !Number.isFinite(n)))) return null;
  const unit = PX * scale, height = slide.height * unit, width = slide.width * unit;
  const left = Math.min(...chosen.map((e) => e.x)) * unit, right = Math.max(...chosen.map((e) => e.x + e.w)) * unit;
  const top = Math.min(...chosen.map((e) => e.y)) * unit, bottom = Math.max(...chosen.map((e) => e.y + e.h)) * unit;
  const y = bottom + GAP + BAR <= height + 20 ? bottom + GAP : top - BAR - HANDLE >= -20 ? top - BAR - HANDLE : Math.max(top, height - BAR - GAP);
  const x = Math.min(Math.max((left + right) / 2, 110), Math.max(110, width - 110));
  const held = chosen.some((e) => e.locked);
  if (held) return (
    <div key="held" role="toolbar" aria-label="What is selected" data-selection-bar data-held className="select-bar" style={{ left: x, top: y }} onPointerDown={(e) => e.stopPropagation()}>
      <button type="button" data-unlock onClick={() => onLock(selectedIds, false)} className="press select-ask"><LockIcon className="h-4 w-4" />Unlock</button>
    </div>
  );
  return (
    <div key={selectedIds.join()} role="toolbar" aria-label="What is selected" data-selection-bar className="select-bar" style={{ left: x, top: y }} onPointerDown={(e) => e.stopPropagation()}>
      {onAsk && <button type="button" data-ask-assistant onClick={() => onAsk()} className="press select-ask"><SparkleIcon className="h-4 w-4" />Ask</button>}
      {onAsk && chosen.some(holdsWords) && <ActionMenu label="Rewrite" data-rewrite className="press select-ask" items={REWRITES.map(({ text, write, ...item }) => (item.label ? { ...item, attrs: { "data-rewrite-as": item.key }, onSelect: () => onAsk(text ? { send: text } : { write }) } : item))}>Rewrite<ChevronIcon className="h-3.5 w-3.5 rotate-90" /></ActionMenu>}
      <IconButton size="sm" label="Duplicate" icon={CopyIcon} onClick={() => onAction("duplicate")} />
      <IconButton size="sm" label="Lock in place" icon={LockIcon} onClick={() => onLock(selectedIds, true)} />
      <IconButton size="sm" label="Delete" icon={TrashIcon} onClick={() => onAction("delete")} />
      <IconButton size="sm" label="More" icon={MoreIcon} aria-haspopup="menu" onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); onMore({ clientX: r.left, clientY: r.bottom + 6 }); }} />
    </div>
  );
}

// A slide that is not the one being worked on, in the view that scrolls.
export const StagePage = memo(function StagePage({ scene, number, width, height, onOpen }) {
  const svg = useMemo(() => ({ __html: sceneToSvg(scene, { wrapText: true }) }), [scene]);
  return <button type="button" data-stage-page={scene.id} aria-label={`Slide ${number}. Work on this one`} onClick={onOpen} className={`stage-page ${scene.hidden ? "film-hidden" : ""}`} style={{ width, height, containIntrinsicSize: `${width}px ${height}px` }} dangerouslySetInnerHTML={svg} />;
}, (a, b) => a.scene === b.scene && a.number === b.number && a.width === b.width);

// Every slide at once, over the whole editor: press one to go to it, drag one
// to move it, tick several to do one thing to all of them.
export function SlideGrid({ slides, current, onOpen, onMove = null, onClose, tools = null }) {
  const root = useRef(null), held = useRef(null);
  const [drop, setDrop] = useState(null), [ticked, setTicked] = useState([]);
  const picked = slides.filter((s) => ticked.includes(s.id)).map((s) => s.id), all = picked.length === slides.length;
  const hidden = picked.length > 0 && slides.every((s) => !picked.includes(s.id) || s.hidden);
  useEffect(() => {
    const here = root.current?.querySelector('[aria-current="true"]');
    here?.scrollIntoView({ block: "nearest" }); here?.focus({ preventScroll: true });
  }, []);
  useEffect(() => {
    const key = (e) => {
      if (e.key !== "Escape" || document.querySelector("dialog[open], :popover-open")) return;
      e.preventDefault(); e.stopPropagation();
      if (picked.length) setTicked([]); else onClose();
    };
    document.addEventListener("keydown", key, true);
    return () => document.removeEventListener("keydown", key, true);
  }, [onClose, picked.length]);
  const side = (e) => { const r = e.currentTarget.getBoundingClientRect(); return e.clientX - r.left < r.width / 2 ? "before" : "after"; };
  const tick = (id) => setTicked((list) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]));
  function finish(e, id) {
    e.preventDefault();
    const moved = held.current, order = slides.map((s) => s.id).filter((x) => x !== moved);
    held.current = null; setDrop(null);
    if (moved && moved !== id) onMove(moved, order.indexOf(id) + (side(e) === "after" ? 1 : 0));
  }
  return (
    <div ref={root} data-slide-grid role="region" aria-label="All slides" className="slide-grid" onKeyDown={(e) => e.key !== "Escape" && e.stopPropagation()}>
      <div className="grid-bar">
        <div role="toolbar" aria-label="Slides" className="tool-pill m-0!">
          {tools && <Button size="sm" data-grid-all aria-pressed={all} onClick={() => setTicked(all ? [] : slides.map((s) => s.id))}>{all ? "Select none" : "Select all"}</Button>}
          {tools && (picked.length ? (
            <span className="tool-more">
              <span role="status" className="px-2 text-ui tabular-nums text-fg-muted">{picked.length} selected</span>
              <IconButton size="sm" label="Duplicate" icon={CopyIcon} data-grid-duplicate onClick={() => { tools.duplicate(picked); setTicked([]); }} />
              <IconButton size="sm" label={hidden ? "Show when presenting" : "Skip when presenting"} icon={hidden ? EyeIcon : EyeOffIcon} data-grid-hide onClick={() => tools.hide(picked, !hidden)} />
              <IconButton size="sm" label="Delete" icon={TrashIcon} data-grid-delete disabled={all} title={all ? "A presentation keeps at least one slide" : "Delete"} onClick={() => { tools.remove(picked); setTicked([]); }} />
            </span>
          ) : <Button size="sm" onClick={tools.layout}><LayoutIcon className="h-4 w-4" />Add from a layout</Button>)}
          <span className="tool-rule" />
          <IconButton size="sm" label="Back to the slide" icon={CloseIcon} onClick={onClose} />
        </div>
      </div>
      <div className="settle grid gap-x-6 gap-y-5 [grid-template-columns:repeat(auto-fill,minmax(min(14rem,45%),1fr))]">
        {slides.map((s, i) => (
          <div key={s.id} draggable={Boolean(onMove)} data-drop={drop?.id === s.id ? drop.side : undefined} className={`grid-slide lift ${picked.includes(s.id) ? "grid-picked" : ""}`}
            onDragStart={onMove ? (e) => { held.current = s.id; e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", s.id); } : undefined}
            onDragOver={onMove ? (e) => { if (!held.current || held.current === s.id) return; e.preventDefault(); const to = side(e); if (drop?.id !== s.id || drop.side !== to) setDrop({ id: s.id, side: to }); } : undefined}
            onDrop={onMove ? (e) => finish(e, s.id) : undefined} onDragEnd={() => { held.current = null; setDrop(null); }}>
            <button type="button" data-grid-slide={s.id} aria-current={i === current ? "true" : undefined} aria-label={`Slide ${i + 1}${s.hidden ? ", skipped when presenting" : ""}`} onClick={() => onOpen(i)}>
              <span aria-hidden="true" className={`thumb block bg-white ${s.hidden ? "film-hidden" : ""}`} dangerouslySetInnerHTML={{ __html: sceneToSvg(s, { wrapText: true }) }} />
              <span className="mt-2 flex items-center justify-center gap-1.5 text-ui tabular-nums text-fg-muted">{s.hidden && <EyeOffIcon aria-hidden="true" className="h-3.5 w-3.5" />}{i + 1}</span>
            </button>
            {tools && <button type="button" role="checkbox" aria-checked={picked.includes(s.id)} aria-label={`Select slide ${i + 1}`} data-grid-pick={s.id} onClick={() => tick(s.id)} className="grid-pick"><CheckIcon className="h-4 w-4" /></button>}
          </div>
        ))}
        {tools && <div className="grid-slide"><button type="button" data-grid-add aria-label="New slide" title="New slide" onClick={tools.add} className="grid-add"><PlusIcon className="h-6 w-6" /></button></div>}
      </div>
    </div>
  );
}

// Words the making of the deck shortened to fit, or left out: a mark on the
// box they belong to, and behind it what the box said in full.
import { useEffect, useRef, useState } from "react";
import { CloseIcon, TextIcon, WarnIcon } from "./icons.jsx";
import { Button, IconButton } from "./ui.jsx";

const PX = 96, MARK = 28;

function Held({ item, style, open, onOpen, onClose, onRestore, onNewSlide, onSettle }) {
  const card = useRef(null), button = useRef(null);
  const [busy, setBusy] = useState(null);
  const missing = item.shown === undefined, title = missing ? "This point was left out" : item.cut ? "This was cut to fit" : "This was said shorter to fit";
  useEffect(() => {
    const node = card.current;
    const toggled = (e) => { if (e.newState === "closed") onClose(); };
    node.addEventListener("toggle", toggled);
    return () => node.removeEventListener("toggle", toggled);
  }, [onClose]);
  useEffect(() => {
    const node = card.current;
    if (!open) { if (node.matches(":popover-open")) node.hidePopover(); return; }
    if (!node.matches(":popover-open")) node.showPopover();
    // Beside the mark, and whole on the screen.
    const at = button.current.getBoundingClientRect(), box = node.getBoundingClientRect();
    const right = at.right + 10 + box.width <= innerWidth - 8 ? at.right + 10 : at.left - box.width - 10;
    node.style.left = `${Math.max(8, Math.min(right, innerWidth - box.width - 8))}px`;
    node.style.top = `${Math.max(8, Math.min(at.top, innerHeight - box.height - 8))}px`;
    node.focus({ preventScroll: true });
  }, [open]);
  const run = (key, act) => async () => { setBusy(key); try { await act(item); } finally { setBusy(null); } };
  return (
    <>
      <button ref={button} type="button" data-held-mark={item.id} data-cut={item.cut || undefined} aria-expanded={open} aria-label={`${title}. See the full text`} title={title}
        className="held-mark press" style={style} onPointerDown={(e) => e.stopPropagation()} onClick={() => (open ? onClose() : onOpen(item.id))}>
        {item.cut ? <WarnIcon className="h-4 w-4" /> : <TextIcon className="h-4 w-4" />}
      </button>
      <div ref={card} popover="auto" role="dialog" aria-label={title} tabIndex={-1} data-held-card={item.id} className="held-card" onPointerDown={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
        <div className="flex items-center gap-2">
          <p className="flex-1 text-ui font-semibold">{title}</p>
          <IconButton size="sm" label="Close" icon={CloseIcon} onClick={onClose} />
        </div>
        <p data-held-text className="held-text">{item.text}</p>
        <div className="flex flex-wrap gap-2">
          {!missing && <Button size="sm" variant="ink" data-held-restore loading={busy === "back"} disabled={Boolean(busy)} onClick={run("back", onRestore)}>Use the full text</Button>}
          {onNewSlide && <Button size="sm" variant={missing ? "ink" : "outline"} data-held-slide loading={busy === "slide"} disabled={Boolean(busy)} onClick={run("slide", onNewSlide)}>Put it on a new slide</Button>}
          <Button size="sm" variant="ghost" data-held-settle disabled={Boolean(busy)} onClick={run("fine", onSettle)}>{missing ? "Leave it out" : "Keep it short"}</Button>
        </div>
      </div>
    </>
  );
}

export default function HeldWords({ slide, held, selectedIds, scale, open, onOpen, onRestore, onNewSlide, onSettle }) {
  const unit = PX * scale, seen = new Map();
  // A line that only got shorter says so when its box is chosen, not before.
  const shown = held.filter((h) => h.cut || h.id === open || selectedIds.includes(h.elementId));
  let loose = 0;
  return shown.map((item) => {
    const el = slide.elements.find((e) => e.id === item.elementId);
    let left, top;
    if (el) {
      const nth = seen.get(el.id) ?? 0; seen.set(el.id, nth + 1);
      left = Math.min((el.x + el.w) * unit - MARK / 2, slide.width * unit - MARK - 4) - nth * (MARK + 4); top = Math.max(4, el.y * unit - MARK / 2);
    } else { left = 12 + loose++ * (MARK + 4); top = slide.height * unit - MARK - 12; }
    return <Held key={`${slide.id} ${item.id}`} item={item} style={{ left, top }} open={open === item.id} onOpen={onOpen} onClose={() => onOpen((now) => (now === item.id ? null : now))} onRestore={onRestore} onNewSlide={onNewSlide} onSettle={onSettle} />;
  });
}

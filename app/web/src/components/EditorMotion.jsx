// Movement: how a slide takes over from the one before it, and how the things
// on it come in while presenting.
import { buildSteps, inOrder, linesOf } from "../../../../packages/model/motion.ts";
import { Row } from "./EditorFormat.jsx";
import { Button, IconButton, Segmented, Select, Toggle } from "./ui.jsx";
import { ChevronIcon, PlayIcon } from "./icons.jsx";

const Heading = ({ children }) => <h3 className="text-sm font-semibold text-fg">{children}</h3>;
const TURNS = [["", "None"], ["fade", "Fade"], ["push", "Push"], ["wipe", "Wipe"]].map(([value, label]) => ({ value, label }));
const COMES = [["", "None"], ["fade", "Fade"], ["rise", "Rise"], ["wipe", "Wipe"]].map(([value, label]) => ({ value, label }));
const STARTS = [["click", "On a click"], ["after", "After the one before"], ["with", "With the one before"]].map(([value, label]) => ({ value, label }));
const NAMES = { text: "Text", shape: "Shape", image: "Picture", chart: "Chart", table: "Table", line: "Line", group: "Group" };
const words = (el) => (el.kind === "group" ? el.children?.map(words).find(Boolean) : el.paragraphs?.flatMap((p) => p.runs.map((r) => r.text)).join("").trim()) ?? "";
export const nameOf = (el) => words(el).slice(0, 40) || NAMES[el.kind] || "Object";

export function EntrancePanel({ element, slide, onLook }) {
  const now = element.entrance, last = Math.max(-1, ...inOrder(slide.elements).filter((e) => e.id !== element.id).map((e) => e.entrance.order));
  return (
    <section data-entrance={element.id} aria-label="Comes in" className="space-y-2">
      <Heading>Comes in</Heading>
      <Segmented label="How it comes in" size="sm" className="w-full" value={now?.effect ?? ""} options={COMES} onChange={(effect) => onLook({ entrance: effect ? { effect, start: now?.start ?? "click", order: now?.order ?? Math.min(999, last + 1), ...(now?.lines ? { lines: true } : {}) } : null })} />
      {now && <Row label="Starts"><Select label="When it comes in" value={now.start} options={STARTS} onChange={(start) => onLook({ entrance: { ...now, start } })} className="w-44" /></Row>}
      {now && linesOf(element).length > 0 && <Row label="One line at a time"><Toggle label="One line at a time" checked={now.lines === true} onChange={(on) => { const { lines: _, ...rest } = now; onLook({ entrance: on ? { ...rest, lines: true } : rest }); }} /></Row>}
    </section>
  );
}

export function SlideMotion({ slide, slides, busy, chosen = false, onTransition, onOrder, onSelect, onPlay }) {
  const now = slide.transition ?? "", moving = inOrder(slide.elements), everywhere = slides.every((s) => (s.transition ?? "") === now);
  const { clicks } = buildSteps(slide.elements), turnOf = (id) => {
    const on = clicks.flatMap((cues, n) => (cues.some((c) => c.id === id) ? [n + 1] : []));
    return on.length > 1 ? `${on[0]}–${on.at(-1)}` : on[0] ?? "·";
  };
  const swap = (i, by) => {
    const order = moving.map((e) => e.id); [order[i], order[i + by]] = [order[i + by], order[i]];
    onOrder(order.map((id, n) => [id, { entrance: { ...moving.find((e) => e.id === id).entrance, order: n } }]));
  };
  return (
    <section data-slide-motion aria-label="Movement" className="space-y-2">
      <div className="flex items-center justify-between"><Heading>Coming to this slide</Heading>
        {(now || moving.length > 0) && <Button size="sm" variant="quiet" onClick={onPlay} title="Present from this slide"><PlayIcon className="h-3.5 w-3.5" />Try it</Button>}</div>
      <Segmented label="Movement to this slide" size="sm" className="w-full" value={now} options={TURNS} disabled={busy} onChange={(v) => onTransition([slide.id], v || null)} />
      {!everywhere && <Button size="sm" variant="outline" data-motion-everywhere disabled={busy} onClick={() => onTransition(slides.map((s) => s.id), now || null)}>{now ? "Use on every slide" : "Take it off every slide"}</Button>}
      {!chosen && !moving.length && <p className="pt-3 text-sm text-fg-muted">Click something on the slide to bring it in while you present.</p>}
      {moving.length > 0 && (
        <ol data-motion-order aria-label="What comes in, in order" className="rows">
          {moving.map((el, i) => (
            <li key={el.id} className="flex min-h-10 items-center gap-2 px-2">
              <span className="w-7 text-center text-ui tabular-nums text-fg-faint" title={STARTS.find((s) => s.value === el.entrance.start).label}>{turnOf(el.id)}</span>
              <button type="button" onClick={() => onSelect(el.id)} className="min-w-0 flex-1 truncate text-left text-sm hover:text-ember-ink">{nameOf(el)}</button>
              {moving.length > 1 && <>
              <IconButton label={`Earlier: ${nameOf(el)}`} title="Earlier" icon={ChevronIcon} className="[&>svg]:-rotate-90" disabled={i === 0} onClick={() => swap(i, -1)} />
              <IconButton label={`Later: ${nameOf(el)}`} title="Later" icon={ChevronIcon} className="[&>svg]:rotate-90" disabled={i === moving.length - 1} onClick={() => swap(i, 1)} />
              </>}
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

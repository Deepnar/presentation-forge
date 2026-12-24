// The outline before a word is written: the title, the parts, and what each
// slide is for. Everything is changed where it stands.
import { useState } from "react";
import ActionMenu from "../ActionMenu.jsx";
import { MoreIcon, PlusIcon, ImageIcon } from "../icons.jsx";
import { Button } from "../ui.jsx";
import KindChooser, { KindPicture, kindName } from "./SlideKind.jsx";
import { removePart } from "../../lib/outline.js";

const grow = "outline-field [field-sizing:content] resize-none";
const icon = "reveal tap grid h-8 w-8 flex-none place-items-center rounded-md text-fg-muted hover:text-fg";

function SlideRow({ s, i, count, types, picture, parts, onKind, onEdit, onMove, onRemove }) {
  const name = kindName(types, s.type);
  return (
    <li data-outline-slide={i} className="outline-row">
      <span className="w-6 flex-none pt-1.5 text-right text-ui tabular-nums text-fg-faint">{i + 1}</span>
      <button type="button" data-slide-kind={s.type ?? "bullets"} aria-label={`Kind of slide ${i + 1}: ${name}. Change it`} title={types[s.type]?.description} onClick={onKind} className="kind-button press"><KindPicture kind={s.type} /><span>{name}</span></button>
      <div className="min-w-0 flex-1">
        <textarea rows={1} aria-label={`What slide ${i + 1} says`} placeholder="What this slide says" value={s.purpose ?? ""} onChange={(e) => onEdit({ purpose: e.target.value })} className={`${grow} text-sm leading-normal`} />
        {picture && <p data-picture-wanted className="flex items-start gap-1.5 px-2 pb-1 text-ui text-fg-muted"><ImageIcon aria-hidden="true" className="mt-0.5 h-3.5 w-3.5 flex-none" />{picture}</p>}
      </div>
      <ActionMenu label={`Slide ${i + 1}`} className={icon} items={[
        { key: "up", label: "Move up", disabled: i === 0, onSelect: () => onMove(-1) },
        { key: "down", label: "Move down", disabled: i === count - 1, onSelect: () => onMove(1) },
        ...(parts.length > 1 ? [{ key: "line", rule: true }, { key: "to", heading: "Part" }, ...parts.map((name, si) => ({ key: `part-${si}`, label: name || `Part ${si + 1}`, radio: true, checked: s.section === si, onSelect: () => onEdit({ section: si }) }))] : []),
        { key: "line2", rule: true },
        { key: "remove", label: "Remove", danger: true, onSelect: onRemove },
      ]}><MoreIcon className="h-4 w-4" /></ActionMenu>
    </li>
  );
}

export default function OutlineCard({ plan, people = [], types, onPlan, onApprove, onAgain, disabled = false }) {
  const slides = plan.slides ?? [], sections = plan.sections ?? [];
  const [choosing, setChoosing] = useState(null);
  // The plan may name presenters nobody listed: "we are 11 people" gives
  // eleven numbered ones to rename later.
  const names = [...new Set([...people, ...(plan.owners ?? [])].filter(Boolean))];
  const placed = (s) => Number.isInteger(s.section) && s.section >= 0 && s.section < sections.length;
  const indexed = slides.map((s, i) => ({ s, i }));
  const outside = indexed.filter(({ s }) => ["title", "closing"].includes(s.type) || !placed(s));
  const lead = outside.filter(({ s }) => s.type === "title"), rest = outside.filter(({ s }) => s.type !== "title");
  const swap = (i, by) => { const next = [...slides], j = i + by; [next[i], next[j]] = [next[j], next[i]]; onPlan({ ...plan, slides: next }); };
  const row = ({ s, i }) => (
    <SlideRow key={i} s={s} i={i} count={slides.length} types={types} parts={sections} picture={plan.argument?.pictures?.[s.point]}
      onKind={() => setChoosing(i)} onEdit={(patch) => onPlan({ ...plan, slides: slides.map((x, j) => (j === i ? { ...x, ...patch } : x)) })} onMove={(by) => swap(i, by)}
      onRemove={() => onPlan({ ...plan, slides: slides.filter((_, j) => j !== i) })} />
  );
  // A new slide goes after the last one of its part.
  const addTo = (si) => { const at = slides.findLastIndex((s) => s.section === si); const next = [...slides]; next.splice(at < 0 ? next.length : at + 1, 0, { type: "bullets", section: si, purpose: "" }); onPlan({ ...plan, slides: next }); };
  return (
    <section data-outline-card aria-label="The outline" className="brief-card arrive">
      <header className="px-2 pb-2">
        <textarea rows={1} aria-label="Title" value={plan.title ?? ""} onChange={(e) => onPlan({ ...plan, title: e.target.value })} className={`${grow} text-title font-semibold leading-snug`} />
        <textarea rows={1} aria-label="Line under the title" placeholder="A line under the title" value={plan.subtitle ?? ""} onChange={(e) => onPlan({ ...plan, subtitle: e.target.value })} className={`${grow} text-sm text-fg-muted`} />
        {plan.argument?.answer && <p data-argument title={plan.argument.question} className="mx-2 mt-2 border-l-2 border-ember pl-3 text-sm leading-relaxed text-fg-muted">{plan.argument.answer}</p>}
      </header>
      {lead.length > 0 && <ol>{lead.map(row)}</ol>}
      {sections.map((name, si) => (
        <section key={si} data-outline-part={si} className="outline-part">
          <div className="flex items-center gap-2">
            <input aria-label={`Name of part ${si + 1}`} value={name ?? ""} placeholder={`Part ${si + 1}`} onChange={(e) => onPlan({ ...plan, sections: sections.map((x, j) => (j === si ? e.target.value : x)) })} className="outline-field min-w-0 flex-1 text-body font-semibold" />
            {names.length > 0 && (
              <select aria-label={`Who presents part ${si + 1}`} value={plan.owners?.[si] ?? ""} onChange={(e) => onPlan({ ...plan, owners: sections.map((_, j) => (j === si ? e.target.value || null : plan.owners?.[j] ?? null)) })} className="pill-select max-w-40 flex-none truncate">
                <option value="">Anyone</option>{names.map((n) => <option key={n} value={n}>{n}</option>)}
              </select>
            )}
            <ActionMenu label={`Part ${si + 1}`} className={icon} items={[
              { key: "add", label: "Add a slide", onSelect: () => addTo(si) },
              { key: "remove", label: "Remove this part, keep its slides", disabled: sections.length < 2, danger: true, onSelect: () => onPlan(removePart(plan, si)) },
            ]}><MoreIcon className="h-4 w-4" /></ActionMenu>
          </div>
          {plan.argument?.answers?.[si] && <p className="px-2 pb-1 text-ui leading-relaxed text-fg-muted">{plan.argument.answers[si]}</p>}
          <ol>{indexed.filter((x) => placed(x.s) && x.s.section === si && !outside.includes(x) && !["title", "closing"].includes(x.s.type)).map(row)}</ol>
          <button type="button" onClick={() => addTo(si)} className="outline-add"><PlusIcon className="h-4 w-4" />Slide</button>
        </section>
      ))}
      {rest.length > 0 && <ol className="outline-part">{rest.map(row)}</ol>}
      <button type="button" onClick={() => onPlan({ ...plan, sections: [...sections, ""], owners: [...sections.map((_, j) => plan.owners?.[j] ?? null), null] })} className="outline-add ml-1"><PlusIcon className="h-4 w-4" />Part</button>
      <footer className="mt-4 flex flex-wrap items-center justify-end gap-2 border-t border-line px-2 pt-4">
        <Button data-outline-again onClick={onAgain} disabled={disabled} className="mr-auto">Back to the brief</Button>
        <Button variant="primary" size="lg" data-outline-approve onClick={onApprove} disabled={disabled || !slides.some((s) => s.purpose?.trim())}>Make the slides</Button>
      </footer>
      {slides[choosing] && <KindChooser types={types} value={slides[choosing].type ?? "bullets"} onClose={() => setChoosing(null)}
        onPick={(type) => { onPlan({ ...plan, slides: slides.map((x, j) => (j === choosing ? { ...x, type } : x)) }); setChoosing(null); }} />}
    </section>
  );
}

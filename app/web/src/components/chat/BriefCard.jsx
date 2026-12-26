// What was understood, on one card: a line for each thing, pressed to change
// it, with a word beside whatever the person did not say themselves. What is
// still open is asked under it, and starting is always possible.
import { useEffect, useRef, useState } from "react";
import { LABELS, UNSAID, cardLines, sayField, sayOrigin } from "../../lib/chatBrief.js";
import { ready } from "../../../../../packages/brief/brief.js";
import { BookmarkIcon, CheckIcon, ChevronDown, PencilIcon } from "../icons.jsx";
import ActionMenu from "../ActionMenu.jsx";
import { useItems } from "./FileTile.jsx";
import { USES } from "../../lib/chatFiles.js";
import { Button, IconButton, inputCls } from "../ui.jsx";
import LevelMark from "./LevelMark.jsx";
import LineEditor, { Chips, SlideCount, TeamEditor } from "./BriefEditors.jsx";

const IN_PLACE = new Set(["topic", "audience", "title", "thesis", "emphasis", "evidence", "cover"]);

function Line({ line, u, open, onOpen, onChange, themeLabel, disabled }) {
  const root = useRef(null), label = LABELS[line], value = sayField(u, line, { themeLabel }), origin = sayOrigin(u, line);
  // A press anywhere else is the end of changing this line.
  useEffect(() => {
    if (!open || line === "theme") return undefined;
    const away = (e) => { if (!root.current?.contains(e.target)) onOpen(null); };
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, [open]);
  const close = () => { onOpen(null); requestAnimationFrame(() => root.current?.querySelector("button")?.focus({ focusVisible: false })); };
  return (
    <li ref={root} data-brief-line={line} data-open={open || undefined} className="brief-line" onKeyDown={(e) => { if (open && e.key === "Escape") { e.stopPropagation(); close(); } }}>
      {!(open && IN_PLACE.has(line)) && (
        <button type="button" disabled={disabled} aria-expanded={open} onClick={() => onOpen(open ? null : line)}>
          <span className="brief-label">{label}</span>
          <span className={`min-w-0 flex-1 ${value ? "text-fg" : "text-fg-faint"}`}>{line === "level" && value && <LevelMark level={u.fields.level?.value} className="mr-2 inline-block align-[-0.125em]" />}{value || (line === "theme" ? themeLabel("warm-humanist") : UNSAID[line] ?? "Add")}</span>
          {origin && <span title={origin[1]} className={`brief-origin ${origin[0] === "my guess" ? "brief-guess" : ""}`}>{origin[0]}</span>}
          <PencilIcon aria-hidden="true" className="brief-pencil h-4 w-4 flex-none" />
        </button>
      )}
      {open && <div className={`brief-editor arrive ${IN_PLACE.has(line) ? "flex items-start gap-3" : ""}`}>
        {IN_PLACE.has(line) && <span className="brief-label pt-2">{label}</span>}
        <div className="min-w-0 flex-1"><LineEditor line={line} label={label} u={u} onChange={onChange} onClose={close} /></div>
      </div>}
    </li>
  );
}

/** One question, in the shape that suits its answer. */
function Question({ q, answer = {}, onAnswer }) {
  const say = (patch) => onAnswer({ ...answer, id: q.id, ...patch });
  const picked = answer.picked ?? [];
  return (
    <fieldset data-question={q.id} className="question arrive">
      <legend className="text-body font-medium text-fg">{q.ask}</legend>
      {q.kind === "team" && <TeamEditor members={q.members ?? []} size={q.rows > 1 ? q.rows : 0} onChange={(t) => say({ value: t.solo ? { solo: true } : { members: t.members, ...(t.members.length ? {} : { size: t.size }) } })} />}
      {q.kind === "number" && <SlideCount open={null} value={answer.value ?? null} choices={q.choices.map((c) => c.value)} onChange={(n) => say({ value: n })} />}
      {q.kind === "text" && <input autoFocus={q.required} aria-label={q.ask} value={answer.value ?? ""} onChange={(e) => say({ value: e.target.value })} className={inputCls} />}
      {q.kind === "choice" && q.field && <Chips many={q.many} label={q.ask} value={answer.value ?? (q.many ? [] : null)} mark={q.field === "level" ? (v) => <LevelMark level={v} /> : undefined} options={q.choices.map((c) => [c.value, c.label])} onChange={(v) => say({ value: v })} />}
      {q.kind === "choice" && !q.field && (
        <div className="grid gap-2 sm:grid-cols-2">
          {q.choices.map((c, i) => {
            const on = picked.includes(c.label);
            return (
              <button key={c.label} type="button" aria-pressed={on} onClick={() => say({ picked: on ? picked.filter((p) => p !== c.label) : q.many ? [...picked, c.label] : [c.label] })} className="press choice-card">
                <span className="flex items-center gap-2 font-medium text-fg"><span className="min-w-0 flex-1">{c.label}</span>{on ? <CheckIcon className="h-4 w-4 flex-none text-ember" /> : i === q.best && <span className="model-tag">Suggested</span>}</span>
                {c.why && <span className="mt-1 block text-ui text-fg-muted">{c.why}</span>}
              </button>
            );
          })}
          <input aria-label="Another answer" placeholder="Something else" value={answer.other ?? ""} onChange={(e) => say({ other: e.target.value })} className={`${inputCls} h-auto min-h-11`} />
        </div>
      )}
    </fieldset>
  );
}

export default function BriefCard({ u, questions, answers, onAnswer, onChange, onStart, onFormats, onFileUse, files = [], themeLabel, disabled = false }) {
  const [open, setOpen] = useState(null), [more, setMore] = useState(false);
  const { shown, more: rest } = cardLines(u);
  const read = (u.documents ?? []).filter((d) => d.is !== "picture" && files.some((f) => f.token === d.token));
  const topic = questions.some((q) => q.id === "topic") && answers.topic?.value?.trim();
  const line = (key) => <Line key={key} line={key} u={u} open={open === key} onOpen={setOpen} onChange={onChange} themeLabel={themeLabel} disabled={disabled} />;
  return (
    <section data-brief-card aria-label="What I understood" className="brief-card arrive">
      <header className="flex items-start gap-3 px-2 pb-3">
        <Chips many label="What to make" value={u.fields.makes?.value ?? []} options={[["deck", "Slides"], ["report", "Report"], ["script", "Speaker script"]]} onChange={(v) => v.length && onChange(changeMakes(u, v))} className="flex-1" />
        <IconButton size="sm" label="Saved formats" icon={BookmarkIcon} data-formats onClick={onFormats} />
      </header>
      {u.unread && <p className="mx-2 mb-2 text-ui text-fg-muted">The model did not answer clearly, so only the plain facts are filled in.</p>}
      <ul className="brief-lines">{read.length > 0 && <li data-brief-files className="brief-files"><span className="brief-label">{read.length > 1 ? "Your files" : "Your file"}</span><ul>{read.map((d) => (
        <li key={d.token}><span className="min-w-0 flex-1 truncate text-fg">{d.name}</span><ActionMenu label={`What ${d.name} is for`} items={useItems(d.is, d.set, (is) => onFileUse(d.token, is))} disabled={disabled} className="file-use"><span>{USES[d.is] ?? USES.material}</span><ChevronDown className="h-3 w-3 flex-none" /></ActionMenu></li>))}</ul></li>}{shown.map(line)}{more && rest.map(line)}</ul>
      {rest.length > 0 && <button type="button" data-brief-more aria-expanded={more} onClick={() => setMore(!more)} className="brief-more">{more ? "Less" : "More choices"}<ChevronDown aria-hidden="true" className={`h-4 w-4 transition-transform ${more ? "rotate-180" : ""}`} /></button>}
      {questions.length > 0 && <div data-questions className="settle mt-3 space-y-5 border-t border-line px-2 pt-5">{questions.map((q) => <Question key={q.id} q={q} answer={answers[q.id]} onAnswer={(a) => onAnswer(q.id, a)} />)}</div>}
      <footer className="mt-4 flex items-center justify-end px-2">
        <Button variant="primary" size="lg" data-brief-start disabled={disabled || !(ready(u) || topic)} onClick={onStart}>{questions.length && !Object.keys(answers).length ? "Start with this" : "Start"}</Button>
      </footer>
    </section>
  );
}
const changeMakes = (u, value) => ({ ...u, fields: { ...u.fields, makes: { value, from: "said", set: true } } });

/** The same card once the work has begun: a line that opens. */
export function BriefNote({ u, themeLabel }) {
  const { shown } = cardLines(u);
  return (
    <details data-brief-note className="brief-note">
      <summary><CheckIcon className="h-4 w-4 flex-none text-ember" /><span className="min-w-0 flex-1 truncate">{sayField(u, "makes")} · {sayField(u, "topic")}</span><ChevronDown aria-hidden="true" className="h-4 w-4 flex-none" /></summary>
      <dl>{shown.map((k) => { const v = sayField(u, k, { themeLabel }); return v && <div key={k} className="flex gap-3 py-1"><dt className="brief-label">{LABELS[k]}</dt><dd className="min-w-0 flex-1 text-fg">{v}</dd></div>; })}
        {(u.decisions ?? []).map((d) => <div key={d.ask} className="py-1"><dt className="text-fg-muted">{d.ask}</dt><dd className="text-fg">{d.answer}</dd></div>)}</dl>
    </details>
  );
}

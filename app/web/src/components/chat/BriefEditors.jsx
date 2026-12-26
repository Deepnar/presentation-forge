// How each line of a brief is changed: the control that suits it, and nothing
// around it. A line is saved as it is chosen or left.
import { useEffect, useRef, useState } from "react";
import { api } from "../../api.js";
import { CHOICES } from "../../lib/chatBrief.js";
import { setField } from "../../../../../packages/brief/brief.js";
import { CheckIcon, CloseIcon, PlusIcon } from "../icons.jsx";
import ThemeMiniCard, { moveBetweenRadios } from "../ThemeMiniCard.jsx";
import EveryoneSpeaks from "../EveryoneSpeaks.jsx";
import LevelMark from "./LevelMark.jsx";
import { Button, Dialog, IconButton, SearchField, Segmented, Skeleton, inputCls } from "../ui.jsx";

/** Choices in view, one or several of them pressed. */
export function Chips({ label, options, value, many = false, onChange, className = "", mark }) {
  const on = (v) => (many ? (value ?? []).includes(v) : value === v);
  return (
    <div role="group" aria-label={label} className={`flex flex-wrap gap-2 ${className}`}>
      {options.map(([v, name, hint]) => (
        <button key={String(v)} type="button" aria-pressed={on(v)} title={hint} data-chip={String(v)} className="press chip"
          onClick={() => onChange(many ? (on(v) ? value.filter((x) => x !== v) : [...(value ?? []), v]) : v)}>
          {many && on(v) && <CheckIcon className="h-3.5 w-3.5" />}{mark?.(v)}{name}
        </button>
      ))}
    </div>
  );
}

/** One choice of several that need a line of explaining: in view, since a
 *  phone has nothing to rest on a button to read a hint. */
function ExplainedChoice({ label, options, value, onChange }) {
  return (
    <div role="group" aria-label={label} className="grid gap-2 sm:grid-cols-2">
      {options.map(([v, name, hint, sample]) => (
        <button key={String(v)} type="button" aria-pressed={value === v} data-chip={String(v)} className="press choice-card flex flex-col justify-start sm:last:odd:col-span-2" onClick={() => onChange(v)}>
          <span className="flex items-center gap-2 font-semibold text-fg"><LevelMark level={v} />{name}</span>
          {hint && <span className="mt-0.5 text-fg-muted">{hint}</span>}
          {sample && <span className="mt-1.5 text-xs text-fg-muted">“{sample}”</span>}
        </button>
      ))}
    </div>
  );
}

function Words({ label, value, onSave, onClose, rows = 1, placeholder }) {
  const [text, setText] = useState(value), field = useRef(null), over = useRef(false);
  useEffect(() => { field.current.focus(); field.current.setSelectionRange(text.length, text.length); }, []);
  const save = () => { if (over.current) return; over.current = true; if (text.trim() !== value.trim()) onSave(text); onClose(); };
  return (
    <textarea ref={field} aria-label={label} rows={rows} value={text} placeholder={placeholder} onChange={(e) => setText(e.target.value)} onBlur={save}
      onKeyDown={(e) => {
        if (e.key === "Escape") { e.stopPropagation(); over.current = true; onClose(); }
        if (e.key === "Enter" && !e.shiftKey && rows === 1) { e.preventDefault(); save(); }
      }} className={`${inputCls} h-auto resize-none py-2 leading-normal [field-sizing:content]`} />
  );
}

const EMPTY = { name: "", roll: "", covers: "", presenting: true };
/** The people, one line each. Names pasted as a list become one line each. */
export function TeamEditor({ members, size = 0, solo = false, onChange, autoFocus = false }) {
  const [people, setPeople] = useState(() => { const all = members.map((m) => ({ ...EMPTY, ...m })); while (all.length < Math.min(size, 60)) all.push({ ...EMPTY }); return all.length ? all : [{ ...EMPTY }]; });
  const [alone, setAlone] = useState(solo), rows = useRef(null);
  function tell(next, one = alone) { setPeople(next); onChange(one ? { solo: true } : { members: next.filter((p) => p.name.trim()), size }); }
  const edit = (i, patch) => tell(people.map((p, j) => (j === i ? { ...p, ...patch } : p)));
  function paste(e, i) {
    const list = e.clipboardData.getData("text").split(/\r?\n|,|;/).map((l) => l.replace(/^\s*\d+[.)]\s*/, "").trim()).filter(Boolean);
    if (list.length < 2) return;
    e.preventDefault();
    const named = list.map((l) => { const m = /^(.*?)[\s(-]+(\d[\w/-]*)\)?$/.exec(l); return { ...EMPTY, name: (m ? m[1] : l).trim(), roll: m ? m[2] : "" }; });
    tell([...people.slice(0, i), ...named, ...people.slice(i + 1).filter((p) => p.name.trim())]);
  }
  function add() { tell([...people, { ...EMPTY }]); requestAnimationFrame(() => rows.current?.querySelector("li:last-child input")?.focus()); }
  return (
    <div data-team-editor className="space-y-3">
      <Segmented size="sm" label="How many present" value={alone ? "solo" : "team"} onChange={(v) => { setAlone(v === "solo"); tell(people, v === "solo"); }} options={[{ value: "team", label: "A team" }, { value: "solo", label: "Just me" }]} />
      {!alone && (
        <>
          <EveryoneSpeaks people={people} onChange={(next) => tell(next)} />
          <ul ref={rows} className="space-y-2">
            {people.map((p, i) => (
              <li key={i} className="team-row">
                <input aria-label={`Name ${i + 1}`} placeholder="Name" autoFocus={autoFocus && i === 0} value={p.name} onChange={(e) => edit(i, { name: e.target.value })} onPaste={(e) => paste(e, i)}
                  onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); add(); } }} className={inputCls} />
                <input aria-label={`Roll number ${i + 1}`} placeholder="Roll no." value={p.roll} onChange={(e) => edit(i, { roll: e.target.value })} className={inputCls} />
                <input aria-label={`Part ${i + 1} covers`} placeholder="Their part, if decided" value={p.covers ?? ""} onChange={(e) => edit(i, { covers: e.target.value })} className={inputCls} />
                {people.length > 1 && <label className="flex items-center gap-1.5 text-ui text-fg-muted" title="Off for someone who is named but does not speak"><input type="checkbox" aria-label={`${p.name || `Person ${i + 1}`} speaks`} className="h-4 w-4 accent-ember" checked={p.presenting} onChange={(e) => edit(i, { presenting: e.target.checked })} />Speaks</label>}
                <IconButton size="sm" label={`Remove ${p.name || `person ${i + 1}`}`} icon={CloseIcon} disabled={people.length === 1} onClick={() => tell(people.filter((_, j) => j !== i))} />
              </li>
            ))}
          </ul>
          <Button size="sm" onClick={add}><PlusIcon className="h-4 w-4" />Add a person</Button>
        </>
      )}
    </div>
  );
}

export function SlideCount({ value, onChange, choices = [8, 12, 16, 20], open = "As long as it needs" }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Chips label="Number of slides" options={[...(open ? [[null, open]] : []), ...choices.map((n) => [n, String(n)])]} value={value ?? null} onChange={onChange} />
      <input type="number" min="1" max="60" aria-label="Another number of slides" placeholder="Other" value={value && !choices.includes(value) ? value : ""} onChange={(e) => onChange(e.target.value ? Number(e.target.value) : null)} className={`${inputCls} h-9! w-24! rounded-full! text-center`} />
    </div>
  );
}

export function LookDialog({ value, onPick, onClose }) {
  const [themes, setThemes] = useState(null), [query, setQuery] = useState("");
  useEffect(() => { let live = true; api.allThemes().then((r) => live && setThemes(r.themes)).catch(() => live && setThemes([])); return () => { live = false; }; }, []);
  const q = query.trim().toLowerCase(), shown = (themes ?? []).filter((t) => !q || `${t.label} ${t.summary ?? ""}`.toLowerCase().includes(q));
  return (
    <Dialog title="Choose a look" width="60rem" tall onClose={onClose} data-look-dialog>
      <SearchField autoFocus value={query} onChange={setQuery} label="Search looks" placeholder="Search looks" className="mb-6 max-w-sm" />
      <div role="radiogroup" aria-label="Look" onKeyDown={moveBetweenRadios} className="settle grid grid-cols-[repeat(auto-fill,minmax(min(16rem,100%),1fr))] gap-5">
        {!themes && [0, 1, 2, 3, 4, 5].map((i) => <Skeleton key={i} className="aspect-[32/9] w-full" />)}
        {shown.map((t) => <ThemeMiniCard key={t.name} theme={t} selected={t.name === value} note={t.mine ? "Yours" : null} onClick={() => { onPick(t.name); onClose(); }} />)}
      </div>
      {themes && !shown.length && <p className="py-10 text-center text-sm text-fg-muted">No look matches.</p>}
    </Dialog>
  );
}

const PARTS = {
  guide: [["name", "Name"], ["designation", "Designation"]],
  academic: [["subject", "Subject"], ["year", "Year"], ["semester", "Semester"], ["exam_type", "Exam or type of work"]],
};

/** The editor of one line. `onChange` takes the whole brief with it changed. */
export default function LineEditor({ line, label, u, onChange, onClose }) {
  const value = u.fields[line]?.value, set = (v, key = line) => onChange(setField(u, key, v));
  const pick = (v) => { set(v); onClose(); };
  if (line === "team") {
    const solo = u.fields.mode?.value === "solo";
    return <TeamEditor autoFocus solo={solo} members={value?.members ?? []} size={value?.size ?? 0} onChange={(t) => onChange(t.solo ? setField(u, "mode", "solo")
      : setField(setField(u, "mode", "team"), "team", { ...(value ?? {}), members: t.members, size: t.members.length ? null : t.size }))} />;
  }
  if (line === "theme") return <LookDialog value={value} onPick={(v) => set(v)} onClose={onClose} />;
  if (line === "maxSlides") return <SlideCount value={value} onChange={(n) => set(n)} />;
  if (line === "slidesPerMember") return <Chips label={label} value={value ?? null} options={[[null, "Shared out evenly"], [1, "1"], [2, "2"], [3, "3"], [4, "4"]]} onChange={pick} />;
  if (line === "subtopicCount") return <Chips label={label} value={value ?? null} options={[[null, "As the topic needs"], ...[3, 4, 5, 6, 8].map((n) => [n, String(n)])]} onChange={pick} />;
  if (line === "makes") return <Chips many label={label} value={value} options={CHOICES.makes} onChange={(v) => v.length && set(v)} />;
  if (CHOICES[line]?.some(([, , hint]) => hint)) return <ExplainedChoice label={label} value={value} options={CHOICES[line]} onChange={pick} />;
  if (CHOICES[line]) return <Chips label={label} value={value} options={CHOICES[line].filter(([v]) => line !== "researchSource" || !["upload", "both"].includes(v) || u.documents?.length || u.fields.readings)} onChange={pick} />;
  if (PARTS[line]) return (
    <div className="grid gap-2 sm:grid-cols-2">
      {PARTS[line].map(([k, name], i) => <input key={k} autoFocus={i === 0} aria-label={name} placeholder={name} defaultValue={value?.[k] ?? ""} onBlur={(e) => { if (e.target.value !== (value?.[k] ?? "")) set({ ...(value ?? {}), [k]: e.target.value }); }} onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }} className={inputCls} />)}
    </div>
  );
  if (line === "readings") return <Words label={label} rows={3} value={(value ?? []).join("\n")} placeholder={"One on each line: a link, a DOI, or the name of a paper"} onSave={(t) => set(t.split("\n"))} onClose={onClose} />;
  if (line === "cover") return <Words label={label} rows={3} value={(value ?? []).join("\n")} placeholder="One on each line" onSave={(t) => set(t.split("\n"))} onClose={onClose} />;
  return <Words label={label} value={value ?? ""} onSave={(t) => set(t)} onClose={onClose} />;
}

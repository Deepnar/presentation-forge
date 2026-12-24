// Work as it goes: what it is on, how far it has come, and the slides ticked
// off one by one as they are written.
import { useEffect, useRef } from "react";
import { CheckIcon } from "../icons.jsx";
import { Scene } from "../Making.jsx";
import { Button, Elapsed } from "../ui.jsx";

const AFTER_WRITING = new Set(["field_length_checking", "field_length", "coherence_checking", "coherence_fixing", "coherence", "images", "images_done", "critiquing", "rendering", "converting"]);

// Writing is most of the work; each step after it fills a part of what is
// left, so the bar never runs back when a step starts counting again.
const PARTS = [["writing", 0, 0.7], ["field_length", 0.7, 0.86], ["coherence", 0.86, 0.93], ["images", 0.93, 0.97], ["critiquing", 0.93, 0.97], ["rendering", 0.97, 1], ["converting", 0.97, 1]];

// What is drawn while each kind of step runs; a slide, unless named here.
const DRAWN = [[/^(researching|files_only|judging|judged|papers|proving|understanding|reading)/, "sources"], [/^(planning|planned|thinking|report)/, "page"], [/^script/, "notes"]];

export default function RunCard({ label, step = null, plan = null, onStop }) {
  const list = useRef(null), at = step?.status === "writing" ? step.index ?? 0 : AFTER_WRITING.has(step?.status) ? plan?.slides.length ?? 0 : -1;
  const total = step?.total ?? 0, done = Number.isInteger(step?.index) ? step.index : step?.done;
  const own = total && Number.isInteger(done) ? Math.min(1, done / total) : null, part = PARTS.find(([name]) => step?.status?.startsWith(name));
  const share = part ? part[1] + (part[2] - part[1]) * (own ?? 0) : own;
  useEffect(() => { const row = list.current?.querySelector('[data-now]'); if (row) list.current.scrollTo({ top: row.offsetTop - list.current.clientHeight / 2, behavior: "smooth" }); }, [at]);
  const drawn = DRAWN.find(([these]) => these.test(step?.status ?? ""))?.[1] ?? (plan ? "slide" : "page");
  return (
    <section data-run-card aria-label="Work under way" className="run-card arrive">
      <Scene kind={drawn} words={(plan?.slides[at]?.purpose ?? step?.section ?? "")} className="mb-3" />
      <div className="flex items-center gap-3">
        <p role="status" key={label} title={label} className="arrive min-w-0 flex-1 truncate text-sm font-medium text-fg">{label}</p>
        <Elapsed />
        {onStop && <Button size="sm" variant="outline" onClick={onStop}>Stop</Button>}
      </div>
      <div aria-hidden="true" className={`run-bar ${share === null ? "run-bar-open" : ""}`}><span style={share === null ? undefined : { transform: `scaleX(${share})` }} /></div>
      {plan && at >= 0 && (
        <ol ref={list} className="run-slides">
          {plan.slides.map((s, i) => (
            <li key={i} data-now={i === at || undefined} data-done={i < at || undefined}>
              <span className="run-mark">{i < at ? <CheckIcon className="h-3.5 w-3.5" /> : i + 1}</span><span className="truncate">{s.purpose}</span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

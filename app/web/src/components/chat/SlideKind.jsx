// The kind of a slide as a small drawing of it, and all of them to choose from.
import { useState } from "react";
import { SLIDE_KINDS } from "../../lib/slide-kinds.generated.js";
import { Dialog, SearchField } from "../ui.jsx";

const TONES = ["panel", "picture", "line", "accent", "bold", "soft", "ink"];

export function KindPicture({ kind }) {
  const drawn = SLIDE_KINDS[kind] ?? SLIDE_KINDS.bullets;
  return <svg viewBox="0 0 64 36" aria-hidden="true" className="kind-picture">{TONES.map((t) => drawn[t] && <path key={t} d={drawn[t]} className={`kind-${t}`} />)}</svg>;
}

export const kindName = (types, kind) => types[kind]?.label ?? String(kind ?? "bullets").replace(/-/g, " ").replace(/^./, (c) => c.toUpperCase());

export default function KindChooser({ types, value, onPick, onClose }) {
  const [query, setQuery] = useState("");
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const all = Object.entries(types).filter(([k]) => SLIDE_KINDS[k] || k === value);
  const found = all.filter(([k, m]) => words.every((w) => `${k} ${m.label} ${m.description}`.toLowerCase().includes(w)));
  return (
    <Dialog title="What kind of slide" width="58rem" tall onClose={onClose} data-kind-chooser>
      <SearchField value={query} onChange={setQuery} label="Search kinds of slide" placeholder="Search: chart, steps, compare" autoFocus />
      {found.length ? (
        <ul className="kind-grid">
          {found.map(([k, m]) => (
            <li key={k}>
              <button type="button" data-kind={k} aria-pressed={k === value} onClick={() => onPick(k)} className="press"><KindPicture kind={k} /><b>{m.label}</b><span>{m.description}</span></button>
            </li>
          ))}
        </ul>
      ) : <p className="py-10 text-center text-sm text-fg-muted">Nothing by that name.</p>}
    </Dialog>
  );
}

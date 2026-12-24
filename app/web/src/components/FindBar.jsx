// Finding words in the whole presentation, and putting others in their place.
import { useEffect, useMemo, useRef, useState } from "react";
import { findPattern, findText } from "../../../../packages/editor/scene-find.js";
import ActionMenu from "./ActionMenu.jsx";
import { ChevronIcon, CloseIcon, MoreIcon } from "./icons.jsx";
import { Button, IconButton } from "./ui.jsx";

// The words themselves are marked on the slide, where the browser can.
function mark(root, elementId, pattern, now) {
  if (typeof Highlight === "undefined" || !CSS.highlights) return;
  CSS.highlights.delete("find"); CSS.highlights.delete("find-now");
  if (!root || !pattern) return;
  const all = [], here = [];
  for (const el of root.querySelectorAll("svg [data-el]")) {
    if (el.querySelector("[data-el]")) continue;
    // Each drawn line is its own text; a phrase may run on into the next.
    const chars = [];
    for (const line of el.querySelectorAll("text")) {
      const nodes = document.createTreeWalker(line, NodeFilter.SHOW_TEXT);
      while (nodes.nextNode()) for (let i = 0; i < nodes.currentNode.length; i++) chars.push([nodes.currentNode, i]);
      chars.push(null);
    }
    const text = chars.map((c) => (c ? c[0].data[c[1]] : " ")).join("");
    let nth = 0;
    for (const m of text.matchAll(pattern)) {
      const letters = chars.slice(m.index, m.index + m[0].length).filter(Boolean), range = document.createRange();
      if (!letters.length) continue;
      range.setStart(...letters[0]); range.setEnd(letters.at(-1)[0], letters.at(-1)[1] + 1);
      (el.getAttribute("data-el") === elementId && nth === now ? here : all).push(range);
      nth++;
    }
  }
  CSS.highlights.set("find", new Highlight(...all));
  CSS.highlights.set("find-now", new Highlight(...here));
}

export default function FindBar({ scenes, stage, start = 0, replacing, onReplacing, onGo, onReplace, onClose }) {
  const [query, setQuery] = useState(""), [words, setWords] = useState(""), [options, setOptions] = useState({ matchCase: false, wholeWord: false });
  const [at, setAt] = useState(0), [said, setSaid] = useState(null), [busy, setBusy] = useState(false);
  const field = useRef(null), from = useRef(start);
  const matches = useMemo(() => findText(scenes, query, options), [scenes, query, options]);
  const here = matches.length ? matches[Math.min(at, matches.length - 1)] : null, spot = here && `${here.slideId} ${here.id} ${here.at} ${here.start}`;

  useEffect(() => { field.current?.focus(); field.current?.select(); }, []);
  // A new search begins at the slide being looked at, not at the first one.
  useEffect(() => { const next = findText(scenes, query, options).findIndex((m) => m.slideIndex >= from.current); setAt(Math.max(0, next)); setSaid(null); }, [query, options]);
  useEffect(() => { if (here) { from.current = here.slideIndex; onGo(here); } }, [spot]);
  useEffect(() => {
    // After the slide has been drawn.
    const frame = requestAnimationFrame(() => mark(stage.current, here?.id, findPattern(query, options), here?.nth));
    return () => cancelAnimationFrame(frame);
  }, [spot, query, options, scenes]);
  useEffect(() => () => mark(null), []);

  const step = (by) => { if (matches.length) { setAt((Math.min(at, matches.length - 1) + by + matches.length) % matches.length); setSaid(null); } };
  async function replace(which) {
    if (!which.length || busy) return;
    setBusy(true);
    const r = await onReplace(which, words);
    setBusy(false);
    if (!r?.ok) { setSaid(r?.message ?? "That could not be replaced."); return; }
    if (which.length > 1 || which[0].locked) setSaid([`${r.replaced} replaced`, r.locked && `${r.locked} locked`].filter(Boolean).join(", "));
    else {
      // On past what was just written: the same words may stand in it.
      const [done] = which, found = findText(r.scenes, query, options), index = matches.indexOf(done);
      const again = found.filter((m) => m.slideId === done.slideId && m.id === done.id && String(m.at) === String(done.at) && m.start >= done.start && m.end <= done.start + words.length).length;
      setAt(found.length ? (index + again) % found.length : 0);
    }
  }
  const key = (e) => {
    e.stopPropagation();
    if (e.key === "Escape") { e.preventDefault(); onClose(); }
    if (e.key === "Enter" && e.target.matches("[data-find-words]")) { e.preventDefault(); step(e.shiftKey ? -1 : 1); }
    if (e.key === "Enter" && e.target.matches("[data-replace-words]")) { e.preventDefault(); if (here) replace([here]); }
  };
  return (
    <div role="search" aria-label="Find in this presentation" data-find-bar className="find-bar" onKeyDown={key}>
      {onReplacing && <IconButton size="sm" label={replacing ? "Hide replace" : "Replace"} data-find-more aria-expanded={replacing} icon={ChevronIcon} className={`find-turn ${replacing ? "[&>svg]:rotate-90" : ""}`} onClick={() => onReplacing(!replacing)} />}
      <div className="grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)] gap-1.5">
        <div className="flex items-center gap-1">
          <input ref={field} data-find-words value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Find" placeholder="Find" autoComplete="off" spellCheck={false} className="find-field" />
          <span role="status" data-find-count className="min-w-16 text-center text-ui tabular-nums text-fg-muted">{query.trim() ? (matches.length ? `${Math.min(at, matches.length - 1) + 1} of ${matches.length}` : "None") : ""}</span>
          <IconButton size="sm" label="Previous" icon={ChevronIcon} className="[&>svg]:-rotate-90" disabled={!matches.length} onClick={() => step(-1)} />
          <IconButton size="sm" label="Next" icon={ChevronIcon} className="[&>svg]:rotate-90" disabled={!matches.length} onClick={() => step(1)} />
          <ActionMenu label="How to look" data-find-options className="press grid h-8 w-8 place-items-center rounded-md text-fg-muted transition-colors hover:bg-hover hover:text-fg" items={[
            { key: "case", label: "Match capitals", checked: options.matchCase, onSelect: () => setOptions((o) => ({ ...o, matchCase: !o.matchCase })) },
            { key: "word", label: "Whole words only", checked: options.wholeWord, onSelect: () => setOptions((o) => ({ ...o, wholeWord: !o.wholeWord })) },
          ]}><MoreIcon className="h-4 w-4" /></ActionMenu>
          <IconButton size="sm" label="Close find" icon={CloseIcon} onClick={onClose} />
        </div>
        {replacing && onReplacing && <div className="arrive flex items-center gap-1">
          <input data-replace-words value={words} onChange={(e) => setWords(e.target.value)} aria-label="Replace with" placeholder="Replace with" autoComplete="off" className="find-field" />
          <Button size="sm" data-replace-one disabled={!here || busy || here.locked} onClick={() => replace([here])}>Replace</Button>
          <Button size="sm" variant="outline" data-replace-all disabled={!matches.length || busy} onClick={() => replace(matches)}>All</Button>
        </div>}
        {(said || here?.where === "notes" || (here?.locked && replacing)) && <p role="status" data-find-said className="px-1 text-ui text-fg-muted">{said ?? (here.locked ? "This one is locked." : "In the notes")}</p>}
      </div>
    </div>
  );
}

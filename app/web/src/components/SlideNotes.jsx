import { useEffect, useRef, useState } from "react";
import { CloseIcon } from "./icons.jsx";
import { Button, IconButton } from "./ui.jsx";

const MAX_NOTES = 20000;

// At the pace of somebody presenting, not reading aloud.
const WORDS_A_MINUTE = 130;
const count = (text) => text.trim().split(/\s+/).filter(Boolean).length;
const spoken = (words) => { const s = Math.round((words / WORDS_A_MINUTE) * 12) * 5; return s < 60 ? `${Math.max(5, s)} s` : `${Math.floor(s / 60)} min${s < 600 && s % 60 ? ` ${s % 60} s` : ""}`; };

// Speaker notes for the slide on the stage. The draft commits on blur as one
// undoable command, so typing never floods history and switching slides never
// carries a half-typed note onto the next slide.
export default function SlideNotes({ open, side = false, scene, number = 1, slides = [], editable, onCommit, onClose, onWriteAll = null }) {
  const [draft, setDraft] = useState(scene?.notes ?? "");
  const sceneId = scene?.id ?? null;
  const saved = scene?.notes ?? "";
  const focused = useRef(false);
  const cancelled = useRef(false);

  useEffect(() => {
    if (!focused.current) setDraft(saved);
  }, [sceneId, saved]);

  function commit() {
    focused.current = false;
    if (cancelled.current) { cancelled.current = false; setDraft(saved); return; }
    if (!sceneId || !editable || draft === saved) return;
    onCommit?.(sceneId, draft);
  }

  // Kept for as long as it takes to close, so it can glide away.
  const [there, setThere] = useState(open);
  useEffect(() => {
    if (open) { setThere(true); return undefined; }
    const t = setTimeout(() => setThere(false), 280);
    return () => clearTimeout(t);
  }, [open]);
  if (!scene || (!open && !there)) return null;
  const here = count(draft), whole = slides.reduce((n, s) => n + (s.id === sceneId ? here : count(s.notes ?? "")), 0);
  return (
    <section data-slide-notes={open ? "" : undefined} aria-label="Speaker notes" inert={!open} className={side ? `notes-side ${open ? "" : "notes-side-shut"}` : `notes-tray ${open ? "" : "notes-shut"}`}>
      {side && <header className="flex h-14 flex-none items-center justify-between pl-5 pr-3"><h2 className="text-title font-semibold text-fg">Notes</h2><IconButton size="sm" label="Close the notes" icon={CloseIcon} onClick={onClose} /></header>}
      <div className="notes-page">
        <span key={sceneId} aria-hidden="true" className="notes-number arrive">Slide {number}</span>
        <textarea aria-label="Speaker notes for this slide" value={draft} readOnly={!editable} maxLength={MAX_NOTES}
          placeholder={editable ? "What will you say here?" : "No notes for this slide."}
          onFocus={() => { focused.current = true; }} onChange={(e) => setDraft(e.target.value)} onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === "Escape") { cancelled.current = true; e.currentTarget.blur(); }
            e.stopPropagation();
          }}
          rows={4} />
      </div>
      <footer className="notes-foot">
        {here > 0 && <span data-notes-time title={`${here} words`}>{spoken(here)} on this slide</span>}
        {whole > here && <span data-notes-whole>{spoken(whole)} in all</span>}
        {!whole && onWriteAll && <Button size="sm" variant="outline" data-notes-write onClick={onWriteAll}>Write them for me</Button>}
      </footer>
    </section>
  );
}

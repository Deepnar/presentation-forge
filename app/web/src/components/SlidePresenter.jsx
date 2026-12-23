// Who presents this slide, named at its foot, and the whole deck shared out
// between the people presenting it.
import { useEffect, useId, useState } from "react";
import { apiPresenters } from "../lib/v2project.js";

const names = (text) => [...new Set(text.split(/[\n,;]+/).map((n) => n.trim()).filter(Boolean))];

export default function SlidePresenter({ projectId, revision, slideId, busy, error, onChoose, onShare }) {
  const [known, setKnown] = useState(null);
  const [draft, setDraft] = useState("");
  const [people, setPeople] = useState(null); // the list being shared between, while it is open
  const list = useId(), field = useId(), sharing = useId();
  useEffect(() => {
    let live = true;
    apiPresenters(projectId).then((r) => { if (live) setKnown(r); }).catch(() => { if (live) setKnown({ people: [], slides: [] }); });
    return () => { live = false; };
  }, [projectId, revision]);
  const slide = known?.slides.find((s) => s.id === slideId);
  useEffect(() => { setDraft(slide?.name ?? ""); }, [slideId, slide?.name]);
  if (!known?.slides.some((s) => s.can)) return null;
  const commit = () => { const name = draft.trim(); if (slide?.can && name !== (slide.name ?? "")) onChoose(slideId, name || null); };
  const button = "rounded border border-line px-2 py-1 text-[12.5px] text-fg hover:bg-raised disabled:opacity-40";
  return (
    <div data-slide-presenter className="flex flex-col gap-1.5 border-t border-line pt-2">
      {slide?.can && (
        <>
          <label className="text-[12px] text-fg-faint" htmlFor={field}>Presented by</label>
          <input id={field} list={list} value={draft} maxLength={120} disabled={busy} placeholder="Nobody named"
            onChange={(e) => setDraft(e.target.value)} onBlur={commit}
            onKeyDown={(e) => { e.stopPropagation(); if (e.key === "Enter") e.currentTarget.blur(); if (e.key === "Escape") setDraft(slide.name ?? ""); }}
            className="min-w-0 rounded border border-line bg-panel px-1.5 py-1 text-[12.5px] text-fg" />
          <datalist id={list}>{known.people.map((p) => <option key={p} value={p} />)}</datalist>
        </>
      )}
      {people === null ? (
        <button type="button" data-share-open disabled={busy} onClick={() => setPeople(known.people.join("\n"))}
          className="self-start text-[12px] text-fg-muted hover:text-fg disabled:opacity-40">Share the slides between people…</button>
      ) : (
        <form className="flex flex-col gap-1.5" onSubmit={(e) => { e.preventDefault(); onShare(names(people)).then((ok) => { if (ok) setPeople(null); }); }}>
          <label className="text-[12px] text-fg-faint" htmlFor={sharing}>One name on each line, in speaking order</label>
          <textarea id={sharing} autoFocus rows={4} value={people} disabled={busy} onChange={(e) => setPeople(e.target.value)}
            onKeyDown={(e) => { e.stopPropagation(); if (e.key === "Escape") setPeople(null); }}
            className="resize-y rounded border border-line bg-panel px-1.5 py-1 text-[12.5px] text-fg" />
          <div className="flex gap-2">
            <button type="submit" data-share-apply disabled={busy || !names(people).length} className={button}>{busy ? "Sharing out…" : "Share out"}</button>
            <button type="button" disabled={busy} onClick={() => setPeople(null)} className="px-2 py-1 text-[12.5px] text-fg-muted hover:text-fg">Cancel</button>
          </div>
        </form>
      )}
      {error && <div role="alert" className="text-[12px] text-danger">{error}</div>}
    </div>
  );
}

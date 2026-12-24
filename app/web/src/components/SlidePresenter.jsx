// Who presents this slide, named at its foot, and the whole deck shared out
// between the people presenting it.
import { useEffect, useId, useState } from "react";
import { apiPresenters } from "../lib/v2project.js";
import { Button, PanelSection, inputCls } from "./ui.jsx";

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
  return (
    <PanelSection data-slide-presenter title="Who presents what">
      {slide?.can && (
        <>
          <label className="block text-ui font-medium text-fg-muted" htmlFor={field}>Presented by</label>
          <input id={field} list={list} value={draft} maxLength={120} disabled={busy} placeholder="Name"
            onChange={(e) => setDraft(e.target.value)} onBlur={commit}
            onKeyDown={(e) => { e.stopPropagation(); if (e.key === "Enter") e.currentTarget.blur(); if (e.key === "Escape") setDraft(slide.name ?? ""); }}
            className={inputCls} />
          <datalist id={list}>{known.people.map((p) => <option key={p} value={p} />)}</datalist>
        </>
      )}
      {people === null ? (
        <Button size="sm" variant="outline" data-share-open disabled={busy} onClick={() => setPeople(known.people.join("\n"))}>Share the slides out…</Button>
      ) : (
        <form className="arrive space-y-2 rounded-md bg-sunken p-3" onSubmit={(e) => { e.preventDefault(); onShare(names(people)).then((ok) => { if (ok) setPeople(null); }); }}>
          <label className="block text-ui font-medium text-fg-muted" htmlFor={sharing}>Names, in speaking order</label>
          <textarea id={sharing} autoFocus rows={4} value={people} disabled={busy} placeholder="One on each line" onChange={(e) => setPeople(e.target.value)}
            onKeyDown={(e) => { e.stopPropagation(); if (e.key === "Escape") setPeople(null); }}
            className={`${inputCls} h-auto! resize-y py-2`} />
          <div className="flex justify-end gap-1">
            <Button size="sm" disabled={busy} onClick={() => setPeople(null)}>Cancel</Button>
            <Button size="sm" variant="ink" type="submit" data-share-apply loading={busy} disabled={!names(people).length}>Share out</Button>
          </div>
        </form>
      )}
      {error && <p role="alert" className="text-ui text-danger">{error}</p>}
    </PanelSection>
  );
}

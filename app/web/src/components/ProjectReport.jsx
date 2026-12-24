// The project's written report: write one from the slides, notes and
// files, then download it as .docx. Earlier ones stay listed, newest
// first, so writing again never loses the one already read.
import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "../api.js";
import { apiListDocuments, apiRemoveDocument, apiDownloadDocument, apiDownloadScript, apiGetDocument, apiReportSlides } from "../lib/v2project.js";
import { withBudgetRetry } from "../lib/budget.js";
import { progressLabel } from "../lib/progress.js";
import Making from "./Making.jsx";
import { Button, IconButton, PanelSection, Segmented } from "./ui.jsx";
import ReportReader from "./ReportReader.jsx";
import { CloseIcon, DocIcon, DownloadIcon } from "./icons.jsx";

const when = (iso) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
};

// A report's sections to pick from and add after the current slide. Only
// sections with something to show are offered; References last as written.
function SectionPicker({ projectId, documentId, insertAt, onInsert, onClose }) {
  const [sections, setSections] = useState(null);
  const [chosen, setChosen] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  useEffect(() => {
    let live = true;
    apiGetDocument(projectId, documentId).then((d) => {
      if (!live) return;
      const order = d.body.order ?? Object.keys(d.body.content ?? {});
      const has = (sec) => sec && ((sec.paragraphs ?? []).some((p) => String(p).trim()) || (sec.entries ?? []).length || sec.table?.header?.length);
      setSections(order.filter((n) => has(d.body.content?.[n])));
    }).catch((e) => live && setError(e.message));
    return () => { live = false; };
  }, [projectId, documentId]);
  async function add() {
    setBusy(true); setError(null);
    try {
      const { index, total } = insertAt();
      const scenes = await apiReportSlides(projectId, documentId, { sections: chosen, index, total: total + chosen.length });
      const out = await onInsert(scenes, index);
      if (out && out.ok === false) throw new Error(out.message ?? "the slides could not be added");
      onClose();
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  }
  return (
    <div data-report-sections className="arrive mt-3 space-y-1 border-t border-line pt-2">
      {!sections && !error && <p className="text-ui text-fg-muted">Reading the report…</p>}
      {sections?.map((n) => (
        <label key={n} className="flex cursor-pointer items-center gap-2.5 rounded-sm px-1.5 py-1.5 text-sm text-fg transition-colors hover:bg-hover">
          <input type="checkbox" className="h-4 w-4 accent-ember" checked={chosen.includes(n)} onChange={(e) => setChosen((c) => (e.target.checked ? [...c, n] : c.filter((x) => x !== n)))} />
          <span className="truncate">{n}</span>
        </label>
      ))}
      {error && <p role="alert" className="text-ui text-danger">{error}</p>}
      <div className="flex justify-end gap-1 pt-1">
        <Button size="sm" onClick={onClose}>Cancel</Button>
        <Button size="sm" variant="ink" data-add-report-slides loading={busy} disabled={!chosen.length} onClick={add}>{chosen.length ? `Add ${chosen.length} slide${chosen.length > 1 ? "s" : ""}` : "Add"}</Button>
      </div>
    </div>
  );
}

// `start` writes it without a press: it was asked for along with the slides.
export default function ProjectReport({ projectId, revision, insertAt, onInsert, start = false, onDone = null, sourceDeck = null }) {
  const [reading, setReading] = useState(null), [older, setOlder] = useState(false);
  // The deck it was made from may have a report of its own.
  useEffect(() => { let live = true; setOlder(false); if (sourceDeck) api.project(sourceDeck).then((r) => { if (live) setOlder(Boolean(r.project?.report)); }).catch(() => {}); return () => { live = false; }; }, [sourceDeck]);
  const [picking, setPicking] = useState(null);
  const [documents, setDocuments] = useState(null);
  const [depth, setDepth] = useState("full");
  const [status, setStatus] = useState(null), [section, setSection] = useState(null), [share, setShare] = useState(null);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  const run = useRef(null);
  const load = useCallback(() => { apiListDocuments(projectId).then(setDocuments).catch((e) => setError(e.message)); }, [projectId]);
  useEffect(() => { setDocuments(null); setError(null); load(); }, [load]);
  useEffect(() => () => run.current?.abort(), []);

  async function write() {
    setError(null); setNotice(null); setStatus("Starting…"); setSection(null); setShare(null);
    try {
      await withBudgetRetry((allowOverrun) => {
        const r = api.projectReport(projectId, { depth, allowOverrun }, {
          status: (p) => { setStatus(progressLabel(p)); setSection(p.section ?? null); setShare(p.total ? (p.index ?? 0) / p.total : null); },
          result: (out) => {
            const missing = (out?.skipped ?? []).map((s) => s.section);
            setNotice(missing.length ? `Written, but the model could not write: ${missing.join(", ")}. Write again to retry.` : "Written.");
          },
        });
        run.current = r;
        return r.promise;
      });
    } catch (e) {
      if (e.name !== "AbortError") setError(e.message);
    } finally {
      run.current = null; setStatus(null); load(); onDone?.();
    }
  }

  useEffect(() => { if (start && status === null) write(); }, [start]);
  const busy = status !== null, some = older || documents?.length > 0;
  const written = [...(documents ?? []), ...(older ? [{ deck: true, title: "Report", note: "Made with the slides" }] : [])];
  return (
    <div data-project-report className="space-y-6">
      {some && <div className="settle space-y-3">
        {written.map((d, i) => (
          <article key={d.id ?? "deck"} data-document={d.id} className="report-card">
            <header><DocIcon aria-hidden="true" />
              <div className="min-w-0 flex-1"><h3 className="line-clamp-2 text-sm font-semibold text-fg">{d.title}</h3>
                <p className="text-ui text-fg-muted">{d.note ?? when(d.createdAt)}{!d.deck && revision != null && d.basisRevision !== revision && i === 0 ? " · slides changed since" : ""}</p></div>
            </header>
            <Button variant={i ? "outline" : "ink"} data-read-report className="w-full" onClick={() => setReading(d.deck ? "deck" : d)}>Open report</Button>
            <div className="flex items-center gap-1">
              {!d.deck && onInsert && picking !== d.id && <Button size="sm" data-report-to-slides className="-ml-1" onClick={() => setPicking(d.id)} title="Add parts of this report after the current slide">Add to slides…</Button>}
              <span className="flex-1" />
              <IconButton size="sm" label={`Download ${d.title} as Word`} icon={DownloadIcon} data-download-document onClick={() => (d.deck ? fromDeck(sourceDeck).onDownload() : apiDownloadDocument(projectId, d.id)).catch((e) => setError(e.message))} />
              {!d.deck && <IconButton size="sm" label={`Remove ${d.title}`} icon={CloseIcon} onClick={() => apiRemoveDocument(projectId, d.id).then(load).catch((e) => setError(e.message))} />}
            </div>
            {!d.deck && picking === d.id && <SectionPicker projectId={projectId} documentId={d.id} insertAt={insertAt} onInsert={onInsert} onClose={() => setPicking(null)} />}
          </article>
        ))}
      </div>}
      {busy ? <Making kind="page" label={status} words={section} share={share} onStop={() => run.current?.abort()} /> : (
        <PanelSection title={some ? "Write a new one" : "Write a report"}>
          <Segmented label="Report length" className="flex w-full" value={depth} onChange={setDepth} options={[{ value: "brief", label: "Brief" }, { value: "full", label: "Full" }]} />
          <Button variant={some ? "outline" : "ink"} data-write-report className="w-full" onClick={write} title="From the slides, their notes and your files">Write report</Button>
        </PanelSection>
      )}
      {notice && !busy && <p role="status" className="arrive text-ui text-fg-muted">{notice}</p>}
      {error && <p role="alert" className="text-ui text-danger">{error}</p>}
      {reading && <ReportReader title={reading.title ?? "Report"} onClose={() => setReading(null)} {...(reading === "deck" ? fromDeck(sourceDeck) : {
        load: () => apiGetDocument(projectId, reading.id).then((d) => d.body), pages: (onStep) => api.reportPages(projectId, reading.id, onStep), onDownload: () => apiDownloadDocument(projectId, reading.id),
        onAdd: onInsert && (async (name) => {
          const { index, total } = insertAt(), out = await onInsert(await apiReportSlides(projectId, reading.id, { sections: [name], index, total: total + 1 }), index);
          if (out && out.ok === false) throw new Error(out.message ?? "The slide could not be added.");
        }),
      })} />}
    </div>
  );
}

const fromDeck = (slug) => ({
  load: () => api.report(slug).then((r) => r.report),
  pages: async (onStep) => { await api.renderReport(slug); onStep("laying-out"); return (await api.reportPreview(slug)).previewPages ?? []; },
  onDownload: async () => { const r = await api.renderReport(slug), a = document.createElement("a"); a.href = r.docx; a.download = ""; a.click(); },
});

// The speaker script, written into each slide's notes. What was written
// lands in one step when the run ends or is stopped, so one undo takes it
// back; notes the person wrote are kept unless they tick "Replace mine".
export function ProjectScript({ projectId, getScenes, onWritten, start = false, onDone = null }) {
  const [status, setStatus] = useState(null), [share, setShare] = useState(null);
  const [overwrite, setOverwrite] = useState(false);
  const [notice, setNotice] = useState(null);
  const [error, setError] = useState(null);
  const run = useRef(null);
  useEffect(() => () => run.current?.abort(), []);

  async function write() {
    setError(null); setNotice(null); setStatus("Starting…");
    const written = [], skipped = [];
    try {
      await withBudgetRetry((allowOverrun) => {
        const r = api.projectScript(projectId, { scenes: getScenes(), overwrite, allowOverrun }, {
          status: (p) => { setStatus(progressLabel(p)); setShare(p.total ? (p.index ?? 0) / p.total : null); },
          slide: (s) => { if (s?.words) written.push(s); else if (s) skipped.push(s); },
        });
        run.current = r;
        return r.promise;
      });
    } catch (e) {
      if (e.name !== "AbortError") setError(e.message);
    } finally {
      run.current = null;
      setStatus(null);
      onDone?.();
      if (written.length) {
        const out = await onWritten(written);
        if (out && out.ok === false) setError(out.message ?? "the notes could not be written");
      }
      const own = skipped.filter((s) => s.reason === "your own notes").length;
      if (written.length || skipped.length) {
        setNotice(`Notes written for ${written.length} slide${written.length === 1 ? "" : "s"}${own ? ` · ${own} kept as you wrote them` : ""}${skipped.length - own ? ` · ${skipped.length - own} skipped` : ""}. Undo takes them back.`);
      }
    }
  }

  useEffect(() => { if (start && status === null) write(); }, [start]);
  const busy = status !== null;
  const hasNotes = getScenes().some((s) => s.notes?.trim());
  return (
    <PanelSection data-project-script title="Speaker notes" action={<IconButton size="sm" label="Download every slide's notes as Word" icon={DownloadIcon} data-download-script disabled={busy || !hasNotes} onClick={() => { setError(null); apiDownloadScript(projectId, getScenes()).catch((e) => setError(e.message)); }} />}>
      {busy ? <Making kind="notes" label={status} share={share} onStop={() => run.current?.abort()} />
        : <Button variant="outline" data-write-script className="w-full" onClick={write}>Write notes for every slide</Button>}
      {hasNotes && !busy && <label className="flex cursor-pointer items-center gap-2.5 text-sm text-fg-muted">
        <input type="checkbox" className="h-4 w-4 accent-ember" checked={overwrite} disabled={busy} onChange={(e) => setOverwrite(e.target.checked)} />
        Replace the ones I wrote
      </label>}
      {notice && !busy && <p role="status" className="arrive text-ui text-fg-muted">{notice}</p>}
      {error && <p role="alert" className="text-ui text-danger">{error}</p>}
    </PanelSection>
  );
}

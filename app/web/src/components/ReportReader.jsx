// A report opened to be read, over the slides it belongs to: its sections at
// the side, the text in the middle, and the pages of the real Word file.
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import ReportDocument, { sectionsOf } from "./ReportDocument.jsx";
import Making from "./Making.jsx";
import { Button, Empty, IconButton, Segmented, Skeleton } from "./ui.jsx";
import { BackIcon, DownloadIcon } from "./icons.jsx";

// What drawing the pages goes through, as the server names it.
const STEPS = [["word", "Writing the Word file"], ["numbering", "Numbering the contents"], ["laying-out", "Laying out the pages"], ["drawing", "Drawing each page"]];

/** `load` answers with the report, `pages` with the addresses of its printed
 *  pages, saying each step as it comes to it, `onAdd` puts one section after the current slide. */
export default function ReportReader({ title, load, pages, onDownload, onAdd = null, onClose }) {
  const node = useRef(null), body = useRef(null), id = useId();
  const [report, setReport] = useState(null), [printed, setPrinted] = useState(null), [view, setView] = useState("read");
  const [here, setHere] = useState(0), [busy, setBusy] = useState(null), [said, setSaid] = useState(null), [error, setError] = useState(null), [step, setStep] = useState(0);
  useLayoutEffect(() => { const d = node.current; d.showModal(); return () => { if (d.open) d.close(); }; }, []);
  useEffect(() => { let live = true; load().then((r) => live && setReport(r)).catch((e) => live && setError(e.message)); return () => { live = false; }; }, []);
  // The pages are drawn from the Word file the first time they are wanted.
  useEffect(() => {
    if (view !== "pages" || printed) return undefined;
    let live = true; setError(null); setStep(0);
    pages((name) => live && setStep((was) => Math.max(was, STEPS.findIndex(([key]) => key === name)))).then((all) => live && setPrinted(all)).catch((e) => { if (live) { setError(e.message); setView("read"); } });
    return () => { live = false; };
  }, [view]);
  const names = report ? sectionsOf(report) : [];
  function follow() {
    const top = body.current.getBoundingClientRect().top + 120, all = [...body.current.querySelectorAll("[data-report-section]")];
    const end = body.current.scrollTop + body.current.clientHeight >= body.current.scrollHeight - 4;
    setHere(end ? all.length - 1 : Math.max(0, all.findLastIndex((n) => n.getBoundingClientRect().top <= top)));
  }
  const goTo = (i) => body.current.querySelectorAll("[data-report-section]")[i]?.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
  async function run(what, words, after) {
    setBusy(what); setError(null); setSaid(null);
    try { await words(); if (after) setSaid(after); } catch (e) { setError(e.message); }
    setBusy(null);
  }
  return (
    <dialog ref={node} aria-labelledby={id} data-report-reader className="reader" onKeyDown={(e) => e.stopPropagation()} onCancel={(e) => { e.preventDefault(); onClose(); }}>
      <header className="reader-bar">
        <IconButton label="Back to the slides" icon={BackIcon} onClick={onClose} />
        <h2 id={id} className="min-w-0 flex-1 truncate text-title font-semibold text-fg">{report?.title ?? title}</h2>
        <Segmented label="How to look at it" value={view} onChange={setView} options={[{ value: "read", label: "Read" }, { value: "pages", label: "As it prints" }]} />
        <Button variant="primary" data-reader-word loading={busy === "word"} onClick={() => run("word", onDownload)}>{busy !== "word" && <DownloadIcon className="h-4 w-4" />}<span className="max-sm:sr-only">Download Word</span></Button>
      </header>
      {(error || said) && <p role={error ? "alert" : "status"} className={`arrive mx-auto mt-3 rounded-md px-4 py-2 text-ui ${error ? "bg-danger/10 text-danger" : "bg-sunken text-fg"}`}>{error ?? said}</p>}
      <div className="reader-room">
        {view === "read" && names.length > 1 && <nav aria-label="Sections" className="reader-list">{names.map((name, i) => <button key={name} type="button" aria-current={here === i ? "true" : undefined} onClick={() => goTo(i)}><span>{i + 1}</span>{name}</button>)}</nav>}
        <div ref={body} tabIndex={0} aria-label={view === "read" ? "The report" : "Its pages"} className="reader-body" onScroll={view === "read" ? follow : undefined}>
          {view === "read" ? (
            <div className="reader-sheet">
              {report ? (names.length ? <ReportDocument report={report} anchor={id} busy={busy !== null} onAdd={onAdd && ((name) => run("slide", () => onAdd(name), `“${name}” is a slide now, after the one you were on.`))} /> : <Empty title="Nothing was written in it" />)
                : !error && <div role="status" aria-label="Opening the report" className="space-y-4">{["w-1/2", "w-full", "w-11/12", "w-4/5", "w-full", "w-2/3"].map((c, i) => <Skeleton key={i} className={`h-4 ${c}`} />)}</div>}
            </div>
          ) : printed ? (
            <div className="reader-pages settle">{printed.map((src, i) => <img key={i} src={src} alt={`Page ${i + 1} of ${printed.length}`} loading={i > 1 ? "lazy" : undefined} />)}</div>
          ) : <div className="grid min-h-full"><Making large label="Getting the pages ready" words={[report?.title ?? title, ...names]} steps={STEPS.map(([, name]) => name)} at={step} /></div>}
        </div>
      </div>
    </dialog>
  );
}

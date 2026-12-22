import { useEffect, useMemo, useRef, useState } from "react";
import { Button, Spinner } from "./ui.jsx";
import { layoutTemplateList } from "../lib/v2create.js";
import { buildLayoutScene } from "../../../../packages/editor/layout-templates.js";
import { sceneToSvg } from "../../../../packages/editor/scene-svg.js";

const SOURCE_TYPES = ".md,.txt,.markdown,.docx,.pdf";
const PPTX = ".pptx,application/vnd.openxmlformats-officedocument.presentationml.presentation";

// Every way a presentation starts, in view: say what it is about, or bring
// something. There is no first step that only asks which way.
export default function StartPresentation({ busy, error, onTopic, onSourceFile, onPowerPoint, onBlank, onLayout }) {
  const [topic, setTopic] = useState(""), [choosing, setChoosing] = useState(false);
  const source = useRef(null), pptx = useRef(null);
  const pick = (handler) => (event) => { const file = event.target.files?.[0]; event.target.value = ""; if (file) handler(file); };
  const submit = (event) => { event.preventDefault(); if (topic.trim() && !busy) onTopic(topic.trim()); };
  const way = "rounded-md px-2.5 py-1.5 text-[14px] text-fg-muted underline-offset-4 transition-colors hover:bg-hover hover:text-fg disabled:opacity-50";
  return (
    <section aria-labelledby="start-title" data-workspace-create className="mb-12">
      <h2 id="start-title" className="mb-2 text-[15px] font-medium text-fg">Start a presentation</h2>
      <form onSubmit={submit} className="flex flex-wrap gap-2">
        <input data-start-topic value={topic} onChange={(event) => setTopic(event.target.value)} aria-label="What the presentation is about"
          placeholder="What is it about?" autoComplete="off" maxLength={400}
          className="min-w-0 flex-[1_1_20rem] rounded-md border border-line-strong bg-field px-4 py-3 text-[17px] text-fg outline-none placeholder:text-fg-faint focus-visible:border-fg focus-visible:ring-1 focus-visible:ring-fg" />
        <Button type="submit" variant="ink" data-create-ai disabled={!topic.trim() || busy !== null} className="rounded-md! px-6 text-[15px]">Plan it</Button>
      </form>
      <div className="mt-2 flex flex-wrap items-center gap-x-1 gap-y-1">
        <span className="mr-1 text-[14px] text-fg-faint">or begin from</span>
        <input ref={source} type="file" accept={SOURCE_TYPES} hidden data-start-source onChange={pick((file) => onSourceFile(file, topic.trim()))} />
        <button type="button" className={way} disabled={busy !== null} onClick={() => source.current.click()}>{busy === "source" ? "Reading your file…" : "a document"}</button>
        <input ref={pptx} type="file" accept={PPTX} hidden onChange={pick(onPowerPoint)} />
        <button type="button" className={way} data-import-pptx disabled={busy !== null} onClick={() => pptx.current.click()}>{busy === "pptx" ? "Opening the PowerPoint…" : "a PowerPoint"}</button>
        <button type="button" className={way} data-create-layout disabled={busy !== null} onClick={() => setChoosing(true)}>a layout</button>
        <button type="button" className={way} data-create-blank disabled={busy !== null} onClick={onBlank}>{busy === "blank" ? "Creating…" : "a blank slide"}</button>
      </div>
      {error && <p role="alert" className="mt-3 text-[14px] text-danger">{error}</p>}
      {choosing && <LayoutChooser busy={busy === "layout"} onClose={() => setChoosing(false)} onPick={onLayout} />}
    </section>
  );
}

function LayoutChooser({ busy, onClose, onPick }) {
  const dialog = useRef(null);
  const layouts = useMemo(() => layoutTemplateList().map((layout) => ({ ...layout, svg: sceneToSvg(buildLayoutScene(layout.id, null), { wrapText: true }) })), []);
  useEffect(() => { dialog.current.showModal(); }, []);
  return (
    <dialog ref={dialog} aria-labelledby="layout-title" onClose={onClose} data-layout-chooser className="layout-dialog"
      onClick={(event) => { if (event.target === dialog.current && !busy) dialog.current.close(); }}>
      <div className="p-6">
        <div className="mb-4 flex items-center gap-3">
          <h2 id="layout-title" className="text-[18px] font-semibold">Choose a first slide</h2>
          {busy && <span role="status" className="flex items-center gap-2 text-[14px] text-fg-muted"><Spinner /> Creating…</span>}
          <Button size="sm" className="ml-auto" disabled={busy} onClick={() => dialog.current.close()}>Cancel</Button>
        </div>
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(180px,1fr))] gap-x-4 gap-y-5" data-layout-grid>
          {layouts.map((layout) => (
            <li key={layout.id}>
              <button type="button" data-layout-pick={layout.id} disabled={busy} onClick={() => onPick(layout.id, layout.name)} className="group block w-full text-left outline-none disabled:opacity-60">
                <span aria-hidden="true" className="slide-frame block group-focus-visible:outline-2" dangerouslySetInnerHTML={{ __html: layout.svg }} />
                <span className="mt-1.5 block text-[14px] text-fg">{layout.name}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </dialog>
  );
}

import { useCallback, useEffect, useState } from "react";
import { api } from "../api.js";
import { Button, Empty, IconButton } from "../components/ui.jsx";
import Making from "../components/Making.jsx";
import { DownloadIcon, RefreshIcon } from "../components/icons.jsx";
import ProjectPage, { Notice, TextSkeleton, useProject } from "../components/ProjectNav.jsx";
import { withBudgetRetry } from "../lib/budget.js";

export default function ScriptView({ slug, refreshToken, onBack, onNavigate }) {
  const project = useProject(slug, refreshToken);
  const [state, setState] = useState(null);
  const [writing, setWriting] = useState(null); // a slide's index, or "all"
  const [said, setSaid] = useState(""), [error, setError] = useState("");

  const refresh = useCallback(() => api.script(slug).then(setState).catch(() => setState({ exists: false, slides: [] })), [slug]);
  useEffect(() => { refresh(); }, [refresh, refreshToken]);

  function write(index = null) {
    if (writing !== null) return;
    setError(""); setWriting(index ?? "all");
    setSaid(index === null ? "Writing what to say…" : `Writing slide ${index + 1} again…`);
    withBudgetRetry((allowOverrun) => api.generateScript(slug, { ...(index === null ? {} : { index }), allowOverrun }, {
      status: (p) => { if (p?.index != null && p?.total != null) setSaid(`Writing slide ${p.index + 1} of ${p.total}…`); },
      result: () => refresh(),
    }).promise).catch((e) => setError(e.message)).finally(() => { setWriting(null); setSaid(""); });
  }

  const busy = writing !== null, none = project && !project.deck;
  return (
    <ProjectPage project={project} active="script" onNavigate={onNavigate} onBack={onBack} data-script-view
      actions={state?.exists && (
        <>
          <Button variant="outline" onClick={() => write()} disabled={busy}><RefreshIcon className="h-4 w-4" /><span className="max-sm:sr-only">Write again</span></Button>
          <a href={`/api/decks/${slug}/download/script.md`} className="press tap inline-flex h-9 items-center gap-2 rounded-md bg-ember px-4 text-sm font-medium text-on-ember hover:bg-ember-hi"><DownloadIcon className="h-4 w-4" /><span className="max-sm:sr-only">Download</span></a>
        </>
      )}>
      {said && <div className="mb-5"><Making kind="notes" label={said} /></div>}
      {error && <div className="mb-5"><Notice>{error}</Notice></div>}
      {none ? <Empty title="No slides to speak to yet" hint="Make slides from the report first." />
        : !state ? <TextSkeleton />
        : !state.exists ? !busy && <Empty title="No script yet" hint="What each person says, slide by slide." action={<Button variant="primary" onClick={() => write()}>Write the script</Button>} />
        : (
          <ol className="script">
            {state.slides.map((s) => (
              <li key={s.index} data-writing={writing === s.index || undefined}>
                <span className="script-number">{s.index + 1}</span>
                <div className="min-w-0 flex-1">
                  <h2>{s.headline}</h2>
                  {s.presenter && <p className="script-who">{s.presenter}</p>}
                  <p className={s.written ? "" : "text-fg-faint"}>{s.written ? s.body : "Not written yet."}</p>
                </div>
                <IconButton size="sm" label={`Write slide ${s.index + 1} again`} icon={RefreshIcon} disabled={busy} onClick={() => write(s.index)} />
              </li>
            ))}
          </ol>
        )}
    </ProjectPage>
  );
}

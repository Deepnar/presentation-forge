// A deck's address. Its home is the editor, so this finishes whatever the deck
// still needs and goes there; it only stays on screen while a deck is being
// written, was stopped partway, or cannot be opened.
import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "../api.js";
import { Button, Spinner } from "../components/ui.jsx";
import { ProjectHeader, useProject } from "../components/ProjectNav.jsx";
import { HandoffError } from "../components/OpenInEditor.jsx";
import { useEditorHandoff } from "../lib/useEditorHandoff.js";
import { withBudgetRetry } from "../lib/budget.js";
import { progressLabel } from "../lib/progress.js";

const POLL_MS = 3000;

export default function DeckGate({ slug, accountKey, refreshToken, onBack, onNavigate, onOpenProject, onDeckChanged, onOpenAccount }) {
  const project = useProject(slug, refreshToken);
  const [data, setData] = useState(null);
  const [missing, setMissing] = useState(false);
  const [working, setWorking] = useState(null); // "resume" | "finalize" while this page runs it
  const [label, setLabel] = useState("");
  const [error, setError] = useState("");
  const { state, open } = useEditorHandoff({ slug, mode: data?.meta?.mode, accountKey, onOpenProject });
  const live = useRef(true), tried = useRef(false);

  useEffect(() => { live.current = true; return () => { live.current = false; }; }, []);
  const load = useCallback(() => api.deck(slug)
    .then((r) => { if (live.current) { setData({ meta: r.meta ?? {}, run: r.run ?? {} }); setMissing(false); } })
    .catch(() => { if (live.current) setMissing(true); }), [slug]);
  useEffect(() => { setData(null); setMissing(false); setError(""); tried.current = false; load(); }, [load]);

  const run = data?.run, writing = Boolean(run?.active) && !working;
  useEffect(() => {
    if (!writing) return undefined;
    const timer = setInterval(load, POLL_MS);
    return () => clearInterval(timer);
  }, [writing, load]);

  const carryOn = useCallback(async (kind) => {
    setWorking(kind); setError(""); setLabel("");
    const start = kind === "resume" ? api.resumeGenerate : api.finalizeDeck;
    try {
      await withBudgetRetry((allowOverrun) => start(slug, { allowOverrun }, {
        status: (p) => { if (live.current) setLabel(progressLabel(p) ?? ""); }, result: () => {},
      }).promise);
      onDeckChanged?.();
    } catch (err) { if (live.current) setError(err.message); }
    await load();
    if (live.current) setWorking(null);
  }, [slug, load, onDeckChanged]);

  const ready = Boolean(data) && !working && !run.active && !run.resumable && !run.needsFinalize;
  useEffect(() => {
    if (!data || working || run.active || tried.current) return;
    if (run.needsFinalize) { tried.current = true; carryOn("finalize").then(() => { tried.current = false; }); }
    else if (ready) { tried.current = true; open(); }
  }, [data, working, run, ready, carryOn, open]);

  const failed = state.status === "error" || state.status === "expired";
  const settled = missing || failed || error || writing || working || run?.resumable;
  if (!settled) {
    return (
      <div role="status" data-deck-gate="opening" className="flex h-full items-center justify-center gap-2 text-sm text-fg-muted">
        <Spinner />{state.message || "Opening your presentation…"}
      </div>
    );
  }
  return (
    <div data-deck-gate className="mx-auto w-full max-w-4xl px-5 py-8 sm:px-10">
      <ProjectHeader project={project} active="deck" onNavigate={onNavigate} onBack={onBack} />
      <div className="mt-6 max-w-xl space-y-3 text-[14px] text-fg">
        {missing ? <p>There are no slides here yet. What this project has is under the headings above.</p>
          : failed ? (
            <HandoffError state={state}>
              <div className="mt-3 flex flex-wrap gap-2">
                {state.code === "import-target-deleted"
                  ? <Button variant="primary" data-deck-again onClick={() => open({ again: true })}>Make it again</Button>
                  : state.code !== "unsupported-content" && <Button variant="outline" onClick={() => open()}>Try again</Button>}
                <a className="rounded px-2 py-1.5 text-sm underline underline-offset-4" href={`/api/decks/${encodeURIComponent(slug)}/download/deck.pptx`} download>Download the PowerPoint</a>
              </div>
            </HandoffError>
          ) : working || writing ? (
            <>
              <p role="status" className="flex items-center gap-2"><Spinner />{label || (working === "finalize" ? "Finishing the last checks…" : run.total ? `Writing slides: ${run.written} of ${run.total} done` : "Working on it…")}</p>
              <p className="text-fg-muted">It opens in the editor when it is done. You can leave this page and come back.</p>
              {(writing || working === "resume") && <Button variant="outline" onClick={() => api.stopGenerate(slug).catch((err) => setError(err.message))}>Stop</Button>}
            </>
          ) : run?.resumable ? (
            <>
              <p>This presentation stopped partway: {run.written} of {run.total} slides are written.</p>
              {run.stop && !error && <p data-deck-stop={run.stop.code}>{run.stop.message}</p>}
              <div className="flex flex-wrap gap-2">
                <Button variant="primary" data-deck-continue onClick={() => carryOn("resume")}>Write the rest</Button>
                {run.written > 0 && <Button variant="outline" data-deck-open-part onClick={() => open({ partial: true })}>Open what is written</Button>}
                {["credit", "key", "limit"].includes(run.stop?.code) && <Button variant="outline" onClick={onOpenAccount}>Open your account</Button>}
              </div>
              {run.written > 0 && <p className="text-fg-muted">You can edit it and add slides of your own now; the rest can still be written later, around them.</p>}
            </>
          ) : run?.needsFinalize ? <Button variant="primary" onClick={() => carryOn("finalize")}>Finish it</Button> : null}
        {error && <p role="alert" className="text-danger">{error}</p>}
      </div>
    </div>
  );
}

// A deck's address. Its home is the editor, so this finishes whatever the deck
// still needs and goes there; it only stays on screen while a deck is being
// written, was stopped partway, or cannot be opened.
import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "../api.js";
import { Button, Empty } from "../components/ui.jsx";
import Making from "../components/Making.jsx";
import ProjectPage, { Notice, useProject } from "../components/ProjectNav.jsx";
import { HandoffError } from "../components/OpenInEditor.jsx";
import { useEditorHandoff } from "../lib/useEditorHandoff.js";
import { withBudgetRetry } from "../lib/budget.js";
import { progressLabel } from "../lib/progress.js";

const POLL_MS = 3000;

export default function DeckGate({ slug, accountKey, refreshToken, onBack, onNavigate, onOpenProject, onDeckChanged, onOpenAccount, onOpenChat = null }) {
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
      <div data-deck-gate="opening" className="grid h-full"><Making large kind="slide" label={state.message || "Opening your presentation…"} /></div>
    );
  }
  const stop = () => api.stopGenerate(slug).catch((err) => setError(err.message));
  return (
    <ProjectPage project={project} active="deck" onNavigate={onNavigate} onBack={onBack} data-deck-gate>
      <div className="mx-auto max-w-xl space-y-4 text-body leading-relaxed text-fg">
        {missing ? <Empty title="No slides here yet" hint={onOpenChat ? "The outline is waiting for your yes in its chat." : null} action={onOpenChat && <Button variant="primary" data-deck-chat onClick={onOpenChat}>Open the chat</Button>} />
          : failed ? (
            <HandoffError state={state}>
              <div className="mt-3 flex flex-wrap items-center gap-3">
                {state.code === "import-target-deleted"
                  ? <Button variant="primary" data-deck-again onClick={() => open({ again: true })}>Make it again</Button>
                  : state.code !== "unsupported-content" && <Button variant="outline" onClick={() => open()}>Try again</Button>}
                <a className="text-sm underline underline-offset-4" href={`/api/decks/${encodeURIComponent(slug)}/download/deck.pptx`} download>Download the PowerPoint</a>
              </div>
            </HandoffError>
          ) : working || writing ? (
            <>
              <Making kind="slide" share={run?.total ? Math.min(1, run.written / run.total) : null} onStop={writing || working === "resume" ? stop : null} label={label || (working === "finalize" ? "Finishing the last checks…" : run?.total ? `Writing slide ${Math.min(run.total, run.written + 1)} of ${run.total}…` : "Working on it…")} />
              <p className="text-sm text-fg-muted">It opens by itself when it is done. You can leave and come back.</p>
            </>
          ) : run?.resumable ? (
            <>
              <h2 className="text-title font-semibold">{run.written} of {run.total} slides are written</h2>
              {run.stop && !error && <p data-deck-stop={run.stop.code}>{run.stop.message}</p>}
              <div className="flex flex-wrap gap-2">
                <Button variant="primary" data-deck-continue onClick={() => carryOn("resume")}>Write the rest</Button>
                {run.written > 0 && <Button variant="outline" data-deck-open-part title="The rest can still be written later, around your changes." onClick={() => open({ partial: true })}>Open what is written</Button>}
                {["credit", "key", "limit"].includes(run.stop?.code) && <Button variant="outline" onClick={onOpenAccount}>Open your account</Button>}
              </div>
            </>
          ) : run?.needsFinalize ? <Button variant="primary" onClick={() => carryOn("finalize")}>Finish it</Button> : null}
        {error && <Notice>{error}</Notice>}
      </div>
    </ProjectPage>
  );
}

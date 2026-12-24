// How much the slides of a project written from a brief say, and the rest of
// them when writing stopped partway.
import { useEffect, useRef, useState } from "react";
import { api } from "../api.js";
import { progressLabel } from "../lib/progress.js";
import { withBudgetRetry } from "../lib/budget.js";
import { Button, ConfirmModal, PanelSection, Segmented } from "./ui.jsx";
import Making from "./Making.jsx";

const AMOUNTS = [["sparse", "Less"], ["balanced", "Normal"], ["dense", "More"]];

export default function ProjectSource({ slug, busy, onRewritten }) {
  const [amount, setAmount] = useState(null); // null until the deck answers; a deleted deck never does
  const [run, setRun] = useState(null);
  const [asking, setAsking] = useState(null);
  const [status, setStatus] = useState("");
  const [error, setError] = useState(null);
  const live = useRef(true), mode = useRef("light");
  useEffect(() => {
    live.current = true;
    api.deck(slug).then((r) => { if (live.current) { mode.current = r.meta?.mode === "dark" ? "dark" : "light"; setAmount(r.meta?.density ?? "balanced"); setRun(r.run ?? null); } }).catch(() => {});
    return () => { live.current = false; };
  }, [slug]);
  if (!amount) return null;

  async function rewrite(density) {
    setAsking(null); setError(null); setStatus("Rewriting the slides…");
    try {
      await withBudgetRetry((allowOverrun) => api.sweepDensity(slug, { density, allowOverrun }, {
        status: (p) => { if (live.current && p?.index != null && p?.total) setStatus(`Rewriting slide ${p.index + 1} of ${p.total}…`); },
        result: () => {},
      }).promise);
      if (!live.current) return;
      setAmount(density);
      setStatus("Bringing the new words in…");
      await onRewritten(mode.current);
    } catch (err) { if (live.current) setError(err.message); }
    finally { if (live.current) setStatus(""); }
  }
  // The deck stopped partway and was opened as it was.
  async function writeRest() {
    setError(null); setStatus("Writing the rest of the slides…");
    const say = { status: (p) => { if (live.current) setStatus(progressLabel(p) ?? "Writing the rest of the slides…"); }, result: () => {} };
    try {
      await withBudgetRetry((allowOverrun) => api.resumeGenerate(slug, { allowOverrun }, say).promise);
      if ((await api.deck(slug)).run?.needsFinalize) await withBudgetRetry((allowOverrun) => api.finalizeDeck(slug, { allowOverrun }, say).promise);
      if (!live.current) return;
      setStatus("Bringing the new slides in…");
      await onRewritten(mode.current);
    } catch (err) { if (live.current) setError(err.message); }
    finally {
      const now = await api.deck(slug).catch(() => null);
      if (live.current) { if (now) setRun(now.run ?? null); setStatus(""); }
    }
  }
  return (
    <div data-project-source className="space-y-6">
      {run?.resumable && !run.active && (
        <div data-source-partial className="space-y-3 rounded-md bg-amber/10 p-3 text-sm text-fg">
          <p>{run.written} of {run.total} slides are written.{run.stop && !error ? ` ${run.stop.message}` : ""}</p>
          <Button size="sm" variant="ink" data-source-continue disabled={busy || Boolean(status)} onClick={writeRest}>Write the rest</Button>
        </div>
      )}
      <PanelSection title="Amount of text">
        <Segmented label="Amount of text" className="flex w-full" value={amount} disabled={busy || Boolean(status)} onChange={setAsking} options={AMOUNTS.map(([value, label]) => ({ value, label }))} />
        {status && <Making kind="slide" label={status} />}
        {error && <p role="alert" className="text-ui text-danger">{error}</p>}
      </PanelSection>
      {asking && <ConfirmModal title={`Rewrite the slides with ${asking === "sparse" ? "less" : asking === "dense" ? "more" : "a normal amount of"} text?`}
        body="It takes a few minutes. What you changed yourself stays, and Version history can take it back."
        confirmLabel="Rewrite" onCancel={() => setAsking(null)} onConfirm={() => rewrite(asking)} />}
    </div>
  );
}

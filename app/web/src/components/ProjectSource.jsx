// What a project written from a brief still has beside it: how much its slides
// say, and its research, report and script.
import { useEffect, useRef, useState } from "react";
import { api } from "../api.js";
import { progressLabel } from "../lib/progress.js";
import { withBudgetRetry } from "../lib/budget.js";
import { ConfirmModal } from "./ui.jsx";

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
    <div data-project-source className="flex flex-col gap-1.5 border-t border-line pt-2">
      {run?.resumable && !run.active && (
        <div data-source-partial className="flex flex-col gap-1.5 pb-1.5 text-[12.5px] text-fg">
          <span>{run.written} of {run.total} slides are written.{run.stop && !error ? ` ${run.stop.message}` : ""}</span>
          <button type="button" data-source-continue disabled={busy || Boolean(status)} onClick={writeRest}
            className="self-start rounded border border-line px-2.5 py-1 hover:bg-raised disabled:opacity-60">Write the rest</button>
        </div>
      )}
      <span className="text-[12px] text-fg-faint">Amount of text</span>
      <div role="group" aria-label="Amount of text" className="flex gap-1 rounded border border-line p-0.5">
        {AMOUNTS.map(([key, name]) => (
          <button key={key} type="button" data-amount={key} aria-pressed={amount === key} disabled={busy || Boolean(status)} onClick={() => { if (key !== amount) setAsking(key); }}
            className={`flex-1 rounded px-2 py-1 text-[12.5px] disabled:opacity-60 ${amount === key ? "bg-raised text-fg" : "text-fg-muted hover:text-fg"}`}>{name}</button>
        ))}
      </div>
      {status && <div role="status" className="text-[12px] text-fg-muted">{status}</div>}
      {error && <div role="alert" className="text-[12px] text-danger">{error}</div>}
      <nav aria-label="Written with this presentation" className="flex flex-wrap gap-x-3 text-[12.5px]">
        {[["research", "Research"], ["report", "Report"], ["script", "Script"]].map(([page, name]) => (
          <a key={page} href={`#/${page}/${encodeURIComponent(slug)}`} className="text-fg-muted underline underline-offset-4 hover:text-fg">{name}</a>
        ))}
      </nav>
      {asking && <ConfirmModal title={`Rewrite the slides with ${asking === "sparse" ? "less" : asking === "dense" ? "more" : "a normal amount of"} text?`}
        body="The AI rewrites the words on every slide, which takes a few minutes. What you changed yourself, the theme and the order stay. You can go back with History."
        confirmLabel="Rewrite" onCancel={() => setAsking(null)} onConfirm={() => rewrite(asking)} />}
    </div>
  );
}

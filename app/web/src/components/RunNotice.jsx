import { useEffect, useState } from "react";
import { runs } from "../lib/runs.js";
import { Button } from "./ui.jsx";

/** Says that work finished or stopped, to somebody who is looking elsewhere. */
export default function RunNotice({ titleOf, isWatching, onOpen }) {
  const [notes, setNotes] = useState([]);
  useEffect(() => runs.watch((end) => {
    if (end.cancelled || isWatching(end.chatId)) return;
    setNotes((all) => [...all.filter((n) => n.chatId !== end.chatId), end].slice(-3));
  }), [isWatching]);
  if (!notes.length) return null;
  const drop = (id) => setNotes((all) => all.filter((n) => n.chatId !== id));
  return (
    <div role="status" data-run-notices className="fixed bottom-4 right-4 z-40 grid w-[min(22rem,calc(100vw-2rem))] gap-2">
      {notes.map((n) => (
        <div key={n.chatId} data-run-notice={n.error ? "stopped" : "done"} className="fade-in rounded-2xl border border-line bg-panel p-4 shadow-[var(--shadow-float)]">
          <p className="text-[14px] font-medium text-fg">{titleOf(n.chatId)} {n.error ? "stopped" : "is ready"}</p>
          {n.error && <p className="mt-1 text-[13px] leading-relaxed text-fg-muted">{n.error}</p>}
          <div className="mt-3 flex gap-2">
            <Button size="sm" variant="primary" onClick={() => { drop(n.chatId); onOpen(n.chatId); }}>{n.error ? "See and continue" : "Open"}</Button>
            <Button size="sm" variant="outline" onClick={() => drop(n.chatId)}>Dismiss</Button>
          </div>
        </div>
      ))}
    </div>
  );
}

// Always in sight while the trial is open: that it is one, what in it is
// real, and where the whole of Forge is to be had.
import { useEffect, useState } from "react";
import { Dialog } from "../src/components/ui.jsx";
import { parseHash, READING } from "../src/lib/router.js";

const LISTS = [
  ["Works as it will for you", ["The editor: change anything on a slide, add slides, undo, go back to an earlier version", "All 68 themes, and other layouts for a slide", "Presenting, with speaker notes", "Downloads: PowerPoint, speaker script, Word report"]],
  ["Played back from a real run", ["The chat, outline and slides being written. Forge made this deck with a free AI model on 26 December 2026; it took about six minutes, shown faster here", "The report and the speaker script", "The Assistant offers one prepared change, for you to approve or turn down"]],
  ["Needs Forge on your computer", ["Your own subject, files, logo and PowerPoints", "Connecting an AI model. Never paste a key into this page", "Keeping your work: here it is gone when the page is loaded again"]],
];
const inApp = () => Boolean(location.hash) && ![...READING, "home", "tour-themes"].includes(parseHash(location.hash).view);

export default function TrialBar() {
  const [shown, setShown] = useState(inApp), [open, setOpen] = useState(false);
  useEffect(() => {
    const look = () => { setShown(inApp()); setOpen(false); };
    window.addEventListener("hashchange", look);
    return () => window.removeEventListener("hashchange", look);
  }, []);
  useEffect(() => { document.documentElement.classList.toggle("trying", shown); }, [shown]);
  if (!shown) return null;
  return (
    <aside className="trial-bar" aria-label="About this trial">
      <strong className="flex-none font-medium text-fg">Trial</strong>
      <span className="min-w-0 truncate max-sm:hidden">The AI's answers are a recording. The editor, themes and downloads are the real thing.</span>
      <button type="button" onClick={() => setOpen(true)} className="press flex-none rounded-md px-2 py-1 font-medium text-fg underline decoration-line-strong underline-offset-4 hover:bg-hover">What is real here?</button>
      <a href="#/install" className="press ml-auto flex-none rounded-full bg-ember px-3.5 py-1.5 font-medium text-on-ember transition-colors hover:bg-ember-hi">Get Forge</a>
      {open && (
        <Dialog title="What is real in this trial" onClose={() => setOpen(false)} width="38rem">
          <div className="space-y-6 text-sm leading-relaxed text-fg-muted">
            {LISTS.map(([title, items]) => <section key={title}><h3 className="text-body font-semibold text-fg">{title}</h3><ul className="mt-2 list-disc space-y-1.5 pl-5">{items.map((t) => <li key={t}>{t}</li>)}</ul></section>)}
          </div>
        </Dialog>
      )}
    </aside>
  );
}

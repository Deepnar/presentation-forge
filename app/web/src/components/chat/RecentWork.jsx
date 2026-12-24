// The last few presentations, one press away from where a new one starts.
import { useEffect, useId, useState } from "react";
import { sceneToSvg } from "../../../../../packages/editor/scene-svg.js";
import { validateScene } from "../../../../../packages/model/scene.ts";
import { ensureDeckFonts } from "../../fonts.js";
import { createCoverLoader, createCoverPreparer } from "../../lib/projectCovers.js";
import { onProjectsChanged } from "../../lib/projectPins.js";
import { relative } from "../../lib/time.js";
import { apiCover, apiList, projectSessionKey } from "../../lib/v2project.js";
import ProjectCover from "../ProjectCover.jsx";
import { ChevronIcon } from "../icons.jsx";

const KEPT = "forge.recent";

export const prepare = createCoverPreparer({ validate: validateScene, fonts: ensureDeckFonts, render: sceneToSvg });

export default function RecentWork({ accountKey, onOpen, onAll }) {
  const [projects, setProjects] = useState([]), [covers, setCovers] = useState(null);
  useEffect(() => {
    const stop = new AbortController();
    const loader = createCoverLoader({ request: apiCover, current: projectSessionKey, prepare, onExpired: () => setProjects([]) });
    setCovers(loader);
    // Only a shortcut: when it cannot be read, the page does without it.
    const read = () => apiList(undefined, { signal: stop.signal })
      .then((all) => setProjects([...all].sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt))).slice(0, 3))).catch(() => {});
    read();
    const back = () => { if (document.visibilityState === "visible" && loader.checkSession()) read(); };
    document.addEventListener("visibilitychange", back);
    const leave = onProjectsChanged(read);
    return () => { leave(); stop.abort(); loader.dispose(); document.removeEventListener("visibilitychange", back); };
  }, [accountKey]);
  const [open, setOpen] = useState(() => localStorage.getItem(KEPT) !== "shut"), list = useId();
  const fold = () => setOpen((was) => { localStorage.setItem(KEPT, was ? "shut" : "open"); return !was; });
  if (!projects.length || !covers) return null;
  return (
    <section data-recent-work={open ? "open" : "shut"} aria-labelledby={`${list}-name`} className="arrive relative z-1">
      <header className="flex items-center justify-between gap-3">
        <h2 id={`${list}-name`}><button type="button" aria-expanded={open} aria-controls={list} title={open ? "Hide these" : "Show these"} onClick={fold} className="fold-title">Pick up where you left off<ChevronIcon aria-hidden="true" /></button></h2>
        {open && <button type="button" onClick={onAll} className="rounded-sm px-1 text-ui text-fg-faint transition-colors hover:text-fg">See all</button>}
      </header>
      <ul id={list} hidden={!open} className="recent-row">
        {projects.map((p) => (
          <li key={p.id} className="recent-tile">
            <ProjectCover key={p.revision} project={p} loader={covers} onOpen={onOpen} onRefresh={() => {}} />
            <span className="min-w-0"><span className="block truncate text-ui font-medium text-fg">{p.title}</span><span className="block truncate text-caption text-fg-faint">{relative(p.updatedAt)}</span></span>
          </li>
        ))}
      </ul>
    </section>
  );
}

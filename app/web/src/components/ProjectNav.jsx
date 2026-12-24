import { useEffect, useState } from "react";
import { api } from "../api.js";
import { BackIcon } from "./icons.jsx";
import { IconButton, Loading, Skeleton } from "./ui.jsx";

const PAGES = [
  { key: "deck", label: "Slides", has: (p) => p.deck },
  { key: "report", label: "Report", has: (p) => p.report },
  { key: "research", label: "Research", has: (p) => p.research },
  { key: "script", label: "Script", has: (p) => p.script },
];

export function defaultProjectPage(project) {
  if (!project) return "deck";
  if (project.deck) return "deck";
  if (project.report) return "report";
  if (project.research) return "research";
  return "deck";
}

export function useProject(slug, refreshToken) {
  const [project, setProject] = useState(null);
  useEffect(() => {
    let live = true;
    if (!slug) return;
    api.project(slug)
      .then((r) => { if (live) setProject(r.project); })
      .catch(() => { if (live) setProject({ title: null, deck: true }); });
    return () => { live = false; };
  }, [slug, refreshToken]);
  return project;
}

// The pages of one piece of work, all under the same bar: the way back, its
// name, what else belongs to it, and the one thing to do on this page.
export default function ProjectPage({ project, active, onNavigate, onBack, actions = null, children, ...props }) {
  const pages = PAGES.filter((p) => p.key === active || !project || p.has(project) || p.key !== "research");
  return (
    <div className="project-page" {...props}>
      <header className="project-bar">
        <IconButton label="All projects" icon={BackIcon} onClick={onBack} />
        <h1 title={project?.title} className="min-w-0 flex-1 truncate text-title font-semibold text-fg">{project ? project.title ?? "Untitled" : <Skeleton className="h-5 w-56" />}</h1>
        <nav aria-label="Project" className="project-tabs">
          {pages.map(({ key, label, has }) => (
            <button key={key} type="button" aria-current={key === active ? "page" : undefined} data-empty={(project && !has(project)) || undefined} onClick={() => key !== active && onNavigate?.(key)}>{label}</button>
          ))}
        </nav>
        <div className="project-actions">{actions}</div>
      </header>
      <div className="project-body settle">{children}</div>
    </div>
  );
}

/** Something that went wrong, or that is worth knowing, in one line. */
export function Notice({ tone = "bad", children }) {
  return <p role={tone === "bad" ? "alert" : undefined} className={`arrive rounded-md px-4 py-3 text-sm leading-relaxed text-fg ${tone === "bad" ? "bg-danger/10" : tone === "warn" ? "bg-amber/10" : "bg-sunken"}`}>{children}</p>;
}

/** Pages of words on their way. */
export const TextSkeleton = () => <Loading><div className="space-y-4">{["w-1/3", "w-full", "w-11/12", "w-4/5", "w-full", "w-2/3"].map((w, i) => <Skeleton key={i} className={`h-4 ${w}`} />)}</div></Loading>;

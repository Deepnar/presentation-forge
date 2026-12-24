// What a message is for: something new, or slides that are already there.
import { useEffect, useState } from "react";
import ActionMenu from "../ActionMenu.jsx";
import { ChevronDown, FolderIcon, PlusIcon, SlidesIcon } from "../icons.jsx";
import { onProjectsChanged } from "../../lib/projectPins.js";
import { apiList } from "../../lib/v2project.js";

const SHOWN = 6;

export default function ProjectPick({ value, accountKey, disabled = false, onPick, onAll }) {
  const [projects, setProjects] = useState([]);
  useEffect(() => {
    const stop = new AbortController();
    const read = () => apiList(undefined, { signal: stop.signal }).then((all) => setProjects([...all].sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt))))).catch(() => {});
    read();
    const leave = onProjectsChanged(read);
    return () => { leave(); stop.abort(); };
  }, [accountKey]);
  // Deleted somewhere else meanwhile, it is not offered as the place to send to.
  useEffect(() => { if (value && projects.length && !projects.some((p) => p.id === value.id)) onPick(null); }, [projects]);
  if (!projects.length && !value) return null;
  const shown = projects.slice(0, SHOWN);
  if (value && !shown.some((p) => p.id === value.id)) shown.unshift(value);
  return (
    <ActionMenu label="What this is for" disabled={disabled} data-project-pick={value?.id ?? ""} className="press model-pill" items={[
      { key: "new", label: "A new presentation", icon: PlusIcon, checked: !value, radio: true, onSelect: () => onPick(null) },
      { key: "head", heading: "Change one you have" },
      ...shown.map((p) => ({ key: p.id, label: <span className="truncate">{p.title}</span>, icon: SlidesIcon, checked: value?.id === p.id, radio: true, onSelect: () => onPick({ id: p.id, title: p.title }) })),
      { key: "rule", rule: true },
      { key: "all", label: "All projects", icon: FolderIcon, onSelect: onAll },
    ]}>
      <span className="truncate">{value ? value.title : "Project"}</span><ChevronDown className="h-3.5 w-3.5 flex-none" />
    </ActionMenu>
  );
}

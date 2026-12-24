// The projects in the sidebar. A project is a presentation, so its row shows
// its first slide; a chat's row is only words.
import { useEffect, useRef, useState } from "react";
import ActionMenu from "./ActionMenu.jsx";
import { ConfirmModal } from "./ui.jsx";
import { CopyIcon, DownloadIcon, ChatIcon, HistoryIcon, MoreIcon, PencilIcon, PinIcon, SlidesIcon, TrashIcon } from "./icons.jsx";
import { createCoverLoader } from "../lib/projectCovers.js";
import { apiCopy, apiCover, apiExport, apiList, apiLoad, apiRemove, apiRename, projectSessionKey } from "../lib/v2project.js";
import { onProjectsChanged, pinnedProjects, pinProject, projectsChanged } from "../lib/projectPins.js";
import { prepare } from "./chat/RecentWork.jsx";

const SHOWN = 5;

/** The rows, and the windows their menus open. `chatOf` finds the chat a
 *  project was planned in. */
export function useSideProjects({ on, account, stamp, activeId, chatOf, onOpenChat, onHistory, leave }) {
  const [all, setAll] = useState([]), [pins, setPins] = useState([]), [covers, setCovers] = useState(null);
  const [renaming, setRenaming] = useState(null), [deleting, setDeleting] = useState(null), [busy, setBusy] = useState(null), [said, setSaid] = useState(null);
  useEffect(() => {
    if (!on) return undefined;
    const loader = createCoverLoader({ request: apiCover, current: projectSessionKey, prepare, onExpired: () => setAll([]) });
    setCovers(loader);
    return () => loader.dispose();
  }, [on, account]);
  useEffect(() => {
    if (!on) return undefined;
    const stop = new AbortController();
    const read = () => { setPins(pinnedProjects(account)); apiList(undefined, { signal: stop.signal }).then((r) => setAll([...r].sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt))))).catch(() => {}); };
    read();
    const leaveList = onProjectsChanged(read);
    return () => { stop.abort(); leaveList(); };
  }, [on, account, stamp]);
  useEffect(() => { if (!said) return undefined; const t = setTimeout(() => setSaid(null), 6000); return () => clearTimeout(t); }, [said]);

  async function run(p, what, work) {
    if (busy) return false;
    setBusy(p.id); setSaid(what);
    try { await work(); setSaid(null); projectsChanged(); return true; }
    catch (err) { setSaid(err.code === "stale-revision" ? "It changed somewhere else. Try once more." : err.message); projectsChanged(); return false; }
    finally { setBusy(null); }
  }
  const rename = (p, title) => { setRenaming(null); if (title && title !== p.title) run(p, "Renaming…", () => apiRename(p.id, { title, baseRevision: p.revision })); };
  const duplicate = (p) => run(p, "Making a copy…", async () => { const { title, scenes, theme } = await apiLoad(p.id); await apiCopy(p.id, { title: `${title} (copy)`.slice(0, 200), scenes, theme }); });
  const download = (p) => run(p, "Making the PowerPoint file…", async () => {
    const url = URL.createObjectURL(await apiExport(p.id)), a = Object.assign(document.createElement("a"), { href: url, download: `${p.title.replace(/[\\/:*?"<>|]+/g, " ").trim() || "presentation"}.pptx` });
    a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  });

  const row = (p) => {
    const chat = chatOf(p), pinned = pins.includes(p.id);
    if (renaming === p.id) return <li key={p.id}><RowName value={p.title} label="Name of this project" onDone={(title) => rename(p, title)} /></li>;
    return (
      <li key={p.id} data-project-row={p.id} aria-busy={busy === p.id || undefined} className={`side-chat ${activeId === p.id ? "side-chat-on" : ""}`}>
        <a href={`#/project/${p.id}`} title={p.title} aria-current={activeId === p.id ? "page" : undefined} onClick={leave(() => {})}>
          {covers && <MiniCover key={p.revision} project={p} loader={covers} />}<span className="side-long"><span>{p.title}</span></span>
        </a>
        <span className="side-acts">
          <button type="button" aria-label={`${pinned ? "Unpin" : "Pin"} ${p.title}`} title={pinned ? "Unpin" : "Pin"} aria-pressed={pinned} onClick={() => pinProject(account, p.id, !pinned)} className="tap"><PinIcon className="h-4 w-4" /></button>
          <ActionMenu label={`Actions for the project ${p.title}`} className="tap" items={[
            { key: "pin", icon: PinIcon, label: pinned ? "Unpin" : "Pin", onSelect: () => pinProject(account, p.id, !pinned) },
            { key: "rename", icon: PencilIcon, label: "Rename", onSelect: () => setRenaming(p.id) },
            { key: "copy", icon: CopyIcon, label: "Duplicate", disabled: busy !== null, onSelect: () => duplicate(p) },
            { key: "download", icon: DownloadIcon, label: "Download PowerPoint", disabled: busy !== null, onSelect: () => download(p) },
            { key: "history", icon: HistoryIcon, label: "Version history", onSelect: leave(() => onHistory(p.id)) },
            chat && { key: "chat", icon: ChatIcon, label: "Go to its chat", onSelect: leave(() => onOpenChat(chat.id)) },
            { key: "line", rule: true },
            { key: "delete", icon: TrashIcon, label: "Delete…", danger: true, onSelect: () => { setSaid(null); setDeleting(p); } },
          ]}><MoreIcon className="h-4 w-4" /></ActionMenu>
        </span>
      </li>
    );
  };
  return {
    has: (id) => all.some((p) => p.id === id),
    pinned: pins.map((id) => all.find((p) => p.id === id)).filter(Boolean).map(row),
    rows: all.filter((p) => !pins.includes(p.id)).slice(0, SHOWN).map(row),
    status: said && !deleting && <p role="status" className="arrive px-3 py-1.5 text-ui text-fg-muted">{said}</p>,
    windows: deleting && <ConfirmModal title={`Delete “${deleting.title}”?`} danger busy={busy !== null} error={busy ? null : said} confirmLabel={busy ? "Deleting…" : "Delete"}
      body={`Deletes the presentation and its version history. This cannot be undone.${chatOf(deleting) ? " Its chat stays." : ""}`} onCancel={() => setDeleting(null)}
      onConfirm={async () => { const p = deleting; if (await run(p, null, () => apiRemove(p.id))) { pinProject(account, p.id, false); setDeleting(null); } }} />,
  };
}

function MiniCover({ project, loader }) {
  const [svg, setSvg] = useState(null);
  useEffect(() => loader.subscribe(project, (next) => setSvg(next.status === "ready" ? next.svg : null)), [loader, project.id, project.revision]);
  return <span aria-hidden="true" className="side-cover">{svg ? <span dangerouslySetInnerHTML={{ __html: svg }} /> : <SlidesIcon />}</span>;
}

/** A name being changed where it stands. */
export function RowName({ value, label, onDone }) {
  const field = useRef(null), done = useRef(false);
  useEffect(() => { field.current?.select(); }, []);
  const finish = (next) => { if (!done.current) { done.current = true; onDone(next); } };
  return <input ref={field} autoFocus defaultValue={value} aria-label={label} maxLength={120} className="h-9 w-full rounded-md bg-field px-3 text-sm text-fg ring-2 ring-ember"
    onBlur={(e) => finish(e.target.value.trim())} onKeyDown={(e) => { if (e.key === "Enter") finish(e.currentTarget.value.trim()); if (e.key === "Escape") { e.stopPropagation(); finish(null); } }} />;
}

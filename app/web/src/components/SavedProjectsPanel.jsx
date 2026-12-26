// The saved projects of the standalone scene page.

import ProjectExportButton from "./ProjectExportButton.jsx";
import { apiRename, apiRemove, writeLastProject } from "../lib/v2project.js";

export default function SavedProjectsPanel({
  confirmRemoveId, copyBusy, copyNotice, editOn, embedded, onProjectDeleted, openHistory, openProject, project, projectList,
  projectListError, projectRef, refreshProjectList, renameConflict, renameDraft, renamingId, restoreBusy, saveAsNewProject,
  setConfirmRemoveId, setProject, setProjectList, setProjectListError, setProjectsOpen, setRenameConflict, setRenameDraft,
  setRenamingId, setSaveState, shellBtn,
}) {
  return (
    <div
      data-projects-panel
      className="fixed inset-0 z-[60] flex items-start justify-center bg-black/60 p-3 pt-[7vh]"
      onClick={(e) => { if (e.target === e.currentTarget) setProjectsOpen(false); }}
      onKeyDown={(e) => { if (e.key === "Escape") { e.stopPropagation(); setProjectsOpen(false); } }}
    >
      <div role="dialog" aria-label="Saved projects" className="flex max-h-[86vh] w-[min(560px,94vw)] flex-col overflow-hidden rounded-card border border-line bg-panel text-fg shadow-[var(--shadow-float)]">
        <div className="flex items-center gap-2 border-b border-line px-3 py-2.5">
          <strong className="text-ui">Saved projects</strong>
          <span data-projects-count className="text-caption text-fg-faint">{projectList.length} stored</span>
          <button type="button" aria-label="Close projects" onClick={() => setProjectsOpen(false)} className={`${shellBtn} ml-auto`}>✕</button>
        </div>
        <div className="flex flex-wrap gap-2 border-b border-line px-3 py-2">
          <button type="button" data-project-save-current disabled={!editOn || copyBusy || restoreBusy} title={editOn ? "Save the current deck as a new project" : "Enter edit mode first"} onClick={saveAsNewProject} className={`${shellBtn} disabled:opacity-40`}>Save current deck as project</button>
          {(copyBusy || restoreBusy || copyNotice) && <span role="status" data-project-copy-notice className="text-ui text-fg-muted">{copyBusy ? 'Copying…' : restoreBusy ? 'Wait for version restoration to finish before copying.' : copyNotice}</span>}
          {project && !project.recoverable && (
            <ProjectExportButton data-project-export projectId={project.id} title={project.title} revision={project.revision} className="rounded-md px-2 py-1 text-ui text-accent transition hover:bg-hover">Export {project.title} (.pptx)</ProjectExportButton>
          )}
        </div>
        <div data-project-list className="flex flex-col gap-2 overflow-y-auto p-3">
          {projectListError && <span role="alert" className="text-ui text-danger">Could not list projects: {projectListError} — editing continues, nothing is saved.</span>}
          {projectList.length === 0 && !projectListError && <span className="text-ui text-fg-faint">No saved projects yet. Edit a deck, then “Save current deck as project”.</span>}
          {projectList.map((p) => (
            <div key={p.id} data-project-row={p.id} className={`flex flex-wrap items-center gap-2 rounded-md border p-2 ${project?.id === p.id ? "border-accent" : "border-line"}`}>
              {renamingId === p.id ? (
                <>
                  <input aria-label={`Rename ${p.id}`} value={renameDraft} onChange={(e) => setRenameDraft(e.target.value)} className="min-w-[120px] flex-1 rounded-sm border border-line bg-field px-1.5 py-1 text-ui text-fg" />
                  <button type="button" onClick={async () => {
                    // The rename carries the durable revision this
                    // client based it on — the same contract as
                    // saves. The bound project's revision wins over
                    // the possibly-older list row.
                    const base = project?.id === p.id ? project.revision : p.revision;
                    try {
                      const u = await apiRename(p.id, { title: renameDraft, baseRevision: base });
                      setProjectList((l) => l.map((x) => (x.id === p.id ? { ...x, title: u.title, revision: u.revision } : x)));
                      if (project?.id === p.id) {
                        // Metadata only: scenes, engine history, and
                        // the dirty/saved bookkeeping stand — a
                        // rename never marks scene edits saved.
                        projectRef.current = { ...project, title: u.title, revision: u.revision, updatedAt: u.updatedAt };
                        setProject(projectRef.current);
                      }
                      setRenameConflict(null);
                      setRenamingId(null);
                    } catch (err) {
                      if (err?.code === "stale-revision") {
                        // Keep the draft open with the attempted
                        // title intact for copy-out or retry; never
                        // overwrite the newer title, never auto-retry.
                        setRenameConflict({ id: p.id, message: err.message, expected: err.expectedRevision ?? null });
                      } else {
                        setProjectListError(err.message);
                      }
                    }
                  }} className={shellBtn}>Apply</button>
                  <button type="button" onClick={() => { setRenamingId(null); setRenameConflict(null); }} className={shellBtn}>Cancel</button>
                  {renameConflict?.id === p.id && (
                    <span role="alert" data-rename-conflict={p.id} className="basis-full text-caption text-amber">
                      Rename conflict: {renameConflict.message} Your “{renameDraft}” draft is kept.{" "}
                      <button type="button" onClick={async () => { setRenameConflict(null); await refreshProjectList(); }} className={shellBtn}>Reload list</button>
                    </span>
                  )}
                </>
              ) : (
                <>
                  <span className="min-w-[140px] flex-1 text-ui"><strong>{p.title}</strong> <span className="text-fg-faint">· {p.slideCount} slides · rev {p.revision}</span></span>
                  <button type="button" data-project-open={p.id} onClick={() => openProject(p.id)} className={shellBtn}>Open</button>
                  <button type="button" data-project-history={p.id} onClick={() => openHistory(p)} className={shellBtn}>History</button>
                  <button type="button" onClick={() => { setRenamingId(p.id); setRenameDraft(p.title); }} className={shellBtn}>Rename</button>
                  {confirmRemoveId === p.id ? (
                    <>
                      <span className="text-caption">Delete “{p.title}”? This cannot be undone.</span>
                      <button type="button" data-project-delete-confirm={p.id} onClick={async () => { try { await apiRemove(p.id); setProjectList((l) => l.filter((x) => x.id !== p.id)); if (project?.id === p.id) { projectRef.current = null; setProject(null); setSaveState("idle"); writeLastProject(null); if (embedded && onProjectDeleted) onProjectDeleted(p.id); } setConfirmRemoveId(null); } catch (err) { setProjectListError(err.message); } }} className={shellBtn}>Confirm delete</button>
                      <button type="button" onClick={() => setConfirmRemoveId(null)} className={shellBtn}>Keep</button>
                    </>
                  ) : (
                    <button type="button" onClick={() => setConfirmRemoveId(p.id)} className={shellBtn}>Delete…</button>
                  )}
                </>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

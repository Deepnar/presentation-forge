// The bar along the top: the file menu, the title, saving, presenting and downloading.

import { IconButton, Button, Spinner } from "./ui.jsx";
import * as I from "./icons.jsx";
import ActionMenu from "./ActionMenu.jsx";
import { MOD } from "../lib/shortcuts.js";
import { SAVE_WORDS } from "./editorBits.jsx";
import ProjectExportButton from "./ProjectExportButton.jsx";

export default function EditorTopBar({
  adapterRef, chooseRightTab, copyBusy, copyNotice, doRenameTitle, docRef, download, downloadAs, editOn, embedded, exitEdit,
  guardedNav, narrow, notesOpen, onBack, onChat, onDisk, openFind, openHistory, openPresent, project, saveAsNewProject,
  saveError, saveNow, saveState, setKeysOpen, setNotesOpen, setTitleDraft, setTitleError, textState, titleDraft, titleError,
  titleInputRef,
}) {
  return (
    <header data-topbar className="editor-top">
      {embedded && onBack && <IconButton label="Back to workspace" title="Back to projects" icon={I.BackIcon} onClick={onBack} />}
      <ActionMenu label="File" data-file-menu className="top-word press" items={[
        { key: "new", icon: I.PlusIcon, label: "New presentation", onSelect: () => { window.location.hash = "#/chat"; } },
        project && !project.recoverable && { key: "copy", icon: I.CopyIcon, label: "Make a copy", disabled: copyBusy, onSelect: () => saveAsNewProject() },
        project && { key: "rename", icon: I.PencilIcon, label: "Rename", onSelect: () => { const n = titleInputRef.current; n?.focus(); n?.select(); } },
        onChat && project && onChat(project) && { key: "chat", icon: I.ChatIcon, label: "Go to its chat", attrs: { "data-to-chat": "" }, onSelect: () => guardedNav(onChat(project)) },
        onDisk && narrow && { key: "history", icon: I.HistoryIcon, label: "Version history", onSelect: () => openHistory(project) },
        { rule: true, key: "help" },
        editOn && embedded && { key: "look", icon: I.EyeIcon, label: "Look without editing", attrs: { "data-edit-toggle": "" }, onSelect: exitEdit },
        { key: "find", icon: I.SearchIcon, label: editOn ? "Find and replace" : "Find", hint: `${MOD}F`, attrs: { "data-find-open": "" }, onSelect: () => openFind(editOn ? "replace" : "find") },
        onDisk && embedded && editOn && { key: "report", icon: I.DocIcon, label: "Report", attrs: { "data-report-open": "" }, onSelect: () => chooseRightTab("report") },
        { key: "keys", icon: I.KeyboardIcon, label: "Keyboard shortcuts", onSelect: () => setKeysOpen(true) },
      ]}>File</ActionMenu>
      <button type="button" data-notes-toggle aria-expanded={notesOpen} onClick={() => setNotesOpen((v) => !v)} className="top-word press">Notes</button>
      {editOn && (
        <>
          <IconButton label="Undo" icon={I.UndoIcon} disabled={textState.editing || !docRef.current?.status().canUndo} onClick={() => adapterRef.current?.undo()} />
          <IconButton label="Redo" icon={I.RedoIcon} disabled={textState.editing || !docRef.current?.status().canRedo} onClick={() => adapterRef.current?.redo()} />
          <span role="status" aria-live="polite" data-copy-busy={copyBusy ? 'true' : 'false'} data-copy-notice={copyBusy ? 'Copying…' : copyNotice ?? undefined} data-save-state={saveState} data-project-state={JSON.stringify(project ?? null)} title={saveError ?? undefined} className="save-state">
            <span key={saveState} className="arrive">{(copyBusy ? 'Copying…' : copyNotice) ?? SAVE_WORDS[saveState] ?? (project ? "" : "Not saved")}</span>
          </span>
          {(!project || saveState !== "saved") && <Button size="sm" aria-label="Save project" disabled={copyBusy || saveState === "saving"} onClick={() => (project && !project.recoverable ? saveNow() : saveAsNewProject())} className="arrive">Save</Button>}
        </>
      )}
      <span className="flex-1" />
      {project ? (
        <input aria-label="Project title" data-project-title value={titleDraft ?? project.title}
          onChange={(e) => { setTitleDraft(e.target.value); setTitleError(null); }}
          onKeyDown={(e) => {
            if (e.key === "Enter") doRenameTitle();
            else if (e.key === "Escape") { setTitleDraft(null); setTitleError(null); }
          }}
          onBlur={() => { if (titleDraft !== null) setTitleDraft(null); }}
          ref={titleInputRef} title="Enter renames, Escape cancels"
          className="top-title" />
      ) : <span className="px-1 text-body font-semibold">Presentation Forge</span>}
      {titleError && <span role="alert" className="max-w-[18rem] truncate text-ui text-danger" title={titleError}>{titleError}</span>}
      {onDisk && !narrow && <IconButton label="Version history" icon={I.HistoryIcon} onClick={() => openHistory(project)} />}
      <Button variant="outline" size="sm" aria-label="Present" title="Present from this slide" onClick={openPresent} className="ml-1 h-9!"><I.PlayIcon className="h-4 w-4" /><span className="max-sm:sr-only">Present</span></Button>
      {onDisk && (
        <span className="export-split">
          <ProjectExportButton data-topbar-export projectId={project.id} title={project.title} revision={project.revision} className="press"><I.DownloadIcon aria-hidden="true" className="h-4 w-4 sm:hidden" /><span className="max-sm:sr-only">Export</span></ProjectExportButton>
          <ActionMenu label="Other downloads" disabled={Boolean(download.busy)} data-other-downloads className="press" items={[
            { key: "pdf", label: "PDF", attrs: { "data-download": "pdf" }, onSelect: () => downloadAs("pdf") },
            { key: "md", label: "Words only", attrs: { "data-download": "md" }, onSelect: () => downloadAs("md") },
            { key: "zip", label: "Everything, with its sources", attrs: { "data-download": "zip" }, onSelect: () => downloadAs("zip") },
          ]}>{download.busy ? <Spinner /> : <I.ChevronDown className="h-4 w-4" />}</ActionMenu>
        </span>
      )}
      {download.error && <span role="alert" className="max-w-[16rem] truncate text-ui text-danger" title={download.error}>{download.error}</span>}
    </header>
  );
}

// The saved versions of a project, and going back to one.

import { Dialog, Skeleton, Badge, Button } from "./ui.jsx";
import { savedAt } from "./editorBits.jsx";
import { sceneToSvg } from "../../../../packages/editor/scene-svg.js";

export default function VersionHistory({
  doRestore, historyError, historyKindLabel, historyList, historyLoading, historyMeta, restoreBusy, restoreConfirm,
  restoreDone, restoreError, sceneHeadline, selectHistoryRevision, selectedDoc, selectedLoading, selectedRev, setHistoryFor,
  setRestoreConfirm,
}) {
  return (
    <Dialog title="Version history" width="52rem" bare data-history-panel onClose={() => setHistoryFor(null)}>
      <div className="history">
        <div data-history-list className="history-list">
          {historyLoading && [0, 1, 2, 3].map((i) => <Skeleton key={i} className="mb-2 h-14 w-full" />)}
          {historyError && <p role="alert" className="p-2 text-sm text-danger">Could not load the history: {historyError}</p>}
          {!historyLoading && !historyError && historyList.length === 0 && <p className="p-2 text-sm text-fg-muted">Nothing saved yet.</p>}
          {historyList.map((m) => (
            <div key={m.revision} data-history-row={m.revision}>
              <button type="button" data-history-select={m.revision} disabled={!m.recoverable} aria-pressed={selectedRev === m.revision} onClick={() => selectHistoryRevision(m.revision)}
                title={m.recoverable ? undefined : "Too old to open"} className="history-row">
                <span className="flex items-center gap-2 text-sm font-medium text-fg">{savedAt(m.createdAt)}{historyMeta && m.revision === historyMeta.currentRevision && <Badge tone="good">Now</Badge>}</span>
                <span className="mt-0.5 block truncate text-ui text-fg-muted">{[historyKindLabel(m), m.summary?.replace(/^(auto)?saved rev \d+( · )?/i, "")].filter(Boolean).join(" · ")}</span>
              </button>
            </div>
          ))}
        </div>
        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
          {selectedRev === null || selectedRev === undefined ? <p className="m-auto p-6 text-center text-sm text-fg-muted">Choose a version to look at it.</p> : (
            <div data-history-preview className="min-h-0 flex-1 overflow-y-auto p-5">
              {selectedLoading && <div className="grid grid-cols-2 gap-3">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="aspect-video" />)}</div>}
              {!selectedLoading && selectedDoc && (
                <ol className="settle grid grid-cols-2 gap-4">
                  {selectedDoc.scenes.map((s, i) => <li key={s.id}><span aria-hidden="true" className="thumb block bg-white" dangerouslySetInnerHTML={{ __html: sceneToSvg(s, { wrapText: true }) }} /><span className="mt-1.5 block truncate text-ui text-fg-muted">{i + 1}. {sceneHeadline(s, i)}</span></li>)}
                </ol>
              )}
            </div>
          )}
          {restoreError && <p role="alert" data-restore-error className="px-5 py-2 text-sm text-amber">{restoreError}</p>}
          {restoreDone && <p role="status" data-restore-done className="arrive px-5 py-2 text-sm text-success">{restoreDone}</p>}
          {restoreConfirm ? (
            <div role="alert" data-restore-confirm className="arrive border-t border-line p-4 text-sm">
              <p className="mb-3">You have changes that are not saved yet.</p>
              <div className="flex flex-wrap justify-end gap-2">
                <Button size="sm" onClick={() => setRestoreConfirm(false)} disabled={restoreBusy}>Cancel</Button>
                <Button size="sm" variant="outline" data-restore-discard onClick={() => doRestore("discard")} disabled={restoreBusy}>Restore without them</Button>
                <Button size="sm" variant="ink" data-restore-save onClick={() => doRestore("save")} disabled={restoreBusy}>Save them, then restore</Button>
              </div>
            </div>
          ) : !selectedLoading && selectedDoc && historyMeta && selectedRev !== historyMeta.currentRevision && (
            <div className="arrive flex justify-end border-t border-line p-4">
              <Button variant="primary" data-history-restore={selectedRev} loading={restoreBusy} title="What you have now stays in the history" onClick={() => doRestore()}>Restore this version</Button>
            </div>
          )}
        </div>
      </div>
    </Dialog>
  );
}

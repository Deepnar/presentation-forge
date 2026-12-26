// The Format panel: what can be changed about the thing that is selected.

import { StylePanel, TextFormatPanel, ChartDataPanel, TableDataPanel, EffectsPanel } from "./EditorFormat.jsx";
import { PicturePanel } from "./PictureTools.jsx";

export default function FormatPanel({
  adapterRef, chartTarget, editOn, editStatus, effectTarget, embedded, formattedText, hasFormatTarget, imageBusy,
  imageInputRef, inspected, look, pictureTarget, project, replacing, reportGridDraft, rightTab, setCropping,
  setDescribing, snap, styledShape, tableTarget, turnPicture, wantPicture,
}) {
  return (
    <div id="right-panel-inspector" role="tabpanel" aria-labelledby="right-tab-inspector" hidden={rightTab !== "inspector"} style={{ display: rightTab === "inspector" ? "block" : "none" }} className="panel-body min-h-0 flex-1 overflow-y-auto px-5 pb-6">
        <div className="flex flex-col gap-4">
          <div data-inspector-wrap className="has-[.sr-only]:contents">
            {inspected.length > 0 ? (
              <div data-inspector data-developer-diagnostics={!embedded ? "true" : undefined} aria-label="Selection inspector" className={`max-h-24 overflow-y-auto text-fg-muted ${embedded ? inspected.length > 1 || !hasFormatTarget ? "text-sm" : "sr-only" : "font-mono text-caption"}`}>
                {inspected.map((r) => (
                  <div key={r.id} data-inspected={r.id}>
                    {embedded ? `${r.kind[0].toUpperCase()}${r.kind.slice(1)}${r.locked ? " · locked" : ""}` : <>{r.id} · {r.kind} · {r.w}×{r.h} @ {r.x},{r.y}{r.locked ? " · locked" : ""}{r.semanticRef ? ` · ref ${r.semanticRef}` : ""} · {r.provenance ?? "scene"}</>}
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-fg-muted">{editOn ? "Click something on the slide to change how it looks. Double-click text to rewrite it." : "Choose Edit to change this slide."}</p>
            )}
          </div>
          {styledShape && (
            <StylePanel
              key={`${snap.slideId}:${styledShape.id}`}
              element={styledShape}
              onCommit={(patch) => adapterRef.current?.setElementStyle(styledShape.id, patch)}
            />
          )}
          {pictureTarget && project?.id && <PicturePanel key={`${snap.slideId}:${pictureTarget.id}`} element={pictureTarget} onChange={(patch) => adapterRef.current?.changePicture(pictureTarget.id, patch)}
            busy={imageBusy} onTurn={() => turnPicture(pictureTarget)} onCrop={() => setCropping(pictureTarget)} onReplace={() => { if (!pictureTarget.image?.src) { wantPicture(pictureTarget.id); return; } replacing.current = pictureTarget.id; imageInputRef.current?.click(); }} onDescribe={() => setDescribing({ id: pictureTarget.id, alt: pictureTarget.image?.alt ?? "" })} />}
          {formattedText && (
            <TextFormatPanel
              key={`${snap.slideId}:${formattedText.id}`}
              element={formattedText}
              onCommit={(i, patch) => adapterRef.current?.setTextStyle(formattedText.id, i, patch)}
            />
          )}
          {chartTarget && (
            <ChartDataPanel
              key={`${snap.slideId}:${chartTarget.id}:${editStatus.rev}`}
              element={chartTarget}
              onDraftChange={reportGridDraft}
              projectId={editOn && project?.id && !project.recoverable ? project.id : null}
              onLook={(look) => adapterRef.current?.setElementLook(chartTarget.id, look)}
              onCommit={(payload) => adapterRef.current?.setChartData(chartTarget.id, payload)}
            />
          )}
          {tableTarget && (
            <TableDataPanel
              key={`${snap.slideId}:${tableTarget.id}:${editStatus.rev}`}
              element={tableTarget}
              onDraftChange={reportGridDraft}
              onLook={(look) => adapterRef.current?.setElementLook(tableTarget.id, look)}
              onCommit={(rows) => adapterRef.current?.setTableData(tableTarget.id, rows)}
            />
          )}
          {effectTarget && <EffectsPanel key={`fx:${snap.slideId}:${effectTarget.id}`} element={effectTarget} onLook={(look) => adapterRef.current?.setElementLook(effectTarget.id, look)} />}
        </div>
    </div>
  );
}

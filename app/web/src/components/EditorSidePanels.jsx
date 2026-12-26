// The panels beside the slide. One shows at a time and all stay mounted, so a half-typed table is not lost.

import { IconButton } from "./ui.jsx";
import * as I from "./icons.jsx";
import AssistantPanel from "./AssistantPanel.jsx";
import FormatPanel from "./FormatPanel.jsx";
import { SidePanel } from "./editorBits.jsx";
import ProjectFiles from "./ProjectFiles.jsx";
import SavedSources from "./SavedSources.jsx";
import MadeWith from "./MadeWith.jsx";
import { EntrancePanel, SlideMotion } from "./EditorMotion.jsx";
import ProjectSource from "./ProjectSource.jsx";
import ThemePicker from "./ThemePicker.jsx";
import { api as server } from "../api.js";
import EditorElements from "./EditorElements.jsx";
import EditorLayers from "./EditorLayers.jsx";
import SlidePresenter from "./SlidePresenter.jsx";
import ProjectReport, { ProjectScript } from "./ProjectReport.jsx";

export default function EditorSidePanels({
  adapterRef, addThing, api, applyTheme, askAbout, assistantBridge, assistantIntent, assistantPreview,
  assistantSyncPendingRef, beside, chartTarget, choosePresenter, chooseRightTab, comesIn, copyingRef, currentSlide, docRef,
  editOn, editStatus, effectTarget, embedded, formattedText, gridDraftsRef, gridPending, handover, hasFormatTarget, imageBusy,
  imageInputRef, inspected, look, mountedRef, narrow, navigationStamp, onDisk, openHistory, openPresent, panels,
  pendingSaveRef, pictureTarget, presenterState, project, projectRef, registerAssistant, registerSourceInvalidator,
  removeLook, replacing, reportGridDraft, restoreBusyRef, rightOpen, rightRailRef, rightTab, routeEpochRef, setBeside,
  setCropping, setDescribing, setLayoutNotice, setNotesOpen, setRightOpen, sharePresenters, shownScenes, snap, sourceEpochRef,
  styledShape, tableTarget, takeLook, takeRewritten, themeState, titleDraft, titleDraftRef, titleRequestRef, turnPicture,
  viewerRef, wantPicture,
}) {
  return (
    <aside
      id="editor-right-rail" ref={rightRailRef} aria-label="Inspector" aria-labelledby={`right-tab-${rightTab}`} role={narrow && rightOpen ? "dialog" : undefined} aria-modal={narrow && rightOpen ? true : undefined} tabIndex={-1}
      className={`side-panel ${rightOpen ? "" : "side-shut"} ${narrow ? "side-over" : ""}`}
    >
      <div className="flex h-14 flex-none items-center justify-between pl-5 pr-3">
        <h2 key={rightTab} className="arrive text-title font-semibold">{panels.find((p) => p.id === rightTab)?.name}</h2>
        <IconButton size="sm" label="Close side panel" title="Close" icon={I.CloseIcon} onClick={() => setRightOpen(false)} />
      </div>
      <div id="right-panel-assistant" role="tabpanel" aria-labelledby="right-tab-assistant" hidden={rightTab !== "assistant"} style={{ display: rightTab === "assistant" ? "flex" : "none" }} className="panel-body min-h-0 flex-1 flex-col overflow-hidden px-4 pb-4">
        {embedded && project && !project.recoverable ? (
          <AssistantPanel askAbout={askAbout} onRefused={() => setLayoutNotice("The Assistant is still on your last request. Ask again when it is done.")} projectId={project.id} active={rightOpen && rightTab === "assistant"} handover={handover} writable={editOn} blockReason={gridPending ? "pending-data" : titleDraft !== null || titleRequestRef.current ? "pending-title" : null}
            intent={assistantIntent} preview={assistantPreview} bridge={assistantBridge} register={registerAssistant}
            onInspector={() => chooseRightTab("inspector")} onHistory={() => openHistory(projectRef.current)} />
        ) : (
          <p data-assistant-panel className="text-sm text-fg-muted">Save this presentation as a project to work on it with the Assistant.</p>
        )}
      </div>
      <FormatPanel {...{
        adapterRef, chartTarget, editOn, editStatus, effectTarget, embedded, formattedText, hasFormatTarget, imageBusy,
        imageInputRef, inspected, look, pictureTarget, project, replacing, reportGridDraft, rightTab, setCropping,
        setDescribing, snap, styledShape, tableTarget, turnPicture, wantPicture,
      }} />
      {embedded && onDisk && (
        <SidePanel id="files" tab={rightTab}>
          {editOn && <ProjectFiles projectId={project.id} />}
          {docRef.current&&<SavedSources
            active={rightOpen&&rightTab==='files'} register={registerSourceInvalidator}
            preservePointer={()=>Boolean(adapterRef.current?.hasPendingEdit?.()||titleDraftRef.current!==null||gridDraftsRef.current.size)}
            capture={()=>{
              const doc=docRef.current,viewer=viewerRef.current,proj=projectRef.current,value=viewer?.api.snapshot();
              if(!doc||!proj||!value)return null;
              const route=window.location.href,stamp=navigationStamp?.()??routeEpochRef.current,epoch=sourceEpochRef.current;
              const elementId=value.selectedIds.length===1?value.selectedIds[0]:null;
              return {id:proj.id,revision:proj.revision,slideId:value.slideId,elementId,current:()=>{
                const now=viewerRef.current?.api.snapshot();
                return mountedRef.current&&docRef.current===doc&&viewerRef.current===viewer&&projectRef.current?.id===proj.id&&projectRef.current?.revision===proj.revision&&
                  window.location.href===route&&(navigationStamp?.()??routeEpochRef.current)===stamp&&sourceEpochRef.current===epoch&&
                  now?.slideId===value.slideId&&(now.selectedIds.length===1?now.selectedIds[0]:null)===elementId&&
                  !titleRequestRef.current&&!pendingSaveRef.current&&!copyingRef.current&&!restoreBusyRef.current&&!assistantSyncPendingRef.current;
              }};
            }}
          />}
          <MadeWith slug={project.sourceDeck} page="research">Read the research</MadeWith>
        </SidePanel>
      )}
      {editOn && (
        <>
          <SidePanel id="motion" tab={rightTab}>
            {comesIn && <EntrancePanel key={`in:${snap.slideId}:${comesIn.id}`} element={comesIn} slide={currentSlide} onLook={(look) => adapterRef.current?.setElementLook(comesIn.id, look)} />}
            {currentSlide && <SlideMotion slide={currentSlide} slides={shownScenes} busy={editStatus.preparing} chosen={Boolean(comesIn)} onPlay={() => openPresent(true)} onSelect={(id) => api?.select(id)}
              onTransition={(ids, transition) => adapterRef.current?.setTransition(ids, transition)} onOrder={(pairs) => adapterRef.current?.setElementLooks(pairs)} />}
          </SidePanel>
          <SidePanel id="design" tab={rightTab}>
            {onDisk && project.sourceDeck && <ProjectSource slug={project.sourceDeck} busy={themeState.busy} onRewritten={takeRewritten} />}
            {onDisk ? <ThemePicker current={project.theme} busy={themeState.busy} error={themeState.error} onApply={applyTheme} look={look} onTakeLook={takeLook} onRemoveLook={removeLook} onKeepLook={(name) => server.keepProjectLook(project.id, name)} />
              : <p className="text-sm text-fg-muted">Save this presentation as a project to change its theme.</p>}
          </SidePanel>
          {rightTab === "elements" && <SidePanel id="elements" tab={rightTab}>
            <EditorElements slide={currentSlide} projectId={onDisk ? project.id : null} deck={project?.sourceDeck ?? null} version={editStatus.rev} busy={imageBusy} backgrounds={new Set(shownScenes.map((s) => s.background?.image?.src).filter(Boolean))}
              onAdd={(thing) => addThing(thing)} onUpload={() => { replacing.current = null; imageInputRef.current?.click(); }} />
          </SidePanel>}
          {rightTab === "layers" && (
            <SidePanel id="layers" tab={rightTab}>
              <EditorLayers
          diagnostics={!embedded}
          slide={currentSlide}
          selectedIds={snap?.selectedIds ?? []}
          onSelect={(id) => api?.select(id)}
          onToggle={(id) => api?.toggle(id)}
          onRange={(id) => {
            const v = viewerRef.current;
            if (!v?.api) return;
            const rows = [...(rightRailRef.current?.querySelectorAll("[data-layer]") ?? [])].map((n) => n.getAttribute("data-layer"));
            const anchor = [...(snap?.selectedIds ?? [])].reverse().find((x) => rows.includes(x)) ?? rows[0];
            if (!anchor) return;
            const lo = Math.min(rows.indexOf(anchor), rows.indexOf(id));
            const hi = Math.max(rows.indexOf(anchor), rows.indexOf(id));
            if (lo >= 0) v.api.selectMany(rows.slice(lo, hi + 1));
          }}
          onReorder={(id, delta) => {
            const a = adapterRef.current;
            if (!a) return;
            const slide = (docRef.current?.snapshot().scenes ?? [])[snap?.slideIndex ?? -1];
            if (!slide) return;
            const order = slide.elements.map((e) => e.id);
            const from = order.indexOf(id);
            if (from < 0) return;
            a.reorderElement(id, Math.max(0, Math.min(order.length - 1, from + delta)));
          }}
          onMove={(id, order) => adapterRef.current?.reorderElement(id, order)}
          onLock={(id, locked) => adapterRef.current?.setElementLocked(id, locked)}
          onHide={(id, hidden) => adapterRef.current?.setElementHidden(id, hidden)}
        />
            </SidePanel>
          )}
          {embedded && onDisk && (
            <>
              <SidePanel id="speakers" tab={rightTab}>
                {currentSlide && <SlidePresenter projectId={project.id} revision={project.revision} slideId={currentSlide.id} busy={presenterState.busy} error={presenterState.error} onChoose={choosePresenter} onShare={sharePresenters} />}
                <ProjectScript start={beside[0] === "script"} onDone={() => setBeside((all) => all.filter((m) => m !== "script"))} projectId={project.id} getScenes={() => shownScenes} onWritten={(entries) => { setNotesOpen(true); return adapterRef.current?.setScriptNotes(entries); }} />
                <MadeWith slug={project.sourceDeck} page="script">Read the script</MadeWith>
              </SidePanel>
              <SidePanel id="report" tab={rightTab}>
                <ProjectReport sourceDeck={project.sourceDeck ?? null} start={beside[0] === "report"} onDone={() => setBeside((all) => all.filter((m) => m !== "report"))} projectId={project.id} revision={project.revision} insertAt={() => ({ index: (snap?.slideIndex ?? -1) + 1, total: shownScenes.length })} onInsert={(scenes, at) => adapterRef.current?.insertScenes(scenes, at)} />
              </SidePanel>
            </>
          )}
        </>
      )}
    </aside>
  );
}

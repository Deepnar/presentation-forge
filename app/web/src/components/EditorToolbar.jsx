// The strip above the slide: what can be added, and the controls for what is selected.

import { Button } from "./ui.jsx";
import { Tool, SHAPES } from "./editorBits.jsx";
import * as I from "./icons.jsx";
import ActionMenu from "./ActionMenu.jsx";
import ColourInput from "./ColourPanel.jsx";
import { apiSlideLayouts } from "../lib/v2project.js";
import { TextControls } from "./EditorFormat.jsx";
import { SHAPE_FORMS } from "../../../../packages/core/shapes.ts";

export default function EditorToolbar({
  adapterRef, chartTarget, chooseRightTab, currentSlide, deckName, decks, editOn, editStatus, embedded, enterEdit, exitEdit,
  families, iconsOpen, imageBusy, imageInputRef, layoutPick, liveDeck, liveOpen, look, onDisk, paintSlides, pickFixture,
  picked, pictureTarget, project, projectsOpen, refreshProjectList, replacing, setCropping, setIconsOpen,
  setLayoutPick, setLiveOpen, setProjectsOpen, shellBtn, shownScenes, snap, styledShape, tableTarget, textState, textTarget,
}) {
  return (
    <div data-toolbar className="tool-strip">
      <div className="tool-pill" role="toolbar" aria-label="Add to the slide">
      {!embedded && <>
        <select data-developer-controls aria-label="Deck" value={liveDeck ? liveDeck.name : deckName} onChange={(e) => pickFixture(e.target.value)} className="h-8 rounded-md border border-line bg-field px-1.5 text-ui text-fg">
          {decks.map((d) => <option key={d.name} value={d.name}>{d.name} ({d.theme}, {d.variant})</option>)}
          {liveDeck && <option value={liveDeck.name}>{liveDeck.name} (live)</option>}
        </select>
        <button data-developer-controls type="button" onClick={() => setLiveOpen((v) => !v)} aria-expanded={liveOpen} className={shellBtn}>Live</button>
        <button data-developer-controls type="button" onClick={() => { refreshProjectList(); setProjectsOpen(true); }} aria-expanded={projectsOpen} className={shellBtn}>Projects</button>
      </>}
      {(!editOn || !embedded) && <Button size="sm" variant={editOn ? "ghost" : "ink"} data-edit-toggle loading={editStatus.preparing} onClick={() => (editOn ? exitEdit() : enterEdit())}>{editOn ? "Done" : "Edit"}</Button>}
      {editOn && textState.editing && (
        <span className="arrive flex items-center gap-1">
          <Button size="sm" variant="ink" data-text-commit onMouseDown={(e) => e.preventDefault()} title="Ctrl+Enter" onClick={() => { const a = adapterRef.current; if (a?.editingId?.()) a.commitTextEdit(); }}>Keep text</Button>
          <Button size="sm" title="Esc" onMouseDown={(e) => e.preventDefault()} onClick={() => adapterRef.current?.cancelTextEdit()}>Cancel</Button>
        </span>
      )}
      {editOn && !textState.editing && (
        <>
          <span className={`tool-adds ${picked ? "tool-adds-picked" : ""}`}>
          <Tool label="Text" icon={I.TextIcon} short={picked} onClick={() => adapterRef.current?.addTextElement()} />
          <ActionMenu label="Kinds of text" data-text-kinds className="press -ml-1.5 mr-0.5 grid h-8 w-5 place-items-center rounded-md text-fg-faint transition-colors hover:bg-hover hover:text-fg" items={[
            ["heading", "Heading", "text-xl font-bold"], ["subheading", "Subheading", "text-[1rem] font-semibold"], [undefined, "Body text", "text-sm"],
          ].map(([kind, name, look]) => ({ key: name, label: <span className={look}>{name}</span>, attrs: { "data-text-kind": kind ?? "body" }, onSelect: () => adapterRef.current?.addTextElement({ kind }) }))}><I.ChevronDown className="h-3.5 w-3.5" /></ActionMenu>
          <ActionMenu label="Shape" data-insert-shape className="tool press" items={[...SHAPES.map(([key, label]) => ({ key, label, attrs: { "data-shape": key }, onSelect: () => adapterRef.current?.addShapeElement(key) })), { key: "more", label: "More shapes…", onSelect: () => chooseRightTab("elements") }]}>
            <I.ShapesIcon className="h-[18px] w-[18px]" /><span className={`tool-name ${picked ? "tool-short" : ""}`}>Shape</span>
          </ActionMenu>
          <Tool label="Picture" icon={I.ImageIcon} short={picked} disabled={!project?.id || imageBusy} busy={imageBusy} title={!project?.id ? "Save the project first: pictures are stored with it" : "Picture"} onClick={() => { replacing.current = null; imageInputRef.current?.click(); }} />
          <Tool label="Icon" icon={I.StarIcon} short={picked} aria-expanded={Boolean(iconsOpen)} onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); setIconsOpen((v) => (v ? false : { left: r.left, bottom: r.bottom })); }} />
          <Tool label="Chart" icon={I.ChartIcon} short={picked} onClick={() => { adapterRef.current?.addPresetElement("chart"); chooseRightTab("inspector"); }} />
          <Tool label="Table" icon={I.TableIcon} short={picked} onClick={() => { adapterRef.current?.addPresetElement("table"); chooseRightTab("inspector"); }} />
          <span className="tool-rule" />
          </span>
          {picked && (
            <ActionMenu label="Add to the slide" className="tool tool-add-menu press" items={[
              { key: "text", label: "Text box", onSelect: () => adapterRef.current?.addTextElement() },
              ...SHAPES.map(([key, label]) => ({ key, label, onSelect: () => adapterRef.current?.addShapeElement(key) })),
              { key: "picture", label: "Picture", disabled: !project?.id || imageBusy, onSelect: () => { replacing.current = null; imageInputRef.current?.click(); } },
              { key: "chart", label: "Chart", onSelect: () => { adapterRef.current?.addPresetElement("chart"); chooseRightTab("inspector"); } },
              { key: "table", label: "Table", onSelect: () => { adapterRef.current?.addPresetElement("table"); chooseRightTab("inspector"); } },
            ]}><I.PlusIcon className="h-[18px] w-[18px]" /></ActionMenu>
          )}
          {!picked && currentSlide && (
            <ColourInput label="Slide background" value={`#${currentSlide.background.fill}`} onCommit={(fill) => paintSlides([currentSlide.id], fill)} className="mx-1.5">
              {currentSlide.backgroundEdited && <div className="mt-3 flex flex-wrap gap-1.5">
                <Button size="sm" variant="outline" data-background-all onClick={() => paintSlides(shownScenes.map((sc) => sc.id), currentSlide.background.fill)}>Use on every slide</Button>
                <Button size="sm" variant="outline" data-background-theme onClick={() => paintSlides([currentSlide.id], null)}>Back to the theme’s</Button>
              </div>}
            </ColourInput>
          )}
          <Tool label="Layout" icon={I.LayoutIcon} short={picked} data-layout-button aria-expanded={Boolean(layoutPick)} disabled={!onDisk || shownScenes[snap?.slideIndex ?? 0]?.layoutState === "detached"}
            title={shownScenes[snap?.slideIndex ?? 0]?.layoutState === "detached" ? "This slide keeps the layout you gave it" : "Lay this slide out another way"}
            onClick={(e) => {
              if (layoutPick) { setLayoutPick(null); return; }
              const r = e.currentTarget.getBoundingClientRect();
              const index = snap?.slideIndex ?? 0, scene = shownScenes[index];
              if (!scene) return;
              const basis = JSON.stringify(scene), total = shownScenes.length, projectId = project.id;
              setLayoutPick({ at: { left: r.left, bottom: r.bottom }, basis, load: () => apiSlideLayouts(projectId, scene.id, { scene, index, total }) });
            }} />
          {textTarget && <span className="tool-more"><span className="tool-rule" /><TextControls families={families} element={textTarget} onCommit={(patch) => adapterRef.current?.setTextStyle(textTarget.id, null, patch)} /></span>}
          {pictureTarget && project?.id && <span className="tool-more"><span className="tool-rule" /><button type="button" data-replace-picture className="tool press" disabled={imageBusy} onClick={() => { replacing.current = pictureTarget.id; imageInputRef.current?.click(); }}>{pictureTarget.image?.src ? "Replace picture" : "Choose a picture"}</button>{pictureTarget.image?.src && <><button type="button" className="tool press" onClick={() => setCropping(pictureTarget)}>Crop</button><button type="button" data-picture-look className="tool press" onClick={() => chooseRightTab("inspector")}>Look</button></>}</span>}
          {(chartTarget || tableTarget) && <span className="tool-more"><span className="tool-rule" /><button type="button" data-edit-data className="tool press" onClick={() => chooseRightTab("inspector")}>{chartTarget ? "Edit the numbers" : "Edit the table"}</button></span>}
          {styledShape && (() => {
            const part = styledShape.shape?.icon || SHAPE_FORMS[styledShape.shape?.form]?.stroke ? "stroke" : "fill";
            return <span className="tool-more"><span className="tool-rule" />{styledShape.shape?.icon && <Button size="sm" variant="ghost" data-swap-icon onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); setIconsOpen({ left: r.left, bottom: r.bottom, swap: styledShape.id }); }}>Change icon</Button>}<span className="px-2 text-ui text-fg-muted">{part === "fill" ? "Fill" : "Colour"}</span><ColourInput label={part === "fill" ? "Fill colour" : "Line colour"} value={`#${styledShape.shape?.[part] ?? "FFFFFF"}`} onCommit={(c) => adapterRef.current?.setElementStyle(styledShape.id, { [part]: c })} className="mr-2" /></span>;
          })()}
        </>
      )}
      </div>
    </div>
  );
}

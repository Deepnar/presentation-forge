// The bar under the slide: rulers, zoom, the slide number and the ways to look at the deck.

import ActionMenu from "./ActionMenu.jsx";
import * as I from "./icons.jsx";
import { IconButton } from "./ui.jsx";

export default function EditorStatusBar({
  addGuide, api, changeGuides, currentSlide, editOn, editedScenes, fullScreen, gridOpen, guides, lookAs, margins, narrow,
  pageView, readOnlyStatus, rulers, setGridOpen, setMargins, setRulers, shownScenes, snap, textState, turnTo,
}) {
  return (
    <footer data-statusbar className="status-bar">
      <ActionMenu label="View" data-view-menu className="view-word press" items={[
        { key: "pages", heading: "Slides" },
        ...[["single", "One at a time", I.SlideIcon], ["strip", "Slides along the bottom", I.StripIcon], ["thumbnails", "Slides at the left", I.FilmIcon], ["scroll", "Scroll through", I.ScrollIcon], ["grid", "All at once", I.GridIcon]].map(([key, label, icon]) => ({
          key, label, icon, radio: true, checked: pageView === key, disabled: key === "grid" && textState.editing, attrs: { "data-page-view": key }, onSelect: () => lookAs(key),
        })),
        ...(narrow ? [] : [
          { rule: true, key: "r-lines" },
          { key: "rulers", icon: I.RulerIcon, label: "Rulers and guides", hint: "Shift+R", checked: rulers, attrs: { "data-rulers-toggle": "" }, onSelect: () => setRulers((v) => !v) },
          { key: "margins", icon: I.CropIcon, label: "Margins", checked: margins, attrs: { "data-margins-toggle": "" }, onSelect: () => setMargins((v) => !v) },
          { key: "upright", icon: I.PlusIcon, label: "Add an upright guide", attrs: { "data-add-guide": "x" }, onSelect: () => addGuide("x") },
          { key: "level", icon: I.PlusIcon, label: "Add a level guide", attrs: { "data-add-guide": "y" }, onSelect: () => addGuide("y") },
          guides.x.length + guides.y.length > 0 && { key: "clear", icon: I.TrashIcon, label: "Clear the guides", attrs: { "data-clear-guides": "" }, onSelect: () => changeGuides({ x: [], y: [] }) },
        ]),
        { rule: true, key: "r-room" },
        { key: "full", icon: I.FullScreenIcon, label: "Full screen", onSelect: fullScreen },
      ]}><I.EyeIcon aria-hidden="true" className="h-4 w-4" />View</ActionMenu>
      <span className="flex-1 truncate text-center text-ui text-fg-muted">
        {!editOn && editedScenes ? readOnlyStatus : { detached: "Your own slide", customized: "Changed by you" }[currentSlide?.layoutState] ?? ""}
      </span>
      <IconButton size="sm" label="Previous slide" icon={I.ChevronIcon} className="[&>svg]:rotate-180" disabled={!snap?.slideIndex} onClick={() => turnTo(-1)} />
      <span className="min-w-12 text-center text-ui tabular-nums text-fg" aria-label={`Slide ${(snap?.slideIndex ?? 0) + 1} of ${shownScenes.length}`}>{(snap?.slideIndex ?? 0) + 1} / {shownScenes.length}</span>
      <IconButton size="sm" label="Next slide" icon={I.ChevronIcon} disabled={(snap?.slideIndex ?? 0) >= shownScenes.length - 1} onClick={() => turnTo(1)} />
      <IconButton size="sm" label="All slides" icon={I.GridIcon} data-grid-toggle on={gridOpen} disabled={textState.editing} onClick={() => setGridOpen((v) => !v)} />
      <span className="tool-rule max-sm:hidden" />
      <span className="flex items-center max-sm:hidden">
        <IconButton size="sm" label="Zoom out" icon={I.MinusIcon} onClick={() => api?.zoomOut()} />
        <input type="range" aria-label="Zoom" min={-1} max={1.500} step={0.05} value={Math.log2(snap?.zoom ?? 1)} onChange={(e) => api?.setZoom(2 ** Number(e.target.value))} className="zoom-slide" />
        <button type="button" aria-live="polite" title="Fit the slide to the window" aria-label={`Zoom ${Math.round((snap?.zoom ?? 1) * 100)}%. Fit the slide to the window`} data-zoom-fit onClick={() => api?.resetZoom()} className="press h-8 min-w-12 rounded-md text-center text-ui tabular-nums text-fg-muted transition-colors hover:bg-hover hover:text-fg">{Math.abs((snap?.zoom ?? 1) - 1) < 0.01 ? "Fit" : `${Math.round(snap.zoom * 100)}%`}</button>
        <IconButton size="sm" label="Zoom in" icon={I.PlusIcon} onClick={() => api?.zoomIn()} />
      </span>
    </footer>
  );
}

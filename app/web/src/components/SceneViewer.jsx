import AssistantPanel from "./AssistantPanel.jsx";
import { Badge, Button, ConfirmModal, Dialog, IconButton, SearchField, Skeleton, Spinner, Toast, inputCls } from "./ui.jsx";
import * as I from "./icons.jsx";
import { takeBeside, takeHandover } from "../lib/assistantHandover.js";
import { assistantFailure, assistantScope, messageScope } from "../lib/v2assistant.js";
import { projectSessionKey } from "../lib/v2project.js";
import ProjectExportButton from "./ProjectExportButton.jsx";
import SavedSources from "./SavedSources.jsx";
import { ProjectExportProvider,useProjectExports } from "./ProjectExports.jsx";
// SceneViewer — read-only V2 scene viewer. Thin React shell over
// packages/editor/scene-dom.js (the single viewer implementation;
// the headless smoke page drives the same module). React owns no
// viewer logic: it mounts one viewer per deck, mirrors snapshots,
// and forwards UI events to the viewer api. Scenes are never
// mutated here — selection is an id, geometry comes from the DOM.
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createViewer } from "../../../../packages/editor/scene-dom.js";
import { blankSlide, flattenLayers, overflowEstimate, sceneOverflow } from "../../../../packages/editor/scene-text.js";
import { sceneToSvg } from "../../../../packages/editor/scene-svg.js";
import { isSystemChrome } from "../../../../packages/model/scene-constants.ts";
import { layoutFromSlide } from "../../../../packages/editor/scene-arrange.js";
import SlideTypes, { drawnTemplates, drawnTypes } from "./SlideTypes.jsx";
import { ensureDeckFonts } from "../fonts.js";
// Not `api`: in here that is the viewer.
import { api as server } from "../api.js";
import { createLiveDeckLoader } from "../lib/liveDeck.js";
import { apiSetPresenters, apiDownloadProject, apiDownloadSlide, apiGetLook, apiTakeLook, apiRemoveLook, apiSlideLayouts, apiSlideOfType, apiSlideOfWords, apiListLayouts, apiSaveLayout, apiUseLayout, apiRemoveLayout, apiChangeTheme, apiUploadAsset, apiList, apiCreate, apiCopy, capturedProjectFetch, apiLoad, apiSave, apiRename, apiRemove, apiListRevisions, apiGetRevision, apiRestore, readLastProject, writeLastProject, createAutosave } from "../lib/v2project.js";
import { useNarrow } from "../lib/viewport.js";
import SlideNotes from "./SlideNotes.jsx";
import StageMenu from "./StageMenu.jsx";
import ThemePicker from "./ThemePicker.jsx";
import FigureOffer from "./FigureOffer.jsx";
import { pictureFor } from "../../../../packages/brief/captions.js";
import IconPicker from "./IconPicker.jsx";
import LayoutPicker from "./LayoutPicker.jsx";
import FrameOffer from "./FrameOffer.jsx";
import { SHAPE_FORMS } from "../../../../packages/core/shapes.ts";
import EditorElements, { DRAG_TYPE } from "./EditorElements.jsx";
import { CropDialog, PicturePanel } from "./PictureTools.jsx";
import { turnedPicture } from "../lib/turnColours.js";
import EditorLayers from "./EditorLayers.jsx";
import { contrast } from "../../../../packages/core/chartpalette.ts";
import { MOD, SHORTCUTS } from "../lib/shortcuts.js";
import { nudge, pushes, turnSlide } from "../lib/slideTurn.js";
import { deckColours, hexFrom } from "../lib/colours.js";
import { SelectionBar, SlideGrid, StagePage } from "./EditorStage.jsx";
import FindBar from "./FindBar.jsx";
import HeldWords from "./HeldWords.jsx";
import { heldNow } from "../../../../packages/model/held.ts";
import EditorGuides, { RULER } from "./EditorGuides.jsx";
import { keepGuides, marginsOf, readGuides } from "../lib/guides.js";
import ColourInput, { ColourSources } from "./ColourPanel.jsx";
import PresentView from "./PresentView.jsx";
import { EntrancePanel, SlideMotion } from "./EditorMotion.jsx";
import { ChartDataPanel, EffectsPanel, StylePanel, TableDataPanel, TextControls, TextFormatPanel } from "./EditorFormat.jsx";
import ProjectFiles from "./ProjectFiles.jsx";
import ProjectSource from "./ProjectSource.jsx";
import SlidePresenter from "./SlidePresenter.jsx";
import MadeWith from "./MadeWith.jsx";
import ActionMenu from "./ActionMenu.jsx";
import { EDITOR_IMPORT_REQUEST_ID } from "../lib/editorHandoff.js";
import ProjectReport, { ProjectScript } from "./ProjectReport.jsx";

// Restores focus to the opener when a dialog closes. Dialogs trap
// nothing; they only borrow focus, and the opener (often a toolbar
// button that unmounted nothing) gets it back.
function useFocusReturn(open) {
  const saved = useRef(null);
  useEffect(() => {
    if (open) {
      saved.current = document.activeElement;
      return undefined;
    }
    const el = saved.current;
    saved.current = null;
    if (el && document.contains(el) && typeof el.focus === "function") {
      try {
        el.focus({ preventScroll: true });
      } catch { /* focus return is best-effort */ }
    }
    return undefined;
  }, [open]);
}

// What stands on the stage until the project is read.
const NOTHING_YET = [{ name: "blank", theme: "", variant: "", scenes: [blankSlide()] }];

// The rail's mark for a slide with text that does not fit: a small amber
// triangle on the thumbnail, its count in the tooltip — a glance, not a
// sentence.
function OverflowMark({ count, cut }) {
  const label = [count && `Text doesn't fit in ${count} ${count === 1 ? "box" : "boxes"}`, cut && `Words were left out in ${cut} ${cut === 1 ? "place" : "places"}`].filter(Boolean).join(". ");
  return (
    <span data-overflow-mark={count || undefined} data-held-thumb={cut || undefined} title={label} aria-label={label} role="img"
      style={{ position: "absolute", top: 4, right: 4, zIndex: 1, display: "grid", placeItems: "center", width: 18, height: 18, borderRadius: 9, background: "var(--color-panel)", boxShadow: "0 1px 2px rgba(0,0,0,0.35)", pointerEvents: "auto" }}>
      <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true"><path d="M8 1.5 15 14H1z" fill="#d97706" /><path d="M8 6v4" stroke="#fff" strokeWidth="1.6" strokeLinecap="round" /><circle cx="8" cy="12" r="0.9" fill="#fff" /></svg>
    </span>
  );
}

function Thumb({ scene, number, displayLabel, active, selected, fresh = false, overflow = 0, cut = 0, onPick, onMenu, onDragStart, onDragOver, onDrop, onDragEnd, onMoveKey, menu }) {
  // The drawing is remade only when its slide changes, not on every zoom.
  const svg = useMemo(() => ({ __html: sceneToSvg(scene, { wrapText: true }) }), [scene]);
  const node = useRef(null);
  useEffect(() => { if (active) node.current?.scrollIntoView({ block: "nearest" }); }, [active]);
  return (
    <div ref={node} data-row className={`film-row ${fresh ? "film-new" : ""}`}>
      <span aria-hidden="true" className={`w-6 shrink-0 pt-0.5 text-right text-caption tabular-nums transition-colors ${active ? "font-semibold text-fg" : "text-fg-faint"}`}>{number}</span>
      <div className="relative min-w-0 flex-1">
        {overflow + cut > 0 && <OverflowMark count={overflow} cut={cut} />}
        {scene.hidden && <span title="Hidden when presenting" data-hidden-slide className="absolute left-1.5 top-1.5 z-10 grid h-6 w-6 place-items-center rounded-full bg-fg text-panel"><I.EyeOffIcon className="h-3.5 w-3.5" /></span>}
        <button type="button" draggable={onDragStart ? true : undefined}
          onClick={onPick} onContextMenu={(e) => { e.preventDefault(); onMenu?.(); }}
          onDragStart={onDragStart} onDragOver={onDragOver} onDrop={onDrop} onDragEnd={onDragEnd} onKeyDown={onMoveKey}
          aria-current={active ? "true" : undefined}
          aria-label={`${displayLabel ?? `Slide ${scene.id}`}${active ? " (active)" : ""}${selected ? " (selected)" : ""}`}
          data-thumb={scene.id} data-thumb-selected={selected ? "true" : undefined}
          className={`film-thumb ${scene.hidden ? "film-hidden" : ""}`} dangerouslySetInnerHTML={svg} />
        {onMenu && (
          <IconButton size="sm" label={`${displayLabel ?? `Slide ${scene.id}`} menu`} title="More" icon={I.MoreIcon} data-thumb-menu={scene.id} aria-expanded={Boolean(menu)}
            onClick={(e) => { e.stopPropagation(); onMenu(); }} className="reveal absolute! bottom-1.5 right-1.5 h-7! w-7! bg-panel! shadow-[var(--shadow-card)]" />
        )}
        {menu}
      </div>
    </div>
  );
}

// What can be done with one slide. Deleting asks nothing: Undo brings the
// slide back, and says so.
function SlideMenu({ scene, up = false, isLast, canPaste = false, onCopy, onPaste, onPicture = null, onDuplicate, onSaveLayout, onDelete, onDetach, onHide, onClose }) {
  const node = useRef(null);
  useEffect(() => {
    const away = (e) => { if (!node.current?.contains(e.target) && !e.target.closest?.("[data-thumb-menu]")) onClose(); };
    const key = (e) => { if (e.key === "Escape") { e.stopPropagation(); onClose(); } };
    document.addEventListener("pointerdown", away, true); document.addEventListener("keydown", key, true);
    if (!up) node.current?.scrollIntoView({ block: "nearest" });
    return () => { document.removeEventListener("pointerdown", away, true); document.removeEventListener("keydown", key, true); };
  }, [onClose, up]);
  // The strip along the bottom scrolls, so its menu stands above it, free of it.
  useLayoutEffect(() => {
    const n = node.current;
    if (!up || !n.showPopover) return;
    const at = n.parentElement.getBoundingClientRect();
    n.showPopover();
    n.style.left = `${Math.max(8, Math.min(at.left, innerWidth - n.offsetWidth - 8))}px`;
    n.style.bottom = `${innerHeight - at.top + 8}px`;
  }, [up]);
  const item = "flex w-full items-center rounded-sm px-2.5 py-2 text-left text-sm text-fg transition-colors hover:bg-hover disabled:opacity-40";
  return (
    <div ref={node} data-slide-menu={scene.id} popover={up ? "manual" : undefined} className={`pop-menu ${up ? "slide-menu-up" : "absolute -left-6 right-0 top-full z-10 mt-1"}`} onClick={(e) => e.stopPropagation()}>
      <button type="button" data-copy-slide onClick={onCopy} className={item}>Copy slide</button>
      {canPaste && <button type="button" data-paste-slide onClick={onPaste} className={item}>Paste after it</button>}
      <button type="button" onClick={onDuplicate} className={item}>Duplicate slide</button>
      {onPicture && <button type="button" data-slide-picture onClick={onPicture} className={item}>Save as a picture</button>}
      {onSaveLayout && <button type="button" data-save-layout onClick={onSaveLayout} className={item}>Save as layout</button>}
      {scene.layoutState !== "detached" && <button type="button" data-detach onClick={onDetach} title="New layouts and themes leave it as you made it" className={item}>Keep as I made it</button>}
      <button type="button" data-hide-slide onClick={() => onHide(!scene.hidden)} className={item}>{scene.hidden ? "Show when presenting" : "Hide when presenting"}</button>
      <button type="button" data-delete-slide disabled={isLast} title={isLast ? "A presentation needs one slide" : undefined} onClick={onDelete} className={`${item} text-danger!`}>Delete slide</button>
    </div>
  );
}

// Whether everything a person put on a slide is held in place.
const allHeld = (scene) => { const own = scene?.elements.filter((el) => !isSystemChrome(el)) ?? []; return own.length > 0 && own.every((el) => el.locked === true); };

function useInspector(viewer, snap) {
  if (!viewer?.api || !snap || !Array.isArray(snap.selectedIds)) return [];
  return snap.selectedIds.map((id) => viewer.api.inspect(id)).filter(Boolean);
}

const STAGE_GAP = 14;
const savedAt = (iso) => { const d = new Date(iso); return Number.isNaN(d.getTime()) ? iso : d.toLocaleString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" }); };
const SAVE_WORDS = { saving: "Saving…", saved: "Saved", dirty: "Not saved yet", stale: "Saved somewhere else", error: "Could not save", unavailable: "Offline" };
const menuRow = "flex w-full items-center gap-2.5 rounded-sm px-2 py-2 text-left text-sm text-fg transition-colors hover:bg-hover";
const SHAPES = [["rect", "Rectangle"], ["roundRect", "Rounded rectangle"], ["ellipse", "Ellipse"], ["straight", "Line"], ["arrow", "Arrow"]];

// Whether words that stand on the bare slide are lost on its colour. Words
// over a shape or a picture have their own ground.
function hardToRead(scene) {
  const ground = scene.elements.filter((el) => (el.kind === "shape" && el.shape?.fill && el.w < 13) || el.kind === "image");
  const over = (t) => ground.some((g) => g.x <= t.x + t.w / 2 && g.x + g.w >= t.x + t.w / 2 && g.y <= t.y + t.h / 2 && g.y + g.h >= t.y + t.h / 2);
  return scene.elements.some((el) => el.kind === "text" && !el.hidden && !over(el) && el.paragraphs?.some((p) => p.runs?.some((run) => run.size >= 14 && run.color && contrast(run.color, scene.background?.fill) < 3)));
}

// One thing to add. Its name folds away when the controls for what is
// selected need the room.
function Tool({ label, icon: Icon, short, busy = false, ...props }) {
  return <button type="button" title={label} className="tool press" {...props}>{busy ? <Spinner className="h-[18px] w-[18px]" /> : <Icon className="h-[18px] w-[18px]" />}<span className={`tool-name ${short ? "tool-short" : ""}`}>{label}</span></button>;
}
const SidePanel = ({ id, tab, children }) => <div id={`right-panel-${id}`} role="tabpanel" aria-labelledby={`right-tab-${id}`} hidden={tab !== id} className="panel-body min-h-0 flex-1 space-y-6 overflow-y-auto px-5 pb-6">{children}</div>;

// The panels beside the slide, in the order they stand on the rail.
const PANELS = [
  { id: "assistant", name: "Assistant", icon: I.SparkleIcon },
  { id: "inspector", name: "Format", icon: I.SlidersIcon },
  { id: "elements", name: "Elements", icon: I.ElementsIcon, edit: true },
  { id: "design", name: "Design", icon: I.PaletteIcon, edit: true },
  { id: "motion", name: "Animate", icon: I.MotionIcon, edit: true },
  { id: "layers", name: "Layers", icon: I.LayersIcon, edit: true },
  { id: "files", name: "Files", icon: I.ClipIcon, saved: true },
  { id: "speakers", name: "Speakers", icon: I.SpeakIcon, edit: true, saved: true },
  { id: "report", name: "Report", icon: I.DocIcon, edit: true, saved: true },
];

const headingOf = (scene) => (scene?.elements.find((e) => e.id.endsWith(":title:heading"))?.paragraphs ?? []).flatMap((p) => p.runs.map((r) => r.text)).join("").trim();

export default function SceneViewer({ decks = NOTHING_YET, initial = {}, projectId = null, autoOpenHistory = false, registerNavigationGuard = null, onBack = null, onChat = null, onOpenProject = null, onProjectDeleted = null, onAdoptProjectCopy = null, copyHandoff = null, onCopyConsumed = null, navigationStamp = null }) {
  // Embedded (workspace) mode binds a persisted project by id and
  // offers back-navigation; standalone (scenes.html) mode drives
  // everything from the query string and localStorage instead.
  const embedded = projectId != null;
  const [viewerReady, setViewerReady] = useState(null);
  const initialDeck = decks.some((d) => d.name === initial.deck) ? initial.deck : decks[0].name;
  const [deckName, setDeckName] = useState(initialDeck);
  const fixture = useMemo(() => decks.find((d) => d.name === deckName) ?? decks[0], [decks, deckName]);
  // Live decks compile on the server and swap in on ready: the
  // displayed fixture stays mounted and interactive while a
  // request is in flight, so loading never flashes stale fonts
  // or tears down the stage. A swap remounts the viewer, which
  // clears selection by construction.
  const loaderRef = useRef(null);
  if (!loaderRef.current) {
    loaderRef.current = createLiveDeckLoader({
      compile: async ({ intent, theme, variant, signal }) => {
        const res = await fetch("/api/v2/scenes", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ intent, theme, variant }),
          signal,
        });
        const body = await res.json().catch(() => null);
        if (!res.ok || !body?.ok) {
          const detail = Array.isArray(body?.errors) && body.errors.length > 0 ? `: ${body.errors[0]}` : "";
          throw new Error(`${body?.error ?? `request failed (${res.status})`}${detail}`);
        }
        return body;
      },
    });
  }
  const [liveSnap, setLiveSnap] = useState(() => loaderRef.current.snapshot());
  const [liveDeck, setLiveDeck] = useState(null);
  const [liveOpen, setLiveOpen] = useState(false);
  const [liveCatalog, setLiveCatalog] = useState({ examples: [], themes: [] });
  const [liveForm, setLiveForm] = useState({ example: "", theme: "", variant: "plain" });
  useLayoutEffect(() => loaderRef.current.subscribe((s) => {
    setLiveSnap(s);
    if (s.status === "ready" && s.deck) {
      // A new live deck discards any unsaved edits: without
      // persistence there is nowhere to keep them, so the reset
      // is explicit navigation, never silent loss mid-session.
      // An open text draft commits first (pending-edit policy);
      // the swap waits for a successful commit.
      const pending = adapterRef.current;
      const swap = () => {
        exitEdit();
        if (!projectRef.current) docRef.current = null;
        setEditedScenes(null);
        setLiveDeck({
          name: `live:${s.deck.deck.name}:${s.deck.deck.theme}:${s.deck.deck.variant}`,
          theme: s.deck.deck.theme,
          variant: s.deck.deck.variant,
          scenes: s.deck.scenes,
        });
      };
      if (pending?.hasPendingEdit?.()) {
        pending.commitPendingEdit().then((r) => {
          if (r.ok) swap();
        });
      } else {
        swap();
      }
    }
    // Loading and error keep the displayed deck untouched: the
    // previous scenes stay mounted until a newer compile lands.
  }), []);
  // Opening the Live panel loads its catalogs; the fixture-only
  // paths (smoke, eval) never fetch.
  useLayoutEffect(() => {
    if (!liveOpen) return undefined;
    let cancelled = false;
    Promise.all([
      fetch("/api/v2/examples").then((r) => r.json().catch(() => null)),
      fetch("/api/v2/themes").then((r) => r.json().catch(() => null)),
    ]).then(([ex, th]) => {
      if (cancelled) return;
      const examples = Array.isArray(ex?.examples) ? ex.examples : [];
      const themes = Array.isArray(th?.themes) ? th.themes : [];
      setLiveCatalog({ examples, themes });
      setLiveForm((f) => ({
        example: f.example || examples[0]?.id || "",
        theme: f.theme || examples[0]?.theme || themes[0] || "",
        variant: f.variant || "plain",
      }));
    }).catch(() => {
      if (!cancelled) setLiveCatalog({ examples: [], themes: [] });
    });
    return () => {
      cancelled = true;
    };
  }, [liveOpen]);
  function pickFixture(name) {
    guardedNav(() => {
      exitEdit();
      if (!projectRef.current) docRef.current = null;
      setEditedScenes(null);
      loaderRef.current.abort();
      setLiveDeck(null);
      setDeckName(name);
    });
  }
  // V2-5D pending-edit policy: filmstrip, deck, and zoom navigation
  // commit an open text draft first and proceed only on success.
  // The error stays visible with the draft preserved.
  function guardedNav(fn) {
    const adapter = adapterRef.current;
    if (editOn && adapter?.hasPendingEdit?.()) {
      adapter.commitPendingEdit().then((r) => {
        if (r.ok) fn();
      });
      return;
    }
    fn();
  }
  // V2-5I slide management: the engine deck stays the sole truth;
  // React owns filmstrip selection (ids), menus, drag previews, and
  // confirmations — never a mutable slide collection.
  const [slideSel, setSlideSel] = useState([]);
  const [slideAnchor, setSlideAnchor] = useState(null);
  const [menuFor, setMenuFor] = useState(null);
  const [chooserOpen, setChooserOpen] = useState(false);
  const chooserRef = useRef(null);
  useEffect(() => {
    if (!chooserOpen) return undefined;
    const away = (e) => { if (!chooserRef.current?.contains(e.target)) setChooserOpen(false); };
    const key = (e) => { if (e.key === "Escape") setChooserOpen(false); };
    document.addEventListener("pointerdown", away, true); document.addEventListener("keydown", key);
    return () => { document.removeEventListener("pointerdown", away, true); document.removeEventListener("keydown", key); };
  }, [chooserOpen]);
  const [gridOpen, setGridOpen] = useState(false);
  const closeGrid = useCallback(() => setGridOpen(false), []);
  const titleInputRef = useRef(null);
  const [askAbout, setAskAbout] = useState(null); // { send } a request, { write } the start of one, or {}
  const [describing, setDescribing] = useState(null);
  const [keysOpen, setKeysOpen] = useState(false);
  const [finding, setFinding] = useState(null); // null, "find" or "replace"
  const [themeColours, setThemeColours] = useState([]);
  const [families, setFamilies] = useState([]);
  useEffect(() => { server.fonts().then((r) => setFamilies(r.families ?? [])).catch(() => {}); }, []);
  const closeSlideMenu = useCallback(() => setMenuFor(null), []);
  const [notesOpen, setNotesOpen] = useState(() => localStorage.getItem("forge.notes") === "1");
  useEffect(() => localStorage.setItem("forge.notes", notesOpen ? "1" : "0"), [notesOpen]);
  // Layouts the person saved in this project, offered in "+ Slide".
  const [savedLayouts, setSavedLayouts] = useState([]);
  const [layoutNotice, setLayoutNotice] = useState(null);
  const [galleryOpen, setGalleryOpen] = useState(false), [adding, setAdding] = useState(false);
  // Drag state lives in refs, never in render state: re-rendering
  // mid-gesture replaces the drag-source node and Chrome cancels
  // the drop. The insertion marker is drawn by direct DOM edits
  // for the same reason — previews stay out of authoritative and
  // rendered state alike.
  const dragRef = useRef(null);
  const asideRef = useRef(null);
  function clearDropMarker() {
    const aside = asideRef.current;
    if (!aside) return;
    for (const m of aside.querySelectorAll("[data-drop-marker]")) m.remove();
  }
  function showDropMarker(thumbId, pos) {
    const aside = asideRef.current;
    if (!aside) return;
    const btn = aside.querySelector(`[data-thumb="${CSS.escape(thumbId)}"]`);
    const row = btn?.closest(".film-row");
    if (!row) return;
    const existing = aside.querySelector("[data-drop-marker]");
    if (existing && existing.dataset.dropMarker === pos && existing.parentElement === row) return;
    clearDropMarker();
    const marker = document.createElement("span");
    marker.className = "drop-marker";
    marker.setAttribute("data-drop-marker", pos);
    row.append(marker);
  }
  function followSlideId(id) {
    const v = viewerRef.current;
    if (!v?.api || id == null) return;
    const i = v.api.indexOf(id);
    if (i >= 0) v.api.goTo(i);
  }
  async function doInsertSlide() {
    const a = adapterRef.current;
    if (!a) return;
    const r = await a.insertSlide();
    if (!r.ok) return;
    followSlideId(r.id);
    setSlideSel([r.id]);
    setSlideAnchor(r.id);
    setMenuFor(null);
  }
  async function doInsertLayout(templateId) {
    const a = adapterRef.current;
    if (!a) return;
    const r = await a.insertLayoutSlide(templateId);
    if (!r.ok) return;
    setGalleryOpen(false);
    followSlideId(r.id);
    setSlideSel([r.id]);
    setSlideAnchor(r.id);
    setMenuFor(null);
  }
  async function doInsertType(type) {
    const id = projectRef.current?.id, at = (viewerRef.current?.api?.snapshot().slideIndex ?? -1) + 1;
    setAdding(true);
    try {
      const scene = await apiSlideOfType(id, type, { index: at, total: (docRef.current?.snapshot().scenes.length ?? 0) + 1 });
      if (projectRef.current?.id !== id) return;
      const r = await adapterRef.current?.insertScenes([scene], at);
      if (!r?.ok) return;
      setGalleryOpen(false); followSlideId(scene.id); setSlideSel([scene.id]); setSlideAnchor(scene.id); setMenuFor(null);
    } catch (err) { setGalleryOpen(false); setLayoutNotice(err.message); } finally { setAdding(false); }
  }
  async function doDuplicateActive() {
    const id = viewerRef.current?.api?.snapshot().slideId ?? null;
    if (!id) return;
    setChooserOpen(false);
    await doDuplicateSlides([id]);
  }
  async function doDuplicateSlides(ids) {    const a = adapterRef.current;
    if (!a || ids.length === 0) return;
    const ordered = (docRef.current?.snapshot().scenes ?? []).map((s) => s.id).filter((id) => ids.includes(id));
    const r = await a.duplicateSlides(ordered);
    if (!r.ok) return;
    setSlideSel(r.ids);
    setSlideAnchor(r.ids[0] ?? null);
    if (r.ids[0]) followSlideId(r.ids[0]);
    setMenuFor(null);
  }
  async function doDeleteSlides(ids) {
    const a = adapterRef.current;
    if (!a || ids.length === 0) return;
    const v = viewerRef.current;
    const oldIndex = v?.api ? v.api.snapshot().slideIndex : 0;
    const r = await a.deleteSlides(ids);
    if (!r.ok) return;
    const scenes = docRef.current?.snapshot().scenes ?? [];
    const idx = Math.min(oldIndex, scenes.length - 1);
    if (v?.api) v.api.goTo(idx);
    const neighbor = scenes[idx]?.id ?? null;
    setSlideSel(neighbor ? [neighbor] : []);
    setSlideAnchor(neighbor);
    setMenuFor(null);
    setLayoutNotice({ text: ids.length === 1 ? "Slide deleted" : `${ids.length} slides deleted`, undo: docRef.current?.snapshot().revision });
  }
  async function doReorderSlide(id, toIndex) {
    const a = adapterRef.current;
    if (!a) return;
    const activeId = viewerRef.current?.api?.snapshot().slideId ?? null;
    const r = await a.reorderSlide(id, toIndex);
    if (!r.ok) return;
    if (activeId) followSlideId(activeId);
  }
  async function paintSlides(ids, fill) {
    const r = await adapterRef.current?.setSlideBackground(ids, fill);
    if (!r?.ok || r.noop) return;
    const now = docRef.current?.snapshot(), hard = now?.scenes.filter((sc) => ids.includes(sc.id) && hardToRead(sc)).length;
    if (hard) setLayoutNotice({ text: ids.length > 1 ? `The words are hard to read on ${hard} of these slides` : "The words are hard to read on this colour", undo: now.revision });
    else if (ids.length > 1) setLayoutNotice({ text: `Background set on ${ids.length} slides`, undo: now.revision });
  }
  async function doHideSlide(ids, hidden) {
    const r = await adapterRef.current?.setSlideHidden(ids, hidden);
    if (!r?.ok) return;
    setMenuFor(null);
    if (hidden) setLayoutNotice({ text: "Skipped when you present", undo: docRef.current?.snapshot().revision });
  }
  // The next slide to show that is not hidden, or the one already on.
  const shownFrom = (i, step) => { for (let n = i + step; n >= 0 && n < shownScenes.length; n += step) if (!shownScenes[n].hidden) return n; return i; };
  async function doDetachSlide(id) {
    const a = adapterRef.current;
    if (!a) return;
    const r = await a.detachSlide(id);
    if (!r.ok) return;
    setMenuFor(null);
  }
  // Filmstrip picking: click navigates (committing text first),
  // Ctrl/Cmd toggles, Shift extends a contiguous range. Outside
  // edit mode the filmstrip stays navigation-only.
  function thumbPick(e, id, index) {
    setMenuFor(null);
    if (!editOn || !api) {
      api?.goTo(index);
      return;
    }
    if (e.shiftKey) {
      const order = (docRef.current?.snapshot().scenes ?? shownScenes).map((s) => s.id);
      const anchor = slideAnchor && order.includes(slideAnchor) ? slideAnchor : (api.snapshot().slideId ?? order[index]);
      const a = order.indexOf(anchor);
      const lo = Math.min(a, index);
      const hi = Math.max(a, index);
      const range = order.slice(lo, hi + 1);
      guardedNav(() => {
        api.goTo(index);
        setSlideSel(range);
      });
      return;
    }
    if (e.ctrlKey || e.metaKey) {
      setSlideSel((sel) => (sel.includes(id) ? sel.filter((s) => s !== id) : [...sel, id]));
      setSlideAnchor(id);
      return;
    }
    guardedNav(() => {
      api.goTo(index);
      setSlideSel([id]);
      setSlideAnchor(id);
    });
  }
  // V2-5C editing: an engine document over the displayed scenes
  // plus the interaction adapter. Toggling off keeps the edited
  // scenes on screen read-only (nothing is silently discarded);
  // only explicit deck navigation resets to fixtures — there is
  // no persistence yet, and the status line says so.
  const docRef = useRef(null);
  const adapterRef = useRef(null);
  const [editOn, setEditOn] = useState(false);
  const [stageMenu, setStageMenu] = useState(null);
  const [iconsOpen, setIconsOpen] = useState(false);
  // The PowerPoint look laid over the project's theme, if any.
  const [look, setLook] = useState(null);
  // { at, slideId, load, basis } while the slide-layout picker is open.
  const [layoutPick, setLayoutPick] = useState(null);
  const imageInputRef = useRef(null);
  // The picture the next chosen file takes the place of.
  const replacing = useRef(null);
  const [imageBusy, setImageBusy] = useState(false);
  // The picture goes to the project's asset store first; the slide then
  // gets an image element pointing at it, as one undoable edit.
  async function insertPickedImage(event) {
    const file = event.target.files?.[0];
    event.target.value = "";
    await insertImageFile(file);
  }
  // One path for the picker, a paste and a drop: upload to the project,
  // then place — at `center` (scene inches) when it was dropped.
  // An empty frame that is selected, or that it was dropped on, takes it.
  async function insertImageFile(file, center = null, frame = null) {
    const id = projectRef.current?.id;
    if (!file || !id || !/^image\//.test(file.type ?? "")) return;
    const swap = replacing.current; replacing.current = null;
    const into = frame ?? swap ?? (center ? null : adapterRef.current?.emptyFrame() ?? null);
    setImageBusy(true);
    try {
      const asset = await apiUploadAsset(id, file);
      if (into) await adapterRef.current?.setPicture(into, { src: asset.src, alt: (file.name ?? "picture").replace(/\.[^.]+$/, "") });
      else await adapterRef.current?.addImageElement({ src: asset.src, width: asset.width, height: asset.height, alt: (file.name ?? "picture").replace(/\.[^.]+$/, ""), ...(center ? { center } : {}) });
    } catch (err) {
      setEditStatus((s) => ({ ...s, error: `picture not added: ${err.message}` }));
    } finally {
      setImageBusy(false);
    }
  }
  // A picture with its light and dark swapped is a picture of its own, so the
  // editor, the show and the PowerPoint file all have it, and undo brings the
  // first one back.
  async function turnPicture(el) {
    setImageBusy(true);
    try {
      const asset = await apiUploadAsset(projectRef.current?.id, await turnedPicture(el.image.src.replace(/^asset:/, "/api/v2/assets/")));
      await adapterRef.current?.changePicture(el.id, { src: asset.src });
    } catch (err) {
      setEditStatus((s) => ({ ...s, error: `Colours not swapped: ${err.message}` }));
    } finally {
      setImageBusy(false);
    }
  }
  const makeGround = useRef(null), copySlideRef = useRef(null), savePicture = useRef(null);
  makeGround.current = async (el) => {
    const image = new Image();
    image.src = el?.image?.src?.replace(/^asset:/, "/api/v2/assets/") ?? "";
    try { await image.decode(); } catch { setLayoutNotice("That picture could not be read."); return; }
    const r = await adapterRef.current?.pictureBehind(el.id, image.naturalWidth / image.naturalHeight || 1);
    if (r?.ok) setLayoutNotice({ text: "It lies behind everything now, locked. Right-click it to unlock.", undo: r.revision });
  };
  copySlideRef.current = (id) => { if (adapterRef.current?.copySlide(id).ok) setLayoutNotice(`Slide copied. ${MOD}V puts it after the one you are on.`); };
  savePicture.current = async (id) => {
    const number = (docRef.current?.snapshot().scenes.findIndex((s) => s.id === id) ?? 0) + 1;
    setLayoutNotice("Making the picture…");
    // What is drawn is what is saved, so the last change goes in first.
    try { await saveNow(); await apiDownloadSlide(projectRef.current.id, id, `slide ${number}.png`); setLayoutNotice(`Slide ${number} saved as a picture.`); }
    catch (err) { setLayoutNotice(`The picture could not be made. ${err.message}`); }
  };
  // One thing from the Elements panel, where it was dropped or stepped from
  // the middle. A picture goes into an empty frame that waits for one.
  function addThing(thing, center = null, frame = null) {
    const a = adapterRef.current, at = center ? { center } : {};
    if (!a) return undefined;
    if (thing.kind === "shape") return a.addShapeElement(thing.form, at);
    if (thing.kind === "icon") return a.addIconElement(thing.name, at);
    if (thing.kind === "frames") return a.addFrames(thing.name, at);
    if (thing.kind === "chart") return a.addPresetElement("chart", { ...at, chartKind: thing.chartKind });
    if (thing.kind === "table") return a.addPresetElement("table", { ...at, rows: thing.rows });
    if (thing.kind !== "picture") return undefined;
    const into = frame ?? (center ? null : a.emptyFrame());
    const place = () => into ? a.setPicture(into, { src: thing.src, alt: thing.alt ?? "" }) : a.addImageElement({ src: thing.src, width: thing.width, height: thing.height, alt: thing.alt ?? "", ...at });
    // One still with the files the deck came from is brought in first.
    return thing.url ? fetch(thing.url).then((r) => r.blob()).then((b) => apiUploadAsset(projectRef.current?.id, b)).then(place).catch((err) => setEditStatus((s) => ({ ...s, error: `Picture not added: ${err.message}` }))) : place();
  }
  const [cropping, setCropping] = useState(null);
  // The timer of a panel that is on its way.
  const gliding = useRef(null);
  // { figure, frame, busy, error } while a frame's own figure is offered.
  const [figureOffer, setFigureOffer] = useState(null);
  // { label, find } while an empty frame says what belongs in it.
  const [frameOffer, setFrameOffer] = useState(null);
  // A frame that asks for a figure of the person's document is offered it;
  // any other says what belongs in it and where one can be seen.
  async function wantPicture(frame) {
    const slug = projectRef.current?.sourceDeck;
    const label = adapterRef.current?.frameLabel(frame);
    const figure = slug && /^put figure/i.test(label ?? "") ? pictureFor(label, await server.figures(slug).catch(() => [])) : null;
    if (figure) setFigureOffer({ figure, frame, busy: false, error: "" });
    else setFrameOffer({ label, find: adapterRef.current?.frameFind(frame) ?? null, about: headingOf(docRef.current?.snapshot().scenes.find((s) => s.elements.some((e) => e.id === frame))) });
  }
  async function useFigure() {
    const { figure, frame } = figureOffer;
    setFigureOffer((o) => ({ ...o, busy: true, error: "" }));
    try {
      const res = await fetch(figure.url);
      if (!res.ok) throw new Error("the picture could not be read");
      const asset = await apiUploadAsset(projectRef.current?.id, await res.blob());
      const placed = await adapterRef.current?.setPicture(frame, { src: asset.src, alt: figure.caption });
      if (!placed?.ok) throw new Error(placed?.message ?? "the frame is gone");
      setFigureOffer(null);
    } catch (err) { setFigureOffer((o) => o && { ...o, busy: false, error: `Picture not added: ${err.message}` }); }
  }
  const [editedScenes, setEditedScenes] = useState(null);
  const [editStatus, setEditStatus] = useState({ rev: 0, error: null, preparing: false });
  // A notice leaves by itself, and its Undo goes with the next change: later
  // it would take back something else.
  const noticeUndo = layoutNotice?.undo;
  useEffect(() => { if (!layoutNotice) return undefined; const t = setTimeout(() => setLayoutNotice(null), 7000); return () => clearTimeout(t); }, [layoutNotice]);
  useEffect(() => { if (noticeUndo !== undefined && editStatus.rev > noticeUndo) setLayoutNotice(null); }, [noticeUndo, editStatus.rev]);
  // V2-6A durable projects: the bound project (id/title/durable
  // revision) plus the save-state machine. savedEngineRev is the
  // engine revision confirmed by the last successful PUT; dirty means
  // the engine moved past it. Refs mirror state for async callbacks.
  const [project, setProject] = useState(null);
  useEffect(() => {
    if (!project?.id || project.recoverable) { setLook(null); return undefined; }
    let live = true;
    apiGetLook(project.id).then((l) => { if (live) setLook(l); }).catch(() => { if (live) setLook(null); });
    return () => { live = false; };
  }, [project?.id, project?.recoverable]);
  const [saveState, setSaveState] = useState("idle");
  const [saveError, setSaveError] = useState(null);
  const [projectsOpen, setProjectsOpen] = useState(false);
  const [projectList, setProjectList] = useState([]);
  const [projectListError, setProjectListError] = useState(null);
  const [renamingId, setRenamingId] = useState(null);
  const [renameDraft, setRenameDraft] = useState("");
  const [renameConflict, setRenameConflict] = useState(null);
  const [confirmRemoveId, setConfirmRemoveId] = useState(null);
  const [pendingSwitchId, setPendingSwitchId] = useState(null);
  const pendingSwitchRef = useRef(null);
  // V2-7A unified shell: collapsible rails, right-rail tabs
  // (inspector vs Assistant), present overlay, and an
  // explicit leave guard for workspace navigation. All editing
  // behavior underneath is unchanged.
  // How the slides are looked at: one, one beside its list, or all of them
  // one under another. The last choice is kept.
  // The list lies along the bottom with the notes at the left, or stands at
  // the left with the notes along the bottom.
  const [leftCollapsed, setLeftCollapsed] = useState(() => embedded && ["single", "scroll"].includes(localStorage.getItem("forge.slides")));
  const [flowing, setFlowing] = useState(() => embedded && localStorage.getItem("forge.slides") === "scroll");
  const [foot, setFoot] = useState(() => embedded && localStorage.getItem("forge.slidesAt") !== "side");
  function lookAs(view) {
    setGridOpen(view === "grid");
    if (view === "grid") return;
    const list = view === "strip" || view === "thumbnails", at = list ? view === "strip" : foot;
    setFlowing(view === "scroll"); setLeftCollapsed(!list); setFoot(at);
    if (list && narrow) setRightOpen(false);
    if (embedded) { localStorage.setItem("forge.slides", list ? "list" : view); localStorage.setItem("forge.slidesAt", at ? "foot" : "side"); }
  }
  const [rulers, setRulers] = useState(() => embedded && localStorage.getItem("forge.rulers") === "1");
  const [margins, setMargins] = useState(() => embedded && localStorage.getItem("forge.margins") === "1");
  useEffect(() => { if (embedded) { localStorage.setItem("forge.rulers", rulers ? "1" : "0"); localStorage.setItem("forge.margins", margins ? "1" : "0"); } }, [embedded, rulers, margins]);
  const gapRef = useRef(STAGE_GAP), barRef = useRef(0), snapLinesRef = useRef(null);
  // Closed until it is asked for; the last choice is kept for next time.
  const [rightTab, setRightTab] = useState(() => (embedded && PANELS.find((p) => p.id === sessionStorage.getItem("forge.editorPanel"))?.id) || "inspector");
  const [rightOpen, setRightOpen] = useState(() => !embedded || sessionStorage.getItem("forge.editorPanel") !== null && sessionStorage.getItem("forge.editorPanel") !== "");
  useEffect(() => { if (embedded) sessionStorage.setItem("forge.editorPanel", rightOpen ? rightTab : ""); }, [embedded, rightOpen, rightTab]);
  const [presenting, setPresenting] = useState(null); // slide index or null
  const trying = useRef(false); // shown to see how the slide arrives
  const [pendingLeave, setPendingLeave] = useState(null); // { label, run } or null
  const [titleDraft, setTitleDraft] = useState(null); // null = not renaming
  const [titleError, setTitleError] = useState(null);
  const titleDraftRef = useRef(titleDraft); titleDraftRef.current = titleDraft;
  // V2-6B durable version history: the project being inspected, its
  // revision list (audit metadata only), the selected revision's
  // preview document, and the guarded restore flow.
  const [historyFor, setHistoryFor] = useState(null);
  const [historyList, setHistoryList] = useState([]);
  const [historyMeta, setHistoryMeta] = useState(null);
  const [historyError, setHistoryError] = useState(null);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [selectedRev, setSelectedRev] = useState(null);
  const [selectedMeta, setSelectedMeta] = useState(null);
  const [selectedDoc, setSelectedDoc] = useState(null);
  const [selectedLoading, setSelectedLoading] = useState(false);
  const [restoreConfirm, setRestoreConfirm] = useState(false);
  const [restoreBusy, setRestoreBusy] = useState(false);
  const restoreBusyRef = useRef(false);
  const [restoreError, setRestoreError] = useState(null);
  const [restoreDone, setRestoreDone] = useState(null);
  const assistantRef = useRef(null), assistantBridgeRef = useRef(null), rightRailRef = useRef(null);
  const gridDraftsRef = useRef(new Set()), titleRequestRef = useRef(false);
  const [gridPending, setGridPending] = useState(false);
  const [assistantReload, setAssistantReload] = useState(null), [assistantReloadBusy, setAssistantReloadBusy] = useState(false);
  const registerAssistant = useCallback(controller => { assistantRef.current = controller; return () => { if (assistantRef.current === controller) assistantRef.current = null; }; }, []);
  const reportGridDraft = useCallback((id, dirty) => {
    if (dirty) gridDraftsRef.current.add(id); else gridDraftsRef.current.delete(id);
    setGridPending(gridDraftsRef.current.size > 0);
  }, []);
  const assistantBridge = useMemo(() => ({ settle: options => assistantBridgeRef.current.settle(options), syncSaved: options => assistantBridgeRef.current.syncSaved(options), describe: edit => assistantBridgeRef.current.describe(edit) }), []);
  const projectRef = useRef(null);
  const savedEngineRevRef = useRef(0);
  const pendingSaveRef = useRef(null);
  const copyingRef = useRef(null);
  const [copyBusy, setCopyBusy] = useState(false);
  const [copyNotice, setCopyNotice] = useState(null);
  const mountedRef = useRef(true);
  const routeEpochRef = useRef(0);
  useEffect(() => {
    const changed = () => { routeEpochRef.current += 1; };
    window.addEventListener('hashchange',changed); window.addEventListener('popstate',changed);
    return () => { window.removeEventListener('hashchange',changed); window.removeEventListener('popstate',changed); };
  }, []);
  useEffect(() => {
    mountedRef.current = true;
    return () => { mountedRef.current = false; autosaveRef.current?.cancel(); };
  }, []);
  const abandonedDocumentsRef = useRef(new WeakSet());
  const pendingLeaveRef = useRef(null);
  const leavePolicyRef = useRef(null);
  const autosaveRef = useRef(null);
  if (!autosaveRef.current) {
    autosaveRef.current = createAutosave({
      saveNow: () => saveNowRef.current?.("autosave"),
      onState: (e) => {
        if (e?.type === "autosave-failed") setSaveState((s) => (s === "saving" ? "error" : s));
      },
    });
  }
  const saveNowRef = useRef(null);
  // V2-5D inline text state, mirrored from the adapter's onTextEdit
  // callback (the adapter owns the session; React only displays).
  const [textState, setTextState] = useState({ editing: false, elementId: null, conflict: null, overflow: null, paragraphs: null });
  function exitEdit() {
    // Pending-edit policy: leaving edit mode commits the draft
    // first; a failed commit keeps edit mode open with the error.
    const adapter = adapterRef.current;
    if (adapter?.hasPendingEdit?.()) {
      adapter.commitPendingEdit().then((r) => {
        if (r.ok) exitEdit();
      });
      return;
    }
    try {
      adapterRef.current?.detach();
    } catch { /* teardown only */ }
    adapterRef.current = null;
    setEditOn(false);
    setTextState({ editing: false, elementId: null, conflict: null, overflow: null, paragraphs: null });
    setEditStatus({ rev: 0, error: null, preparing: false });
  }
  async function enterEdit() {
    if (editOn || !viewerRef.current) return;
    invalidateSources();
    const targetViewer = viewerRef.current;
    setEditStatus({ rev: 0, error: null, preparing: true });
    try {
      const { createDocument } = await import("../../../../packages/model/engine.ts");
      const { attachEditor } = await import("../../../../packages/editor/scene-edit.js");
      const source = editedScenes ?? deck.scenes;
      const doc = docRef.current || await createDocument(structuredClone(source));
      if (viewerRef.current !== targetViewer) return;
      const adapter = attachEditor(targetViewer, doc, {
        root: mountRef.current,
        surface: scrollRef.current,
        snapLines: () => snapLinesRef.current,
        onError: (r) => { if (r.code !== "empty-history") setEditStatus((s) => ({ ...s, error: `${r.code}: ${r.message}` })); },
        onNotice: (n) => setTextState((t) => ({ ...t, overflow: n.message, overflowId: n.elementId ?? null })),
        onPasteFiles: (files) => { for (const f of files) insertImageFile(f); },
        onPictureWanted: wantPicture,
        onSync: (scenes) => {
          setTextState((t) => (t.overflow ? { ...t, overflow: null } : t));
          setEditedScenes(scenes);
          setEditStatus({ rev: doc.snapshot().revision, error: null, preparing: false });
          markDirtyFromEngine();
        },
        onTextEdit: (e) => {
          setTextState({
            editing: e.editing,
            elementId: e.elementId ?? null,
            conflict: e.conflict ?? null,
            error: e.error ?? null,
            overflow: e.overflow ?? null,
            paragraphs: e.paragraphs ?? null,
          });
          if (e.committed) {
            setEditStatus({ rev: doc.snapshot().revision, error: null, preparing: false });
            markDirtyFromEngine();
          }
        },
      });
      docRef.current = doc;
      adapterRef.current = adapter;
      setEditStatus({ rev: doc.snapshot().revision, error: null, preparing: false });
      setEditOn(true);
    } catch (err) {
      setEditStatus({ rev: 0, error: String(err?.message ?? err), preparing: false });
    }
  }
  // V2-6A save: captures a known authoritative revision (the
  // engine snapshot plus its revision at submit) and confirms
  // against the durable project revision. Chart/table grids and
  // open text drafts never enter here — callers commit pending
  // text first and unapplied drafts stay local by policy.
  // V2-6B: attaches command provenance (envelope ids committed
  // since the last confirmed save) as descriptive audit metadata.
  function collectProvenance(saveOrigin) {
    const doc = docRef.current;
    try {
      const engineRevision = doc?.snapshot().revision ?? null;
      let historyLength = null;
      try {
        historyLength = doc?.status?.()?.historyLength ?? null;
      } catch { /* status is best-effort audit metadata */ }
      const log = typeof doc?.log === "function" ? doc.log() : [];
      const envelopeIds = (Array.isArray(log) ? log : [])
        .filter((e) => e && Number.isInteger(e.resultingRevision) && e.resultingRevision > savedEngineRevRef.current)
        .map((e) => e.envelopeId)
        .filter((id) => typeof id === "string" && id.length > 0)
        .slice(-50);
      return { actor: "human", saveOrigin, envelopeIds, engineRevision, historyLength };
    } catch {
      return { actor: "human", saveOrigin, envelopeIds: [], engineRevision: null, historyLength: null };
    }
  }
  const sourceInvalidatorRef=useRef(null),sourceEpochRef=useRef(0);
  const registerSourceInvalidator=useCallback(fn=>{sourceInvalidatorRef.current=fn;},[]);
  function invalidateSources(){sourceEpochRef.current++;sourceInvalidatorRef.current?.();}
  async function saveNow(saveOrigin = "manual", guard = null) {
    if (copyingRef.current) return { ok: false, code: "copy-pending", message: "Wait for the project copy to finish." };
    if (guard && !guard.current()) return { ok: false, code: "op-rejected", message: "session changed" };
    const adapter = adapterRef.current;
    const doc = docRef.current;
    let proj = projectRef.current;
    const token = projectSessionKey(), boundId = proj?.id;
    const currentSave = () => mountedRef.current && projectSessionKey() === token && docRef.current === doc &&
      projectRef.current?.id === boundId && !abandonedDocumentsRef.current.has(doc);
    if (!doc || !proj) return { ok: false, code: "op-rejected", message: "no project bound — save as a new project first" };
    if (abandonedDocumentsRef.current.has(doc)) return { ok: false, code: "op-rejected", message: "document discarded" };
    if (adapter?.hasPendingEdit?.()) {
      const r = await adapter.commitPendingEdit();
      if (!r.ok) return r;
    }
    if (!currentSave()) return { ok: false, code: "op-rejected", message: "project changed or discarded during save" };
    if (pendingSaveRef.current) {
      const result = await pendingSaveRef.current;
      if (!result.ok) return result;
      if (!currentSave()) return { ok: false, code: "op-rejected", message: "project changed or discarded during save" };
      return saveNow(saveOrigin, guard);
    }
    if (guard && !guard.current()) return { ok: false, code: "op-rejected", message: "session changed" };
    if (copyingRef.current) return { ok: false, code: "copy-pending", message: "Wait for the project copy to finish." };
    proj = projectRef.current;
    if (docRef.current !== doc || !proj) return { ok: false, code: "op-rejected", message: "project changed during save" };
    const snapNow = doc.snapshot();
    const atEngineRev = snapNow.revision;
    if (atEngineRev === savedEngineRevRef.current && saveState !== "error" && saveState !== "stale") {
      setSaveState("saved");
      return { ok: true, revision: atEngineRev, noop: true };
    }
    invalidateSources();
    setSaveState("saving");
    setSaveError(null);
    const task = (async () => {
      try {
        const scenes = structuredClone(snapNow.scenes);
        const updated = await apiSave(proj.id, {
          baseRevision: proj.revision,
          title: proj.title,
          scenes,
          provenance: collectProvenance(saveOrigin),
        }, capturedProjectFetch(token, () => currentSave() && (!guard || guard.current())));
        if (guard && !guard.current()) return { ok: false, code: "op-rejected", message: "session changed" };
        if (!currentSave()) return { ok: false, code: "op-rejected", message: "project changed during save" };
        savedEngineRevRef.current = atEngineRev;
        projectRef.current = { ...proj, revision: updated.revision, updatedAt: updated.updatedAt };
        setProject(projectRef.current);
        writeLastProject(proj.id);
        // Only the submitted revision counts as saved: edits that
        // landed mid-flight keep the document dirty and reschedule.
        if (doc.snapshot().revision === atEngineRev) {
          setSaveState("saved");
        } else {
          setSaveState("dirty");
          if (!copyingRef.current) autosaveRef.current?.schedule();
        }
        return { ok: true, revision: updated.revision };
      } catch (err) {
        if (!currentSave()) return { ok: false, code: "op-rejected", message: "project session changed" };
        if (guard && !guard.current()) return { ok: false, code: "op-rejected", message: "session changed" };
        if (err?.code === "stale-revision") {
          setSaveState("stale");
          setSaveError(err.message);
        } else if (err?.status === 503 || /unavailable|network|fetch|failed/i.test(err?.message ?? "")) {
          setSaveState("unavailable");
          setSaveError(err.message);
          // The autosave lane keeps retrying this until the server answers.
          return { ok: false, code: "unavailable", message: err.message, retryable: true };
        } else {
          setSaveState("error");
          setSaveError(err.message);
        }
        return { ok: false, code: "op-rejected", message: err.message };
      }
    })();
    pendingSaveRef.current = task;
    let result;
    try { result = await task; } finally { if (pendingSaveRef.current === task) pendingSaveRef.current = null; }
    if (result.ok && !copyingRef.current && currentSave() && doc.snapshot().revision !== savedEngineRevRef.current) return saveNow(saveOrigin, guard);
    return result;
  }
  saveNowRef.current = saveNow;

  function markDirtyFromEngine() {
    if (!copyingRef.current) setCopyNotice(null);
    if (!projectRef.current) {
      setSaveState((s) => (editOn ? "dirty" : s));
      return;
    }
    const rev = docRef.current?.snapshot().revision ?? 0;
    setSaveState(rev === savedEngineRevRef.current ? "saved" : "dirty");
    if (rev !== savedEngineRevRef.current && !copyingRef.current) autosaveRef.current?.schedule();
  }

  async function saveAsNewProject() {
    const doc = docRef.current, source = projectRef.current, viewer = viewerRef.current, adapter = adapterRef.current;
    if (!editOn || !doc || !adapter || copyingRef.current) return;
    if (restoreBusyRef.current) { setCopyNotice('Wait for version restoration to finish before copying.'); return; }
    const token = projectSessionKey(), sourceId = source?.id ?? null;
    const route = window.location.href, routeStamp = navigationStamp?.() ?? routeEpochRef.current;
    const sameEditor = () => mountedRef.current && projectSessionKey() === token && docRef.current === doc &&
      viewerRef.current === viewer && adapterRef.current === adapter && (projectRef.current?.id ?? null) === sourceId && !abandonedDocumentsRef.current.has(doc);
    const current = () => sameEditor() && window.location.href === route && (navigationStamp?.() ?? routeEpochRef.current) === routeStamp;
    const drafts = () => gridDraftsRef.current.size || titleDraftRef.current !== null || titleRequestRef.current || assistantRef.current?.hasDraft();
    if (drafts()) { setCopyNotice('Apply or cancel data/title drafts and finish the Assistant message before copying.'); return; }
    const ticket = { current };
    invalidateSources();
    copyingRef.current = ticket;
    setCopyBusy(true); setCopyNotice(null); autosaveRef.current?.cancel();
    let committed = false;
    try {
      if (adapterRef.current?.hasPendingEdit?.()) {
        const result = await adapterRef.current.commitPendingEdit();
        if (!result.ok) { if (current()) setCopyNotice('Resolve the text draft before copying.'); return; }
      }
      if (pendingSaveRef.current) await pendingSaveRef.current;
      if (!current()) return;
      if (drafts() || adapterRef.current?.hasPendingEdit?.()) { setCopyNotice('Drafts changed. Finish them before copying.'); return; }
      const snapshot = doc.snapshot(), sourceRevision = projectRef.current?.revision;
      const scenes = structuredClone(snapshot.scenes), cited = scenes.some(scene => scene.citations?.length);
      if (cited && (!sourceId || projectRef.current?.recoverable)) { setCopyNotice('Open the source project before copying its citations.'); return; }
      const readViewport = () => ({ ...viewer.api.snapshot(), scrollTop: scrollRef.current?.scrollTop ?? 0, scrollLeft: scrollRef.current?.scrollLeft ?? 0 });
      const viewport = readViewport();
      const sameViewport = () => {
        const now = readViewport();
        return viewport.slideId === now.slideId && viewport.zoom === now.zoom && viewport.scrollTop === now.scrollTop &&
          viewport.scrollLeft === now.scrollLeft && JSON.stringify(viewport.selectedIds) === JSON.stringify(now.selectedIds);
      };
      const clean = () => current() && sameViewport() && !restoreBusyRef.current && copyingRef.current === ticket && !ticket.invalidated && !pendingLeaveRef.current &&
        !pendingSwitchRef.current && projectRef.current?.revision === sourceRevision &&
        doc.snapshot().revision === snapshot.revision && !drafts() && !pendingSaveRef.current && !adapterRef.current?.hasPendingEdit?.();
      const fetchCopy = capturedProjectFetch(token,current);
      const input = { title: projectRef.current?.title ?? `Project ${new Date().toLocaleString()}`, scenes };
      const created = cited ? await apiCopy(sourceId,input,fetchCopy) : await apiCreate({ ...input, origin: { kind: 'mixed' } },fetchCopy);
      committed = true;
      if (!current()) return;
      if (!created || !/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/.test(created.id) || created.id === sourceId || created.revision !== 0 ||
        created.title !== input.title || !Array.isArray(created.scenes) || created.scenes.some(scene => (scene.citations ?? []).some(c => c.source.projectId !== created.id)))
        throw new Error('Copy was saved but its response could not be safely opened. Check the workspace.');
      const { createDocument } = await import('../../../../packages/model/engine.ts');
      const prepared = await createDocument(structuredClone(created.scenes));
      if (!clean()) { if (current()) setCopyNotice('Copy saved. Current edits and drafts kept; open the copy from the workspace.'); return; }
      if (embedded) {
        const handoff = { project: created, document: prepared, viewport, token, current: clean, committed: false, consumed: false };
        handoff.transfer = () => {
          autosaveRef.current?.cancel();
          docRef.current = null; adapterRef.current = null;
          try { adapter.detach(); } catch { /* the saved copy already owns this released snapshot */ }
          return true;
        };
        ticket.handoff = handoff;
        const adopted = await onAdoptProjectCopy?.(handoff);
        if (!adopted && current()) setCopyNotice('Copy saved. Current editor kept; open the copy from the workspace.');
      } else {
        const attached = await attachLoadedProject(created,{ current: clean, document: prepared, viewport });
        if (attached) { setCopyNotice('Copy saved. Session undo cleared; the original keeps its version history.'); document.querySelector('[aria-label="Save project"]')?.focus({ preventScroll: true }); }
        else if (current()) setCopyNotice('Copy saved. Current editor kept; open it from Projects.');
      }
    } catch (error) {
      if (current()) setCopyNotice(committed ? 'Copy saved; opening failed. Current edits kept. Check the workspace.' :
        error?.status && error.status < 500 ? error.message : 'Copy could not be confirmed. Current edits kept; check the workspace before retrying.');
    } finally {
      if (copyingRef.current === ticket) {
        copyingRef.current = null;
        if (mountedRef.current && projectSessionKey() === token) setCopyBusy(false);
        if (sameEditor() && doc.snapshot().revision !== savedEngineRevRef.current) autosaveRef.current?.schedule();
      }
    }
  }

  async function refreshProjectList() {
    try {
      setProjectListError(null);
      setProjectList(await apiList());
    } catch (err) {
      setProjectListError(err.message);
    }
  }

  // Swap the engine document to a loaded project document and
  // bind it: fresh session revision, empty undo/redo, saved state.
  // Shared by open and post-restore reload.
  async function attachLoadedProject(loaded, options = {}) {
    const targetViewer = viewerRef.current;
    const { createDocument } = await import("../../../../packages/model/engine.ts");
    const { attachEditor } = await import("../../../../packages/editor/scene-edit.js");
    const fresh = options.document ?? await createDocument(structuredClone(loaded.scenes));
    if (!targetViewer || viewerRef.current !== targetViewer || options.current && !options.current()) return false;
    if (options.commit && !options.commit()) return false;
    try {
      adapterRef.current?.detach();
    } catch { /* teardown only */ }
    const adapter = attachEditor(targetViewer, fresh, {
      root: mountRef.current,
      surface: scrollRef.current,
      snapLines: () => snapLinesRef.current,
      onError: (r) => { if (r.code !== "empty-history") setEditStatus((s) => ({ ...s, error: `${r.code}: ${r.message}` })); },
      onNotice: (n) => setTextState((t) => ({ ...t, overflow: n.message, overflowId: n.elementId ?? null })),
        onPasteFiles: (files) => { for (const f of files) insertImageFile(f); },
        onPictureWanted: wantPicture,
      onSync: (scenes) => {
        setTextState((t) => (t.overflow ? { ...t, overflow: null } : t));
        setEditedScenes(scenes);
        setEditStatus({ rev: fresh.snapshot().revision, error: null, preparing: false });
        markDirtyFromEngine();
      },
      onTextEdit: (e) => {
        setTextState({
          editing: e.editing,
          elementId: e.elementId ?? null,
          conflict: e.conflict ?? null,
          error: e.error ?? null,
          overflow: e.overflow ?? null,
          paragraphs: e.paragraphs ?? null,
        });
        if (e.committed) {
          setEditStatus({ rev: fresh.snapshot().revision, error: null, preparing: false });
          markDirtyFromEngine();
        }
      },
    });
    docRef.current = fresh;
    adapterRef.current = adapter;
    setEditedScenes(structuredClone(loaded.scenes));
    projectRef.current = { id: loaded.id, title: loaded.title, revision: loaded.revision, updatedAt: loaded.updatedAt, ...(loaded.theme ? { theme: loaded.theme } : {}), ...(loaded.origin?.sourceDeck ? { sourceDeck: loaded.origin.sourceDeck } : {}) };
    setProject(projectRef.current);
    savedEngineRevRef.current = 0;
    setSaveState("saved");
    setEditStatus({ rev: 0, error: null, preparing: false });
    setEditOn(true);
    setProjectsOpen(false);
    writeLastProject(loaded.id);
    // Standalone deep link only (see saveAsNewProject): the
    // workspace route owns identity in embedded mode.
    if (!embedded) {
      try {
        const q = new URLSearchParams(window.location.search);
        q.set("project", loaded.id);
        window.history.replaceState(null, "", `${window.location.pathname}?${q}`);
      } catch { /* hint only */ }
    }
    const preferred = options.viewport?.slideId;
    const first = loaded.scenes.some(s => s.id === preferred) ? preferred : loaded.scenes[0]?.id ?? null;
    if (first) followSlideId(first);
    setSlideSel(first ? [first] : []);
    if (options.viewport) {
      targetViewer.api.setZoom(options.viewport.zoom);
      const scene = loaded.scenes.find(s => s.id === first);
      const ids = new Set(flattenLayers(scene?.elements ?? []).map(e => e.id));
      const selection = options.viewport.selectedIds.filter(id => ids.has(id));
      if (selection.length) targetViewer.api.selectMany?.(selection);
      const scroll = scrollRef.current;
      if (scroll) { scroll.scrollTop = options.viewport.scrollTop; scroll.scrollLeft = options.viewport.scrollLeft; }
    }
    return true;
  }

  // Open a stored project: commits pending text first (block on
  // failure), then swaps the engine document to the stored scenes.
  // Unsaved edits on the current project require an explicit choice
  // (save-and-switch, discard-and-switch, cancel) — never silent loss.
  // In embedded workspace mode a different id navigates (the router
  // remounts one editor per project) instead of swapping in place.
  // Save what is on the page, restyle on the server, reload the result —
  // one new revision the person can take back from History.
  const [themeState, setThemeState] = useState({ busy: false, error: null });
  // Every whole-project restyle — a theme, a PowerPoint's look, removing
  // it — saves pending edits first, runs on the server as one revision,
  // then reloads the project.
  async function saveFirst() {
    if (adapterRef.current?.hasPendingEdit?.()) {
      const r = await adapterRef.current.commitPendingEdit();
      if (!r.ok) throw new Error("Finish the text you are editing first.");
    }
    const saved = await saveNow();
    if (saved && saved.ok === false) throw new Error(saved.message ?? "Couldn't save your latest edits first.");
    return projectRef.current;
  }
  async function restyle(change, report = setThemeState) {
    const proj = projectRef.current;
    if (!proj || proj.recoverable) return false;
    const at = viewerRef.current?.api.snapshot?.()?.slideId ?? null;
    report({ busy: true, error: null });
    try {
      const current = await saveFirst();
      await change(current);
      const loaded = await apiLoad(current.id);
      await attachLoadedProject(loaded);
      setLook(await apiGetLook(current.id).catch(() => null));
      const index = loaded.scenes.findIndex((s) => s.id === at);
      if (index >= 0) viewerRef.current?.api.goTo(index);
      report({ busy: false, error: null });
      return true;
    } catch (err) {
      report({ busy: false, error: err.message });
      return false;
    }
  }
  const [presenterState, setPresenterState] = useState({ busy: false, error: null });
  const choosePresenter = (slideId, name) => restyle((p) => apiSetPresenters(p.id, { baseRevision: p.revision, slides: { [slideId]: name } }), setPresenterState);
  const sharePresenters = (people) => restyle((p) => apiSetPresenters(p.id, { baseRevision: p.revision, share: people }), setPresenterState);
  // The deck this was written from has new words: its next import brings them
  // in around the person's own work, as one revision.
  const takeRewritten = (mode) => restyle((p) => server.importProject(p.sourceDeck, { requestId: EDITOR_IMPORT_REQUEST_ID, mode }));
  const [download, setDownload] = useState({ busy: null, error: null });
  async function downloadAs(format) {
    setDownload({ busy: format, error: null });
    try { await apiDownloadProject((await saveFirst()).id, format); setDownload({ busy: null, error: null }); }
    catch (err) { setDownload({ busy: null, error: err.message }); }
  }
  const applyTheme = (name, mode) => restyle((p) => apiChangeTheme(p.id, { theme: name, mode, baseRevision: p.revision }));
  const takeLook = (file) => restyle((p) => apiTakeLook(p.id, file, p.revision));
  const removeLook = () => restyle((p) => apiRemoveLook(p.id, p.revision));

  async function loadLayouts() {
    const id = projectRef.current?.id;
    if (!id) { setSavedLayouts([]); return; }
    try { setSavedLayouts(await apiListLayouts(id)); } catch { setSavedLayouts([]); }
  }
  // Named after the slide's title, or numbered.
  async function saveAsLayout(scene) {
    const id = projectRef.current?.id;
    if (!id) return;
    // The largest text on the slide is its title; a small label above it is not.
    const texts = scene.elements.filter((e) => e.kind === "text" && !e.locked)
      .map((e) => ({ text: (e.paragraphs ?? [])[0]?.runs?.map((r) => r.text).join("") ?? "", size: Math.max(0, ...(e.paragraphs ?? []).flatMap((p) => p.runs.map((r) => r.size ?? 0))) }))
      .filter((t) => t.text.trim());
    const title = texts.sort((a, b) => b.size - a.size)[0]?.text ?? "";
    const name = (title.trim().slice(0, 60) || `Layout ${savedLayouts.length + 1}`);
    try {
      await apiSaveLayout(id, name, layoutFromSlide(scene));
      setLayoutNotice(`Saved “${name}” — it is under New slide in all your projects.`);
      setMenuFor(null);
      await loadLayouts();
    } catch (err) { setLayoutNotice(err.message); }
  }

  // The layout may come from another project: its pictures are brought into
  // this one before a slide points at them.
  async function addFromLayout(layout) {
    setChooserOpen(false);
    const id = projectRef.current?.id;
    try {
      const { scene } = await apiUseLayout(id, layout.id);
      if (projectRef.current?.id === id) await adapterRef.current?.insertSavedLayout(scene);
    } catch (err) { setLayoutNotice(err.message); loadLayouts(); }
  }

  async function openProject(id) {
    if (copyingRef.current) copyingRef.current.invalidated = true;
    if (adapterRef.current?.hasPendingEdit?.()) {
      const r = await adapterRef.current.commitPendingEdit();
      if (!r.ok) return;
    }
    if (projectRef.current && leaveGuardNeeded() && !pendingSwitchId) {
      // The guard takes over the flow: close the dialog whose action
      // triggered it, or its overlay would keep swallowing the
      // guard's own buttons (backdrop sits above in-flow banners).
      setProjectsOpen(false);
      pendingSwitchRef.current = { id };
      setPendingSwitchId(id);
      return;
    }
    if (embedded && onOpenProject && projectRef.current && projectRef.current.id !== id) {
      pendingSwitchRef.current = null;
      setPendingSwitchId(null);
      onOpenProject(id);
      return;
    }
    pendingSwitchRef.current = null;
    setPendingSwitchId(null);
    invalidateSources();
    setSaveState("saving");
    setSaveError(null);
    const previousDocument = docRef.current;
    try {
      const loaded = await apiLoad(id);
      await attachLoadedProject(loaded);
    } catch (err) {
      if (previousDocument && docRef.current === previousDocument) abandonedDocumentsRef.current.delete(previousDocument);
      setSaveState("error");
      setSaveError(err.message);
    }
  }

  function capturedAssistantFetch(context) {
    return (url, options) => {
      if (!context.current() || projectSessionKey() !== context.token) throw assistantFailure("session-changed");
      return fetch(url, { ...options, headers: { ...options?.headers, Authorization: `Bearer ${context.token}` } });
    };
  }
  function assistantIntent() {
    const value = viewerRef.current?.api.snapshot();
    return { slideId: value?.slideId, selectedIds: [...(value?.selectedIds ?? [])] };
  }
  function assistantPreview(mode, text = "") {
    try {
      const value = assistantIntent(), scenes = docRef.current?.snapshot().scenes ?? [];
      const about = messageScope(text, mode, value.slideId, scenes.map(s => s.id));
      return { ...assistantScope(scenes, value.slideId, value.selectedIds, about.scopeMode, about.slideIds), ...about,
        positions: about.slideIds.map(id => scenes.findIndex(s => s.id === id) + 1).sort((a, b) => a - b) };
    }
    catch (error) { return { error: error.code ?? "invalid-scope" }; }
  }
  async function settleAssistant(options) {
    const doc = docRef.current, projectId = projectRef.current?.id;
    const current = () => options.current() && projectSessionKey() === options.token && docRef.current === doc && projectRef.current?.id === projectId;
    if (!current()) throw assistantFailure("session-changed");
    if (!editOn || !doc || !projectId || projectRef.current.recoverable) throw assistantFailure("read-only");
    if (gridDraftsRef.current.size) throw assistantFailure("pending-data");
    if (titleDraftRef.current !== null || titleRequestRef.current) throw assistantFailure("pending-title");
    if(options.proposalRevision!==undefined){exportScope.controller.cancel();invalidateSources();}
    const saved = await saveNow("manual", { token: options.token, current });
    if (!current()) throw assistantFailure("session-changed");
    if (gridDraftsRef.current.size) throw assistantFailure("pending-data");
    if (titleDraftRef.current !== null || titleRequestRef.current) throw assistantFailure("pending-title");
    if (!saved.ok || doc.snapshot().revision !== savedEngineRevRef.current || pendingSaveRef.current || adapterRef.current?.hasPendingEdit?.()) throw assistantFailure("save-blocked");
    if (options.proposalRevision !== undefined && options.proposalRevision !== projectRef.current.revision) throw assistantFailure("stale-project");
    const value = { revision: projectRef.current.revision };
    if (options.slideId) return { ...value, slideId: options.slideId, scopeMode: options.scopeMode,
      scope: assistantScope(doc.snapshot().scenes, options.slideId, options.selectedIds, options.scopeMode, options.slideIds) };
    return value;
  }
  const assistantSyncPendingRef=useRef(0);
  async function syncAssistantSaved(options, discard = false) {
    const doc = docRef.current, proj = projectRef.current;
    const current = () => options.current() && projectSessionKey() === options.token && docRef.current === doc && projectRef.current?.id === proj?.id;
    if (!doc || !proj || !current()) return { deferred: true };
    if (options.turn?.run?.projectRevision <= proj.revision) return { loaded: false };
    if (gridDraftsRef.current.size) throw assistantFailure("pending-data");
    if (titleDraftRef.current !== null || titleRequestRef.current) throw assistantFailure("pending-title");
    if (adapterRef.current?.hasPendingEdit?.() || pendingSaveRef.current) return { deferred: true };
    const revision = doc.snapshot().revision;
    if (revision !== savedEngineRevRef.current && !discard) {
      if (options.requested) setAssistantReload({ options, revision, doc });
      else { setSaveState("stale"); setSaveError("Assistant changes are saved. Your edits are intact — load the saved version or save as a new project."); }
      return { deferred: true };
    }
    const clean = () => current() && projectRef.current.revision === proj.revision && doc.snapshot().revision === revision &&
      (discard || revision === savedEngineRevRef.current) && !adapterRef.current?.hasPendingEdit?.() &&
      !pendingSaveRef.current && !gridDraftsRef.current.size && !titleRequestRef.current && titleDraftRef.current === null;
    const viewport = { ...viewerRef.current.api.snapshot(), scrollTop: scrollRef.current?.scrollTop ?? 0, scrollLeft: scrollRef.current?.scrollLeft ?? 0 };
    const focused = document.activeElement;
    exportScope.controller.cancel();
    invalidateSources();
    assistantSyncPendingRef.current++;
    try {
    const loaded = await apiLoad(proj.id, capturedAssistantFetch({ token: options.token, current }));
    if (!clean()) return { deferred: true };
    if (loaded.id !== proj.id || !Number.isSafeInteger(loaded.revision) || loaded.revision < 0) throw assistantFailure("invalid-response");
    if (loaded.revision <= proj.revision) return { loaded: false };
    const attached = await attachLoadedProject(loaded, { current: clean, viewport });
    if (attached && focused?.isConnected) focused.focus({ preventScroll: true });
    return { loaded: attached === true, deferred: !attached };
    } finally { assistantSyncPendingRef.current--; }
  }
  function describeAssistantTarget(edit) {
    const scenes = docRef.current?.snapshot().scenes ?? [];
    const index = scenes.findIndex(scene => scene.id === edit.slideId);
    const row = index >= 0 ? flattenLayers(scenes[index].elements).find(item => item.id === edit.elementId) : null;
    return row ? `Slide ${index + 1} · ${row.label}` : `Saved ${edit.kind} change`;
  }
  assistantBridgeRef.current = { settle: settleAssistant, syncSaved: syncAssistantSaved, describe: describeAssistantTarget };

  function historyKindLabel(m) {
    if (!m) return "";
    if (m.kind === "create") return "Created";
    if (m.kind === "rename") return "Renamed";
    if (m.kind === "restore") return "Went back to an earlier one";
    if (m.kind === "baseline") return "First version";
    if (m.kind === "save") return m.saveOrigin === "autosave" ? "Autosaved" : "Saved";
    return m.kind;
  }

  function sceneHeadline(s, index = 0) {
    if (typeof s?.headline === "string" && s.headline.trim()) return s.headline.trim().slice(0, 80);
    for (const el of s?.elements ?? []) {
      const t = (el?.paragraphs ?? []).flatMap((p) => (p?.runs ?? []).map((r) => r?.text ?? "")).join("");
      if (t && t.trim()) return t.trim().slice(0, 80);
    }
    return embedded ? `Slide ${index + 1}` : s?.id ?? "slide";
  }

  function historyNeedsChoice() {
    return historyFor && projectRef.current?.id === historyFor.id && leaveGuardNeeded();
  }

  // Open the version-history panel for a project and load its
  // revision list (audit metadata, never scene bytes).
  async function openHistory(p) {
    setHistoryFor({ id: p.id, title: p.title });
    setHistoryList([]);
    setHistoryMeta(null);
    setHistoryError(null);
    setSelectedRev(null);
    setSelectedMeta(null);
    setSelectedDoc(null);
    setRestoreConfirm(false);
    setRestoreError(null);
    setRestoreDone(null);
    setHistoryLoading(true);
    try {
      const out = await apiListRevisions(p.id);
      setHistoryList(out.revisions);
      setHistoryMeta({ currentRevision: out.currentRevision, retention: out.retention });
    } catch (err) {
      setHistoryError(err.message);
    } finally {
      setHistoryLoading(false);
    }
  }

  // Preview one revision: full validated document, shown as a
  // slide-count + headline summary (no visual diff in this slice).
  async function selectHistoryRevision(rev) {
    if (!historyFor) return;
    setSelectedRev(rev);
    setSelectedMeta(historyList.find((m) => m.revision === rev) ?? null);
    setSelectedDoc(null);
    setRestoreConfirm(false);
    setRestoreError(null);
    setRestoreDone(null);
    const meta = historyList.find((m) => m.revision === rev);
    if (meta && !meta.recoverable) return;
    setSelectedLoading(true);
    try {
      const out = await apiGetRevision(historyFor.id, rev);
      setSelectedMeta(out.revision);
      setSelectedDoc(out.project);
    } catch (err) {
      setHistoryError(err.message);
      setSelectedRev(null);
    } finally {
      setSelectedLoading(false);
    }
  }

  // Restore the selected revision as a NEW current revision. Never
  // rewrites history: the counter advances and the source row is
  // preserved. Unsaved current edits require Save / Discard / Cancel.
  async function doRestore(how) {
    if (!historyFor || selectedRev === null || selectedRev === undefined) return;
    if (copyingRef.current) {
      copyingRef.current.invalidated = true;
      setRestoreError('Wait for the project copy to finish, then restore again.'); return;
    }
    if (restoreBusyRef.current) return;
    invalidateSources();
    restoreBusyRef.current = true;
    try {
    if (adapterRef.current?.hasPendingEdit?.()) {
      const r = await adapterRef.current.commitPendingEdit();
      if (!r.ok) {
        setRestoreError("Could not commit the open text draft — resolve it first, then restore again.");
        return;
      }
    }
    const sameProject = projectRef.current?.id === historyFor.id;
    if (sameProject && historyNeedsChoice() && how !== "save" && how !== "discard") {
      setRestoreConfirm(true);
      return;
    }
    setRestoreConfirm(false);
    setRestoreBusy(true);
    setRestoreError(null);
    setRestoreDone(null);
    let discarded = null;
    try {
      let base = historyMeta?.currentRevision ?? null;
      if (sameProject) {
        if (how === "save") {
          const r = await saveNow("manual");
          if (!r.ok) {
            setRestoreError(`Could not save current edits (${r.message ?? "save failed"}) — nothing was restored.`);
            return;
          }
        } else if (how === "discard") {
          discarded = docRef.current;
          discardDocument();
          if (pendingSaveRef.current) await pendingSaveRef.current;
        }
        base = projectRef.current.revision;
      }
      const out = await apiRestore(historyFor.id, { revision: selectedRev, baseRevision: base, provenance: { actor: "human" } });
      if (sameProject) {
        await attachLoadedProject(out.project);
      } else {
        refreshProjectList();
      }
      const refreshed = await apiListRevisions(historyFor.id);
      setHistoryList(refreshed.revisions);
      setHistoryMeta({ currentRevision: refreshed.currentRevision, retention: refreshed.retention });
      setRestoreDone(`Restored rev ${out.restoredFrom} as rev ${out.project.revision}. History is preserved; session undo was cleared.`);
    } catch (err) {
      if (discarded) abandonedDocumentsRef.current.delete(discarded);
      if (err?.code === "stale-revision") {
        setRestoreError(`Someone saved first (${err.message}). Reload the version list and try again — nothing was restored.`);
        try {
          const refreshed = await apiListRevisions(historyFor.id);
          setHistoryList(refreshed.revisions);
          setHistoryMeta({ currentRevision: refreshed.currentRevision, retention: refreshed.retention });
        } catch { /* list refresh is best-effort */ }
      } else {
        setRestoreError(err.message);
      }
    } finally {
      setRestoreBusy(false);
    }
    } finally { restoreBusyRef.current = false; }
  }

  // V2-7A shell helpers: title rename, workspace leave guard,
  // present mode, and dialog focus return. Editing behavior below
  // is untouched — these only arrange committed state.
  const narrow = useNarrow();
  useEffect(() => {
    if (narrow) {
      if (!foot) setLeftCollapsed(true);
      setRightOpen(false);
    }
  }, [narrow]);
  useFocusReturn(projectsOpen);
  useFocusReturn(historyFor != null);
  useFocusReturn(presenting != null);
  // Escape closes dialogs even when focus never entered them (the
  // per-dialog handlers only see keys dispatched inside). Topmost
  // first; each setter is idempotent so a focused-dialog handler
  // that already stopped propagation never double-fires here.
  useEffect(() => {
    if (!projectsOpen && !historyFor) return undefined;
    const onKey = (e) => {
      if (e.key !== "Escape") return;
      if (historyFor) setHistoryFor(null);
      else if (projectsOpen) setProjectsOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [projectsOpen, historyFor]);
  useEffect(() => {
    if (!narrow || !rightOpen) return undefined;
    if (!foot) setLeftCollapsed(true);
    const root = rightRailRef.current, previous = document.activeElement;
    if (!root) return undefined;
    const otherModal = () => [...document.querySelectorAll('[role="dialog"]')].some(n => n !== root && n.getClientRects().length);
    const focusable = () => [...root.querySelectorAll('button:not(:disabled),textarea:not(:disabled),select:not(:disabled),[tabindex="0"]')].filter(n => n.getClientRects().length);
    if (!root.contains(document.activeElement)) (focusable()[0] ?? root).focus();
    const focus = event => { if (!otherModal() && !root.contains(event.target)) (focusable()[0] ?? root).focus(); };
    const key = event => {
      if (otherModal()) return;
      if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); setRightOpen(false); return; }
      if (event.key !== 'Tab') return;
      const nodes = focusable(), first = nodes[0], last = nodes.at(-1);
      if (!first) { event.preventDefault(); root.focus(); }
      else if (event.shiftKey && (document.activeElement === first || document.activeElement === root)) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    };
    document.addEventListener('focusin', focus); document.addEventListener('keydown', key, true);
    return () => { document.removeEventListener('focusin', focus); document.removeEventListener('keydown', key, true); if (previous?.isConnected) previous.focus(); };
  }, [narrow, rightOpen]);
  const [handover, setHandover] = useState(null), [beside, setBeside] = useState([]);
  const handoverFor = embedded ? project?.id : null;
  useEffect(() => {
    const request = handoverFor ? takeHandover(handoverFor) : null;
    if (request) { setHandover(request); chooseRightTab("assistant"); }
    const makes = handoverFor ? takeBeside(handoverFor) : [];
    if (makes.length) { setBeside(makes); chooseRightTab(makes[0] === "script" ? "speakers" : "report"); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [handoverFor]);
  function chooseRightTab(tab) { setRightTab(tab); setRightOpen(true); if (narrow && !foot) setLeftCollapsed(true); }
  const onDisk = Boolean(project?.id && !project.recoverable);
  const panels = PANELS.filter((p) => (!p.edit || editOn) && (!p.saved || (embedded && onDisk)));
  // Leaving edit mode takes the panel that needs it along.
  // While the project is still opening there are no panels yet to miss one of.
  useEffect(() => { if (project && !panels.some((p) => p.id === rightTab)) setRightTab("inspector"); }, [editOn, rightTab, onDisk]);
  function togglePanel(tab) { if (rightOpen && rightTab === tab) setRightOpen(false); else chooseRightTab(tab); }
  function rightTabKey(event) {
    const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[event.key];
    const at = panels.findIndex((p) => p.id === rightTab), to = event.key === "Home" ? 0 : event.key === "End" ? panels.length - 1 : step ? (at + step + panels.length) % panels.length : null;
    if (to === null) return;
    event.preventDefault();
    if (rightOpen) chooseRightTab(panels[to].id); else setRightTab(panels[to].id);
    document.getElementById(`right-tab-${panels[to].id}`)?.focus();
  }
  const shellBtn = "rounded-md px-2 py-1 text-ui text-fg-muted transition hover:bg-hover hover:text-fg disabled:cursor-default disabled:opacity-40 font-medium";

  // Top-bar title rename: metadata only — scenes, engine history,
  // and dirty/saved bookkeeping stand, exactly like the dialog
  // rename. Enter commits, Escape or blur cancels.
  async function doRenameTitle() {
    const proj = projectRef.current;
    const title = (titleDraft ?? "").trim();
    if (!proj || !title || title === proj.title) {
      setTitleDraft(null);
      return;
    }
    setTitleError(null);
    invalidateSources();
    titleRequestRef.current = true;
    try {
      const u = await apiRename(proj.id, { title, baseRevision: proj.revision });
      projectRef.current = { ...proj, title: u.title, revision: u.revision, updatedAt: u.updatedAt };
      setProject(projectRef.current);
      setTitleDraft(null);
    } catch (err) {
      if (err?.code === "stale-revision") {
        setTitleError(`Changed elsewhere (${err.message}). Reload it from Projects and rename again — nothing was overwritten.`);
      } else {
        setTitleError(err.message);
      }
    } finally { titleRequestRef.current = false; }
  }

  // Workspace leave guard: back-navigation honors the same policy
  // as project switching. Save & leave is offered only when a
  // project is bound; otherwise Discard & leave / Cancel.
  function leaveGuardNeeded(includeAssistant = true) {
    if (includeAssistant && assistantRef.current?.hasDraft()) return true;
    if (docRef.current && abandonedDocumentsRef.current.has(docRef.current)) return false;
    if (adapterRef.current?.hasPendingEdit?.() || pendingSaveRef.current) return true;
    const doc = docRef.current;
    return Boolean(doc && doc.snapshot().revision !== savedEngineRevRef.current);
  }
  function discardDocument() {
    if (copyingRef.current) copyingRef.current.invalidated = true;
    if (docRef.current) abandonedDocumentsRef.current.add(docRef.current);
    autosaveRef.current?.cancel();
  }
  async function requestLeave(label, run, cancel = () => {}) {
    if (copyingRef.current) copyingRef.current.invalidated = true;
    if (pendingLeaveRef.current) { cancel(); return; }
    if (adapterRef.current?.hasPendingEdit?.()) {
      const result = await adapterRef.current.commitPendingEdit();
      if (!result.ok) { cancel(); return; }
    }
    if (leaveGuardNeeded()) {
      const target = { label, run, cancel };
      pendingLeaveRef.current = target;
      setPendingLeave(target);
      return;
    }
    run();
  }
  function cancelLeave() {
    const target = pendingLeaveRef.current;
    pendingLeaveRef.current = null;
    setPendingLeave(null);
    target?.cancel();
  }
  async function leaveWithChoice(how) {
    const target = pendingLeaveRef.current;
    if (!target) return;
    if (how === "save") {
      const result = await saveNow();
      if (pendingLeaveRef.current !== target || !result.ok || leaveGuardNeeded(false)) return;
    } else {
      discardDocument();
    }
    assistantRef.current?.discardDraft();
    pendingLeaveRef.current = null;
    setPendingLeave(null);
    target.run();
  }
  leavePolicyRef.current = { isDirty: leaveGuardNeeded, request: requestLeave };
  useEffect(() => {
    if (!registerNavigationGuard) return undefined;
    const detach = registerNavigationGuard({
      projectId,
      isDirty: () => leavePolicyRef.current.isDirty(),
      prepareCopy: (handoff,hash) => copyingRef.current?.handoff === handoff && handoff.current() && hash === `#/project/${handoff.project.id}`,
      confirm: () => new Promise(resolve => {
        leavePolicyRef.current.request("another page", () => resolve(true), () => resolve(false)).catch(() => resolve(false));
      }),
    });
    return () => { detach(); pendingLeaveRef.current?.cancel(); pendingLeaveRef.current = null; };
  }, [registerNavigationGuard, projectId]);

  const measured = rulers && !narrow;
  gapRef.current = measured ? STAGE_GAP + RULER : STAGE_GAP;
  barRef.current = flowing ? 12 : 0;
  useLayoutEffect(() => {
    const box = scrollRef.current;
    if (box?.clientWidth) viewerRef.current?.api.refit(box.offsetWidth - gapRef.current * 2 - barRef.current, box.offsetHeight - gapRef.current * 2);
  }, [measured, flowing]);
  const [guides, setGuides] = useState({ x: [], y: [] });
  useEffect(() => { setGuides(readGuides(project?.id, 13.333, 7.5)); }, [project?.id]);
  const changeGuides = (next) => { setGuides(next); keepGuides(project?.id, next); };
  const addGuide = (axis) => { setRulers(true); const middle = (axis === "x" ? 13.333 : 7.5) / 2, by = guides[axis].length; changeGuides({ ...guides, [axis]: [...guides[axis], middle + (by % 2 ? 1 : -1) * Math.ceil(by / 2)] }); };
  // Undo answers wherever the hand last was: on a panel's button as well as
  // on the slide, which has its own keys. A field being typed in keeps its own.
  useEffect(() => {
    const key = (e) => {
      const k = e.key.toLowerCase();
      if (e.defaultPrevented || !(e.ctrlKey || e.metaKey) || e.altKey || !["z", "y"].includes(k) || !adapterRef.current || presenting != null) return;
      if (e.target.closest?.("input:not([type=range], [type=checkbox], [type=radio]), textarea, select, [contenteditable='true'], dialog")) return;
      e.preventDefault();
      if (k === "y" || e.shiftKey) adapterRef.current.redo(); else adapterRef.current.undo();
    };
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  }, [presenting]);
  useEffect(() => {
    const key = (e) => {
      if (!e.shiftKey || e.ctrlKey || e.metaKey || e.altKey || e.key.toLowerCase() !== "r" || e.target.closest?.("input, textarea, select, [contenteditable='true'], dialog")) return;
      e.preventDefault(); setRulers((v) => !v);
    };
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  }, []);
  // Keys belong to the slide when nothing else has them. A button that added
  // something folds away and leaves the focus nowhere; Escape and Delete still
  // have to reach what it added.
  useEffect(() => {
    const key = (e) => {
      const root = mountRef.current, tool = e.target.closest?.("[data-toolbar]") && !e.target.closest("input, select, textarea");
      if (e.defaultPrevented || !root || presenting != null || document.querySelector("dialog[open], [popover]:popover-open") || (/^[zy]$/i.test(e.key) && (e.ctrlKey || e.metaKey))) return;
      if (e.target !== document.body && !(tool && ["Escape", "Delete", "Backspace"].includes(e.key))) return;
      const again = new KeyboardEvent("keydown", { key: e.key, code: e.code, shiftKey: e.shiftKey, ctrlKey: e.ctrlKey, metaKey: e.metaKey, altKey: e.altKey, cancelable: true });
      if (!root.dispatchEvent(again)) e.preventDefault();
    };
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  }, [presenting]);
  // Finding is the editor's own here: the browser's looks only at what is drawn.
  function openFind(how) { guardedNav(() => { setGridOpen(false); setFinding(how); requestAnimationFrame(() => { const n = document.querySelector("[data-find-words]"); n?.focus(); n?.select(); }); }); }
  const openFindRef = useRef(null); openFindRef.current = openFind;
  useEffect(() => {
    const key = (e) => {
      const k = e.key.toLowerCase();
      if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey || (k !== "f" && k !== "h") || presenting != null || document.querySelector("dialog[open]")) return;
      e.preventDefault(); e.stopPropagation();
      openFindRef.current(k === "h" && editOn ? "replace" : "find");
    };
    document.addEventListener("keydown", key, true);
    return () => document.removeEventListener("keydown", key, true);
  }, [presenting, editOn]);
  function goToMatch(m) {
    guardedNav(() => {
      const v = viewerRef.current?.api;
      if (v?.snapshot().slideIndex !== m.slideIndex) v?.goTo(m.slideIndex);
      if (m.where === "notes") { v?.selectMany([]); setNotesOpen(true); } else if (m.locked) v?.selectLocked(m.id); else v?.selectMany([m.id]);
    });
  }
  const toggleFilm = () => { if (narrow) setRightOpen(false); setLeftCollapsed((v) => { if (embedded && !narrow && !flowing) localStorage.setItem("forge.slides", v ? "list" : "single"); return !v; }); };
  const fullScreen = () => { (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen())?.catch?.(() => {}); };
  useEffect(() => { if (presenting == null && document.fullscreenElement) document.exitFullscreen().catch(() => {}); }, [presenting == null]);
  function openPresent(tryOut) {
    trying.current = tryOut === true;
    const count = (editedScenes ?? deck.scenes).length;
    if (count === 0) return;
    setPresenting(Math.min(Math.max(0, snap?.slideIndex ?? 0), count - 1));
  }

  // Refresh recovery: offer the last-opened project without forcing
  // navigation. The ?project= deep link wins over localStorage.
  // Standalone only — the workspace mounts with an explicit id.
  useLayoutEffect(() => {
    if (embedded) return undefined;
    let cancelled = false;
    const q = (() => {
      try {
        return new URLSearchParams(window.location.search).get("project");
      } catch {
        return null;
      }
    })();
    const last = q ?? readLastProject();
    if (!last) return undefined;
    apiLoad(last)
      .then((loaded) => {
        if (cancelled) return;
        setProject((p) => p ?? { id: loaded.id, title: loaded.title, revision: loaded.revision, updatedAt: loaded.updatedAt, recoverable: true });
      })
      .catch(() => { /* no recovery offer when storage is down */ });
    return () => {
      cancelled = true;
    };
  }, []);

  // Embedded workspace mode: bind the routed project on mount and
  // detach the adapter on unmount, so one mounted editor owns
  // exactly one engine document and navigation never stacks them.
  // The history route flag is consumed once, on the first bind.
  const autoHistoryRef = useRef(autoOpenHistory);
  useEffect(() => {
    if (!embedded || !viewerReady) return undefined;
    let cancelled = false;
    const handoff = copyHandoff;
    const currentCopy = () => !cancelled && mountedRef.current && projectSessionKey() === handoff?.token &&
      handoff?.committed && !handoff.consumed && projectId === handoff.project.id && window.location.hash === `#/project/${projectId}`;
    const opening = handoff ? (currentCopy() ? attachLoadedProject(handoff.project,{
      current: currentCopy, document: handoff.document, viewport: handoff.viewport,
      commit: () => { if (!currentCopy()) return false; handoff.consumed = true; return true; },
    }).then(attached => {
      if (attached && !cancelled) {
        onCopyConsumed?.(handoff);
        setCopyNotice('Copy saved. Session undo cleared; the original keeps its version history.');
        document.querySelector('[aria-label="Save project"]')?.focus({ preventScroll: true });
      }
    }) : Promise.resolve()) : openProject(projectId);
    opening.catch(() => {
      if (handoff) onCopyConsumed?.(handoff);
      if (!cancelled && mountedRef.current && handoff?.token === projectSessionKey()) {
        setSaveState('error'); setSaveError('The copy is saved. Reopen it from the workspace.');
      }
    }).then(() => {
      if (!cancelled && autoHistoryRef.current && projectRef.current) {
        autoHistoryRef.current = false;
        openHistory({ id: projectRef.current.id, title: projectRef.current.title });
      }
    });
    return () => {
      cancelled = true;
      try {
        adapterRef.current?.detach();
      } catch { /* teardown only */ }
      adapterRef.current = null;
      docRef.current = null;
    };
  }, [projectId, viewerReady]);
  useEffect(() => {
    if (embedded && autoOpenHistory && projectRef.current && !historyFor) {
      openHistory({ id: projectRef.current.id, title: projectRef.current.title });
    }
  }, [autoOpenHistory]);

  // Unsaved-changes guard: refresh/close warns while dirty or saving.
  useLayoutEffect(() => {
    const onBeforeUnload = (e) => {
      if (leavePolicyRef.current?.isDirty()) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, []);
  // The displayed deck is the live compile when one is ready,
  // else the chosen fixture. Identity change remounts everything
  // downstream (fonts, viewer, selection).
  const deck = liveDeck ?? fixture;
  const mountRef = useRef(null);
  const scrollRef = useRef(null);
  const viewerRef = useRef(null);
  const [snap, setSnap] = useState(null);
  // Right-click on the slide: the pressed element joins the selection the
  // way PowerPoint does (a fresh pick unless it is already selected), and
  // empty canvas clears it, so the menu acts on what it was opened over.
  const openStageMenu = useCallback((e) => {
    const api = viewerRef.current?.api;
    if (!editOn || !api || !adapterRef.current || adapterRef.current.hasPendingEdit?.()) return;
    e.preventDefault();
    const id = e.target ? api.resolveNode(e.target) : undefined;
    const held = id === null ? e.target.closest?.('[data-locked="true"]')?.getAttribute("data-el") : null;
    if (held) api.selectLocked(held);
    else if (id === null) api.clearSelection();
    else if (id !== undefined && !api.snapshot().selectedIds.includes(id)) api.select(id);
    const { selectedIds, slideIndex } = api.snapshot();
    const only = selectedIds.length === 1 ? (docRef.current?.snapshot().scenes[slideIndex]?.elements ?? []).find((el) => el.id === selectedIds[0]) : null;
    const elements = docRef.current?.snapshot().scenes[slideIndex]?.elements ?? [];
    setStageMenu({ x: e.clientX, y: e.clientY, locked: elements.some((el) => el.locked && selectedIds.includes(el.id)), count: selectedIds.length, kind: only?.kind ?? null, hidden: docRef.current?.snapshot().scenes[slideIndex]?.hidden === true, held: allHeld(docRef.current?.snapshot().scenes[slideIndex]), overflowing: overflowEstimate(only)?.fits === false, grouped: elements.some((el) => el.kind === "group" && selectedIds.includes(el.id)) });
  }, [editOn]);
  const closeStageMenu = useCallback(() => {
    setStageMenu(null);
    mountRef.current?.focus({ preventScroll: true });
  }, []);
  const stageAction = useCallback(async (type, arg) => {
    const a = adapterRef.current, api = viewerRef.current?.api;
    if (!a || !api) return;
    const simple = { cut: "cutSelected", copy: "copySelected", paste: "paste", duplicate: "duplicateSelected", delete: "deleteSelected", selectAll: "selectAll" };
    if (simple[type]) return a[simple[type]]();
    const { slideIndex: here, selectedIds: chosen } = api.snapshot(), slide = docRef.current?.snapshot().scenes[here];
    if (type === "copyStyle") { if (a.copyStyle().ok) setLayoutNotice("Style copied. Choose something else and paste the style."); return undefined; }
    if (type === "pasteStyle") return a.pasteStyle();
    if (type === "unlock") { for (const id of chosen) await a.setElementLocked(id, false); api.selectMany(chosen); return undefined; }
    if (type === "lock") { for (const id of chosen) await a.setElementLocked(id, true); return undefined; }
    if (type === "forward" || type === "backward") {
      const at = slide.elements.findIndex((el) => el.id === chosen[0]), to = at + (type === "forward" ? 1 : -1);
      return at < 0 || to < 0 || to >= slide.elements.length ? undefined : a.reorderElement(chosen[0], to);
    }
    if (type === "describe") { setDescribing({ id: chosen[0], alt: slide.elements.find((el) => el.id === chosen[0])?.image?.alt ?? "" }); return undefined; }
    if (type === "pictureBehind") { const pic = slide.elements.find((el) => el.id === chosen[0]); return makeGround.current(pic); }
    const about = { slideCopy: () => copySlideRef.current(slide.id), slideLock: () => a.lockSlide(slide.id, !allHeld(slide)), slidePicture: () => savePicture.current(slide.id), slideNew: () => doInsertSlide(), slideDuplicate: () => doDuplicateSlides([slide.id]), slideDelete: () => doDeleteSlides([slide.id]), slideHide: () => doHideSlide(slide.id, !slide.hidden), slideNotes: () => setNotesOpen(true), slideLayout: () => document.querySelector("[data-layout-button]")?.click() }[type];
    if (about) return about();
    if (type === "align") return a.alignSelected(arg);
    if (type === "shrink") return a.shrinkTextToFit();
    if (type === "group") return a.groupSelected();
    if (type === "ungroup") return a.ungroupSelected();
    if (type === "distribute") return a.distributeSelected(arg);
    if (type === "front" || type === "back") {
      // One at a time in their current stacking order, so several selected
      // elements keep their order among themselves at the new end.
      const { slideIndex, selectedIds } = api.snapshot();
      const order = () => (docRef.current?.snapshot().scenes[slideIndex]?.elements ?? []).map((el) => el.id);
      const ids = order().filter((id) => selectedIds.includes(id));
      for (const id of type === "front" ? ids : ids.reverse()) {
        await a.reorderElement(id, type === "front" ? order().length - 1 : 0);
      }
    }
  }, []);
  const [mountError, setMountError] = useState(null);
  // Font readiness gates the entire mount: the viewer (stage +
  // filmstrip) renders only after scene faces resolve, so neither
  // users nor screenshots ever see system-substitution flashes,
  // and evaluation never races them. Scenes are never recompiled
  // or mutated for fonts. A failed load still mounts and reports
  // via data-missing-fonts instead of hanging.
  const [fonts, setFonts] = useState({ settled: false, ready: false, missing: [] });
  useLayoutEffect(() => {
    let cancelled = false;
    setFonts({ settled: false, ready: false, missing: [] });
    ensureDeckFonts(deck.scenes).then((r) => {
      if (!cancelled) setFonts({ settled: true, ready: r.ready, missing: r.missing });
    });
    return () => {
      cancelled = true;
    };
  }, [deck]);

  const chosenFaces = useMemo(() => JSON.stringify([...new Set((editedScenes ?? []).flatMap((sc) => sc.elements.flatMap((el) => (el.paragraphs ?? []).flatMap((p) => p.runs.map((r) => `${r.family}|${r.weight ?? ""}|${r.bold ?? ""}`)))))].sort()), [editedScenes]);
  useEffect(() => { if (editedScenes) ensureDeckFonts(editedScenes); }, [chosenFaces]);

  // The mount runs only after scene faces settle (see above):
  // layout effect, not passive, so the mounted SVG exists before
  // paint (and before headless --dump-dom serializes), with final
  // faces — never a substitution flash.
  useLayoutEffect(() => {
    if (!fonts.settled) return undefined;
    const root = mountRef.current;
    if (!root) return undefined;
    let viewer;
    try {
      viewer = createViewer(root, deck.scenes);
    } catch (err) {
      setMountError(err?.message ?? String(err));
      return undefined;
    }
    setMountError(null);
    viewerRef.current = viewer;
    setViewerReady(viewer);
    const off = viewer.onChange(setSnap);
    const startSlide = Number.isFinite(Number(initial.slide)) ? Number(initial.slide) : 0;
    const startZoom = Number.isFinite(Number(initial.zoom)) ? Number(initial.zoom) : 1;
    viewer.api.setZoom(startZoom);
    viewer.api.goTo(startSlide);
    if (typeof initial.select === "string" && initial.select) viewer.api.select(initial.select);
    // Eager initial fit: ResizeObserver covers later resizes, but
    // the first paint must not wait for an observation round-trip.
    const box = scrollRef.current?.getBoundingClientRect();
    if (box && box.width > 0 && box.height > 0) viewer.api.refit(box.width - gapRef.current * 2 - barRef.current, box.height - gapRef.current * 2);
    setSnap(viewer.api.snapshot());
    const ro = typeof ResizeObserver !== "undefined"
      ? new ResizeObserver(() => {
        if (gliding.current) return;
        const box = scrollRef.current?.getBoundingClientRect();
        if (box) viewer.api.refit(box.width - gapRef.current * 2 - barRef.current, box.height - gapRef.current * 2);
      })
      : null;
    ro?.observe?.(scrollRef.current);
    // Keyboard lives in scene-dom (one behavior for every shell);
    // only teardown here.
    return () => {
      ro?.disconnect?.();
      off();
      viewer.destroy();
      viewerRef.current = null;
      setViewerReady(null);
    };
  }, [deck, fonts.settled]);

  // A panel opening or closing: the slide is given the size it will end at,
  // once, and glides there with the panel. Fitting it to every step on the
  // way drew the whole editor again each time.
  const panelsWere = useRef(null);
  useLayoutEffect(() => {
    const now = { left: !leftCollapsed, right: rightOpen, notes: notesOpen, foot }, was = panelsWere.current, stage = scrollRef.current;
    panelsWere.current = now;
    if (!was || narrow || !stage || !viewerRef.current || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    // Moved to another edge, there is no way across to show.
    if (was.foot !== now.foot) return;
    if (was.left === now.left && was.right === now.right && was.notes === now.notes) return;
    const body = stage.closest(".editor-body"), tray = stage.parentElement.querySelector(".notes-tray");
    const beside = foot ? (now.notes ? body.querySelector(".notes-side")?.offsetWidth ?? 0 : 0) : now.left ? asideRef.current.offsetWidth : 0;
    const wide = body.clientWidth - body.querySelector(".side-rail").offsetWidth - beside - (now.right ? rightRailRef.current.offsetWidth : 0);
    const below = foot ? (was.left === now.left ? 0 : asideRef.current.offsetHeight * (now.left ? 1 : -1)) : was.notes === now.notes || !tray ? 0 : (tray.scrollHeight + 8) * (now.notes ? 1 : -1);
    const tall = stage.clientHeight - below;
    clearTimeout(gliding.current);
    stage.dataset.glide = "";
    gliding.current = setTimeout(() => {
      gliding.current = null; delete stage.dataset.glide;
      if (stage.isConnected) viewerRef.current?.api.refit(stage.offsetWidth - gapRef.current * 2 - barRef.current, stage.offsetHeight - gapRef.current * 2);
    }, 300);
    viewerRef.current.api.refit(wide - gapRef.current * 2 - barRef.current, tall - gapRef.current * 2);
  }, [leftCollapsed, rightOpen, notesOpen, narrow, foot]);

  const exportState=useRef(null);
  exportState.current={saveState,preparing:editStatus.preparing,assistantReloadBusy,historyFor,galleryOpen,presenting,pendingLeave,pendingSwitchId};
  const exportScope=useProjectExports(input=>{
    const doc=docRef.current,viewer=viewerRef.current,route=window.location.href,stamp=navigationStamp?.()??routeEpochRef.current;
    const current=()=>mountedRef.current&&docRef.current===doc&&viewerRef.current===viewer&&projectRef.current?.id===input.id&&
      projectRef.current?.revision===input.revision&&window.location.href===route&&(navigationStamp?.()??routeEpochRef.current)===stamp;
    const clean=()=>{
      const v=exportState.current;
      return !!doc&&!projectRef.current?.recoverable&&!abandonedDocumentsRef.current.has(doc)&&v.saveState==='saved'&&!v.preparing&&
        doc.snapshot().revision===savedEngineRevRef.current&&!adapterRef.current?.hasPendingEdit?.()&&!gridDraftsRef.current.size&&
        titleDraftRef.current===null&&!titleRequestRef.current&&!pendingSaveRef.current&&!copyingRef.current&&!restoreBusyRef.current&&
        !assistantSyncPendingRef.current&&!v.assistantReloadBusy&&!v.historyFor&&!v.galleryOpen&&!v.presenting&&!v.pendingLeave&&!v.pendingSwitchId;
    };
    return {...input,current,clean};
  });

  const readOnlyStatus = {
    saved: "Read-only · saved",
    saving: "Read-only · saving…",
    dirty: "Read-only · unsaved changes",
    stale: "Read-only · conflict — newer saved version",
    error: "Read-only · save failed",
    unavailable: "Read-only · offline",
  }[saveState] ?? "Read-only";

  if (mountError) {
    return (
      <div role="alert" style={{ padding: 24 }}>
        <h2>Scene failed to load</h2>
        <pre>{mountError}</pre>
      </div>
    );
  }

  const api = viewerRef.current?.api;
  const scale = snap ? snap.fit * snap.zoom : 1;
  const inspected = useInspector(viewerRef.current, snap);
  const slideW = 13.333 * 96;
  const slideH = 7.5 * 96;
  // Filmstrip follows engine edits while editing; fixtures otherwise.
  const shownScenes = editedScenes ?? deck.scenes;
  // Live, from the scenes as they are now: an edit that makes the text fit
  // takes its slide's mark away, one that overflows adds it.
  const overflowBySlide = useMemo(() => new Map(shownScenes.map((sc) => [sc.id, sceneOverflow(sc)]).filter(([, ids]) => ids.length > 0)), [shownScenes]);
  // What the making of the deck shortened or left out, until it is settled.
  const heldBySlide = useMemo(() => new Map(shownScenes.filter((sc) => sc.held).map((sc) => [sc.id, heldNow(sc)])), [shownScenes]);
  const cutOn = (id) => heldBySlide.get(id)?.filter((h) => h.cut).length ?? 0;
  const toCheck = shownScenes.filter((sc) => overflowBySlide.has(sc.id) || cutOn(sc.id)).length;
  const checkWord = overflowBySlide.size === 0 ? "Words left out" : shownScenes.some((sc) => cutOn(sc.id)) ? "Text to check" : "Text too long";
  const [heldOpen, setHeldOpen] = useState(null);
  useEffect(() => { setHeldOpen(null); }, [snap?.slideId]);
  const restoreHeld = async (item) => { const id = viewerRef.current?.api.snapshot().slideId; const r = await adapterRef.current?.restoreHeld(id, item.id); if (r?.ok) { setHeldOpen(null); if (item.elementId) viewerRef.current?.api.select(item.elementId); } };
  const settleHeld = async (item) => { const r = await adapterRef.current?.settleHeld(viewerRef.current?.api.snapshot().slideId, [item.id]); if (r?.ok) setHeldOpen(null); };
  // The full text gets a slide of its own; one undo takes both steps back.
  const heldToSlide = async (item) => {
    const id = projectRef.current?.id, from = viewerRef.current?.api.snapshot(), scene = shownScenes.find((sc) => sc.id === from?.slideId);
    if (!id || !scene) return;
    try {
      const heading = scene.elements.filter((e) => e.kind === "text" && e.paragraphs?.length).sort((a, b) => (b.paragraphs[0].runs[0]?.size ?? 0) - (a.paragraphs[0].runs[0]?.size ?? 0))[0];
      const made = await apiSlideOfWords(id, { title: heading?.paragraphs.map((p) => p.runs.map((r) => r.text).join("")).join(" "), text: item.text, index: from.slideIndex + 1, total: shownScenes.length + 1 });
      if (projectRef.current?.id !== id) return;
      const r = await adapterRef.current?.settleHeld(scene.id, [item.id], [{ slideId: null, op: { type: "slide.insert", scene: made, index: from.slideIndex + 1 } }]);
      if (!r?.ok) return;
      setHeldOpen(null); followSlideId(made.id); setSlideSel([made.id]); setSlideAnchor(made.id);
    } catch (err) { setLayoutNotice(err.message); }
  };
  // The next slide after this one with text that does not fit, wrapping,
  // with its first such box selected so Shrink text to fit is one click.
  const jumpToOverflow = useCallback(() => {
    const api = viewerRef.current?.api;
    if (!api || toCheck === 0) return;
    const at = api.snapshot().slideIndex ?? 0;
    const order = shownScenes.map((sc, i) => [sc, i]);
    const next = [...order.slice(at + 1), ...order.slice(0, at + 1)].find(([sc]) => overflowBySlide.has(sc.id) || cutOn(sc.id));
    if (!next) return;
    api.goTo(next[1]);
    const missing = heldBySlide.get(next[0].id)?.find((h) => h.cut);
    const first = overflowBySlide.get(next[0].id)?.[0];
    // After the stage settles on the new slide: selecting in the same tick
    // is undone by the re-render the slide change triggers.
    setTimeout(() => { const v = viewerRef.current?.api; if (v?.snapshot().slideIndex !== next[1]) return; if (first) v.select(first); else setHeldOpen(missing.id); }, 120);
  }, [overflowBySlide, heldBySlide, shownScenes]);
  // Effective filmstrip selection: tracked ids filtered to the live
  // deck, falling back to the active slide. No separate slide
  // collection anywhere — ids resolve against shownScenes.
  const activeSlideId = snap?.slideId ?? shownScenes[snap?.slideIndex ?? 0]?.id ?? null;
  // Turned to with a key or the wheel, the slide on show is the one chosen:
  // what is deleted next must never be the one just left.
  useEffect(() => { if (activeSlideId) setSlideSel((sel) => (sel.length > 1 || sel[0] === activeSlideId ? sel : [activeSlideId])); }, [activeSlideId]);
  const effSlideSel = (() => {
    const valid = slideSel.filter((id) => shownScenes.some((s) => s.id === id));
    if (valid.length > 0) return valid;
    return activeSlideId ? [activeSlideId] : [];
  })();
  // V2-5E style target: the single selected unlocked shape on the
  // current slide, read from engine scenes while editing. Text and
  // multi selections get no style panel (explicit scope, not a
  // half-wired toolbar).
  const styledShape = editOn && snap?.selectedIds?.length === 1 && snap.slideIndex < shownScenes.length
    ? (shownScenes[snap.slideIndex]?.elements.find((e) => e.id === snap.selectedIds[0] && e.kind === "shape" && !e.locked) ?? null)
    : null;
  // V2-5F text-format target: the single selected unlocked text
  // element whose paragraphs are all single-run. Multi-run bodies
  // get no panel (whole-run addressing only).
  const formattedText = editOn && !textState.editing && snap?.selectedIds?.length === 1 && snap.slideIndex < shownScenes.length
    ? (shownScenes[snap.slideIndex]?.elements.find((e) => {
      if (e.id !== snap.selectedIds[0] || e.kind !== "text" || e.locked) return false;
      const ps = e.paragraphs ?? [];
      return ps.length > 0 && ps.every((p) => Array.isArray(p?.runs) && p.runs.length === 1);
    }) ?? null)
    : null;
  // Any text box can take a size, a weight or a colour as a whole.
  const textTarget = editOn && !textState.editing && snap?.selectedIds?.length === 1
    ? (shownScenes[snap.slideIndex]?.elements.find((e) => e.id === snap.selectedIds[0] && e.kind === "text" && !e.locked) ?? null)
    : null;
  const pictureTarget = editOn && !textState.editing && snap?.selectedIds?.length === 1
    ? (shownScenes[snap.slideIndex]?.elements.find((e) => e.id === snap.selectedIds[0] && e.kind === "image" && !e.locked) ?? null)
    : null;
  const picked = editOn && !textState.editing && (snap?.selectedIds?.length ?? 0) > 0;
  // Chart-data target: the single selected unlocked chart on the
  // current slide, read from engine scenes while editing.
  const chartTarget = editOn && !textState.editing && snap?.selectedIds?.length === 1 && snap.slideIndex < shownScenes.length
    ? (shownScenes[snap.slideIndex]?.elements.find((e) => e.id === snap.selectedIds[0] && e.kind === "chart" && !e.locked) ?? null)
    : null;
  // Table-data target: the single selected unlocked table on the
  // current slide, read from engine scenes while editing.
  const tableTarget = editOn && !textState.editing && snap?.selectedIds?.length === 1 && snap.slideIndex < shownScenes.length
    ? (shownScenes[snap.slideIndex]?.elements.find((e) => e.id === snap.selectedIds[0] && e.kind === "table" && !e.locked) ?? null)
    : null;

  const worn = project?.theme?.look, themeName = worn?.id ?? project?.theme?.name;
  useEffect(() => {
    if (!themeName) return undefined;
    let live = true;
    const use = (palette) => { if (live) setThemeColours([...new Set(Object.values(palette ?? {}).map((c) => (typeof c === "string" ? hexFrom(c) : null)).filter(Boolean))].slice(0, 14)); };
    if (worn?.tokens?.palette) use(worn.tokens.palette);
    else server.allThemes().then((r) => use(r.themes.find((t) => t.name === themeName)?.palette)).catch(() => {});
    return () => { live = false; };
  }, [themeName, worn]);
  const colourSources = useMemo(() => {
    const here = shownScenes[snap?.slideIndex ?? 0], srcs = [here, ...shownScenes].flatMap((sc) => (sc?.elements ?? []).map((e) => e.image?.src)).filter(Boolean);
    return { theme: themeColours, deck: deckColours(shownScenes), pictures: [...new Set(srcs)].map((src) => src.replace(/^asset:/, "/api/v2/assets/")) };
  }, [themeColours, shownScenes, snap?.slideIndex]);

  const hasFormatTarget = Boolean(styledShape || formattedText || chartTarget || tableTarget || pictureTarget);
  const effectTarget = styledShape ?? textTarget ?? pictureTarget;
  const currentSlide = shownScenes[snap?.slideIndex ?? 0] ?? null;
  const comesIn = editOn && snap?.selectedIds?.length === 1 ? currentSlide?.elements.find((e) => e.id === snap.selectedIds[0] && !e.locked) ?? null : null;
  const edges = useMemo(() => (margins && !narrow ? marginsOf(shownScenes, 13.333, 7.5) : null), [margins, narrow, shownScenes]);
  snapLinesRef.current = measured || edges ? { xs: [...(measured ? guides.x : []), ...(edges?.x ?? [])], ys: [...(measured ? guides.y : []), ...(edges?.y ?? [])] } : null;
  const reached = useMemo(() => {
    const chosen = measured ? currentSlide?.elements.filter((e) => snap?.selectedIds.includes(e.id)) ?? [] : [];
    if (!chosen.length) return null;
    const x = Math.min(...chosen.map((e) => e.x)), y = Math.min(...chosen.map((e) => e.y));
    return { x, y, w: Math.max(...chosen.map((e) => e.x + e.w)) - x, h: Math.max(...chosen.map((e) => e.y + e.h)) - y };
  }, [measured, currentSlide, snap?.selectedIds]);
  // Scrolled to rest, the slide in the middle of the window is the one worked
  // on; reached any other way, a slide comes into the window by itself.
  const scrolledTo = useRef(null), arriving = useRef(0), lateRest = useRef(null);
  const intoSight = (behavior) => scrollRef.current?.querySelector("[data-stage-live]")?.scrollIntoView({ block: "center", behavior });
  // The page is still taking its size when this view opens, so the slide is
  // held in the middle until it has.
  useEffect(() => {
    if (!flowing || !viewerReady) return undefined;
    arriving.current = performance.now() + 450;
    const holds = [0, 80, 240, 420].map((ms) => setTimeout(() => intoSight("instant"), ms));
    return () => holds.forEach(clearTimeout);
  }, [flowing, viewerReady]);
  useLayoutEffect(() => {
    if (!flowing || !viewerReady) return;
    if (scrolledTo.current !== snap?.slideId) intoSight(performance.now() > arriving.current ? "auto" : "instant");
    scrolledTo.current = snap?.slideId ?? null;
  }, [flowing, viewerReady, snap?.slideId]);
  const cameToRest = () => {
    if (!flowing || textState.editing || adapterRef.current?.hasPendingEdit?.()) return;
    // Its own opening is not a person's scroll; what they do meanwhile is read after it.
    const early = arriving.current + 200 - performance.now();
    if (early > 0) { clearTimeout(lateRest.current); lateRest.current = setTimeout(() => restRef.current(), early); return; }
    const box = scrollRef.current.getBoundingClientRect(), middle = box.top + box.height / 2;
    const pages = [...scrollRef.current.querySelectorAll("[data-stage-page], [data-stage-live]")];
    const off = (n) => { const r = n.getBoundingClientRect(); return Math.max(r.top - middle, middle - r.bottom, 0); };
    const at = pages.reduce((best, n, i) => (off(n) < off(pages[best]) ? i : best), 0);
    if (at === (snap?.slideIndex ?? 0) || !shownScenes[at]) return;
    scrolledTo.current = shownScenes[at].id; viewerRef.current?.api.goTo(at);
  };
  const restRef = useRef(null); restRef.current = cameToRest;
  useEffect(() => {
    const box = scrollRef.current;
    if (!flowing || !box) return undefined;
    let wait;
    const end = () => restRef.current(), moving = () => { clearTimeout(wait); wait = setTimeout(end, 140); };
    const event = "onscrollend" in window ? "scrollend" : "scroll", heard = event === "scroll" ? moving : end;
    box.addEventListener(event, heard);
    return () => { clearTimeout(wait); clearTimeout(lateRest.current); box.removeEventListener(event, heard); };
  }, [flowing, viewerReady]);
  // Over a slide that is wholly in sight the wheel turns to the next one. One
  // drawn larger than the window is moved to its edge first, and in the view
  // of all slides one under another the page itself scrolls and stops at each.
  const turnTo = (dir) => {
    const box = scrollRef.current, live = box?.querySelector("[data-stage-live]"), at = snap?.slideIndex ?? 0, sideways = foot && !flowing;
    if (!api || !live) return 0;
    if (!shownScenes[at + dir]) return flowing ? 0 : nudge({ live, dir, sideways });
    const go = () => (dir > 0 ? api.next() : api.prev());
    if (flowing) { guardedNav(go); return 0; }
    guardedNav(() => { box.scrollTo({ top: 0, left: 0, behavior: "instant" }); turnSlide({ box, live, dir, sideways, go }); });
    return 460;
  };
  // From here on a panel that appears was opened by somebody.
  const settle = useCallback((body) => { if (body) setTimeout(() => body.setAttribute("data-settled", ""), 900); }, []);
  const turnRef = useRef(null); turnRef.current = turnTo;
  useEffect(() => {
    const key = (e) => {
      const dir = { PageDown: 1, PageUp: -1 }[e.key];
      if (!dir || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || presenting != null || document.querySelector("dialog[open], [popover]:popover-open")) return;
      if (e.target.closest?.("input, textarea, select, [contenteditable='true'], [role=tabpanel]")) return;
      e.preventDefault(); turnRef.current(dir);
    };
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  }, [presenting]);
  const wheelRef = useRef(null);
  wheelRef.current = (e, push) => {
    const box = scrollRef.current;
    if (e.ctrlKey || e.metaKey) { e.preventDefault(); api?.setZoom((snap?.zoom ?? 1) * 2 ** (-Math.max(-60, Math.min(60, e.deltaY)) / 200)); return; }
    if (textState.editing || e.defaultPrevented) return;
    const across = Math.abs(e.deltaX) > Math.abs(e.deltaY), unit = e.deltaMode === 1 ? 32 : e.deltaMode === 2 ? 400 : 1, by = (across ? e.deltaX : e.deltaY) * unit;
    if (!by) return;
    const room = across || e.shiftKey ? [box.scrollLeft, box.scrollWidth - box.clientWidth - box.scrollLeft] : [box.scrollTop, box.scrollHeight - box.clientHeight - box.scrollTop];
    if (!("turning" in box.dataset) && !(flowing && !("larger" in box.dataset)) && (by < 0 ? room[0] : room[1]) > 2) { push.hold(260); return; }
    e.preventDefault();
    const dir = push.take(by);
    if (dir) push.hold(turnTo(dir));
  };
  useEffect(() => {
    const box = scrollRef.current;
    if (!box) return undefined;
    const push = pushes(), heard = (e) => wheelRef.current(e, push);
    box.addEventListener("wheel", heard, { passive: false });
    return () => box.removeEventListener("wheel", heard);
  }, [viewerReady]);
  const pageView = gridOpen ? "grid" : flowing ? "scroll" : leftCollapsed ? "single" : foot ? "strip" : "thumbnails";
  // Slides that were here before this drawing; a new one arrives with a movement.
  const seenSlides = useRef(null);
  useEffect(() => { seenSlides.current = new Set(shownScenes.map((sc) => sc.id)); }, [shownScenes]);

  // The list of slides and what is done with it, along the bottom or at the left.
  const tools = (
    <>
      {editOn && toCheck > 0 && (
        <button type="button" data-overflow-next onClick={jumpToOverflow}
          aria-label={`${checkWord} on ${toCheck} ${toCheck === 1 ? "slide" : "slides"}. Go to the next one.`}
          title={`${checkWord}: go to the next such slide`} className="film-warn press tap arrive">
          <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" className="shrink-0"><path d="M8 1.5 15 14H1z" fill="currentColor" /><path d="M8 6v4" stroke="var(--color-panel)" strokeWidth="1.6" strokeLinecap="round" /><circle cx="8" cy="12" r="0.9" fill="var(--color-panel)" /></svg>
          <span className="film-word flex-1">{checkWord}</span><span className="tabular-nums">{toCheck}</span>
        </button>
      )}
      {editOn && (
        <div className="film-add" ref={chooserRef}>
          <Button variant="outline" data-new-slide aria-expanded={chooserOpen ? "true" : "false"} onClick={() => { setChooserOpen((v) => !v); setMenuFor(null); loadLayouts(); }} title="New slide" className="w-full"><I.PlusIcon className={`h-4 w-4 transition-transform duration-[var(--dur-base)] ${chooserOpen ? "rotate-45" : ""}`} /><span className="film-word">New slide</span></Button>
          {chooserOpen && (
            <div data-new-slide-chooser className={`pop-menu absolute z-[12] ${foot ? "bottom-full right-0 mb-2 w-56" : "inset-x-0 top-full mt-1"}`}>
              <button type="button" data-new-slide-layout onClick={() => { setChooserOpen(false); setGalleryOpen(true); }} className={menuRow}><I.LayoutIcon className="h-[18px] w-[18px] text-fg-muted" />Choose a layout…</button>
              <button type="button" data-new-slide-blank onClick={async () => { setChooserOpen(false); await doInsertSlide(); }} className={menuRow}><I.SlidesIcon className="h-[18px] w-[18px] text-fg-muted" />Blank slide</button>
              <button type="button" data-new-slide-duplicate onClick={doDuplicateActive} className={menuRow}><I.CopyIcon className="h-[18px] w-[18px] text-fg-muted" />Copy of this slide</button>
              {savedLayouts.length > 0 && (
                <div data-saved-layouts className="mt-1 border-t border-line pt-1">
                  <p className="px-2 py-1 text-ui text-fg-faint">Your layouts</p>
                  {savedLayouts.map((l) => (
                    <div key={l.id} data-row className="flex items-center">
                      <button type="button" data-saved-layout={l.id} title={`Add a slide like “${l.name}”`} onClick={() => addFromLayout(l)} className={`${menuRow} min-w-0 flex-1`}>
                        <span aria-hidden="true" className="thumb block w-14 flex-none rounded-sm! bg-white" dangerouslySetInnerHTML={{ __html: sceneToSvg(l.scene) }} />
                        <span className="truncate">{l.name}</span>
                      </button>
                      <IconButton size="sm" label={`Remove layout ${l.name}`} icon={I.CloseIcon} className="reveal" onClick={async () => { try { await apiRemoveLayout(projectRef.current.id, l.id); } finally { loadLayouts(); } }} />
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}
      {editOn && effSlideSel.length > 1 && (
        <div data-bulk-bar className="film-bulk arrive">
          <span className="flex-1">{effSlideSel.length} slides</span>
          <IconButton size="sm" label="Duplicate the selected slides" icon={I.CopyIcon} onClick={() => doDuplicateSlides(effSlideSel)} />
          <IconButton size="sm" label="Delete the selected slides" icon={I.TrashIcon} data-bulk-delete onClick={() => doDeleteSlides(effSlideSel)} />
          <IconButton size="sm" label="Clear the selection" icon={I.CloseIcon} onClick={() => { const a = api?.snapshot().slideId ?? null; setSlideSel(a ? [a] : []); }} />
        </div>
      )}
    </>
  );
  const rows = (
    <div className={foot ? "film-reel" : "space-y-3"} onWheel={foot ? (e) => { if (!e.deltaX) e.currentTarget.scrollLeft += e.deltaY; } : undefined}>
      {shownScenes.map((s, i) => (
        <Thumb
          key={s.id}
          scene={s}
          number={i + 1}
          fresh={seenSlides.current !== null && !seenSlides.current.has(s.id)}
          displayLabel={embedded ? `Slide ${i + 1}` : undefined}
          active={i === snap?.slideIndex}
          overflow={editOn ? (overflowBySlide.get(s.id)?.length ?? 0) : 0}
          cut={editOn ? cutOn(s.id) : 0}
          selected={editOn && effSlideSel.includes(s.id)}
          onPick={(e) => thumbPick(e, s.id, i)}
          onMenu={editOn ? () => { setMenuFor((m) => (m === s.id ? null : s.id)); } : undefined}
          onDragStart={editOn ? (e) => { dragRef.current = s.id; setMenuFor(null); try { e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", s.id); } catch { /* drag still tracks locally */ } } : undefined}
          onDragOver={editOn ? (e) => {
            if (!dragRef.current || dragRef.current === s.id) return;
            e.preventDefault();
            const r = e.currentTarget.getBoundingClientRect();
            showDropMarker(s.id, (foot ? e.clientX - r.left < r.width / 2 : e.clientY - r.top < r.height / 2) ? "before" : "after");
          } : undefined}
          onDrop={editOn ? (e) => {
            e.preventDefault();
            if (!dragRef.current) return;
            const marker = asideRef.current?.querySelector("[data-drop-marker]");
            const pos = marker?.dataset.dropMarker === "after" ? "after" : "before";
            const order = (docRef.current?.snapshot().scenes ?? []).map((x) => x.id).filter((id) => id !== dragRef.current);
            const at = order.indexOf(s.id) + (pos === "after" ? 1 : 0);
            doReorderSlide(dragRef.current, Math.max(0, at));
            dragRef.current = null;
            clearDropMarker();
          } : undefined}
          onDragEnd={editOn ? () => { dragRef.current = null; clearDropMarker(); } : undefined}
          onMoveKey={editOn ? (e) => {
            if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && (e.key === "c" || (e.key === "v" && adapterRef.current?.holdsSlide()))) {
              e.preventDefault();
              if (e.key === "c") copySlideRef.current(s.id); else adapterRef.current.paste();
              return;
            }
            const step = { ArrowUp: -1, ArrowLeft: -1, ArrowDown: 1, ArrowRight: 1 }[e.key];
            if (!e.altKey || !step) return;
            e.preventDefault();
            const order = (docRef.current?.snapshot().scenes ?? []).map((x) => x.id);
            const from = order.indexOf(s.id);
            if (from < 0) return;
            doReorderSlide(s.id, Math.max(0, Math.min(order.length - 1, from + step)));
          } : undefined}
          menu={menuFor === s.id ? (
            <SlideMenu
              scene={s}
              up={foot}
              isLast={shownScenes.length <= 1}
              onCopy={() => { closeSlideMenu(); copySlideRef.current(s.id); }}
              canPaste={adapterRef.current?.holdsSlide?.()}
              onPaste={() => { closeSlideMenu(); guardedNav(() => { api?.goTo(i); adapterRef.current?.paste(); }); }}
              onPicture={onDisk ? () => { closeSlideMenu(); savePicture.current(s.id); } : null}
              onDuplicate={() => doDuplicateSlides([s.id])}
              onSaveLayout={project?.id && !project.recoverable ? () => saveAsLayout(s) : undefined}
              onDelete={() => doDeleteSlides([s.id])}
              onDetach={() => doDetachSlide(s.id)}
              onHide={(hidden) => doHideSlide(s.id, hidden)}
              onClose={closeSlideMenu}
            />
          ) : null}
        />
      ))}
    </div>
  );
  const film = (
  <aside
    ref={asideRef}
    aria-label="Slides"
    className={`film ${foot ? "film-foot" : narrow ? "film-over" : ""} ${leftCollapsed ? "film-shut" : ""}`}
    onKeyDown={(e) => {
      // Filmstrip-local keys only: Escape settles bulk selection
      // back to the active slide. Canvas keys live on the mount
      // root and never fire here.
      if (e.key === "Escape" && editOn) {
        const activeId = api?.snapshot().slideId ?? null;
        setSlideSel(activeId ? [activeId] : []);
        setMenuFor(null);
      }
    }}
    onDragOver={(e) => {
      if (!editOn || !dragRef.current) return;
      e.preventDefault();
    }}
    onDrop={(e) => {
      if (!editOn || !dragRef.current) return;
      e.preventDefault();
      const order = (docRef.current?.snapshot().scenes ?? []).map((s) => s.id).filter((id) => id !== dragRef.current);
      doReorderSlide(dragRef.current, order.length);
      dragRef.current = null;
      clearDropMarker();
    }}
  >
    {foot && rows}
    {foot ? <div className="film-tools">{tools}</div> : tools}
    {!foot && rows}
  </aside>
  );
  const handle = (
  <button type="button" data-film-handle hidden={narrow && !foot && rightOpen} aria-expanded={!leftCollapsed} aria-label={leftCollapsed ? "Show slides rail" : "Hide slides rail"} title={leftCollapsed ? "Show the slides" : "Hide the slides"}
    onClick={toggleFilm} className={`film-handle ${foot ? "film-handle-foot" : narrow ? "film-handle-over" : ""} ${leftCollapsed ? "film-handle-shut" : ""}`}>
    {leftCollapsed && (foot ? <I.StripIcon className="h-5 w-5" /> : <I.FilmIcon className="h-5 w-5" />)}<I.ChevronIcon className="film-chevron" />
  </button>
  );
  const slideNotes = (
    <SlideNotes
      open={notesOpen} side={foot && !narrow} onClose={() => setNotesOpen(false)}
      number={(snap?.slideIndex ?? 0) + 1} slides={shownScenes} onWriteAll={editOn && embedded && onDisk ? () => chooseRightTab("speakers") : null}
      scene={(editedScenes ?? shownScenes)[snap?.slideIndex ?? -1] ?? null}
      editable={editOn && !textState.editing}
      onCommit={(id, notes) => adapterRef.current?.setNotes(id, notes)}
    />
  );

  return (
    <ProjectExportProvider scope={exportScope}>
    <ColourSources.Provider value={colourSources}>
    <div className="flex h-screen flex-col bg-base text-fg" data-workspace-editor={project?.id ?? "unbound"} onBlurCapture={e=>{
      // Selecting literal source text may move focus, but cannot resolve a draft.
      if(e.target.matches?.('[data-project-title],[data-text-edit]')&&e.relatedTarget?.closest?.('[data-saved-sources][data-preserve-source-draft]'))e.stopPropagation();
    }}>
      {/* Embedded routes own project identity; standalone scenes retain
          the developer harness without offering it inside saved work. */}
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
      <div ref={settle} className="editor-body relative flex min-h-0 flex-1">
      {narrow && rightOpen && <div aria-hidden data-assistant-backdrop className="absolute inset-0 z-30 bg-[var(--color-overlay)]" onClick={() => setRightOpen(false)} />}
      {narrow && !foot && !leftCollapsed && (
        <div aria-hidden data-rail-backdrop className="absolute inset-0 z-30 bg-[var(--color-overlay)]" onClick={() => setLeftCollapsed(true)} />
      )}
      <div
        aria-live="polite"
        data-viewer-state={JSON.stringify({
          slideId: snap?.slideId ?? null,
          slideIndex: snap?.slideIndex ?? 0,
          slideCount: snap?.slideCount ?? 0,
          zoom: snap?.zoom ?? 1,
          selectedId: snap?.selectedId ?? null,
          selectedIds: snap?.selectedIds ?? [],
        })}
        data-fonts-ready={fonts.settled ? (fonts.ready ? "true" : "false") : "pending"}
        data-missing-fonts={fonts.missing.join(",")}
        style={{ position: "absolute", width: 1, height: 1, overflow: "hidden", clip: "rect(0 0 0 0)" }}
      />
      {editOn && (
        <div
          data-edit-state={JSON.stringify({ rev: editStatus.rev, error: editStatus.error, preparing: editStatus.preparing })}
          data-editing="true"
          style={{ position: "absolute", width: 1, height: 1, overflow: "hidden", clip: "rect(0 0 0 0)" }}
        />
      )}
      {!foot && film}
      {!foot && handle}
      {foot && !narrow && slideNotes}
      <main className="editor-stage">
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
        <input ref={imageInputRef} type="file" accept="image/png,image/jpeg,image/webp,image/gif" hidden onChange={insertPickedImage} />
        {layoutPick && <LayoutPicker at={layoutPick.at} load={layoutPick.load}
          onPick={async (o) => { const out = await adapterRef.current?.replaceSlideLayout(o.scene, layoutPick.basis); if (out && !out.ok) setLayoutNotice(out.message ?? "That layout could not be applied."); }}
          onClose={() => setLayoutPick(null)} />}
        {iconsOpen && <IconPicker at={iconsOpen} {...iconsOpen.swap ? { label: "Choose another icon", chosen: styledShape?.shape?.icon, onPick: (icon) => adapterRef.current?.setElementStyle(iconsOpen.swap, { icon }) } : { onPick: (name) => adapterRef.current?.addIconElement(name) }} onClose={() => setIconsOpen(false)} />}
        {!embedded && <span data-developer-diagnostics="true" className="px-4 text-caption text-fg-faint">
          {snap?.slideId ?? ""}{liveSnap.status === "loading" ? " · compiling…" : ""}{editOn ? ` · editing rev ${editStatus.rev}` : ""}{editedScenes && !editOn ? " · unsaved edits (read-only)" : ""}
        </span>}
        {editStatus.error && (
          <div role="alert" data-edit-error className="editor-notice text-danger">
            {editStatus.error.replace(/^[a-z-]+: /, "")}
          </div>
        )}
        {project?.recoverable && !projectsOpen && (
          <div role="status" data-recover-banner className="editor-notice">
            Last project “{project.title}” is saved on this machine.{" "}
            <button type="button" onClick={() => openProject(project.id)} className={shellBtn}>Reopen it</button>{" "}
            <button type="button" onClick={() => { setProject((p) => (p ? { ...p, recoverable: false } : p)); }} className={shellBtn}>Dismiss</button>
          </div>
        )}
        {(saveState === "stale" || saveState === "error" || saveState === "unavailable") && saveError && (
          <div role="alert" data-save-error className="editor-notice text-amber">
            {saveState === "stale"
              ? "This project was saved somewhere else since you opened it. Your edits are still here — load the newer version or keep yours as a new project."
              : saveState === "unavailable"
                ? "Can't reach the server. Your edits are kept on this page and save automatically when it's back."
                : "Couldn't save. Your edits are still here."}{" "}
            {saveState === "stale" && (
              <>
                <button type="button" onClick={() => openProject(project.id)} className={shellBtn}>Load newer version</button>{" "}
                <button type="button" disabled={copyBusy} onClick={saveAsNewProject} className={shellBtn}>Save as new project</button>{" "}
              </>
            )}
            <button type="button" onClick={() => saveNow()} className={shellBtn}>Retry now</button>
          </div>
        )}
        {pendingSwitchId && (
          <div role="alert" data-switch-guard className="editor-notice">
            You have unsaved changes. Switching projects without saving loses them.{" "}
            <button type="button" onClick={async () => { const target = pendingSwitchRef.current; const result = await saveNow(); if (target && pendingSwitchRef.current === target && result.ok && !leaveGuardNeeded()) openProject(target.id); }} className={shellBtn}>Save & switch</button>{" "}
            <button type="button" onClick={() => { const id = pendingSwitchId; pendingSwitchRef.current = null; setPendingSwitchId(null); discardDocument(); openProject(id); }} className={shellBtn}>Discard & switch</button>{" "}
            <button type="button" onClick={() => { pendingSwitchRef.current = null; setPendingSwitchId(null); }} className={shellBtn}>Cancel</button>
          </div>
        )}
        {textState.conflict && (
          <div role="alert" data-text-conflict className="editor-notice text-amber">
            {textState.conflict}{" "}
            <button type="button" onClick={() => adapterRef.current?.commitTextEdit({ force: true })} className={shellBtn}>Overwrite with my draft</button>{" "}
            <button type="button" onClick={() => adapterRef.current?.cancelTextEdit()} className={shellBtn}>Discard draft</button>
          </div>
        )}
        {textState.overflow && (
          <div role="status" data-text-overflow className="editor-notice text-amber">
            {textState.overflow}{" "}
            {!textState.editing && (textState.overflowId ?? textState.elementId) && (
              <button type="button" data-shrink-to-fit onClick={() => adapterRef.current?.shrinkTextToFit(textState.overflowId ?? textState.elementId)} className={shellBtn}>Shrink text to fit</button>
            )}
          </div>
        )}
        {textState.editing && (
          <div data-text-editing={textState.elementId ?? "true"} style={{ position: "absolute", width: 1, height: 1, overflow: "hidden", clip: "rect(0 0 0 0)" }} />
        )}
        {!embedded && liveOpen && (
          <div
            data-live-panel
            aria-label="Live compilation"
            className="flex flex-none flex-wrap items-center gap-2 border-b border-line bg-raised px-3 py-1.5 text-ui"
          >
            <select
              aria-label="Live example"
              value={liveForm.example}
              className="rounded-md border border-line bg-field px-1.5 py-1 text-ui text-fg"
              onChange={(e) => {
                const ex = liveCatalog.examples.find((x) => x.id === e.target.value);
                setLiveForm((f) => ({ ...f, example: e.target.value, theme: ex?.theme ?? f.theme, variant: ex?.variant ?? f.variant }));
              }}
            >
              {liveCatalog.examples.length === 0 && <option value="">(no examples — is the API running?)</option>}
              {liveCatalog.examples.map((x) => <option key={x.id} value={x.id}>{x.title}</option>)}
            </select>
            <select aria-label="Live theme" value={liveForm.theme} onChange={(e) => setLiveForm((f) => ({ ...f, theme: e.target.value }))} className="rounded-md border border-line bg-field px-1.5 py-1 text-ui text-fg">
              {liveCatalog.themes.map((t) => <option key={t} value={t}>{t}</option>)}
              {liveForm.theme && !liveCatalog.themes.includes(liveForm.theme) && <option value={liveForm.theme}>{liveForm.theme}</option>}
            </select>
            <select aria-label="Live variant" value={liveForm.variant} onChange={(e) => setLiveForm((f) => ({ ...f, variant: e.target.value }))} className="rounded-md border border-line bg-field px-1.5 py-1 text-ui text-fg">
              <option value="plain">plain</option>
              <option value="chromed">chromed</option>
            </select>
            <button
              type="button"
              disabled={liveSnap.status === "loading" || !liveForm.example}
              className={`${shellBtn} disabled:opacity-40`}
              onClick={() => {
                const ex = liveCatalog.examples.find((x) => x.id === liveForm.example);
                if (!ex?.intent) return;
                loaderRef.current.load({ intent: ex.intent, theme: liveForm.theme, variant: liveForm.variant });
              }}
            >
              {liveSnap.status === "loading" ? "Compiling…" : "Compile live"}
            </button>
            <span aria-live="polite" role={liveSnap.status === "error" ? "alert" : undefined} className="text-fg-muted">
              {liveSnap.status === "error" ? `Error: ${liveSnap.error}` : liveDeck ? `Live: ${liveDeck.name}` : ""}
            </span>
          </div>
        )}
        {finding && <div className="find-dock"><FindBar scenes={shownScenes} stage={mountRef} start={snap?.slideIndex ?? 0} replacing={finding === "replace"} onReplacing={editOn ? (on) => setFinding(on ? "replace" : "find") : null}
          onGo={goToMatch} onReplace={(which, words) => adapterRef.current?.replaceText(which, words)} onClose={() => { setFinding(null); mountRef.current?.focus({ preventScroll: true }); }} /></div>}
        <div
          ref={scrollRef}
          onContextMenu={openStageMenu}
          onDragOver={(e) => { if (editOn && [...(e.dataTransfer?.items ?? [])].some((i) => i.kind === "file" || i.type === DRAG_TYPE)) e.preventDefault(); }}
          onDrop={(e) => {
            const files = [...(e.dataTransfer?.files ?? [])].filter((f) => /^image\//.test(f.type));
            const thing = e.dataTransfer?.getData(DRAG_TYPE);
            if (!editOn || (files.length === 0 && !thing)) return;
            e.preventDefault();
            const rect = mountRef.current?.querySelector("svg")?.getBoundingClientRect();
            const center = rect && rect.width > 0 ? { x: ((e.clientX - rect.left) / rect.width) * 13.333, y: ((e.clientY - rect.top) / rect.height) * 7.5 } : null;
            const over = e.target.closest?.("[data-empty-frame]")?.getAttribute("data-el");
            const frame = over ? adapterRef.current?.emptyFrame(over) ?? null : null;
            if (thing) { try { addThing(JSON.parse(thing), center, frame); } catch { /* not one of ours */ } return; }
            files.forEach((f, i) => insertImageFile(f, center, i === 0 ? frame : null));
          }}
          data-scroll-container
          className={flowing ? "stage-scroll" : ""} data-larger={(snap?.zoom ?? 1) > 1.05 || undefined}
          style={{ flex: 1, overflow: "auto", display: "flex", padding: gapRef.current }}
        >
          {/* Zoom-pan spacer: the layout footprint tracks the scaled
          slide, so zoomed slides scroll instead of overflowing
          paint-only. Scene coordinates are untouched — the mount
          keeps SVG px and top-left origin, and overlay boxes ride
          the same transform. margin auto centers at fit. */}
          {/* The edge is drawn here, outside the scaled mount, so it stays one
              pixel at any zoom: a paper-coloured slide on the paper stage
              has no edge of its own. */}
          {(flowing ? shownScenes : [currentSlide]).map((page, i) => (flowing && i !== (snap?.slideIndex ?? 0)
          ? <StagePage key={page.id} scene={page} number={i + 1} width={slideW * scale} height={slideH * scale} onOpen={() => guardedNav(() => api?.goTo(i))} />
          : <div key="live" data-stage-live className="stage-size" style={{ width: slideW * scale, height: slideH * scale, flexShrink: 0, margin: flowing ? "0 auto" : "auto", position: "relative", zIndex: 1 }}>
          <div className="stage-frame h-full">
            <div
              ref={mountRef} className="stage-mount"
              tabIndex={0}
              role="application"
              aria-label={embedded ? `Slide ${(snap?.slideIndex ?? 0) + 1} of ${shownScenes.length}` : `Slide ${snap?.slideId ?? ""}`}
              style={{
                width: slideW, height: slideH, flexShrink: 0,
                transform: `scale(${scale})`, transformOrigin: "top left",
                background: "#fff", overflow: "hidden", outline: "none",
              }}
            />
          </div>
          {editOn && !textState.editing && !stageMenu && <SelectionBar slide={currentSlide} selectedIds={snap?.selectedIds ?? []} scale={scale}
            onAsk={embedded && onDisk ? (what) => { chooseRightTab("assistant"); setAskAbout({ ...what }); } : null}
            onAction={stageAction} onLock={async (ids, on) => { for (const id of ids) await adapterRef.current?.setElementLocked(id, on); if (!on) viewerRef.current?.api.selectMany(ids); }}
            onMore={(at) => openStageMenu({ ...at, preventDefault() {}, target: null })} />}
          {editOn && !textState.editing && currentSlide && heldBySlide.has(currentSlide.id) && <HeldWords slide={currentSlide} held={heldBySlide.get(currentSlide.id)} selectedIds={snap?.selectedIds ?? []} scale={scale}
            open={heldOpen} onOpen={setHeldOpen} onRestore={restoreHeld} onSettle={settleHeld} onNewSlide={onDisk ? heldToSlide : null} />}
          {(measured || edges) && <EditorGuides width={13.333} height={7.5} scale={scale} rulers={measured} margins={edges} guides={measured ? guides : { x: [], y: [] }} onGuides={changeGuides} span={reached} />}
          </div>))}
        </div>
        {frameOffer && <FrameOffer {...frameOffer} onClose={() => setFrameOffer(null)} onChoose={() => { setFrameOffer(null); imageInputRef.current?.click(); }} />}
        {figureOffer && <FigureOffer {...figureOffer} onUse={useFigure} onClose={() => setFigureOffer(null)} onOther={() => { setFigureOffer(null); imageInputRef.current?.click(); }} />}
        {stageMenu && (
          <StageMenu at={stageMenu} locked={stageMenu.locked} count={stageMenu.count} overflowing={stageMenu.overflowing} grouped={stageMenu.grouped} kind={stageMenu.kind} hidden={stageMenu.hidden} held={stageMenu.held} canDownload={Boolean(onDisk)} lastSlide={shownScenes.length <= 1} canPaste={!!adapterRef.current?.canPaste?.()} canPasteStyle={Boolean(stageMenu.kind) && adapterRef.current?.copiedStyle?.() === stageMenu.kind} onAction={stageAction} onClose={closeStageMenu} />
        )}
        {(!foot || narrow) && slideNotes}
        {foot && <div className="film-edge">{handle}</div>}
        {foot && film}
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
        {layoutNotice && <Toast onClose={() => setLayoutNotice(null)} action={layoutNotice.undo !== undefined ? <Button size="sm" variant="outline" data-toast-undo onClick={() => { adapterRef.current?.undo(); setLayoutNotice(null); }}>Undo</Button> : null}><span data-layout-notice>{layoutNotice.text ?? layoutNotice}</span></Toast>}
        {/* Selection rings render as overlay boxes from scene-dom
        (data-overlay); the state attribute below is the DOM contract
        tests assert, not a visual. */}
      </main>
      {gridOpen && <SlideGrid slides={shownScenes} current={snap?.slideIndex ?? 0} onClose={closeGrid} onMove={editOn ? doReorderSlide : null}
        onOpen={(i) => { closeGrid(); guardedNav(() => api?.goTo(i)); }}
        tools={editOn ? { add: doInsertSlide, layout: () => setGalleryOpen(true), duplicate: doDuplicateSlides, remove: doDeleteSlides, hide: doHideSlide } : null} />}
      {/* One panel at a time, all of them kept mounted: a half-typed table
          or message is still there when its panel comes back. */}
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
      <div role="tablist" aria-label="Side panels" aria-orientation={narrow ? "horizontal" : "vertical"} className="side-rail">
        {panels.map(({ id, name, icon: Icon }) => {
          const on = rightOpen && rightTab === id;
          return (
            <button key={id} type="button" id={`right-tab-${id}`} role="tab" aria-controls={`right-panel-${id}`} aria-selected={on} tabIndex={rightTab === id ? 0 : -1} onKeyDown={rightTabKey} onClick={() => togglePanel(id)} className="rail-tab press">
              <span className="rail-mark"><Icon className="h-5 w-5" /></span>{name}
            </button>
          );
        })}
      </div>
      </div>
      {presenting != null && shownScenes[presenting] && (
        <PresentView scenes={shownScenes} start={presenting} arriving={trying.current} shownFrom={shownFrom} onFullScreen={fullScreen} onClose={(i) => { setPresenting(null); if (i !== presenting) viewerRef.current?.api?.goTo(i); }} />
      )}
      {assistantReload && <ConfirmModal title="Load saved Assistant changes?" body="Discard the current unsaved presentation edits and load the saved version? Session undo will be cleared. You can cancel and use Save as a new project to keep a copy first." confirmLabel="Discard edits & load" busy={assistantReloadBusy}
        onCancel={() => setAssistantReload(null)} onConfirm={async () => {
          const request = assistantReload;
          if (docRef.current !== request.doc || request.doc.snapshot().revision !== request.revision) { setAssistantReload(null); return; }
          setAssistantReloadBusy(true); autosaveRef.current?.cancel();
          try { await syncAssistantSaved(request.options, true); } finally { setAssistantReloadBusy(false); setAssistantReload(null); }
        }} />}
      {pendingLeave && (
        <div role="alert" data-leave-guard className="editor-notice">
          You have unsaved changes. Leaving for {pendingLeave.label} without saving loses them. {assistantRef.current?.hasDraft() ? "Your unsent Assistant message will also be discarded if you leave." : ""}{" "}
          {projectRef.current && <button type="button" data-leave-save onClick={() => leaveWithChoice("save")} className={shellBtn}>{assistantRef.current?.hasDraft() ? "Save presentation, discard message & leave" : "Save & leave"}</button>}{" "}
          <button type="button" data-leave-discard onClick={() => leaveWithChoice("discard")} className={shellBtn}>{assistantRef.current?.hasDraft() ? "Discard edits and message & leave" : "Discard & leave"}</button>{" "}
          <button type="button" onClick={cancelLeave} className={shellBtn}>Cancel</button>
        </div>
      )}
      {cropping && <CropDialog element={cropping} onClose={() => setCropping(null)} onApply={(crop) => { adapterRef.current?.changePicture(cropping.id, { crop }); setCropping(null); }} />}
      {describing && (
        <Dialog title="Describe the picture" width="28rem" data-describe onClose={() => setDescribing(null)}>
          <form className="space-y-4 p-6" onSubmit={async (e) => { e.preventDefault(); const said = new FormData(e.currentTarget).get("alt").trim(); await adapterRef.current?.describePicture(describing.id, said); setDescribing(null); }}>
            <textarea name="alt" autoFocus defaultValue={describing.alt} maxLength={500} rows={3} aria-label="What the picture shows" placeholder="What it shows, for someone who cannot see it" className={`${inputCls} h-auto! py-2.5`} />
            <div className="flex justify-end gap-2"><Button onClick={() => setDescribing(null)}>Cancel</Button><Button variant="ink" type="submit">Save</Button></div>
          </form>
        </Dialog>
      )}
      {keysOpen && (
        <Dialog title="Keyboard shortcuts" width="44rem" data-shortcuts onClose={() => setKeysOpen(false)}>
          <div className="grid gap-x-10 gap-y-6 overflow-y-auto p-6 sm:grid-cols-2">
            {SHORTCUTS.map(([group, keys]) => <section key={group}><h3 className="mb-1.5 text-sm font-semibold">{group}</h3><dl>{keys.map(([what, key]) => <div key={what} className="flex justify-between gap-4 py-1.5 text-sm"><dt className="text-fg-muted">{what}</dt><dd><kbd>{key}</kbd></dd></div>)}</dl></section>)}
          </div>
        </Dialog>
      )}
      {galleryOpen && editOn && (
        <SlideTypes title="Add a slide" data-gallery busy={adding} onClose={() => setGalleryOpen(false)} onPick={onDisk ? doInsertType : doInsertLayout}
          load={onDisk ? () => drawnTypes({ id: project.id }) : async () => drawnTemplates((editedScenes ?? deck.scenes)[snap?.slideIndex ?? 0] ?? null)} />
      )}
      {/* Hung from the top: centred, it moved under the pointer when its list arrived. */}
      {!embedded && projectsOpen && (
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
      )}
      {historyFor && (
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
      )}
    </div>
    </ColourSources.Provider>
    </ProjectExportProvider>
  );
}

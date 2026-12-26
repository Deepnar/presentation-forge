// @forge/model — headless command engine. The single authoritative
// path for every human and AI mutation of a presentation: browser
// interactions, server turns, tests, and future persistence adapters
// all execute envelopes here. No React, no Express, no AI SDK, no
// DOM, no renderer: element operations reuse packages/model/commands.ts
// primitives, slide operations reuse its pure deck functions, and
// results validate through the scene schema before commit.
//
// Guarantees: serialized transactions (one turn at a time; revision
// and duplicate checks run inside the turn, never beforehand),
// copy-on-write atomicity (a command lands wholly or not at all),
// snapshot undo/redo restoring exact document state including
// ownership metadata (semantic inverses retained for audit and
// replay), duplicate-envelope rejection, and input immutability
// (caller payloads are cloned on entry). See
// docs/history/V2-5A-EDITOR-ARCHITECTURE.md §§2–8 for the design record.
import { TRANSITIONS, isEntrance, type Transition } from "./motion.ts";
import { pictureError } from "./picture.ts";
import {
  applyCommand,
  insertScene,
  deleteScene,
  duplicateScene,
  reorderScene,
  setSlideLayoutState,
  styleParagraphs,
  CHART_KINDS,
  TABLE_COLOURS,
  textStyleError,
  type DeckCommand,
} from "./commands.ts";
import { citationMetadataError, sameCitationValue, type Citation } from "./citations.ts";
import { indexCitationTargets } from "./citation-targets.ts";
import { validateScene, findElement } from "./scene.ts";
import type { SlideScene, SceneElement, Paragraph } from "./scene.generated.ts";

export type SlideOp =
  | { type: "slide.insert"; scene: SlideScene; index?: number }
  | { type: "slide.delete"; id: string }
  | { type: "slide.duplicate"; id: string }
  | { type: "slide.reorder"; id: string; toIndex: number }
  | { type: "slide.setLayoutState"; id: string; layoutState: SlideScene["layoutState"] }
  // `edited` is only ever supplied by an inverse, to restore whether the
  // previous notes were human-written; a forward edit always marks them so.
  | { type: "slide.setNotes"; id: string; notes: string; edited?: boolean }
  // `edited: false` puts a theme's own background back.
  | { type: "slide.setBackground"; id: string; background: SlideScene["background"]; edited?: boolean }
  | { type: "slide.setHidden"; id: string; hidden: boolean }
  | { type: "slide.setTransition"; id: string; transition: Transition | null }
  | { type: "slide.setHeld"; id: string; held: NonNullable<SlideScene["held"]> | [] };

export type CitationOp =
  | { type: "citation.put"; mode: "add" | "replace"; citation: Citation }
  | { type: "citation.remove"; id: string };

export type EngineOp = DeckCommand | SlideOp | CitationOp;

export interface PlacedOp {
  slideId: string | null;
  op: EngineOp;
}

export interface CommandEnvelope extends PlacedOp {
  id: string;
  baseRevision: number;
  actor: "human" | "agent";
  agentId?: string;
}

export interface BatchEnvelope {
  id: string;
  ops: PlacedOp[];
  baseRevision: number;
  actor: "human" | "agent";
  agentId?: string;
}

export type EngineCode =
  | "bad-envelope"
  | "duplicate-id"
  | "stale-revision"
  | "unknown-slide"
  | "unknown-element"
  | "locked"
  | "op-rejected"
  | "invalid-result"
  | "empty-history";

export interface EngineOk {
  ok: true;
  revision: number;
  noop?: boolean;
}

export interface EngineFailure {
  ok: false;
  code: EngineCode;
  message: string;
  expectedRevision?: number;
  actualRevision?: number;
}

export type EngineResult = EngineOk | EngineFailure;

interface SlideImage {
  id: string;
  scene: SlideScene;
}

interface HistoryEntry {
  envelopeId: string;
  actor: "human" | "agent";
  agentId?: string;
  baseRevision: number;
  resultingRevision: number;
  forward: PlacedOp[];
  inverse: PlacedOp[];
  // Exact state images for faithful undo/redo. Element-only entries
  // store the touched slides; entries with slide ops store the full
  // array (deckWide) since membership or order changed. Semantic
  // forward/inverse ops stay for audit and replay; restoration uses
  // these images so ownership metadata returns exactly — inverse
  // primitives would re-mark elements as human-customized.
  // Memory is O(history × touched slides), capped by MAX_HISTORY;
  // V2-6 persistence compacts to envelopes + inverses.
  deckWide: boolean;
  before: SlideImage[];
  after: SlideImage[];
}

interface EngineState {
  scenes: SlideScene[];
  revision: number;
  history: HistoryEntry[];
  redo: HistoryEntry[];
  appliedIds: Set<string>;
}

export const MAX_HISTORY = 200;

const ELEMENT_TYPES = new Set(["element.move", "element.resize", "element.setGeometry", "element.setStyle", "element.setTextStyle", "element.setChartData", "element.setTableData", "element.setImage", "element.setLook", "element.reorder", "element.setLocked", "element.setRotation", "element.setVisibility", "element.updateText", "element.add", "element.delete"]);
const SLIDE_TYPES = new Set(["slide.insert", "slide.delete", "slide.duplicate", "slide.reorder", "slide.setLayoutState", "slide.setNotes", "slide.setBackground", "slide.setHidden", "slide.setTransition", "slide.setHeld"]);
const MAX_NOTES = 20000;

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function assertNoFunctions(v: unknown, where: string): string | null {
  if (typeof v === "function") return `${where}: functions are not commands`;
  if (Array.isArray(v)) {
    for (let i = 0; i < v.length; i++) {
      const bad = assertNoFunctions(v[i], `${where}[${i}]`);
      if (bad) return bad;
    }
  } else if (isRecord(v)) {
    for (const k of Object.keys(v)) {
      const bad = assertNoFunctions(v[k], `${where}.${k}`);
      if (bad) return bad;
    }
  }
  return null;
}

function num(v: unknown): v is number {
  return typeof v === "number" && Number.isFinite(v);
}

function idStr(v: unknown): v is string {
  return typeof v === "string" && v.length > 0 && v.length <= 200;
}

// Shape validation for one placed op. Untrusted runtime payloads
// fail here with field-level reasons, never inside apply.
function checkOp(placed: unknown): string | null {
  if (!isRecord(placed)) return "op must be an object";
  const { slideId, op } = placed;
  if (!isRecord(op) || typeof op.type !== "string") return "op.type must be a string";
  if (ELEMENT_TYPES.has(op.type) && !idStr(slideId)) return `${op.type} requires a slideId`;
  if (SLIDE_TYPES.has(op.type) && slideId !== null) return `${op.type} takes no slideId`;
  if (op.type.startsWith("citation.") && !idStr(slideId)) return "citation operation requires a slideId";
  const fn = assertNoFunctions(op, "op");
  if (fn) return fn;
  switch (op.type) {
    case "citation.put":
      if (!isRecord(op.citation) || !["add", "replace"].includes(op.mode as string) || Object.keys(op).some(k => !["type", "mode", "citation"].includes(k))) return "invalid citation put";
      return null;
    case "citation.remove":
      if (!idStr(op.id) || Object.keys(op).some(k => !["type", "id"].includes(k))) return "invalid citation removal";
      return null;
    case "element.move":
      if (!idStr(op.id) || !num(op.x) || !num(op.y)) return "element.move needs id, finite x/y";
      return null;
    case "element.resize":
      if (!idStr(op.id) || !num(op.w) || !num(op.h) || op.w <= 0 || op.h <= 0) {
        return "element.resize needs id and positive w/h";
      }
      return null;
    case "element.reorder":
      if (!idStr(op.id) || !Number.isInteger(op.toIndex) || (op.toIndex as number) < 0) {
        return "element.reorder needs id and a non-negative toIndex";
      }
      return null;
    case "element.setLook": {
      if (!idStr(op.id) || !isRecord(op.look)) return "element.setLook needs id and a look object";
      const look = op.look, given = Object.keys(look).filter((k) => look[k] !== undefined);
      const hex = (v: unknown): boolean => typeof v === "string" && /^[0-9A-Fa-f]{6}$/.test(v);
      if (!given.length) return "element.setLook needs something to change";
      for (const k of given) {
        const v = look[k];
        const fine = k === "opacity" ? num(v) && v >= 0.05 && v <= 1
          : k === "shadow" ? v === true
            : k === "entrance" ? isEntrance(v)
            : k === "colors" ? Array.isArray(v) && v.length > 0 && v.length <= 12 && v.every(hex)
              : (TABLE_COLOURS as readonly string[]).includes(k) ? hex(v) : false;
        if (v === null ? !["opacity", "shadow", "entrance", "colors", ...TABLE_COLOURS].includes(k) : !fine) return `element.setLook cannot set ${k} to that`;
      }
      return null;
    }
    case "element.setRotation":
      if (!idStr(op.id) || !num(op.rotation)) return "element.setRotation needs id and a finite rotation";
      return null;
    case "element.setLocked":
      if (!idStr(op.id) || typeof op.locked !== "boolean") {
        return "element.setLocked needs id and a locked boolean";
      }
      return null;
    case "element.setVisibility":
      if (!idStr(op.id) || typeof op.hidden !== "boolean") {
        return "element.setVisibility needs id and a hidden boolean";
      }
      return null;
    case "element.setGeometry": {
      if (!idStr(op.id) || !num(op.x) || !num(op.y) || !num(op.w) || !num(op.h)) {
        return "element.setGeometry needs id and finite x/y/w/h";
      }
      if (op.w <= 0 || op.h <= 0) return "element.setGeometry needs positive w/h";
      return null;
    }
    case "element.setStyle": {
      if (!idStr(op.id) || !isRecord(op.style)) return "element.setStyle needs id and a style object";
      const { fill, stroke, strokeWidth, icon } = op.style as Record<string, unknown>;
      if (fill === undefined && stroke === undefined && strokeWidth === undefined && icon === undefined) {
        return "element.setStyle needs at least one of fill, stroke, strokeWidth, icon";
      }
      if (icon !== undefined && (typeof icon !== "string" || icon.length > 40 || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(icon))) {
        return "element.setStyle icon must be the name of an icon";
      }
      const hex = /^[0-9A-Fa-f]{6}$/;
      const hexOrNull = (v: unknown): boolean => v === null || (typeof v === "string" && hex.test(v));
      if (fill !== undefined && !hexOrNull(fill)) {
        return "element.setStyle fill must be a 6-digit hex color or null";
      }
      if (stroke !== undefined && !hexOrNull(stroke)) {
        return "element.setStyle stroke must be a 6-digit hex color or null";
      }
      if (strokeWidth !== undefined && strokeWidth !== null && (typeof strokeWidth !== "number" || !Number.isFinite(strokeWidth) || strokeWidth < 0)) {
        return "element.setStyle strokeWidth must be a finite number >= 0 or null";
      }
      return null;
    }
    case "element.setTextStyle": {
      // Restore-shape inverse (audit/replay): paragraphs wholesale,
      // no style patch. Branches before style validation because the
      // inverse carries no style key.
      if ("paragraphs" in (op as Record<string, unknown>)) {
        if (!idStr(op.id) || !Array.isArray((op as { paragraphs: unknown }).paragraphs)) {
          return "element.setTextStyle restore needs id and a paragraphs array";
        }
        return null;
      }
      if (!idStr(op.id) || !isRecord(op.style)) return "element.setTextStyle needs id and a style object";
      if (op.paragraphIndex !== undefined && (!Number.isInteger(op.paragraphIndex) || (op.paragraphIndex as number) < 0)) {
        return "element.setTextStyle paragraphIndex must be a non-negative integer";
      }
      const wrong = textStyleError(op.style as Record<string, unknown>);
      if (wrong) return `element.setTextStyle ${wrong}`;
      if (op.range !== undefined) {
        const r = op.range as Record<string, unknown>;
        if (op.paragraphIndex === undefined) return "element.setTextStyle range needs a paragraphIndex";
        if (!isRecord(r) || !Number.isInteger(r.start) || !Number.isInteger(r.end) || (r.start as number) < 0 || (r.end as number) <= (r.start as number)) {
          return "element.setTextStyle range needs integer start < end";
        }
        const { align, list } = op.style as Record<string, unknown>;
        if (align !== undefined || list !== undefined) return "element.setTextStyle align and list apply to whole paragraphs, not a range";
      }
      return null;
    }
    case "element.setChartData": {
      // Restore-shape inverse (audit/replay): priorChart wholesale.
      // Branches before payload validation because the inverse
      // carries no chart key. Shape-validated here; semantic rules
      // (length agreement, pie gate) run in applyCommand like any
      // payload (§11).
      if ("priorChart" in (op as Record<string, unknown>)) {
        const prior = (op as { priorChart: unknown }).priorChart;
        if (!idStr(op.id) || !isRecord(prior)) {
          return "element.setChartData restore needs id and a priorChart object";
        }
        const pc = prior as Record<string, unknown>;
        if (typeof pc.chartKind !== "string" || !(CHART_KINDS as readonly string[]).includes(pc.chartKind)) {
          return "element.setChartData restore needs a supported chartKind";
        }
        if (!Array.isArray(pc.categories) || (pc.categories as unknown[]).some((c) => typeof c !== "string")) {
          return "element.setChartData restore needs string categories";
        }
        if (!Array.isArray(pc.series)) {
          return "element.setChartData restore needs a series array";
        }
        for (const s of pc.series as Record<string, unknown>[]) {
          if (!isRecord(s) || typeof s.name !== "string" || !Array.isArray(s.values)) {
            return "element.setChartData restore needs named series with values arrays";
          }
          for (const v of s.values as unknown[]) {
            if (typeof v !== "number" || !Number.isFinite(v)) {
              return "element.setChartData restore carries a non-finite value";
            }
          }
        }
        return null;
      }
      if (!idStr(op.id) || !isRecord(op.chart)) return "element.setChartData needs id and a chart object";
      const { chartKind, categories, series } = op.chart as Record<string, unknown>;
      if (chartKind === undefined && categories === undefined && series === undefined) {
        return "element.setChartData needs at least one of chartKind, categories, series";
      }
      if (chartKind !== undefined && !(CHART_KINDS as readonly string[]).includes(chartKind as string)) {
        return "element.setChartData chartKind must be a supported kind";
      }
      if (categories !== undefined) {
        if (!Array.isArray(categories) || categories.length === 0) {
          return "element.setChartData categories must be a non-empty array";
        }
        for (const c of categories) {
          if (typeof c !== "string") return "element.setChartData categories must be strings";
        }
      }
      if (series !== undefined) {
        if (!Array.isArray(series) || series.length === 0) {
          return "element.setChartData series must be a non-empty array";
        }
        for (const s of series) {
          if (!isRecord(s) || typeof s.name !== "string" || s.name.trim().length === 0) {
            return "element.setChartData every series needs a non-empty name";
          }
          if (!Array.isArray(s.values)) return `element.setChartData series "${s.name}" needs a values array`;
          for (const v of s.values) {
            if (typeof v !== "number" || !Number.isFinite(v)) {
              return `element.setChartData series "${s.name}" carries a non-finite value`;
            }
          }
        }
      }
      return null;
    }
    case "element.setTableData": {
      // Restore-shape inverse (audit/replay): priorRows wholesale.
      // Branches first like the chart restore; rectangularity runs
      // in applyCommand for both paths (§11).
      if ("priorRows" in (op as Record<string, unknown>)) {
        const rows = (op as { priorRows: unknown }).priorRows;
        if (!idStr(op.id) || !Array.isArray(rows)) {
          return "element.setTableData restore needs id and a priorRows array";
        }
        for (const row of rows) {
          if (!Array.isArray(row)) return "element.setTableData restore needs row arrays";
          for (const cell of row) {
            if (typeof cell !== "string") return "element.setTableData restore needs string cells";
          }
        }
        return null;
      }
      if (!idStr(op.id) || !isRecord(op.table) || !Array.isArray(op.table.rows)) {
        return "element.setTableData needs id and a table object with a rows array";
      }
      for (const row of op.table.rows) {
        if (!Array.isArray(row)) return "element.setTableData rows must be row arrays";
        for (const cell of row) {
          if (typeof cell !== "string") return "element.setTableData cells must be strings — nothing is coerced";
        }
      }
      return null;
    }
    case "element.setImage": {
      const image = "priorImage" in (op as Record<string, unknown>) ? (op as { priorImage: unknown }).priorImage : (op as { image?: unknown }).image;
      if (!idStr(op.id) || !isRecord(image) || typeof image.src !== "string") return "element.setImage needs id and an image with a src";
      const wrong = pictureError(image);
      if (wrong) return `element.setImage ${wrong}`;
      if (!("priorImage" in (op as Record<string, unknown>)) && !image.src) return "element.setImage needs a picture";
      return null;
    }
    case "element.updateText":
      if (!idStr(op.id) || !Array.isArray(op.paragraphs) || op.paragraphs.length === 0) {
        return "element.updateText needs id and a non-empty paragraphs array";
      }
      for (const p of op.paragraphs) {
        if (!isRecord(p) || !Array.isArray(p.runs)) return "element.updateText paragraphs need runs arrays";
      }
      return null;
    case "element.add": {
      if (!isRecord(op.element) || typeof op.element.kind !== "string" || !num(op.element.x) || !num(op.element.y) || !num(op.element.w) || !num(op.element.h)) {
        return "element.add needs an element with kind and finite x/y/w/h";
      }
      if (op.element.w <= 0 || op.element.h <= 0) return "element.add needs positive w/h";
      if (op.index !== undefined && (!Number.isInteger(op.index) || (op.index as number) < 0)) {
        return "element.add index must be a non-negative integer";
      }
      return null;
    }
    case "element.delete":
      if (!idStr(op.id)) return "element.delete needs id";
      return null;
    case "slide.insert":
      if (!isRecord(op.scene)) return "slide.insert needs a scene";
      if (op.index !== undefined && (!Number.isInteger(op.index) || (op.index as number) < 0)) {
        return "slide.insert index must be a non-negative integer";
      }
      return null;
    case "slide.delete":
    case "slide.duplicate":
      if (!idStr(op.id)) return `${op.type} needs id`;
      return null;
    case "slide.setLayoutState":
      if (!idStr(op.id)) return "slide.setLayoutState needs id";
      if (!["managed", "customized", "detached"].includes((op as { layoutState: string }).layoutState)) {
        return "slide.setLayoutState needs a known layout state";
      }
      return null;
    case "slide.reorder":
      if (!idStr(op.id) || !Number.isInteger(op.toIndex) || (op.toIndex as number) < 0) {
        return "slide.reorder needs id and a non-negative toIndex";
      }
      return null;
    case "slide.setNotes":
      if (!idStr(op.id) || typeof op.notes !== "string" || op.notes.length > MAX_NOTES) {
        return `slide.setNotes needs id and notes of at most ${MAX_NOTES} characters`;
      }
      if (op.edited !== undefined && typeof op.edited !== "boolean") return "slide.setNotes edited must be a boolean";
      if (Object.keys(op).some((k) => !["type", "id", "notes", "edited"].includes(k))) return "slide.setNotes has unknown fields";
      return null;
    case "slide.setBackground":
      if (!idStr(op.id) || !isRecord(op.background)) return "slide.setBackground needs id and a background";
      if (op.edited !== undefined && typeof op.edited !== "boolean") return "slide.setBackground edited must be a boolean";
      if (Object.keys(op).some((k) => !["type", "id", "background", "edited"].includes(k))) return "slide.setBackground has unknown fields";
      return null;
    case "slide.setHidden":
      if (!idStr(op.id) || typeof op.hidden !== "boolean") return "slide.setHidden needs id and hidden";
      if (Object.keys(op).some((k) => !["type", "id", "hidden"].includes(k))) return "slide.setHidden has unknown fields";
      return null;
    case "slide.setTransition":
      if (!idStr(op.id) || !(op.transition === null || (TRANSITIONS as readonly unknown[]).includes(op.transition))) return "slide.setTransition needs id and a transition or null";
      if (Object.keys(op).some((k) => !["type", "id", "transition"].includes(k))) return "slide.setTransition has unknown fields";
      return null;
    case "slide.setHeld":
      if (!idStr(op.id) || !Array.isArray(op.held)) return "slide.setHeld needs id and a list";
      if (Object.keys(op).some((k) => !["type", "id", "held"].includes(k))) return "slide.setHeld has unknown fields";
      return null;
    default:
      return `unknown op type ${(op as { type: string }).type}`;
  }
}

function checkEnvelope(env: unknown): string | null {
  if (!isRecord(env)) return "envelope must be an object";
  if (!idStr(env.id)) return "envelope id must be a non-empty string";
  if (!Number.isInteger(env.baseRevision) || (env.baseRevision as number) < 0) {
    return "baseRevision must be a non-negative integer";
  }
  if (env.actor !== "human" && env.actor !== "agent") return 'actor must be "human" or "agent"';
  if (env.agentId !== undefined && !idStr(env.agentId)) return "agentId must be a non-empty string";
  return checkOp(env);
}

function checkBatch(env: unknown): string | null {
  if (!isRecord(env)) return "batch must be an object";
  if (!idStr(env.id)) return "batch id must be a non-empty string";
  if (!Number.isInteger(env.baseRevision) || (env.baseRevision as number) < 0) {
    return "baseRevision must be a non-negative integer";
  }
  if (env.actor !== "human" && env.actor !== "agent") return 'actor must be "human" or "agent"';
  if (env.agentId !== undefined && !idStr(env.agentId)) return "agentId must be a non-empty string";
  if (!Array.isArray(env.ops)) return "batch ops must be an array";
  for (let i = 0; i < env.ops.length; i++) {
    const bad = checkOp(env.ops[i]);
    if (bad) return `ops[${i}]: ${bad}`;
  }
  return null;
}

function walkIds(els: SceneElement[], out: string[] = []): string[] {
  for (const el of els ?? []) {
    out.push(el.id);
    walkIds(el.group?.children ?? [], out);
  }
  return out;
}

// D1 regeneration tombstone for a deleted element: compiler-owned
// deletions record suppression intent (id + ref for audit);
// human-added deletions (human provenance, no semantic ref) record
// nothing — there is no compiler content to resurrect. Moved or
// reworded compiler elements keep their semanticRef, so they
// suppress correctly. Matching at regeneration is by exact element
// ID only. Locked elements never reach here (rejected earlier).
function deletionTombstone(el: SceneElement | null): { id: string; semanticRef?: string } | null {
  if (!el) return null;
  // A header or an emblem somebody unlocked is still the compiler's to draw.
  if (el.provenance === "human" && !el.semanticRef && !el.id.includes(":chrome:")) return null;
  const tombstone: { id: string; semanticRef?: string } = { id: el.id };
  if (el.semanticRef) tombstone.semanticRef = el.semanticRef;
  return tombstone;
}

function fail(code: EngineCode, message: string, extra: Partial<EngineFailure> = {}): EngineFailure {
  return { ok: false, code, message, ...extra };
}

// A placed op that cannot change anything is skipped before apply:
// applyCommand marks ownership unconditionally, so post-hoc
// comparison alone would never observe a no-op. Slide ops always
// run (the post-compare backstop still catches identity reorders).
function isEffectiveOp(scenes: SlideScene[], placed: PlacedOp): boolean {
  const { slideId, op } = placed;
  if (ELEMENT_TYPES.has((op as { type: string }).type)) {
    const slide = scenes.find((s) => s.id === slideId);
    if (!slide) return true;
    const el = findElement(slide, (op as { id: string }).id);
    if (!el) return true;
    switch ((op as { type: string }).type) {
      case "element.move": {
        const { x, y } = op as { x: number; y: number };
        return el.x !== x || el.y !== y;
      }
      case "element.resize": {
        const { w, h } = op as { w: number; h: number };
        return el.w !== w || el.h !== h;
      }
      case "element.reorder": {
        // Effective unless already parked at the clamped target.
        // Nested targets always run so apply can refuse them
        // explicitly instead of vanishing as no-ops.
        const { toIndex } = op as { toIndex: number };
        const from = slide.elements.findIndex((e) => e.id === (op as { id: string }).id);
        if (from < 0) return true;
        return from !== Math.max(0, Math.min(toIndex, slide.elements.length - 1));
      }
      case "element.setRotation": {
        const { rotation } = op as { rotation: number };
        return (el.rotation ?? 0) !== rotation;
      }
      case "element.setLocked": {
        const { locked } = op as { locked: boolean };
        return (el.locked === true) !== locked;
      }
      case "element.setVisibility": {
        const { hidden } = op as { hidden: boolean };
        return (el.hidden === true) !== hidden;
      }
      case "element.setGeometry": {
        const { x, y, w, h } = op as { x: number; y: number; w: number; h: number };
        return el.x !== x || el.y !== y || el.w !== w || el.h !== h;
      }
      case "element.setStyle": {
        // Only mentioned keys count: unmentioned keys ride along, so
        // they can never make the op effective. null clears, so it is
        // effective exactly when the key is currently present.
        const { style } = op as { style: { fill?: string | null; stroke?: string | null; strokeWidth?: number | null; icon?: string } };
        const cur = (el as { shape?: { fill?: string; stroke?: string; strokeWidth?: number; icon?: string } }).shape ?? {};
        return (["fill", "stroke", "strokeWidth", "icon"] as const).some((k) => {
          const v = style[k];
          if (v === undefined) return false;
          if (v === null) return cur[k] !== undefined;
          return cur[k] !== v;
        });
      }
      case "element.updateText": {
        const { paragraphs } = op as { paragraphs: unknown };
        return JSON.stringify(el.paragraphs ?? null) !== JSON.stringify(paragraphs ?? null);
      }
      case "element.setChartData": {
        // Restore-shape inverses always run (audit/replay path).
        if ("priorChart" in (op as Record<string, unknown>)) return true;
        const cur = (el as { chart?: { chartKind?: string; categories?: string[]; series?: { name: string; values: number[] }[] } }).chart;
        if (!cur) return true;
        const { chart } = op as { chart: { chartKind?: string; categories?: string[]; series?: { name: string; values: number[] }[] } };
        if (chart.chartKind !== undefined && cur.chartKind !== chart.chartKind) return true;
        if (chart.categories !== undefined && JSON.stringify(cur.categories ?? []) !== JSON.stringify(chart.categories)) return true;
        if (chart.series !== undefined && JSON.stringify(cur.series ?? []) !== JSON.stringify(chart.series)) return true;
        return false;
      }
      case "element.setTableData": {
        // Restore-shape inverses always run (audit/replay path).
        if ("priorRows" in (op as Record<string, unknown>)) return true;
        const cur = (el as { table?: { rows?: string[][] } }).table?.rows;
        const rows = (op as { table?: { rows?: string[][] } }).table?.rows;
        return JSON.stringify(cur ?? null) !== JSON.stringify(rows ?? null);
      }
      case "element.setImage":
        if ("priorImage" in (op as Record<string, unknown>)) return true;
        return JSON.stringify((el as { image?: unknown }).image ?? null) !== JSON.stringify((op as { image?: unknown }).image ?? null);
      case "element.setTextStyle": {
        // Restore-shape inverses always run (audit/replay path).
        if ("paragraphs" in (op as Record<string, unknown>)) return true;
        // Effective exactly when the patched paragraphs differ (absence
        // vs explicit false matters, weight >= 600, so compare raw).
        const paras = (el as { paragraphs?: Paragraph[] }).paragraphs ?? [];
        try {
          return JSON.stringify(styleParagraphs(paras, op as never)) !== JSON.stringify(paras);
        } catch { return true; }
      }
      default:
        return true;
    }
  }
  return true;
}

// Apply one placed op to a WORKING scenes array (cloned by the
// caller). Returns the inverse placed op. Throws EngineFailure-
// shaped Errors — caught at the transaction boundary, never
// leaking partial state.
function runPlaced(scenes: SlideScene[], placed: PlacedOp): PlacedOp {
  const { slideId, op } = placed;
  const reject = (code: EngineCode, message: string): never => {
    throw { ok: false, code, message } as EngineFailure;
  };
  if (op.type === "citation.put" || op.type === "citation.remove") {
    const scene = scenes.find(s => s.id === slideId);
    if (!scene) return reject("unknown-slide", "Citation scene is unavailable.");
    const id = op.type === "citation.put" ? op.citation.id : op.id;
    const at = (scene.citations ?? []).findIndex(c => c.id === id);
    if (op.type === "citation.remove") {
      if (at < 0) return reject("op-rejected", "Citation is unavailable.");
      const prior = scene.citations![at];
      scene.citations!.splice(at, 1);
      if (!scene.citations!.length) delete scene.citations;
      return { slideId, op: { type: "citation.put", mode: "add", citation: prior } };
    }
    if ((op.mode === "add") !== (at < 0)) return reject("op-rejected", "Citation mode does not match saved metadata.");
    if (!op.citation.target || op.citation.target.slideId !== scene.id) return reject("op-rejected", "Citation target scope is unavailable.");
    const observed = indexCitationTargets([scene], [op.citation.target], true)[0];
    if (observed.status !== "present") return reject("op-rejected", "Citation target is unavailable or ambiguous.");
    if (observed.blocked) return reject("locked", "Citation target is protected.");
    const prior = at < 0 ? null : scene.citations![at];
    if (prior && sameCitationValue(prior, op.citation)) return { slideId, op: { type: "citation.put", mode: "replace", citation: prior } };
    scene.citations ??= [];
    if (at < 0) scene.citations.push(structuredClone(op.citation));
    else scene.citations[at] = structuredClone(op.citation);
    return { slideId, op: prior ? { type: "citation.put", mode: "replace", citation: prior } : { type: "citation.remove", id } };
  }
  if (ELEMENT_TYPES.has((op as { type: string }).type)) {
    const i = scenes.findIndex((s) => s.id === slideId);
    if (i < 0) reject("unknown-slide", `unknown slide ${slideId}`);
    const el = findElement(scenes[i], (op as { id: string }).id);
    if (!el && (op as { type: string }).type !== "element.add") reject("unknown-element", `unknown element ${(op as { id: string }).id}`);
    // The lock toggle is the escape hatch and stays reachable on
    // locked elements. Every other element op freezes.
    if (el?.locked && (op as { type: string }).type !== "element.setLocked") {
      reject("locked", `element ${el.id} is locked`);
    }
    if ((op as { type: string }).type === "element.add") {
      const input = (op as { element: SceneElement }).element;
      if (input.id && walkIds(scenes[i].elements).includes(input.id)) {
        reject("op-rejected", `element id ${input.id} already exists`);
      }
    }
    try {
      const inverse = applyCommand(scenes[i], structuredClone(op) as DeckCommand);
      // Tombstone recording rides the same working clone, so batch
      // atomicity covers it: a rolled-back batch leaves neither the
      // deletion nor its suppression behind. Undo/redo restore the
      // recorded slide images, which include the tombstone list.
      if ((op as { type: string }).type === "element.delete") {
        const tombstone = deletionTombstone(el);
        if (tombstone && !scenes[i].suppressed?.some((t) => t.id === tombstone.id)) {
          scenes[i].suppressed = [...(scenes[i].suppressed ?? []), tombstone];
        }
      }
      return { slideId, op: inverse };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      if (/locked/.test(message)) reject("locked", message);
      if (/unknown element/.test(message)) reject("unknown-element", message);
      reject("op-rejected", message);
    }
  }
  // Deck-level ops reuse the pure slide functions; the engine
  // synthesizes the inverses those functions do not return.
  switch ((op as { type: string }).type) {
    case "slide.insert": {
      const { scene, index } = op as { scene: SlideScene; index?: number };
      if (scenes.some((s) => s.id === scene.id)) reject("op-rejected", `slide id ${scene.id} already exists`);
      const at = index === undefined ? scenes.length : Math.min(index, scenes.length);
      const next = insertScene(scenes, structuredClone(scene), at);
      scenes.length = 0;
      scenes.push(...next);
      return { slideId: null, op: { type: "slide.delete", id: scene.id } };
    }
    case "slide.delete": {
      const { id } = op as { id: string };
      const i = scenes.findIndex((s) => s.id === id);
      if (i < 0) reject("unknown-slide", `unknown slide ${id}`);
      let removed: SlideScene | null = null;
      try {
        removed = structuredClone(scenes[i]);
        const next = deleteScene(scenes, id);
        scenes.length = 0;
        scenes.push(...next);
      } catch (err) {
        reject("op-rejected", err instanceof Error ? err.message : String(err));
      }
      if (!removed) reject("op-rejected", `could not remove slide ${id}`);
      return { slideId: null, op: { type: "slide.insert", scene: removed as SlideScene, index: i } };
    }
    case "slide.duplicate": {
      const { id } = op as { id: string };
      if (!scenes.some((s) => s.id === id)) reject("unknown-slide", `unknown slide ${id}`);
      // Uniqueness lives in duplicateScene (derooted counter over
      // the live deck), so repeats never collide — the old
      // `-copy`-taken rejection is gone with the shallow remap.
      const { scenes: next, id: newId } = duplicateScene(scenes, id);
      scenes.length = 0;
      scenes.push(...next);
      return { slideId: null, op: { type: "slide.delete", id: newId } };
    }
    case "slide.setLayoutState": {
      const { id, layoutState } = op as { id: string; layoutState: SlideScene["layoutState"] };
      const i = scenes.findIndex((s) => s.id === id);
      if (i < 0) reject("unknown-slide", `unknown slide ${id}`);
      const prev = scenes[i].layoutState;
      const next = setSlideLayoutState(scenes, id, layoutState);
      scenes.length = 0;
      scenes.push(...next);
      return { slideId: null, op: { type: "slide.setLayoutState", id, layoutState: prev } };
    }
    case "slide.setNotes": {
      const { id, notes, edited } = op as { id: string; notes: string; edited?: boolean };
      const i = scenes.findIndex((s) => s.id === id);
      if (i < 0) reject("unknown-slide", `unknown slide ${id}`);
      const prev = scenes[i];
      const next: SlideScene = { ...prev, notesEdited: edited ?? true };
      if (notes) next.notes = notes;
      else delete next.notes;
      if (!next.notesEdited) delete next.notesEdited;
      scenes[i] = next;
      return { slideId: null, op: { type: "slide.setNotes", id, notes: prev.notes ?? "", edited: prev.notesEdited === true } };
    }
    case "slide.setBackground": {
      const { id, background, edited } = op as { id: string; background: SlideScene["background"]; edited?: boolean };
      const i = scenes.findIndex((s) => s.id === id);
      if (i < 0) reject("unknown-slide", `unknown slide ${id}`);
      const prev = scenes[i];
      const next: SlideScene = { ...prev, background: structuredClone(background), backgroundEdited: edited ?? true };
      if (!next.backgroundEdited) delete next.backgroundEdited;
      scenes[i] = next;
      return { slideId: null, op: { type: "slide.setBackground", id, background: prev.background, edited: prev.backgroundEdited === true } };
    }
    case "slide.setTransition": {
      const { id, transition } = op as { id: string; transition: Transition | null };
      const i = scenes.findIndex((s) => s.id === id);
      if (i < 0) reject("unknown-slide", `unknown slide ${id}`);
      const { transition: before, ...rest } = scenes[i];
      scenes[i] = transition ? { ...rest, transition } : rest;
      return { slideId: null, op: { type: "slide.setTransition", id, transition: before ?? null } };
    }
    case "slide.setHeld": {
      const { id, held } = op as { id: string; held: NonNullable<SlideScene["held"]> };
      const i = scenes.findIndex((s) => s.id === id);
      if (i < 0) reject("unknown-slide", `unknown slide ${id}`);
      const prev = scenes[i];
      const next: SlideScene = { ...prev };
      if (held.length) next.held = structuredClone(held);
      else delete next.held;
      scenes[i] = next;
      return { slideId: null, op: { type: "slide.setHeld", id, held: prev.held ?? [] } };
    }
    case "slide.setHidden": {
      const { id, hidden } = op as { id: string; hidden: boolean };
      const i = scenes.findIndex((s) => s.id === id);
      if (i < 0) reject("unknown-slide", `unknown slide ${id}`);
      const prev = scenes[i];
      const next: SlideScene = { ...prev, hidden };
      if (!hidden) delete next.hidden;
      scenes[i] = next;
      return { slideId: null, op: { type: "slide.setHidden", id, hidden: prev.hidden === true } };
    }
    case "slide.reorder": {
      const { id, toIndex } = op as { id: string; toIndex: number };
      const from = scenes.findIndex((s) => s.id === id);
      if (from < 0) reject("unknown-slide", `unknown slide ${id}`);
      const next = reorderScene(scenes, id, toIndex);
      scenes.length = 0;
      scenes.push(...next);
      return { slideId: null, op: { type: "slide.reorder", id, toIndex: from } };
    }
    default:
      reject("bad-envelope", `unknown op type ${(op as { type: string }).type}`);
  }
  // Unreachable: every branch above returns or rejects (never).
  // Present so strict TS accepts the function shape.
  throw { ok: false, code: "bad-envelope", message: "unreachable" } as EngineFailure;
}

async function validateWorking(scenes: SlideScene[]): Promise<string | null> {
  const ids = new Set<string>();
  for (const s of scenes) {
    if (ids.has(s.id)) return `duplicate slide id ${s.id}`;
    ids.add(s.id);
    const verdict = await validateScene(s);
    if (!verdict.ok) return `slide ${s.id}: ${verdict.errors.join("; ")}`;
  }
  return citationMetadataError(scenes);
}

export interface EditorHandle {
  snapshot(): { scenes: SlideScene[]; revision: number };
  status(): { revision: number; canUndo: boolean; canRedo: boolean; historyLength: number };
  log(): { envelopeId: string; actor: string; baseRevision: number; resultingRevision: number; ops: number }[];
  apply(envelope: CommandEnvelope): Promise<EngineResult>;
  applyBatch(batch: BatchEnvelope): Promise<EngineResult>;
  undo(): Promise<EngineResult>;
  redo(): Promise<EngineResult>;
}

function freeze<T>(v: T): T {
  if (v && typeof v === "object") {
    for (const k of Object.keys(v)) freeze((v as Record<string, unknown>)[k]);
    Object.freeze(v);
  }
  return v;
}

export async function createDocument(scenes: SlideScene[]): Promise<EditorHandle> {
  const input = structuredClone(scenes);
  const failSeed = (message: string): never => {
    const err = new Error(message) as Error & { code: EngineCode };
    err.code = "bad-envelope";
    throw err;
  };
  if (!Array.isArray(input) || input.length === 0) failSeed("a document needs at least one slide");
  const bad = await validateWorking(input);
  if (bad) failSeed(`invalid seed scenes: ${bad}`);
  const state: EngineState = { scenes: input, revision: 0, history: [], redo: [], appliedIds: new Set() };

  // One serialized transaction boundary for every revision- or
  // history-changing operation (apply, batch, undo, redo). Jobs run
  // strictly FIFO: a job's revision and duplicate checks execute
  // when its turn starts, against authoritative state — never
  // beforehand — so two concurrent callers cannot both pass a
  // stale check. The tail swallows settlements so a failed job
  // never poisons the queue; domain failures return EngineResult,
  // and an unexpected throw propagates to its own caller only.
  let tail: Promise<void> = Promise.resolve();
  function serialize<T>(job: () => Promise<T>): Promise<T> {
    const run = tail.then(job, job);
    tail = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  }

  function commit(entry: HistoryEntry): EngineOk {
    state.revision = entry.resultingRevision;
    state.history.push(entry);
    if (state.history.length > MAX_HISTORY) state.history.shift();
    state.redo = [];
    state.appliedIds.add(entry.envelopeId);
    return { ok: true, revision: state.revision };
  }

  // One transaction over cloned state: validate everything, then
  // swap the scenes reference. The committed array is never
  // mutated in place afterwards — later transactions clone from
  // it again — so earlier snapshots stay intact.
  async function transact(
    envelopeId: string, actor: "human" | "agent", agentId: string | undefined,
    baseRevision: number, forwards: PlacedOp[],
  ): Promise<EngineResult> {
    if (actor === "agent" && forwards.some(({ op }) => op.type.startsWith("citation.") ||
        (op.type === "slide.insert" && (op.scene.citations?.length ?? 0) > 0))) {
      return fail("op-rejected", "Agent payloads cannot supply citation metadata.");
    }
    const working = structuredClone(state.scenes);
    const inverses: PlacedOp[] = [];
    const effective = forwards.filter((placed) => isEffectiveOp(working, placed));
    if (effective.length === 0) return { ok: true, revision: state.revision, noop: true };
    try {
      for (const placed of effective) {
        inverses.push(runPlaced(working, structuredClone(placed)));
      }
    } catch (err) {
      const failure = err as EngineFailure;
      return fail(failure.code ?? "op-rejected", failure.message ?? String(err));
    }
    const bad = await validateWorking(working);
    if (bad) return fail("invalid-result", bad);
    if (JSON.stringify(working) === JSON.stringify(state.scenes)) {
      return { ok: true, revision: state.revision, noop: true };
    }
    const deckWide = effective.some((placed) => SLIDE_TYPES.has((placed.op as { type: string }).type));
    const imageOf = (source: SlideScene[], id: string | null): SlideImage | null => {
      if (id === null) return null;
      const found = source.find((s) => s.id === id);
      return found ? { id, scene: structuredClone(found) } : null;
    };
    const touched = (source: SlideScene[]): SlideImage[] => {
      if (deckWide) return structuredClone(source).map((scene) => ({ id: scene.id, scene }));
      const ids = effective.map((placed) => placed.slideId).filter((id, i, all) => id !== null && all.indexOf(id) === i);
      const out: SlideImage[] = [];
      for (const id of ids) {
        const img = imageOf(source, id);
        if (img) out.push(img);
      }
      return out;
    };
    const before = touched(state.scenes);
    const after = touched(working);
    state.scenes = working;
    return commit({
      envelopeId, actor, agentId, baseRevision,
      resultingRevision: state.revision + 1,
      forward: structuredClone(effective),
      inverse: inverses.reverse(),
      deckWide, before, after,
    });
  }

  // Restore stored state images onto a working copy: full-array
  // swap for deck-wide entries, per-slide replacement otherwise.
  // A missing slide id fails explicitly with history untouched —
  // reachable only through non-LIFO history surgery, which the
  // engine never performs, but the boundary stays total.
  function restoreImages(working: SlideScene[], images: SlideImage[], deckWide: boolean): string | null {
    if (deckWide) {
      working.length = 0;
      working.push(...structuredClone(images.map((img) => img.scene)));
      return null;
    }
    for (const img of images) {
      const i = working.findIndex((s) => s.id === img.id);
      if (i < 0) return `slide ${img.id} no longer present`;
      working[i] = structuredClone(img.scene);
    }
    return null;
  }

  return {
    snapshot() {
      return freeze(structuredClone({ scenes: state.scenes, revision: state.revision }));
    },
    status() {
      return {
        revision: state.revision,
        canUndo: state.history.length > 0,
        canRedo: state.redo.length > 0,
        historyLength: state.history.length,
      };
    },
    log() {
      return state.history.map((e) => ({
        envelopeId: e.envelopeId, actor: e.actor,
        baseRevision: e.baseRevision, resultingRevision: e.resultingRevision,
        ops: e.forward.length,
      }));
    },
    async apply(envelope: CommandEnvelope) {
      return serialize(async () => {
        const shape = checkEnvelope(envelope);
        if (shape) return fail("bad-envelope", shape);
        if (state.appliedIds.has(envelope.id)) {
          return fail("duplicate-id", `envelope ${envelope.id} already applied`);
        }
        if (envelope.baseRevision !== state.revision) {
          return fail("stale-revision", `base ${envelope.baseRevision} does not match revision ${state.revision}`, {
            expectedRevision: state.revision, actualRevision: envelope.baseRevision,
          });
        }
        return transact(envelope.id, envelope.actor, envelope.agentId, envelope.baseRevision, [
          { slideId: envelope.slideId, op: envelope.op },
        ]);
      });
    },
    async applyBatch(batch: BatchEnvelope) {
      return serialize(async () => {
        const shape = checkBatch(batch);
        if (shape) return fail("bad-envelope", shape);
        if (state.appliedIds.has(batch.id)) {
          return fail("duplicate-id", `envelope ${batch.id} already applied`);
        }
        if (batch.baseRevision !== state.revision) {
          return fail("stale-revision", `base ${batch.baseRevision} does not match revision ${state.revision}`, {
            expectedRevision: state.revision, actualRevision: batch.baseRevision,
          });
        }
        if (batch.ops.length === 0) return { ok: true, revision: state.revision, noop: true };
        return transact(batch.id, batch.actor, batch.agentId, batch.baseRevision, batch.ops.map((o) => ({ slideId: o.slideId, op: o.op })));
      });
    },
    async undo() {
      return serialize(async () => {
        const entry = state.history[state.history.length - 1];
        if (!entry) return fail("empty-history", "nothing to undo");
        const working = structuredClone(state.scenes);
        const missing = restoreImages(working, entry.before, entry.deckWide);
        if (missing) return fail("op-rejected", `undo failed: ${missing}`);
        const bad = await validateWorking(working);
        if (bad) return fail("invalid-result", `undo failed: ${bad}`);
        state.history.pop();
        state.scenes = working;
        state.revision += 1;
        state.redo.push(entry);
        return { ok: true, revision: state.revision };
      });
    },
    async redo() {
      return serialize(async () => {
        const entry = state.redo[state.redo.length - 1];
        if (!entry) return fail("empty-history", "nothing to redo");
        const working = structuredClone(state.scenes);
        const missing = restoreImages(working, entry.after, entry.deckWide);
        if (missing) return fail("op-rejected", `redo failed: ${missing}`);
        const bad = await validateWorking(working);
        if (bad) return fail("invalid-result", `redo failed: ${bad}`);
        state.redo.pop();
        state.scenes = working;
        state.revision += 1;
        state.history.push(entry);
        if (state.history.length > MAX_HISTORY) state.history.shift();
        return { ok: true, revision: state.revision };
      });
    },
  };
}

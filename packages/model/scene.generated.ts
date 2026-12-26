/* DO NOT EDIT — generated from packages/model/scene.schema.json by tools/v2-types.mjs.
 * JSON Schema is the source of truth; AJV owns runtime validation. */

/**
 * Layer C: editable scene graph. Source of truth for the browser editor and the PPTX exporter. Canonical units are inches on a 13.333x7.5 canvas.
 */
export interface SlideScene {
  id: string;
  width: 13.333;
  height: 7.5;
  background: {
    fill: string;
    /**
     * Theme-owned native dressing resolved by the compiler from DesignSystem. Projected behind all elements; never edited, never a ContentBlock carrier.
     */
    decor?: BackgroundDecor[];
    image?: BackgroundImage;
  };
  layoutState: "managed" | "customized" | "detached";
  /**
   * Slide-scoped regeneration tombstones: compiler element IDs deleted by human command. Regeneration skips fresh elements with these IDs instead of resurrecting them; matching is by exact element ID only, so renamed or genuinely new elements are never suppressed. Human-added deletions record nothing here.
   */
  suppressed?: {
    id: string;
    semanticRef?: string;
  }[];
  /**
   * @maxItems 128
   */
  citations?: CitationRecord[];
  recipeId?: string;
  /**
   * Which stored rewrite of this slide's content it was compiled from. Absent: the slide's original content.
   */
  contentVersion?: string;
  /**
   * Who presents this slide, named in its footer in place of the deck's own. Absent: the deck's.
   */
  presenter?: string;
  /**
   * The arrangement a person picked for a compiled slide. A recompile (a theme change) applies it to the slide's intent; absent means the compiler's own pick.
   */
  layoutChoice?: {
    relationship?: "comparison" | "sequence" | "cause-effect" | "cycle" | "hierarchy" | "part-whole";
    arrangement?: "tiers" | "radial" | "layers" | "funnel" | "pyramid" | "graph" | "quadrants" | "lanes" | "venn";
    flowDirection?: "across" | "down";
    /**
     * Where a picture stands, or that the slide has none.
     */
    picture?: "auto" | "left" | "right" | "top" | "none";
  };
  /**
   * Speaker notes for the presenter. Never drawn on the slide; exported as native PowerPoint notes.
   */
  notes?: string;
  /**
   * True once a human chose the background. Recompiling and restyling keep it.
   */
  backgroundEdited?: boolean;
  /**
   * Skipped when presenting; still in the deck and its export.
   */
  hidden?: boolean;
  /**
   * How this slide takes over from the one before it. Absent: at once.
   */
  transition?: "fade" | "push" | "wipe";
  /**
   * What this slide's words said before its making shortened them to fit, or left them out, until the person says what becomes of each. Never drawn or exported.
   *
   * @minItems 1
   * @maxItems 40
   */
  held?: [
    {
      id: string;
      /**
       * The shorter wording on the slide. Absent: a point that is not on it at all.
       */
      shown?: string;
      text: string;
      /**
       * True when words are missing; otherwise the slide says the same in fewer.
       */
      cut?: boolean;
    },
    ...{
      id: string;
      /**
       * The shorter wording on the slide. Absent: a point that is not on it at all.
       */
      shown?: string;
      text: string;
      /**
       * True when words are missing; otherwise the slide says the same in fewer.
       */
      cut?: boolean;
    }[]
  ];
  /**
   * True once a human set the notes. Regeneration keeps human notes instead of replacing them with the intent's.
   */
  notesEdited?: boolean;
  elements: SceneElement[];
}
export interface BackgroundDecor {
  shape: "rect" | "ellipse";
  x: number;
  y: number;
  w: number;
  h: number;
  fill: string;
  fillAlpha?: number;
  rotation?: number;
}
/**
 * Adapter-resolved decorative background asset (e.g. a rasterized theme plate). Opaque renderer-ready reference: data URIs embed portably, other adapters may supply blob-backed sources. Content stays native above it; the hash is the determinism proof and dedup key.
 */
export interface BackgroundImage {
  src: string;
  hash: string;
}
export interface CitationRecord {
  version: 1;
  id: string;
  target:
    | {
        kind: "slide";
        slideId: string;
      }
    | {
        kind: "element";
        slideId: string;
        elementId: string;
      };
  source: {
    projectId: string;
    id: string;
    generation: number;
  };
  anchor: {
    kind: "content-sha256-v1";
    digest: string;
  };
  locator?: {
    kind: "snippet-utf8-v1";
    startByte: number;
    endByte: number;
  };
}
export interface SceneElement {
  id: string;
  kind: "text" | "shape" | "image" | "line" | "chart" | "table" | "group";
  x: number;
  y: number;
  w: number;
  h: number;
  rotation?: number;
  opacity?: number;
  /**
   * One soft shadow, the same for everything that has one.
   */
  shadow?: boolean;
  /**
   * A person's choice that this comes in while presenting, instead of being there from the start.
   */
  entrance?: {
    effect: "fade" | "rise" | "wipe";
    /**
     * On a click, after the one before it, or together with it.
     */
    start: "click" | "after" | "with";
    order: number;
    /**
     * A text comes in one paragraph at a time.
     */
    lines?: true;
  };
  locked?: boolean;
  valign?: "top" | "middle" | "bottom";
  z: number;
  provenance: "compiler" | "agent" | "human" | "import";
  semanticRef?: string;
  customized?: boolean;
  /**
   * Human rewrote this element's authored content (text). Geometry ownership stays on `customized`; regeneration keeps human paragraphs when this is set and refreshes them from the compiler when it is not.
   */
  contentCustomized?: boolean;
  /**
   * Human restyled this shape's appearance (fill/stroke). Geometry ownership stays on `customized`, text on `contentCustomized`; regeneration keeps the human shape styling when this is set and refreshes it from the compiler when it is not.
   */
  styleCustomized?: boolean;
  /**
   * Human restyled this text's appearance (color/size/bold/italic). Wording ownership stays on `contentCustomized`, geometry on `customized`; regeneration keeps the human run appearance when this is set and refreshes wording from the compiler when content is not customized.
   */
  formatCustomized?: boolean;
  /**
   * Human edited this chart's data (categories, series values/names, chart kind). Geometry ownership stays on `customized`; regeneration keeps the human chart payload when this is set and refreshes it from the compiler when it is not. Label typography stays compiler-owned always.
   */
  dataCustomized?: boolean;
  /**
   * Human edited this table's cells (rows content and structure). Geometry ownership stays on `customized`; regeneration keeps the human matrix when this is set and refreshes it from the compiler when it is not. Header flag, layout, and typography stay compiler-owned always.
   */
  tableCustomized?: boolean;
  /**
   * Human hid this element in the editor. Hidden elements are preserved verbatim in the scene but omitted from browser and PowerPoint projections (never deleted, never rasterized); re-showing restores content, geometry, and draw order exactly.
   */
  hidden?: boolean;
  fitPolicy?: "wrap" | "one-line" | "stat";
  paragraphs?: Paragraph[];
  shape?: {
    form?:
      | "rect"
      | "roundRect"
      | "ellipse"
      | "triangle"
      | "rtTriangle"
      | "diamond"
      | "parallelogram"
      | "trapezoid"
      | "pentagon"
      | "hexagon"
      | "star5"
      | "heart"
      | "plus"
      | "rightArrow"
      | "leftRightArrow"
      | "chevron"
      | "homePlate"
      | "callout"
      | "straight"
      | "arrow"
      | "doubleArrow";
    /**
     * A line icon by name, drawn in the stroke colour in place of a form.
     */
    icon?: string;
    fill?: string;
    fillAlpha?: number;
    stroke?: string;
    strokeWidth?: number;
    strokeAlpha?: number;
  };
  image?: {
    src: string;
    alt?: string;
    /**
     * On an empty frame: where a picture that suits it can be seen. Goes when a picture is put in.
     */
    find?: {
      url: string;
      title?: string;
      by?: string;
      licence?: string;
      site?: string;
    };
    /**
     * cover fills the box and crops; contain shows the whole image inside it. Absent means cover.
     */
    fit?: "cover" | "contain";
    /**
     * The part of the picture a person kept, as fractions of it, with the picture's own width over height. Fills the box.
     */
    crop?: {
      x: number;
      y: number;
      w: number;
      h: number;
      ratio: number;
    };
    flipH?: boolean;
    flipV?: boolean;
    /**
     * Corner rounding as a share of half the shorter side.
     */
    radius?: number;
    stroke?: string;
    strokeWidth?: number;
  };
  line?: {
    x2: number;
    y2: number;
    stroke?: string;
    strokeWidth?: number;
  };
  chart?: {
    chartKind: "bar" | "hbar" | "stacked" | "line" | "area" | "pie" | "doughnut" | "scatter";
    categories: string[];
    series: {
      name: string;
      values: number[];
    }[];
    /**
     * Compiler-resolved series colours from the theme, one per series (per slice for pie and doughnut), repeating when there are fewer. Renderers project them verbatim.
     *
     * @minItems 1
     * @maxItems 12
     */
    colors?: [string, ...string[]];
    /**
     * Compiler-resolved chart label typography (category axis, value axis, legend). Renderers project these sizes rather than guessing; labels never shrink below them.
     */
    labels?: {
      family: string;
      size: number;
      color: string;
    };
  };
  table?: {
    rows: string[][];
    header?: boolean;
    /**
     * Authored text alignment per column; absent columns align left.
     */
    columnAlign?: ("left" | "center" | "right")[];
    /**
     * Indexes into rows that the author marked for emphasis, drawn with an accent bar at the row's left edge.
     */
    emphasisRows?: number[];
    /**
     * Compiler-resolved table presentation: row geometry, header treatment, cell typography, padding, grid. Renderers project it verbatim and never recompute it.
     */
    layout?: {
      rowHeights?: number[];
      /**
       * Resolved column widths in inches, summing to the element width. Both renderers divide columns from these numbers so measurement and projection agree.
       */
      colWidths?: number[];
      headerFill?: string;
      headerColor?: string;
      headerSize?: number;
      headerBold?: boolean;
      bodyColor?: string;
      bodySize?: number;
      fontFamily?: string;
      padding?: number;
      gridColor?: string;
      emphasisColor?: string;
    };
  };
  group?: {
    children: SceneElement[];
  };
}
export interface Paragraph {
  runs: TextRun[];
  align?: "left" | "center" | "right";
  bullet?: boolean;
  /**
   * Counted from the first of the numbered paragraphs it follows.
   */
  numbered?: boolean;
  /**
   * Points of space above the paragraph. None is drawn above the first in a box.
   */
  spaceBefore?: number;
}
export interface TextRun {
  text: string;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  strike?: boolean;
  link?: string;
  size?: number;
  color?: string;
  role?: string;
  family?: string;
  weight?: number;
  tracking?: number;
  line?: number;
  transform?: "upper";
}

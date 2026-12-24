/* DO NOT EDIT — generated from packages/tools/result.schema.json by tools/v2-types.mjs.
 * JSON Schema is the source of truth; AJV owns runtime validation. */

export type ToolResult =
  | {
      ok: false;
      code:
        | "forbidden"
        | "invalid-input"
        | "budget-exceeded"
        | "unknown-slide"
        | "unknown-element"
        | "not-editable"
        | "locked"
        | "stale-revision"
        | "duplicate-id"
        | "invalid-edit"
        | "engine-refused"
        | "unavailable";
      message: string;
    }
  | {
      ok: true;
      revision: number;
      changed: boolean;
      preserved: ("geometry" | "styling" | "untargeted-content" | "tombstones")[];
      warnings: string[];
      data: {
        projectId: string;
        total: number;
        slides: {
          slideId: string;
          position: number;
          title: string;
          elementCount: number;
          layoutState: "managed" | "customized" | "detached";
        }[];
        nextOffset: number | null;
      };
      tool: "get_project";
    }
  | {
      ok: true;
      revision: number;
      changed: boolean;
      preserved: ("geometry" | "styling" | "untargeted-content" | "tombstones")[];
      warnings: string[];
      data: {
        slideId: string;
        position: number;
        total: number;
        elements: ElementProjection[];
        nextOffset: number | null;
      };
      tool: "get_slide";
    }
  | {
      ok: true;
      revision: number;
      changed: boolean;
      preserved: ("geometry" | "styling" | "untargeted-content" | "tombstones")[];
      warnings: string[];
      data: {
        elements: {
          slideId: string;
          element: ElementProjection;
        }[];
      };
      tool: "get_selected_elements";
    }
  | {
      ok: true;
      revision: number;
      changed: boolean;
      preserved: ("geometry" | "styling" | "untargeted-content" | "tombstones")[];
      warnings: string[];
      data: {
        edited: {
          slideId: string;
          elementId: string;
        }[];
      };
      tool: "edit_content";
    }
  | {
      ok: true;
      revision: number;
      changed: false;
      preserved: ("geometry" | "styling" | "untargeted-content" | "tombstones")[];
      warnings: string[];
      data: {
        providerId: string;
        /**
         * @maxItems 8
         */
        sources: WebSource[];
        /**
         * @maxItems 3
         */
        warnings: ("invalid-results" | "partial-results" | "results-truncated")[];
      };
      tool: "web_search";
    }
  | {
      ok: true;
      revision: number;
      changed: boolean;
      preserved: ("geometry" | "styling" | "untargeted-content" | "tombstones")[];
      warnings: string[];
      data: {
        slideId: string;
        position: number;
      };
      tool: "add_slide";
    }
  | {
      ok: true;
      revision: number;
      changed: boolean;
      preserved: ("geometry" | "styling" | "untargeted-content" | "tombstones")[];
      warnings: string[];
      data: {
        slideId: string;
        position: number;
      };
      tool: "insert_slide";
    }
  | {
      ok: true;
      revision: number;
      changed: boolean;
      preserved: ("geometry" | "styling" | "untargeted-content" | "tombstones")[];
      warnings: string[];
      data: {
        slideId: string;
        position: number;
      };
      tool: "rewrite_slide";
    }
  | {
      ok: true;
      revision: number;
      changed: boolean;
      preserved: ("geometry" | "styling" | "untargeted-content" | "tombstones")[];
      warnings: string[];
      data: {
        slideId: string;
        position: number;
      };
      tool: "change_layout";
    }
  | {
      ok: true;
      revision: number;
      changed: boolean;
      preserved: ("geometry" | "styling" | "untargeted-content" | "tombstones")[];
      warnings: string[];
      data: {
        slideId: string;
        position: number;
      };
      tool: "replace_slide";
    }
  | {
      ok: true;
      revision: number;
      changed: boolean;
      preserved: ("geometry" | "styling" | "untargeted-content" | "tombstones")[];
      warnings: string[];
      data: {
        /**
         * @maxItems 50
         */
        files: {
          fileId: string;
          name: string;
          kind: string;
          role:
            "source" | "source-of-truth" | "visual-reference" | "template" | "brand" | "dataset" | "asset" | "unknown";
          chars: number;
        }[];
      };
      tool: "list_files";
    }
  | {
      ok: true;
      revision: number;
      changed: boolean;
      preserved: ("geometry" | "styling" | "untargeted-content" | "tombstones")[];
      warnings: string[];
      data: {
        fileId: string;
        name: string;
        role:
          "source" | "source-of-truth" | "visual-reference" | "template" | "brand" | "dataset" | "asset" | "unknown";
        text: string;
        offset: number;
        nextOffset: number | null;
      };
      tool: "read_file";
    };
export type ElementProjection =
  | {
      elementId: string;
      locked: boolean;
      hidden: boolean;
      editable: boolean;
      kind: "text";
      paragraphs: {
        paragraphIndex: number;
        runs: {
          runIndex: number;
          text: string;
        }[];
      }[];
    }
  | {
      elementId: string;
      locked: boolean;
      hidden: boolean;
      editable: boolean;
      kind: "chart";
      chart: {
        chartKind: "bar" | "hbar" | "stacked" | "line" | "area" | "pie" | "doughnut" | "scatter";
        categories: string[];
        series: {
          name: string;
          values: number[];
        }[];
      } | null;
    }
  | {
      elementId: string;
      locked: boolean;
      hidden: boolean;
      editable: boolean;
      kind: "table";
      table: {
        header: boolean | null;
        rows: string[][];
      } | null;
    }
  | {
      elementId: string;
      locked: boolean;
      hidden: boolean;
      editable: boolean;
      kind: "shape";
    }
  | {
      elementId: string;
      locked: boolean;
      hidden: boolean;
      editable: boolean;
      kind: "image";
    }
  | {
      elementId: string;
      locked: boolean;
      hidden: boolean;
      editable: boolean;
      kind: "line";
    }
  | {
      elementId: string;
      locked: boolean;
      hidden: boolean;
      editable: boolean;
      kind: "group";
    };

export interface WebSource {
  id: string;
  projectId: string;
  kind: "web";
  title: string;
  url: string;
  excerpt: string;
  searchProvider: string;
  publishedAt?: string;
  retrievedAt: string;
}

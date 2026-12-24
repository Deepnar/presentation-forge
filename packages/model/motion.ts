// How slides follow one another and how things on a slide come in: one
// vocabulary for the editor's presenter and for PowerPoint, small on purpose.
export const TRANSITIONS = ["fade", "push", "wipe"] as const;
export const ENTRANCES = ["fade", "rise", "wipe"] as const;
export const STARTS = ["click", "after", "with"] as const;
export type Transition = (typeof TRANSITIONS)[number];
export type Entrance = { effect: (typeof ENTRANCES)[number]; start: (typeof STARTS)[number]; order: number; lines?: true };

export const TRANSITION_MS = 600;
export const ENTRANCE_MS = 500;

export const isEntrance = (v: unknown): v is Entrance => {
  if (typeof v !== "object" || v === null || Array.isArray(v)) return false;
  const e = v as Record<string, unknown>;
  return Object.keys(e).every((k) => ["effect", "start", "order", "lines"].includes(k)) && (e.lines === undefined || e.lines === true) && (ENTRANCES as readonly unknown[]).includes(e.effect)
    && (STARTS as readonly unknown[]).includes(e.start) && Number.isInteger(e.order) && (e.order as number) >= 0 && (e.order as number) <= 999;
};

type Moving = { id: string; z: number; hidden?: boolean; entrance?: Entrance; paragraphs?: readonly { runs: readonly { text: string }[] }[] };
/** `line` is the paragraph, where a text comes in one line at a time. */
export type Cue = { id: string; effect: Entrance["effect"]; delay: number; line?: number };
/** The paragraphs of a text that can come in one at a time; none where there is only one. */
export const linesOf = (el: Moving): number[] => {
  const own = (el.paragraphs ?? []).flatMap((p, i) => (p.runs.some((r) => r.text.trim()) ? [i] : []));
  return own.length > 1 ? own : [];
};
/** What comes in, in order. The first step plays by itself when the slide arrives; it may be empty. */
export function buildSteps(elements: readonly Moving[]): { arrival: Cue[]; clicks: Cue[][] } {
  const moving = inOrder(elements), arrival: Cue[] = [], clicks: Cue[][] = [];
  let step = arrival, at = 0, last = 0;
  for (const el of moving) {
    const { effect, start, lines } = el.entrance!, own = lines ? linesOf(el) : [];
    for (const line of own.length ? own : [undefined]) {
      if (start === "click") { step = []; clicks.push(step); at = last = 0; }
      else if (start === "after" && step.length) at = last;
      step.push({ id: el.id, effect, delay: at, ...(line === undefined ? {} : { line }) });
      last = Math.max(last, at + ENTRANCE_MS);
    }
  }
  return { arrival, clicks };
}

/** The elements that come in, first to last. */
export function inOrder<T extends Moving>(elements: readonly T[]): T[] {
  return elements.filter((e) => e.entrance && !e.hidden).sort((a, b) => a.entrance!.order - b.entrance!.order || a.z - b.z);
}

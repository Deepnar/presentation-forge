// What a slide's words said before they were shortened to fit (`scene.held`),
// against the slide as it stands. A shorter wording that is no longer on the
// slide was written anew by somebody, so its longer version is settled.
import type { SlideScene, SceneElement } from "./scene.generated.ts";

type Held = NonNullable<SlideScene["held"]>[number];
export type HeldNow = Held & { elementId: string | null };

const norm = (t: unknown): string => String(t ?? "").replace(/\s+/g, " ").trim();

/** Everything an element says, one string for each paragraph or cell. */
export function elementLines(el: SceneElement): string[] {
  const rows = (el.table?.rows ?? []).flat() as unknown[];
  return [...(el.paragraphs ?? []).map((p) => (p.runs ?? []).map((r) => r.text).join("")), ...rows.map(String)];
}

/** The element that says `shown`: the one with the least else in it. */
export function whereSaid(scene: SlideScene, shown: string): SceneElement | null {
  const want = norm(shown);
  const found = scene.elements
    .map((el) => ({ el, line: elementLines(el).map(norm).filter((l) => l.includes(want)).sort((a, b) => a.length - b.length)[0] }))
    .filter((f) => f.line !== undefined);
  return found.sort((a, b) => a.line!.length - b.line!.length)[0]?.el ?? null;
}

/** What still waits for a decision on this slide, and where. */
export function heldNow(scene: SlideScene): HeldNow[] {
  return ((scene.held ?? []) as Held[]).flatMap((h): HeldNow[] => {
    if (h.shown === undefined) return [{ ...h, elementId: null }];
    const el = whereSaid(scene, h.shown);
    return el ? [{ ...h, elementId: el.id }] : [];
  });
}

/** Whether words are missing here, which is what a mark is for. */
export const missesWords = (scene: SlideScene): boolean => heldNow(scene).some((h) => h.cut === true);

/** The command that takes `ids` off the list, or null when none is on it. */
export function settleOp(scene: SlideScene, ids: string[]) {
  const held = scene.held ?? [], left = held.filter((h) => !ids.includes(h.id));
  return left.length === held.length ? null : { slideId: null, op: { type: "slide.setHeld" as const, id: scene.id, held: left } };
}

/** The commands that put the full wording back where the shorter one stands. */
export function restoreOps(scene: SlideScene, id: string) {
  const item = heldNow(scene).find((h) => h.id === id), settled = settleOp(scene, [id]);
  const el = item?.elementId ? scene.elements.find((e) => e.id === item.elementId) : null;
  if (!item?.shown || !el || !settled) return null;
  const want = norm(item.shown);
  // Words can stand across several styles; the first keeps the line's look.
  const back = (line: string): string => norm(line).replace(want, () => item.text);
  if (el.paragraphs) {
    let done = false;
    const paragraphs = el.paragraphs.map((p) => {
      const line = p.runs.map((r) => r.text).join("");
      if (done || !norm(line).includes(want)) return p;
      done = true;
      const at = p.runs.findIndex((r) => norm(r.text).includes(want));
      const runs = at >= 0 ? p.runs.map((r, i) => (i === at ? { ...r, text: r.text.includes(want) ? r.text.replace(want, () => item.text) : back(r.text) } : r)) : [{ ...p.runs[0], text: back(line) }];
      return { ...p, runs };
    });
    return done ? [{ slideId: scene.id, op: { type: "element.updateText" as const, id: el.id, paragraphs } }, settled] : null;
  }
  const rows = el.table?.rows as string[][] | undefined;
  if (!rows) return null;
  let done = false;
  const next = rows.map((r) => r.map((c) => { if (done || !norm(c).includes(want)) return c; done = true; return back(c); }));
  return done ? [{ slideId: scene.id, op: { type: "element.setTableData" as const, id: el.id, table: { rows: next } } }, settled] : null;
}

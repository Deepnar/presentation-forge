// The line icons a slide can hold. One drawing serves the editor, the compiler
// and the PowerPoint file, so an icon looks the same in all three.
import { ICON_DATA } from "./icons.generated.ts";

export const ICON_NAMES: string[] = Object.keys(ICON_DATA);
// Lucide draws two units thick on a square of 24; a touch lighter sits better beside text.
const SIDE = 24, WEIGHT = 1.75;
const NEUTRAL = "circle-dot";

const bare = (glyph: string): string => glyph.replace(/[\uFE0F\u{1F3FB}-\u{1F3FF}]/gu, "").trim();
const FROM_EMOJI = new Map(Object.entries(ICON_DATA).flatMap(([name, icon]) => (icon.emoji ?? "").split(" ").filter(Boolean).map((e): [string, string] => [e, name])));
const stem = (word: string): string => word.replace(/(?:ies|es|s|ing|ed)$/, "");
const wordsOf = (text: string): string[] => text.toLowerCase().split(/[^a-z]+/).filter((w) => w.length > 2).map(stem);
const BY_WORD = new Map<string, string>();
for (const [name, icon] of Object.entries(ICON_DATA)) for (const w of wordsOf(`${name} ${icon.label}`)) if (!BY_WORD.has(w)) BY_WORD.set(w, name);

/** The icon a written one means: its name, the emoji it replaces, else a word of what it heads. */
export function iconFor(written: string | undefined, about = ""): string | null {
  const said = String(written ?? "").trim();
  if (!said) return null;
  if (Object.hasOwn(ICON_DATA, said.toLowerCase())) return said.toLowerCase();
  const glyph = bare(said), exact = FROM_EMOJI.get(glyph) ?? FROM_EMOJI.get(glyph.split("\u200D")[0]);
  if (exact) return exact;
  for (const w of wordsOf(about)) if (BY_WORD.has(w)) return BY_WORD.get(w)!;
  return NEUTRAL;
}

export const iconLabel = (name: string): string => ICON_DATA[name]?.label ?? "Icon";

/** An icon's square inside its box, in the box's own units. */
export function iconSquare(w: number, h: number): { x: number; y: number; side: number } {
  const side = Math.min(w, h);
  return { x: (w - side) / 2, y: (h - side) / 2, side };
}

/** How thick its lines are, in points, unless a person chose; it grows with the icon. */
export const iconWeight = (w: number, h: number, own?: number): number => own ?? (Math.min(w, h) * 72 * WEIGHT) / SIDE;

/** Its outline as steps on a square of `side`: ["M", x, y], ["L", x, y], ["C", …six], ["Z"]. */
export function iconSteps(name: string, side: number): (string | number)[][] {
  const by = side / SIDE;
  return [...(ICON_DATA[name]?.d ?? "").matchAll(/([MLCZ])([^MLCZ]*)/g)].map((m) => [m[1], ...m[2].trim().split(/\s+/).filter(Boolean).map((n) => Number(n) * by)]);
}
export const iconPath = (name: string, side = SIDE): string => (side === SIDE ? ICON_DATA[name]?.d ?? "" : iconSteps(name, side).map(([c, ...n]) => c + n.map((v) => (v as number).toFixed(2)).join(" ")).join(""));

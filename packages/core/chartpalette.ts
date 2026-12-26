// @forge/core — chart color intelligence. Canonical implementation;
// src/chartpalette.js is a compatibility re-export. Pure: no imports.
// A theme may declare its own series; otherwise palettes derive legibly:
// hues chosen greedily for chromatic themes, a value ramp for monochrome,
// every entry held above 3:1 against its ground.

const CONTRAST_FLOOR = 3;

export interface ChartPaletteInput {
  accent: string;
  accent_alt?: string;
  bg: string;
  surface?: string;
}

export interface ChartThemeInput {
  palette?: ChartPaletteInput;
  tokens?: {
    palette?: ChartPaletteInput;
    chart?: { series?: string[] };
  };
}

interface RGB { r: number; g: number; b: number }

export function parseHex(c: string | null | undefined): RGB | null {
  const s = String(c ?? "").replace(/^#/, "");
  if (s.length < 6) return null;
  return {
    r: parseInt(s.slice(0, 2), 16),
    g: parseInt(s.slice(2, 4), 16),
    b: parseInt(s.slice(4, 6), 16),
  };
}

const toHex = ({ r, g, b }: RGB): string =>
  "#" + [r, g, b].map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, "0")).join("").toUpperCase();

export function luminance(c: string | null | undefined): number {
  const rgb = parseHex(c);
  if (!rgb) return 1;
  const f = (v: number): number => {
    const x = v / 255;
    return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * f(rgb.r) + 0.7152 * f(rgb.g) + 0.0722 * f(rgb.b);
}

export function contrast(a: string | null | undefined, b: string | null | undefined): number {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

export function rgbToHsl(c: string | null | undefined): { h: number; s: number; l: number } {
  const rgb = parseHex(c);
  if (!rgb) return { h: 0, s: 0, l: 0 };
  const r = rgb.r / 255, g = rgb.g / 255, b = rgb.b / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  if (d === 0) return { h: 0, s: 0, l };
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h: number;
  if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) / 6;
  else if (max === g) h = ((b - r) / d + 2) / 6;
  else h = ((r - g) / d + 4) / 6;
  return { h: h * 360, s, l };
}

export function hslToHex({ h, s, l }: { h: number; s: number; l: number }): string {
  h = (((h % 360) + 360) % 360) / 360;
  s = Math.max(0, Math.min(1, s));
  l = Math.max(0, Math.min(1, l));
  if (s === 0) {
    const v = Math.round(l * 255);
    return toHex({ r: v, g: v, b: v });
  }
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const channel = (t: number): number => {
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  return toHex({ r: channel(h + 1 / 3) * 255, g: channel(h) * 255, b: channel(h - 1 / 3) * 255 });
}

export function ensureContrast(color: string, bg: string, floor: number = CONTRAST_FLOOR): string {
  if (contrast(color, bg) >= floor) return color;
  const { h, s } = rgbToHsl(color);
  const bgLight = luminance(bg) > 0.4;
  if (s < 0.12) {
    const inverted = hslToHex({ h: 0, s: 0, l: bgLight ? 0.07 : 0.95 });
    if (contrast(inverted, bg) >= floor) return inverted;
  }
  let best = color;
  let bestRatio = contrast(color, bg);
  for (let i = 1; i <= 100; i++) {
    const l = bgLight ? 0.5 - i * 0.005 : 0.5 + i * 0.005;
    const candidate = hslToHex({ h, s, l });
    const ratio = contrast(candidate, bg);
    if (ratio > bestRatio) { best = candidate; bestRatio = ratio; }
    if (ratio >= floor) return candidate;
  }
  return best;
}

export function isMonochrome(palette: ChartPaletteInput): boolean {
  const accent = rgbToHsl(palette.accent);
  const alt = rgbToHsl(palette.accent_alt ?? palette.accent);
  return accent.s < 0.12 && alt.s < 0.12;
}

function monoRamp(palette: ChartPaletteInput, count: number): string[] {
  const bgLight = luminance(palette.bg) > 0.4;
  const limit = greyLimit(palette.bg, bgLight);
  const near = bgLight ? 0.08 : 0.95;
  const out: string[] = [];
  for (let i = 0; i < count; i++) {
    const t = count === 1 ? 0 : i / (count - 1);
    out.push(hslToHex({ h: 0, s: 0, l: near + (limit - near) * t }));
  }
  return out;
}

function greyLimit(bg: string, bgLight: boolean, floor: number = CONTRAST_FLOOR): number {
  let lo = bgLight ? 0.08 : 0.5;
  let hi = bgLight ? 0.5 : 0.95;
  for (let i = 0; i < 24; i++) {
    const mid = (lo + hi) / 2;
    const ok = contrast(hslToHex({ h: 0, s: 0, l: mid }), bg) >= floor;
    if (bgLight) { if (ok) lo = mid; else hi = mid; }
    else { if (ok) hi = mid; else lo = mid; }
  }
  return bgLight ? lo : hi;
}

export function lab(color: string): [number, number, number] {
  const c = parseHex(color);
  if (!c) return [0, 0, 0];
  const lin = (v: number): number => { const x = v / 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; };
  const [r, g, b] = [lin(c.r), lin(c.g), lin(c.b)];
  const f = (t: number): number => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const X = f((0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047);
  const Y = f(0.2126 * r + 0.7152 * g + 0.0722 * b);
  const Z = f((0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883);
  return [116 * Y - 16, 500 * (X - Y), 200 * (Y - Z)];
}

export function deltaE(a: string, b: string): number {
  const [l1, a1, b1] = lab(a);
  const [l2, a2, b2] = lab(b);
  return Math.hypot(l1 - l2, a1 - a2, b1 - b2);
}

function hueGap(a: number, b: number): number {
  const d = Math.abs(((a - b) % 360 + 360) % 360);
  return Math.min(d, 360 - d);
}

function hueRamp(palette: ChartPaletteInput, count: number): string[] {
  const accent = rgbToHsl(palette.accent);
  const alt = palette.accent_alt ? rgbToHsl(palette.accent_alt) : null;
  const s = Math.max(0.32, Math.min(0.78, accent.s));
  const l = Math.max(0.28, Math.min(0.62, accent.l));

  const chosen = [ensureContrast(palette.accent, palette.bg)];
  const hues = [accent.h];

  if (count > 1 && alt && alt.s > 0.15 && hueGap(alt.h, accent.h) > 35) {
    chosen.push(ensureContrast(palette.accent_alt as string, palette.bg));
    hues.push(alt.h);
  }

  const lights = [l, l - 0.10, l + 0.10, l - 0.19];
  while (chosen.length < count) {
    let best: { cand: string; h: number } | null = null;
    let bestScore = -1;
    for (let h = 0; h < 360; h += 4) {
      for (const li of lights) {
        const cand = ensureContrast(hslToHex({ h, s, l: Math.max(0.12, Math.min(0.88, li)) }), palette.bg);
        const score = Math.min(...chosen.map((c) => deltaE(cand, c)));
        if (score > bestScore) { bestScore = score; best = { cand, h }; }
      }
    }
    chosen.push((best as { cand: string; h: number }).cand);
    hues.push((best as { cand: string; h: number }).h);
  }
  return chosen;
}

function shade(base: string, wrap: number, bg: string): string {
  const hsl = rgbToHsl(base);
  if (!hsl) return base;
  const bgLight = luminance(bg) > 0.4;
  const dir = wrap % 2 === 1 ? (bgLight ? 1 : -1) : (bgLight ? -1 : 1);
  const step = 0.13 * Math.ceil(wrap / 2);
  const l = Math.max(0.06, Math.min(0.94, hsl.l + dir * step));
  return hslToHex({ ...hsl, l });
}

export function chartSeries(theme: ChartThemeInput, count = 6): string[] {
  const palette = (theme.palette ?? theme.tokens?.palette ?? {}) as ChartPaletteInput;
  const declared = theme.tokens?.chart?.series;
  if (Array.isArray(declared) && declared.length) {
    const out: string[] = [];
    for (let i = 0; i < count; i++) {
      const wrap = Math.floor(i / declared.length);
      const base = declared[i % declared.length];
      out.push(ensureContrast(wrap === 0 ? base : shade(base, wrap, palette.bg), palette.bg));
    }
    return out;
  }
  return isMonochrome(palette) ? monoRamp(palette, count) : hueRamp(palette, count);
}

// Where a scatter chart's points stand along the bottom: the numbers its
// categories say, or one after another when they are words.
export function scatterX(categories: readonly string[]): number[] {
  const said = categories.map((c) => Number(String(c).replace(/[,%\s]/g, "")));
  return said.length && categories.every((c, i) => String(c).trim() !== "" && Number.isFinite(said[i])) ? said : categories.map((_, i) => i + 1);
}

/** The one ink that reads best on every slice of a pie. */
export function inkOver(colors: readonly string[]): string {
  const worst = (ink: string) => Math.min(...colors.map((c) => contrast(ink, c)));
  return colors.length && worst("161616") > worst("FFFFFF") ? "161616" : "FFFFFF";
}

/** A slice too thin for its share is left to the legend. */
export const PIE_SHARE_MIN = 0.06;

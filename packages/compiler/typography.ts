// One object with a text's family, weight, size, spacing and case. The fitter
// measures with it and the drawn run is made from it, so the two cannot differ,
// and no renderer reads a font from a theme.

import type { DesignSystem } from "../model/design.generated.ts";
import type { FitStyle } from "../core/fit.ts";

export { runBold, visibleText } from "../core/text-run.ts";

export interface RunOverrides {
  size?: number;
  color?: string;
  bold?: boolean;
  italic?: boolean;
  family?: string;
  weight?: number;
  tracking?: number;
  line?: number;
  transform?: "upper";
}

export interface ResolvedRun {
  role: string;
  family: string;
  weight: number;
  size: number;
  tracking: number;
  line: number;
  transform?: "upper";
  color: string;
  bold?: boolean;
  italic?: boolean;
}

export function resolveRunStyle(
  design: DesignSystem,
  role: string,
  overrides: RunOverrides = {},
): { run: ResolvedRun; fit: FitStyle } {
  const spec = design.roles[role] ?? {};
  const family = overrides.family ?? spec.family ?? "";
  const weight = overrides.weight ?? spec.weight ?? 400;
  const size = overrides.size ?? spec.size ?? 12;
  const tracking = overrides.tracking ?? spec.tracking ?? 0;
  const line = overrides.line ?? spec.line ?? 1.35;
  const rawTransform = overrides.transform ?? spec.transform;
  const transform = rawTransform === "upper" ? ("upper" as const) : undefined;
  const color = (overrides.color ?? design.palette.ink.hex).replace(/^#/, "");
  const run: ResolvedRun = {
    role, family, weight, size, tracking, line, color,
  };
  if (transform !== undefined) run.transform = transform;
  if (overrides.bold !== undefined) run.bold = overrides.bold;
  if (overrides.italic !== undefined) run.italic = overrides.italic;
  // Measured in the weight it is drawn in. Renderers draw a run set bold
  // as bold whatever its token weight (runBold), and a synthesised bold
  // is wider: a heading measured at its token weight 400 fitted on two
  // lines, drew on three and ran into the context line below its box.
  const drawnWeight = overrides.bold === true ? Math.max(weight, 700) : overrides.bold === false ? Math.min(weight, 400) : weight;
  const fit: FitStyle = {
    family: family || undefined,
    size, weight: drawnWeight, tracking, line,
    _role: role,
  };
  if (transform !== undefined) fit.transform = transform;
  return { run, fit };
}

// Renderer emphasis rule and visible-text transform live in
// ../core/text-run.ts (re-exported above) so PPTX and SVG projections
// share them without a compiler dependency.



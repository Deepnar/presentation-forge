// The shapes a slide can carry. Each is drawn from the same outline
// PowerPoint gives its preset of that name at its standard proportions, so
// what the editor shows is what the exported file opens as.

const f = (n: number): string => (Math.round(n * 100) / 100).toString();
const poly = (points: [number, number][]): string => `M${points.map(([x, y]) => `${f(x)},${f(y)}`).join("L")}Z`;

type Outline = (w: number, h: number) => string;
export interface ShapeForm { label: string; words: string; preset: string; path?: Outline; stroke?: true; heads?: 0 | 1 | 2; aspect?: number }

// The regular five-pointed frame stretched to the box, centred where
// PowerPoint centres it.
const five = (w: number, h: number, inner: number): [number, number][] => {
  const cx = w / 2, cy = (h / 2) * 1.10557, rx = (w / 2) * 1.05146, ry = cy;
  const at = (deg: number, k: number): [number, number] => [cx + rx * k * Math.cos((deg * Math.PI) / 180), cy + ry * k * Math.sin((deg * Math.PI) / 180)];
  return Array.from({ length: 5 }, (_, i) => (inner ? [at(-90 + i * 72, 1), at(-54 + i * 72, inner)] : [at(-90 + i * 72, 1)])).flat();
};

export const SHAPE_FORMS: Record<string, ShapeForm> = {
  rect: { label: "Rectangle", words: "square box", preset: "rect" },
  roundRect: { label: "Rounded", words: "rounded rectangle box card", preset: "roundRect" },
  ellipse: { label: "Ellipse", words: "circle oval round", preset: "ellipse" },
  triangle: { label: "Triangle", words: "", preset: "triangle", path: (w, h) => poly([[w / 2, 0], [w, h], [0, h]]), aspect: 1.15 },
  rtTriangle: { label: "Right triangle", words: "corner", preset: "rtTriangle", path: (w, h) => poly([[0, 0], [w, h], [0, h]]), aspect: 1.15 },
  diamond: { label: "Diamond", words: "decision rhombus", preset: "diamond", path: (w, h) => poly([[w / 2, 0], [w, h / 2], [w / 2, h], [0, h / 2]]), aspect: 1 },
  parallelogram: { label: "Parallelogram", words: "slanted input output", preset: "parallelogram", path: (w, h) => { const d = Math.min(w, h) / 4; return poly([[d, 0], [w, 0], [w - d, h], [0, h]]); } },
  trapezoid: { label: "Trapezoid", words: "", preset: "trapezoid", path: (w, h) => { const d = Math.min(w, h) / 4; return poly([[d, 0], [w - d, 0], [w, h], [0, h]]); } },
  pentagon: { label: "Pentagon", words: "five sides", preset: "pentagon", path: (w, h) => poly(five(w, h, 0)), aspect: 1.05 },
  hexagon: { label: "Hexagon", words: "six sides honeycomb", preset: "hexagon", path: (w, h) => { const d = Math.min(w, h) / 4; return poly([[0, h / 2], [d, 0], [w - d, 0], [w, h / 2], [w - d, h], [d, h]]); }, aspect: 1.15 },
  star5: { label: "Star", words: "favourite rating", preset: "star5", path: (w, h) => poly(five(w, h, 0.38196)), aspect: 1.05 },
  heart: { label: "Heart", words: "love health", preset: "heart", aspect: 1.05, path: (w, h) => {
    const c = w / 2, a = (w * 49) / 48, b = (w * 10) / 48, q = h / 4, t = -h / 3;
    return `M${f(c)},${f(q)}C${f(c + b)},${f(t)} ${f(c + a)},${f(q)} ${f(c)},${f(h)}C${f(c - a)},${f(q)} ${f(c - b)},${f(t)} ${f(c)},${f(q)}Z`;
  } },
  plus: { label: "Cross", words: "plus medical add", preset: "plus", path: (w, h) => { const d = Math.min(w, h) / 4; return poly([[d, 0], [w - d, 0], [w - d, d], [w, d], [w, h - d], [w - d, h - d], [w - d, h], [d, h], [d, h - d], [0, h - d], [0, d], [d, d]]); }, aspect: 1 },
  rightArrow: { label: "Arrow", words: "right next block", preset: "rightArrow", path: (w, h) => { const d = Math.min(w, h) / 2; return poly([[0, h / 4], [w - d, h / 4], [w - d, 0], [w, h / 2], [w - d, h], [w - d, (h * 3) / 4], [0, (h * 3) / 4]]); } },
  leftRightArrow: { label: "Two-way arrow", words: "both exchange", preset: "leftRightArrow", path: (w, h) => { const d = Math.min(w, h) / 2; return poly([[0, h / 2], [d, 0], [d, h / 4], [w - d, h / 4], [w - d, 0], [w, h / 2], [w - d, h], [w - d, (h * 3) / 4], [d, (h * 3) / 4], [d, h]]); } },
  chevron: { label: "Chevron", words: "step process arrow", preset: "chevron", path: (w, h) => { const d = Math.min(w, h) / 2; return poly([[0, 0], [w - d, 0], [w, h / 2], [w - d, h], [0, h], [d, h / 2]]); } },
  homePlate: { label: "Step", words: "process pentagon arrow tag", preset: "homePlate", path: (w, h) => { const d = Math.min(w, h) / 2; return poly([[0, 0], [w - d, 0], [w, h / 2], [w - d, h], [0, h]]); } },
  callout: { label: "Speech bubble", words: "callout quote says", preset: "wedgeRoundRectCallout", path: (w, h) => {
    const r = Math.min(w, h) * 0.16667;
    return `M${f(r)},0H${f(w - r)}A${f(r)},${f(r)} 0 0 1 ${f(w)},${f(r)}V${f(h - r)}A${f(r)},${f(r)} 0 0 1 ${f(w - r)},${f(h)}H${f((w * 5) / 12)}L${f(w * 0.29167)},${f(h * 1.125)}L${f(w / 6)},${f(h)}H${f(r)}A${f(r)},${f(r)} 0 0 1 0,${f(h - r)}V${f(r)}A${f(r)},${f(r)} 0 0 1 ${f(r)},0Z`;
  } },
  // Strokes across the middle of their box, so they turn and stretch like
  // any other shape.
  straight: { label: "Line", words: "rule divider", preset: "line", stroke: true, heads: 0 },
  arrow: { label: "Arrow line", words: "pointer connector", preset: "line", stroke: true, heads: 1 },
  doubleArrow: { label: "Two-way line", words: "arrow both ends connector", preset: "line", stroke: true, heads: 2 },
};

export const FORM_NAMES = Object.keys(SHAPE_FORMS);

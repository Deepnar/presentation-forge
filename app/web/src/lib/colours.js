// Colour arithmetic and lists for the colour panel. Colours travel as six
// upper-case hex digits, the way a slide stores them.
const NAMED = "aliceblue F0F8FF antiquewhite FAEBD7 aqua 00FFFF aquamarine 7FFFD4 azure F0FFFF beige F5F5DC bisque FFE4C4 black 000000 blanchedalmond FFEBCD blue 0000FF blueviolet 8A2BE2 brown A52A2A burlywood DEB887 cadetblue 5F9EA0 chartreuse 7FFF00 chocolate D2691E coral FF7F50 cornflowerblue 6495ED cornsilk FFF8DC crimson DC143C cyan 00FFFF darkblue 00008B darkcyan 008B8B darkgoldenrod B8860B darkgray A9A9A9 darkgreen 006400 darkkhaki BDB76B darkmagenta 8B008B darkolivegreen 556B2F darkorange FF8C00 darkorchid 9932CC darkred 8B0000 darksalmon E9967A darkseagreen 8FBC8F darkslateblue 483D8B darkslategray 2F4F4F darkturquoise 00CED1 darkviolet 9400D3 deeppink FF1493 deepskyblue 00BFFF dimgray 696969 dodgerblue 1E90FF firebrick B22222 floralwhite FFFAF0 forestgreen 228B22 fuchsia FF00FF gainsboro DCDCDC ghostwhite F8F8FF gold FFD700 goldenrod DAA520 gray 808080 green 008000 greenyellow ADFF2F honeydew F0FFF0 hotpink FF69B4 indianred CD5C5C indigo 4B0082 ivory FFFFF0 khaki F0E68C lavender E6E6FA lavenderblush FFF0F5 lawngreen 7CFC00 lemonchiffon FFFACD lightblue ADD8E6 lightcoral F08080 lightcyan E0FFFF lightgoldenrodyellow FAFAD2 lightgray D3D3D3 lightgreen 90EE90 lightpink FFB6C1 lightsalmon FFA07A lightseagreen 20B2AA lightskyblue 87CEFA lightslategray 778899 lightsteelblue B0C4DE lightyellow FFFFE0 lime 00FF00 limegreen 32CD32 linen FAF0E6 magenta FF00FF maroon 800000 mediumaquamarine 66CDAA mediumblue 0000CD mediumorchid BA55D3 mediumpurple 9370DB mediumseagreen 3CB371 mediumslateblue 7B68EE mediumspringgreen 00FA9A mediumturquoise 48D1CC mediumvioletred C71585 midnightblue 191970 mintcream F5FFFA mistyrose FFE4E1 moccasin FFE4B5 navajowhite FFDEAD navy 000080 oldlace FDF5E6 olive 808000 olivedrab 6B8E23 orange FFA500 orangered FF4500 orchid DA70D6 palegoldenrod EEE8AA palegreen 98FB98 paleturquoise AFEEEE palevioletred DB7093 papayawhip FFEFD5 peachpuff FFDAB9 peru CD853F pink FFC0CB plum DDA0DD powderblue B0E0E6 purple 800080 red FF0000 rosybrown BC8F8F royalblue 4169E1 saddlebrown 8B4513 salmon FA8072 sandybrown F4A460 seagreen 2E8B57 seashell FFF5EE sienna A0522D silver C0C0C0 skyblue 87CEEB slateblue 6A5ACD slategray 708090 snow FFFAFA springgreen 00FF7F steelblue 4682B4 tan D2B48C teal 008080 thistle D8BFD8 tomato FF6347 turquoise 40E0D0 violet EE82EE wheat F5DEB3 white FFFFFF whitesmoke F5F5F5 yellow FFFF00 yellowgreen 9ACD32"
  .split(" ").reduce((list, word, i, all) => (i % 2 ? list : [...list, [word, all[i + 1]]]), []);

export const PLAIN = ["000000", "545454", "737373", "A6A6A6", "D9D9D9", "F2F2F2", "FFFFFF", "C62828", "E53935", "EC407A", "AB47BC", "7E57C2", "5C6BC0", "3949AB", "0D47A1", "1E88E5", "039BE5", "00ACC1", "00897B", "2E7D32", "43A047", "7CB342", "C0CA33", "FDD835", "FFB300", "FB8C00", "F4511E", "6D4C41"];

// A code in full or short, with or without its #.
export function hexFrom(text) {
  const code = text.trim().replace(/^#/, "");
  if (/^[0-9a-f]{6}$/i.test(code)) return code.toUpperCase();
  return /^[0-9a-f]{3}$/i.test(code) ? code.replace(/./g, "$&$&").toUpperCase() : null;
}

// What someone typed: colours whose name has it, the exact one first.
export function named(text) {
  const word = text.toLowerCase().replace(/[^a-z]/g, "").replace("grey", "gray");
  if (!word || /^#|\d/.test(text.trim())) return [];
  return NAMED.filter(([name]) => name.includes(word)).sort((a, b) => (b[0] === word) - (a[0] === word) || b[0].startsWith(word) - a[0].startsWith(word))
    .map(([name, hex]) => ({ name, hex })).filter((c, i, all) => all.findIndex((x) => x.hex === c.hex) === i);
}

export function toHsv(hex) {
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const v = Math.max(r, g, b), c = v - Math.min(r, g, b);
  const h = !c ? 0 : v === r ? ((g - b) / c + 6) % 6 : v === g ? (b - r) / c + 2 : (r - g) / c + 4;
  return { h: h * 60, s: v ? c / v : 0, v };
}

export function fromHsv({ h, s, v }) {
  const part = (n) => { const k = (n + h / 60) % 6; return v - v * s * Math.max(0, Math.min(k, 4 - k, 1)); };
  return [part(5), part(3), part(1)].map((x) => Math.round(x * 255).toString(16).padStart(2, "0")).join("").toUpperCase();
}

const KEYS = /^(fill|stroke|color|colors|headerFill|headerColor|bodyColor|gridColor|emphasisColor)$/;
// The colours a deck uses, the most used first.
export function deckColours(scenes, most = 14) {
  const count = new Map();
  const add = (v) => { if (typeof v === "string" && /^[0-9A-F]{6}$/i.test(v)) count.set(v.toUpperCase(), (count.get(v.toUpperCase()) ?? 0) + 1); };
  const walk = (o) => {
    if (!o || typeof o !== "object") return;
    for (const [k, v] of Object.entries(o)) if (KEYS.test(k)) (Array.isArray(v) ? v : [v]).forEach(add); else walk(v);
  };
  for (const s of scenes) { walk(s.background); walk(s.elements); }
  return [...count].sort((a, b) => b[1] - a[1]).slice(0, most).map(([hex]) => hex);
}

const apart = (a, b) => [0, 2, 4].reduce((d, i) => d + Math.abs(parseInt(a.slice(i, i + 2), 16) - parseInt(b.slice(i, i + 2), 16)), 0);
// The few colours a picture is made of, from its pixels (RGBA bytes).
export function mainColours(pixels, most = 5) {
  const bins = new Map();
  for (let i = 0; i < pixels.length; i += 4) {
    if (pixels[i + 3] < 128) continue;
    const key = (pixels[i] >> 4 << 8) | (pixels[i + 1] >> 4 << 4) | (pixels[i + 2] >> 4);
    const bin = bins.get(key) ?? [0, 0, 0, 0];
    bin[0]++; for (let c = 0; c < 3; c++) bin[c + 1] += pixels[i + c];
    bins.set(key, bin);
  }
  const out = [];
  for (const [n, ...sum] of [...bins.values()].sort((a, b) => b[0] - a[0])) {
    const hex = sum.map((x) => Math.round(x / n).toString(16).padStart(2, "0")).join("").toUpperCase();
    if (out.every((o) => apart(o, hex) > 90)) out.push(hex);
    if (out.length === most) break;
  }
  return out;
}

const seen = new Map();
export function pictureColours(src) {
  if (!seen.has(src)) seen.set(src, new Promise((done) => {
    const img = new Image();
    img.onerror = () => done([]);
    img.onload = () => {
      const canvas = document.createElement("canvas"); canvas.width = canvas.height = 64;
      const ink = canvas.getContext("2d", { willReadFrequently: true });
      ink.drawImage(img, 0, 0, 64, 64);
      // A picture from another site may be shown but not read.
      try { done(mainColours(ink.getImageData(0, 0, 64, 64).data)); } catch { done([]); }
    };
    img.src = src;
  }));
  return seen.get(src);
}

import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import JSZip from "jszip";
import { DOMParser } from "linkedom";
import sharp from "sharp";
import { captionIn, isListed } from "../../packages/brief/captions.js";
import { convertOffice, inOwnFolder, run } from "./office.js";

// The pictures a person's own document has beside its captions, so that a
// frame asking for "Figure 3.1 from your document" can be offered it. Word
// keeps the picture itself; from a PDF, and for a figure made of several
// pieces or drawn in Word, the part of the page above the caption is taken as
// it is seen.

const WIDEST = 2400;
const PICTURES_MOST = 40;
const CROP_DPI = 200;

const tidy = (t) => String(t ?? "").replace(/\s+/g, " ").trim();

// Small enough for a project to store, and in a kind every surface draws.
async function kept(image, { name, caption }) {
  const photo = (await image.metadata()).format === "jpeg";
  const sized = image.rotate().resize({ width: WIDEST, height: WIDEST, fit: "inside", withoutEnlargement: true });
  const { data, info } = await (photo ? sized.jpeg({ quality: 88 }) : sized.png()).toBuffer({ resolveWithObject: true });
  return { name, caption, ext: photo ? "jpg" : "png", bytes: data, width: info.width, height: info.height };
}

const children = (el) => [...(el?.children ?? [])];
function each(el, visit) { for (const n of children(el)) { visit(n); each(n, visit); } }

const EMU_INCH = 914_400;
const LOGO_INCHES = 0.6;

/** What a paragraph holds: its words, its pictures, and whether something was drawn in it. */
function paragraph(p) {
  const out = { text: "", pictures: [], drawn: false };
  let extent = null, blip = null;
  each(p, (n) => {
    if (n.tagName === "w:t") out.text += n.textContent;
    else if (n.tagName === "w:tab") out.text += "\t";
    else if (n.tagName === "wp:extent") extent = [Number(n.getAttribute("cx")), Number(n.getAttribute("cy"))];
    else if (n.tagName === "a:blip" && n.getAttribute("r:embed")) {
      blip = null;
      if (extent && Math.max(...extent) < LOGO_INCHES * EMU_INCH) return;
      blip = { rel: n.getAttribute("r:embed"), cut: null };
      out.pictures.push(blip);
    } else if (n.tagName === "a:srcRect" && blip) blip.cut = Object.fromEntries(["l", "t", "r", "b"].map((k) => [k, Math.max(0, Number(n.getAttribute(k)) || 0) / 100_000]));
    else if (n.tagName === "v:imagedata" && n.getAttribute("r:id")) out.pictures.push({ rel: n.getAttribute("r:id"), cut: null });
    else if (["wps:wsp", "wpg:wgp", "c:chart", "dgm:relIds", "v:shape", "o:OLEObject"].includes(n.tagName)) out.drawn = true;
  });
  return out;
}

const blank = (p) => !p.text.trim() && !p.pictures.length && !p.drawn;
const shows = (p) => p.pictures.length > 0 || p.drawn;

/** The paragraphs that make up the figure a caption belongs to. */
function figureAt(paras, at) {
  if (shows(paras[at])) return [paras[at]];
  const found = [];
  for (let i = at - 1; i >= 0 && at - i <= 12; i--) {
    const p = paras[i];
    if (blank(p)) continue;
    if (p.caption) break;
    if (shows(p)) { found.push(p); continue; }
    // "(a)   (b)" under its halves is part of the figure; a sentence is not.
    if (found.length || p.text.trim().length > 40) break;
  }
  if (found.length) return found;
  // A caption set above its figure. One with its own caption after it is that one's.
  const after = paras.findIndex((p, i) => i > at && !blank(p));
  if (after < 0 || !shows(paras[after])) return [];
  const next = paras.slice(after + 1).find((p) => !blank(p));
  return next?.caption ? [] : [paras[after]];
}

async function wordPictures(bytes) {
  const zip = await JSZip.loadAsync(bytes);
  const [xml, rels] = await Promise.all(["word/document.xml", "word/_rels/document.xml.rels"].map((f) => zip.file(f)?.async("string") ?? ""));
  if (!xml) return { found: [], unseen: [] };
  const target = new Map([...rels.matchAll(/<Relationship\b[^>]*>/g)].map(([tag]) => [/\bId="([^"]+)"/.exec(tag)?.[1], /\bTarget="([^"]+)"/.exec(tag)?.[1]]));
  const paras = [];
  const walk = (el) => { for (const n of children(el)) if (n.tagName === "w:p") paras.push(paragraph(n)); else walk(n); };
  walk(new DOMParser().parseFromString(xml, "text/xml").getElementsByTagName("w:body")[0]);
  for (const p of paras) p.caption = isListed(p.text) ? null : captionIn(p.text);

  const found = [], unseen = [];
  for (const [at, p] of paras.entries()) {
    if (!p.caption) continue;
    const figure = figureAt(paras, at);
    const pictures = figure.flatMap((f) => f.pictures);
    if (!figure.length) continue;
    try {
      if (pictures.length !== 1 || figure.some((f) => f.drawn)) throw new Error("more than one picture");
      const file = zip.file(path.posix.normalize(path.posix.join("word", target.get(pictures[0].rel) ?? "")));
      let image = sharp(await file.async("nodebuffer"), { failOn: "error" });
      const { cut } = pictures[0];
      if (cut && (cut.l || cut.t || cut.r || cut.b)) {
        const { width, height } = await image.metadata();
        image = sharp(await image.extract({
          left: Math.round(cut.l * width), top: Math.round(cut.t * height),
          width: Math.max(1, Math.round((1 - cut.l - cut.r) * width)), height: Math.max(1, Math.round((1 - cut.t - cut.b) * height)),
        }).toBuffer());
      }
      found.push(await kept(image, p.caption));
    } catch { unseen.push(p.caption.name); }
  }
  return { found, unseen };
}

const attrs = (tag) => Object.fromEntries([...tag.matchAll(/\b(\w+)="([^"]*)"/g)].map(([, k, v]) => [k, v]));
const boxOf = (a) => { const [x, y, w, h] = ["left", "top", "width", "height"].map((k) => Number(a[k]) || 0); return { x, y, w, h, right: x + w, bottom: y + h }; };
const union = (boxes) => { const x = Math.min(...boxes.map((b) => b.x)), y = Math.min(...boxes.map((b) => b.y)), right = Math.max(...boxes.map((b) => b.right)), bottom = Math.max(...boxes.map((b) => b.bottom)); return { x, y, right, bottom, w: right - x, h: bottom - y }; };
const beside = (a, b) => Math.min(a.right, b.right) - Math.max(a.x, b.x) > 0;
const decode = (t) => t.replace(/<[^>]+>/g, "").replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n))).replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&amp;/g, "&");

/** Words on one baseline read as one line; a wide gap between them is another column. */
function linesOf(pieces) {
  const lines = [];
  for (const p of [...pieces].sort((a, b) => a.y - b.y || a.x - b.x)) {
    const line = lines.find((l) => Math.abs(l.y - p.y) <= 4 && p.x - l.right < 40 && p.x >= l.x);
    if (line) { line.text += `${p.x - line.right > 2 ? " " : ""}${p.text}`; Object.assign(line, union([line, p])); } else lines.push({ ...p });
  }
  return lines.sort((a, b) => a.y - b.y);
}

/** The pages as Poppler lays them out: lines of text and pictures, with what every page repeats taken out. */
export function readLayout(xml) {
  const pages = xml.split(/<page\b/).slice(1).map((chunk) => {
    const page = attrs(chunk.slice(0, chunk.indexOf(">")));
    return {
      number: Number(page.number), w: Number(page.width), h: Number(page.height),
      images: [...chunk.matchAll(/<image\b[^>]*>/g)].map(([tag]) => boxOf(attrs(tag))).filter((b) => b.w > 40 && b.h > 40),
      lines: linesOf([...chunk.matchAll(/<text\b([^>]*)>([\s\S]*?)<\/text>/g)].map(([, a, inner]) => ({ ...boxOf(attrs(a)), text: decode(inner) })).filter((t) => t.text.trim())),
    };
  });
  // A letterhead, a watermark, a running title: the same thing in the same place.
  const count = (list, key) => { const seen = new Map(); for (const page of pages) for (const k of new Set(list(page).map(key))) seen.set(k, (seen.get(k) ?? 0) + 1); return (item) => pages.length > 2 && seen.get(key(item)) > 0.6 * pages.length; };
  const repeatedImage = count((p) => p.images, (b) => [b.x, b.y, b.w, b.h].map((n) => Math.round(n / 4)).join());
  const repeatedLine = count((p) => p.lines, (l) => `${Math.round(l.y / 6)} ${l.text.replace(/\d+/g, "#")}`);
  for (const page of pages) {
    page.images = page.images.filter((b) => !repeatedImage(b) && b.w * b.h < 0.9 * page.w * page.h);
    for (const l of page.lines) { l.running = repeatedLine(l); l.caption = l.running || isListed(l.text) ? null : captionIn(l.text); }
  }
  return pages;
}

const HEADING = /^(?:chapter\s+)?\d+(?:\.\d+)*[.):]?\s+[A-Z]/i;
const NEAR = 90;

/** Where on its page a caption's figure is, or null. `drawn` when only lines are there, which has to be looked at. */
export function figureBox(page, caption) {
  const others = page.lines.filter((l) => l.caption && l !== caption);
  const between = (a, b) => others.some((l) => l.y >= a && l.y < b && beside(l, caption));
  const gather = (seed) => {
    // Halves set side by side or stacked make one figure.
    const group = [seed];
    for (let grew = true; grew;) {
      grew = false;
      for (const b of page.images) {
        const all = union(group);
        if (group.includes(b) || between(Math.min(all.y, b.y), Math.max(all.bottom, b.bottom))) continue;
        const level = Math.min(all.bottom, b.bottom) - Math.max(all.y, b.y) > 0 && Math.max(all.x, b.x) - Math.min(all.right, b.right) < NEAR;
        const stacked = beside(all, b) && Math.max(all.y, b.y) - Math.min(all.bottom, b.bottom) < 40;
        if (level || stacked) { group.push(b); grew = true; }
      }
    }
    return union(group);
  };
  const above = page.images.filter((b) => b.bottom <= caption.y + 8 && caption.y - b.bottom < NEAR && beside(b, caption) && !between(b.bottom, caption.y)).sort((a, b) => b.bottom - a.bottom)[0];
  if (above) return { ...gather(above), drawn: false };

  const widest = Math.max(...page.lines.map((l) => l.w), 1);
  const ends = page.lines.filter((l) => l.bottom <= caption.y + 4 && l !== caption && (l.caption || l.running || l.w >= 0.6 * widest || HEADING.test(l.text.trim())));
  const text = union(page.lines);
  const top = ends.length ? Math.max(...ends.map((l) => l.bottom)) + 4 : Math.max(page.h * 0.05, text.y - page.h * 0.4);
  if (caption.y - top >= 70) return { ...union([{ x: text.x, y: top, right: text.right, bottom: caption.y - 2 }]), drawn: true };

  const below = page.images.filter((b) => b.y >= caption.bottom - 8 && b.y - caption.bottom < NEAR && beside(b, caption)).sort((a, b) => a.y - b.y)[0];
  if (!below || others.some((l) => l.y >= below.bottom - 8 && l.y - below.bottom < NEAR && beside(l, below))) return null;
  return { ...gather(below), drawn: false };
}

/** Whether anything but words is on a piece of a page. An empty gap above a caption is no figure. */
async function hasDrawing(image, box, page, scale) {
  const { data, info } = await image.clone().greyscale().raw().toBuffer({ resolveWithObject: true });
  const words = page.lines.map((l) => [l.x - box.x - 3, l.y - box.y - 3, l.right - box.x + 3, l.bottom - box.y + 3].map((n) => n * scale));
  let ink = 0;
  for (let y = 0; y < info.height; y += 2) for (let x = 0; x < info.width; x += 2) {
    if (data[(y * info.width + x) * info.channels] < 170 && !words.some(([l, t, r, b]) => x >= l && x <= r && y >= t && y <= b)) ink++;
  }
  return ink / ((info.width * info.height) / 4) > 0.002;
}

const AT_ONCE = 4;
const READ_MS = 45_000;

async function several(items, work) {
  const out = [], queue = [...items.entries()];
  await Promise.all(Array.from({ length: Math.min(AT_ONCE, queue.length) }, async () => {
    for (let next = queue.shift(); next; next = queue.shift()) out[next[0]] = await work(next[1]);
  }));
  return out;
}

/** The pages worth opening: those with a caption, and two without, to tell what every page repeats. */
export function pagesToRead(text, only = null) {
  const pages = text.split("\f").map((t, i) => ({ number: i + 1, captioned: t.split("\n").some((l) => { const c = isListed(l) ? null : captionIn(l); return c && (!only || only.includes(c.name)); }), text: t }))
    .filter((p) => p.text.trim());
  const captioned = pages.filter((p) => p.captioned).slice(0, PICTURES_MOST);
  if (!captioned.length) return [];
  const near = (p) => Math.min(...captioned.map((c) => Math.abs(c.number - p.number)));
  const plain = pages.filter((p) => !p.captioned).sort((a, b) => near(a) - near(b)).slice(0, 2);
  return [...captioned, ...plain].map((p) => p.number).sort((a, b) => a - b);
}

async function pagePictures(bytes, only = null) {
  return inOwnFolder(async (dir) => {
    const file = path.join(dir, "src.pdf"), until = Date.now() + READ_MS;
    await writeFile(file, bytes);
    const { stdout } = await run("pdftotext", ["-layout", "-enc", "UTF-8", file, "-"], { timeout: 60_000, maxBuffer: 64 * 1024 * 1024 });
    // Page by page: laying a page out unpacks all its pictures, a watermark
    // each time, which over a whole report takes minutes.
    const laid = await several(pagesToRead(stdout, only), async (n) => {
      if (Date.now() > until) return "";
      const out = path.join(dir, `layout-${n}`);
      await run("pdftohtml", ["-xml", "-q", "-nodrm", "-f", String(n), "-l", String(n), file, out], { timeout: 30_000 }).catch(() => {});
      return readFile(`${out}.xml`, "utf8").catch(() => "");
    });
    const found = await several(readLayout(laid.join("\n")), async (page) => {
      const captions = page.lines.filter((l) => l.caption && (!only || only.includes(l.caption.name)));
      const boxes = captions.map((l) => ({ caption: l.caption, box: figureBox(page, l) })).filter((x) => x.box);
      if (!boxes.length || Date.now() > until) return [];
      const out = path.join(dir, `page-${page.number}`);
      await run("pdftoppm", ["-png", "-r", String(CROP_DPI), "-f", String(page.number), "-l", String(page.number), "-singlefile", file, out], { timeout: 30_000 });
      const { width, height } = await sharp(`${out}.png`).metadata();
      const scale = width / page.w, pictures = [];
      for (const { caption, box } of boxes) {
        const left = Math.max(0, Math.floor(box.x * scale)), top = Math.max(0, Math.floor(box.y * scale));
        const piece = sharp(await sharp(`${out}.png`).extract({ left, top, width: Math.max(1, Math.min(width - left, Math.ceil(box.w * scale))), height: Math.max(1, Math.min(height - top, Math.ceil(box.h * scale))) }).png().toBuffer());
        if (box.drawn && !(await hasDrawing(piece, box, page, scale))) continue;
        pictures.push(await kept(box.drawn ? sharp(await piece.trim({ threshold: 12 }).extend({ top: 12, bottom: 12, left: 12, right: 12, background: "#ffffff" }).png().toBuffer()) : piece, caption));
      }
      return pictures;
    });
    return found.flat();
  });
}

/**
 * The captioned pictures of a Word file or a PDF. Never a reason to refuse the
 * file: what cannot be read is simply not offered.
 */
export async function documentPictures(bytes, ext) {
  let found = [];
  try {
    if (ext === "pdf") found = await pagePictures(bytes);
    else if (ext === "docx") {
      const word = await wordPictures(bytes);
      found = word.found;
      if (word.unseen.length) found = [...found, ...await pagePictures(await convertOffice(bytes, { ext, to: "pdf", out: "pdf" }), word.unseen).catch(() => [])];
    }
  } catch { /* the text was read; its pictures were not */ }
  const seen = new Set();
  return found.filter((p) => !seen.has(p.name) && seen.add(p.name)).slice(0, PICTURES_MOST);
}

const FOLDER = "figures";
const INDEX = "figures.json";

/** Kept beside whatever pictures are there already. Answers with what each is now called. */
export async function writePictures(dir, pictures) {
  const at = path.join(dir, FOLDER);
  if (!pictures.length) return [];
  await mkdir(at, { recursive: true });
  const before = await listPictures(dir);
  const index = await Promise.all(pictures.map(async ({ bytes, name, caption, ext, width, height, from, given }, i) => {
    const file = `${before.length + i + 1}.${ext === "jpg" ? "jpg" : "png"}`;
    await writeFile(path.join(at, file), bytes);
    return { file, name, caption, width, height, ...(from ? { from } : {}), ...(given ? { given } : {}) };
  }));
  await writeFile(path.join(at, INDEX), JSON.stringify([...before, ...index]), "utf8");
  return index;
}

/** A picture somebody attached as one, ready to be put on a slide. */
export async function attachedPicture(bytes, name) {
  let image, format;
  try { image = sharp(bytes, { failOn: "error" }); ({ format } = await image.metadata()); } catch { format = null; }
  if (!["png", "jpeg", "webp", "gif"].includes(format)) throw new Error("this picture could not be opened: use a PNG, JPEG or WebP");
  return kept(image, { name: "Picture", caption: pictureSubject(name) });
}

/** What a picture's file name says it shows, or nothing when a camera or a screenshot tool named it. */
export function pictureSubject(name) {
  const said = tidy(String(name ?? "").replace(/\.[a-z0-9]+$/i, "").replace(/[_-]+/g, " "));
  return /[a-z]{3}/i.test(said) && !/^(?:img|image|dsc|dscn|pxl|photo|picture|screen ?shot|screenshot|whatsapp|untitled|download|snapchat|signal|scan)\b/i.test(said) ? said.slice(0, 120) : "";
}

/** The first page of a PDF, small, to know a file by. */
export async function firstPage(bytes) {
  return inOwnFolder(async (dir) => {
    const file = path.join(dir, "file.pdf"), out = path.join(dir, "page");
    await writeFile(file, bytes);
    await run("pdftoppm", ["-png", "-r", "50", "-f", "1", "-l", "1", "-singlefile", file, out], { timeout: 15_000 });
    const small = await sharp(`${out}.png`).resize({ width: 240, height: 240, fit: "cover", position: "top" }).webp({ quality: 50 }).toBuffer();
    return `data:image/webp;base64,${small.toString("base64")}`;
  });
}

export async function listPictures(dir) {
  try {
    const list = JSON.parse(await readFile(path.join(dir, FOLDER, INDEX), "utf8"));
    return (Array.isArray(list) ? list : []).filter((p) => /^\d+\.(?:png|jpg)$/.test(p?.file ?? ""));
  } catch { return []; }
}

export async function readPictures(dir) {
  return Promise.all((await listPictures(dir)).map(async (p) => ({ ...p, ext: p.file.split(".")[1], bytes: await readFile(pictureFile(dir, p.file)) })));
}

export const pictureFile = (dir, file) => path.join(dir, FOLDER, path.basename(file));

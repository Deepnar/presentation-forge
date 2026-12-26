// A project as files other than PowerPoint: a PDF to hand in, its words as
// Markdown, or everything it holds in one zip; or one slide as a picture. The PowerPoint in the zip
// carries no source notes, so the sources go beside it as a list.
import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import JSZip from "jszip";
import YAML from "yaml";
import { DECKS } from "../paths.js";
import { libreofficeToPdf } from "../preview.js";
import { projectStore } from "./backend.js";
import { scenesForExport } from "./assets.js";
import { createSourceRegistry } from "./sources.js";
import { projectPresenters } from "./presenters.js";
import { renderProjectReport, slideText } from "./report.js";
import { renderProjectScript } from "./script.js";
import { renderPptx, preflightScenes } from "../../packages/renderer-pptx/render.ts";

const refuse = (code, message, details) => Object.assign(new Error(message), { code, details });

async function pptxBytes(store, who, doc) {
  const plain = doc.scenes.map(({ citations: _refs, ...scene }) => scene);
  const unsafe = await preflightScenes(plain);
  if (unsafe.length) throw refuse("export-unsafe", "a slide holds something PowerPoint cannot carry", unsafe);
  return renderPptx(await scenesForExport(store, { ...who, id: doc.id }, plain), { title: doc.title });
}

async function pdfBytes(pptx, { picture = false } = {}) {
  const dir = await mkdtemp(path.join(tmpdir(), "forge-pdf-"));
  try {
    const file = path.join(dir, "deck.pptx");
    await writeFile(file, pptx);
    const pdf = await libreofficeToPdf(file, { outDir: path.join(dir, "pdf") });
    if (!picture) return await readFile(pdf);
    // 1920 pixels across, whatever the slide measures.
    await promisify(execFile)("pdftoppm", ["-png", "-singlefile", "-scale-to-x", "1920", "-scale-to-y", "-1", pdf, path.join(dir, "slide")], { timeout: 60_000 });
    return await readFile(path.join(dir, "slide.png"));
  } finally { await rm(dir, { recursive: true, force: true }); }
}

export function scenesToMarkdown(title, scenes, presenters = []) {
  const names = new Map(presenters.map((p) => [p.id, p.name]));
  const parts = scenes.map((scene, i) => {
    const { title: heading, body } = slideText(scene);
    return [
      `## ${i + 1}. ${heading || "Untitled"}`,
      names.get(scene.id) ? `*${names.get(scene.id)}*` : "",
      body.split("\n").filter((l) => l.trim()).map((l) => `- ${l.trim()}`).join("\n"),
      scene.notes?.trim() ? scene.notes.trim().split("\n").map((l) => `> ${l}`.trimEnd()).join("\n") : "",
    ].filter(Boolean).join("\n\n");
  });
  return `# ${title}\n\n${parts.join("\n\n")}\n`;
}

async function sourceList(store, who, id) {
  const binding = { id, owner: who.owner }, registry = createSourceRegistry(store), rows = [];
  const seen = await registry.inspect(binding);
  for (let cursor = null; seen.ok;) {
    const page = await registry.list(binding, { generation: seen.catalog.generation, revision: seen.catalog.revision, cursor });
    if (!page.ok) break;
    rows.push(...page.sources);
    if (!(cursor = page.cursor)) break;
  }
  return rows.length ? `# Sources\n\n${rows.map((s) => `- ${s.title}\n  ${s.url}`).join("\n")}\n` : null;
}

// What the deck this project was made from keeps beside it. The project names
// that deck, and a saved project can be made to name any: only the same
// owner's is read.
async function deckFiles(doc, owner) {
  const slug = doc.origin?.sourceDeck;
  if (typeof slug !== "string" || !/^[a-z0-9][a-z0-9_-]{0,99}$/.test(slug)) return [];
  const read = (name) => readFile(path.join(DECKS, slug, name)).catch(() => null);
  const meta = await read("meta.yaml");
  if (!meta || (YAML.parse(meta.toString("utf8"))?.owner ?? null) !== owner) return [];
  const files = [["research.md", await read("research/notes.md")], ["report.docx", await read("out/report.docx")]];
  return files.filter(([, bytes]) => bytes);
}

export const DOWNLOADS = Object.freeze({
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation", pdf: "application/pdf", md: "text/markdown; charset=utf-8", zip: "application/zip", png: "image/png",
});

export async function projectDownload({ owner = null, admin = false, id, format, slide = null }) {
  if (!Object.hasOwn(DOWNLOADS, format)) throw refuse("bad-format", "choose pptx, pdf, md, zip or png");
  const store = await projectStore(), who = { owner, admin };
  const { doc } = await store.getProject({ ...who, id });
  if (!doc) throw refuse("not-found", "no such project");
  const out = (bytes) => ({ bytes, type: DOWNLOADS[format], title: doc.title });
  if (format === "png") {
    // Shown on its own, a slide hidden from the talk is still a picture.
    const scenes = doc.scenes.filter((s) => s.id === slide).map(({ hidden: _hidden, ...scene }) => scene);
    if (!scenes.length) throw refuse("not-found", "no such slide");
    return { ...out(await pdfBytes(await pptxBytes(store, who, { ...doc, scenes }), { picture: true })), part: `slide ${doc.scenes.findIndex((s) => s.id === slide) + 1}` };
  }
  if (format === "pptx") return out(await pptxBytes(store, who, doc));
  if (format === "pdf") return out(await pdfBytes(await pptxBytes(store, who, doc)));
  const { slides } = await projectPresenters({ ...who, id });
  const words = scenesToMarkdown(doc.title, doc.scenes, slides);
  if (format === "md") return out(Buffer.from(words, "utf8"));

  const zip = new JSZip(), pptx = await pptxBytes(store, who, doc);
  zip.file("presentation.pptx", pptx).file("presentation.pdf", await pdfBytes(pptx)).file("slides.md", words);
  const sources = await sourceList(store, who, id);
  if (sources) zip.file("sources.md", sources);
  if (doc.scenes.some((s) => s.notes?.trim())) zip.file("speaker script.docx", (await renderProjectScript({ ...who, id })).bytes);
  for (const [name, bytes] of await deckFiles(doc, owner)) zip.file(name, bytes);
  const { documents = [] } = await store.listProjectDocuments({ ...who, id });
  for (const [i, d] of documents.entries()) {
    // Without a report template on this install the rest is still worth having.
    try { zip.file(`report ${documents.length - i}.docx`, (await renderProjectReport({ ...who, id, documentId: d.id })).bytes); }
    catch (error) { if (error.code !== "no-donor") throw error; }
  }
  return out(await zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" }));
}

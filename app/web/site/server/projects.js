// Projects: opened, edited, restyled, presented and exported by Forge's own
// code, here in the page. Only what needs an AI, LibreOffice or a file reader
// on a server is played back or explained.
import JSZip from "jszip";
import { validateSavePayload } from "../../../../packages/projects/document.js";
import { validateScene } from "../../../../packages/model/scene.ts";
import { preflightScenes, renderPptx } from "../../../../packages/renderer-pptx/render.ts";
import { assetRef, prepareAsset, scenesForExport } from "./assets.js";
import { readProjectCover } from "../../../../src/projects/cover.js";
import { chooseProjectTheme } from "../../../../src/projects/retheme.js";
import { slideLayoutOptions } from "../../../../src/projects/slide-layouts.js";
import { projectFromType, projectSlideTypes, slideOfType, slideOfWords, themedSlideTypes } from "../../../../src/projects/slide-types.js";
import { projectPresenters, setPresenters } from "../../../../src/projects/presenters.js";
import { reportSlides } from "../../../../src/projects/report-slides.js";
import { renderProjectScript } from "../../../../src/projects/script-file.js";
import { scenesToMarkdown } from "../../../../src/projects/slide-words.js";
import { data } from "./data.js";
import { events, file, fileName, needsForge, ok, refuse, stale } from "./http.js";
import { seeded } from "./seed.js";
import { store } from "./store.js";

const DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
const PPTX = "application/vnd.openxmlformats-officedocument.presentationml.presentation";
const P = "/api/v2/projects";
const at = (rest = "") => new RegExp(`^${P}/([^/]+)${rest}$`);
const place = (n, otherwise) => (Number.isInteger(n) && n >= 0 && n <= 500 ? n : otherwise);
const saved = (out) => (out.status === "stale" ? stale(out) : ok({ project: out.doc, ...(out.status === "noop" ? { noop: true } : {}) }));
const site = (name) => fetch(`./trial/files/${name}`).then((r) => r.arrayBuffer());
const pages = Array.from({ length: 9 }, (_, i) => `./trial/pages/${String(i + 1).padStart(2, "0")}.webp`);

async function opened(id) {
  const { doc } = await store.getProject({ id });
  if (!doc) throw refuse("not-found", "This presentation is no longer here. The trial starts afresh each time the page is loaded.");
  return doc;
}
const isRecorded = async (doc) => doc.origin?.sourceDeck === (await data("run")).slug;

async function powerpoint(doc) {
  const scenes = doc.scenes.map(({ citations: _refs, ...scene }) => scene), unsafe = await preflightScenes(scenes);
  if (unsafe.length) throw refuse("invalid-document", "a slide holds something PowerPoint cannot carry", unsafe);
  return renderPptx(await scenesForExport(store, { id: doc.id }, scenes), { title: doc.title });
}

async function download(id, format) {
  const doc = await opened(id), name = `${fileName(doc.title)}.${format}`;
  if (format === "pptx") return file(await powerpoint(doc), PPTX, name);
  if (format === "pdf") {
    if (await isRecorded(doc) && !store.touched(id)) return file(await site("heatwave.pdf"), "application/pdf", name);
    throw needsForge("A PDF of a presentation you changed");
  }
  if (format === "png") throw needsForge("Saving a slide as a picture");
  const words = scenesToMarkdown(doc.title, doc.scenes, (await projectPresenters({ id })).slides);
  if (format === "md") return file(words, "text/markdown; charset=utf-8", name);
  if (format !== "zip") throw refuse("not-found", "no such format");
  const zip = new JSZip().file("presentation.pptx", await powerpoint(doc)).file("slides.md", words);
  if (doc.scenes.some((s) => s.notes?.trim())) zip.file("speaker script.docx", (await renderProjectScript({ id })).bytes);
  if (await isRecorded(doc) && (await store.listProjectDocuments({ id })).documents.length) zip.file("report.docx", await site("heatwave-report.docx"));
  return file(await zip.generateAsync({ type: "uint8array", compression: "DEFLATE" }), "application/zip", name);
}

async function writeReport(id, send, wait) {
  const doc = await opened(id);
  if (!await isRecorded(doc)) throw needsForge("Writing a report for this presentation");
  const { document } = await data("run"), sections = document.body.order;
  send("status", { status: "report_planning" });
  await wait(1500);
  for (const [index, section] of sections.entries()) { send("status", { status: "report_writing", index, total: sections.length, section }); await wait(1100); }
  const made = { ...structuredClone(document), id: `doc_${crypto.randomUUID().replaceAll("-", "").slice(0, 16)}`, basisRevision: doc.revision, createdAt: new Date().toISOString() };
  await store.putProjectDocument({ id, document: made });
  send("result", { document: { id: made.id, kind: "report", title: made.title, basisRevision: doc.revision }, skipped: [], sections: sections.length });
}

async function writeScript(id, { scenes, overwrite }, send, wait) {
  const doc = await opened(id), slides = scenes ?? doc.scenes;
  if (!await isRecorded(doc)) throw needsForge("Writing a script for this presentation");
  const notes = new Map((await data("project")).project.scenes.map((s) => [s.id, s.notes]));
  let written = 0, skipped = 0;
  for (const [index, scene] of slides.entries()) {
    send("status", { status: "script", index, total: slides.length });
    const words = notes.get(scene.id), kept = scene.notes?.trim() && !overwrite;
    if (!words || kept) { skipped++; send("slide", { slideId: scene.id, skipped: true, reason: kept ? "your own notes" : "no words on the slide" }); continue; }
    await wait(700);
    written++;
    send("slide", { slideId: scene.id, words });
  }
  send("result", { written, skipped });
}

const routes_ = [
  ["GET", /^\/api\/v2\/slide-types$/, async (_at, { query }) => ok(await themedSlideTypes({ theme: query.get("theme") || undefined, mode: "light" }))],
  ["GET", /^\/api\/v2\/projects$/, async () => ok(await store.listProjects())],
  ["POST", /^\/api\/v2\/projects$/, async (_at, { body }) => {
    const { title, scenes, theme, origin } = body, verdict = await validateSavePayload({ baseRevision: 0, title: String(title ?? "").trim(), scenes, theme, origin });
    if (!verdict.ok) throw refuse("invalid-document", verdict.errors[0], verdict.errors);
    return ok({ project: (await store.createProject({ title: title.trim(), scenes, theme, origin })).doc });
  }],
  ["POST", /^\/api\/v2\/projects\/from-slide-type$/, async (_at, { body }) => ok({ project: await projectFromType({ title: String(body.title ?? "").trim().slice(0, 200) || "Untitled presentation", type: String(body.type ?? ""), theme: body.theme || undefined }) })],
  ["POST", /^\/api\/v2\/projects\/import-pptx$/, () => { throw needsForge("Opening your own PowerPoint file"); }],
  ["GET", at(), async ([id]) => ok({ project: await opened(id) })],
  ["PUT", at(), async ([id], { body }) => saved(await store.saveProject({ ...body, id }))],
  ["PATCH", at(), async ([id], { body }) => saved(await store.renameProject({ ...body, id }))],
  ["DELETE", at(), async ([id]) => { await opened(id); await store.deleteProject({ id }); return ok(); }],
  ["POST", at("/copy"), async ([id], { body }) => {
    const from = await opened(id), { intent } = await store.getProjectIntent({ id });
    const { doc } = await store.createProject({ title: String(body.title ?? from.title).trim(), scenes: body.scenes ?? from.scenes, theme: body.theme ?? from.theme, origin: { kind: "mixed" } });
    await store.putProjectIntent({ id: doc.id, intent });
    return ok({ project: doc });
  }],
  ["GET", at("/cover"), async ([id], { query }) => ok({ cover: await readProjectCover(store, { id, revision: Number(query.get("revision")) }) })],
  ["GET", at("/revisions"), async ([id]) => ok(await store.listRevisions({ id }))],
  ["GET", at("/revisions/(\\d+)"), async ([id, rev]) => {
    const out = await store.getRevision({ id, revision: Number(rev) });
    if (out.pruned) throw refuse("revision-pruned", `version ${rev} can no longer be opened`);
    return ok({ revision: out.meta, project: out.doc });
  }],
  ["POST", at("/restore"), async ([id], { body }) => {
    const out = await store.restoreRevision({ id, targetRevision: body.revision, baseRevision: body.baseRevision, provenance: body.provenance });
    return out.status === "stale" ? stale(out) : ok({ project: out.doc, restoredFrom: out.restoredFrom });
  }],
  ["POST", at("/theme"), async ([id], { body }) => saved(await chooseProjectTheme({ id, theme: body.theme, mode: body.mode ?? "light", baseRevision: body.baseRevision }))],
  ["GET", at("/look"), async ([id]) => { await opened(id); return ok({ look: null }); }],
  ["POST", at("/look"), () => { throw needsForge("Taking the look of your own PowerPoint"); }],
  ["POST", at("/slides/from-words"), async ([id], { body }) => { const index = place(body.index, 0); return ok({ scene: await slideOfWords({ id, title: body.title, text: body.text, index, total: place(body.total, index + 1) }) }); }],
  ["POST", at("/slides/([^/]+)/layouts"), async ([id, slideId], { body }) => ok(await slideLayoutOptions({ id, slideId, scene: body.scene ?? null, index: body.index ?? null, total: body.total ?? null }))],
  ["GET", at("/slide-types"), async ([id]) => ok(await projectSlideTypes({ id }))],
  ["POST", at("/slide-types/([^/]+)"), async ([id, type], { body }) => { const index = place(body.index, 0); return ok({ scene: await slideOfType({ id, type, index, total: place(body.total, index + 1) }) }); }],
  ["GET", at("/layouts"), async () => ok(await store.listProjectLayouts())],
  ["POST", at("/layouts"), async (_at, { body }) => {
    if (!body.name?.trim() || !(await validateScene(body.scene)).ok) throw refuse("invalid-document", "this slide cannot be saved as a layout");
    const layout = { id: `layout_${crypto.randomUUID().replaceAll("-", "").slice(0, 16)}`, name: body.name.trim(), scene: body.scene };
    await store.putProjectLayout({ layout });
    return ok({ layout });
  }],
  ["POST", at("/layouts/([^/]+)/use"), async ([, layoutId]) => {
    const { layout } = await store.useProjectLayout({ layoutId });
    if (!layout) throw refuse("not-found", "this layout no longer exists");
    return ok({ layout });
  }],
  ["DELETE", at("/layouts/([^/]+)"), async ([, layoutId]) => { await store.deleteProjectLayout({ layoutId }); return ok(); }],
  ["GET", at("/assets"), async ([id]) => ok({ assets: (await store.listProjectAssets({ id })).map(({ hash, ...a }) => ({ ...a, src: assetRef(hash) })) })],
  ["POST", at("/assets"), async (_at, request) => { const { asset } = await store.putProjectAsset({ asset: await prepareAsset(await request.bytes()) }); return ok({ asset: { ...asset, src: assetRef(asset.hash) } }); }],
  ["GET", at("/files"), async ([id]) => { await opened(id); return ok({ files: [] }); }],
  ["POST", at("/files"), () => { throw needsForge("Reading your own files"); }],
  ["GET", at("/presenters"), async ([id]) => ok(await projectPresenters({ id }))],
  ["POST", at("/presenters"), async ([id], { body }) => saved(await setPresenters({ id, baseRevision: body.baseRevision, slides: body.slides ?? {}, share: body.share ?? null }))],
  ["GET", at("/citation-view"), async ([id], { query }) => {
    const doc = await opened(id);
    return ok({ snapshot: { projectId: id, projectRevision: doc.revision, sourceGeneration: 0, sourceRevision: 0 }, scope: { slideId: query.get("slide"), elementId: query.get("element"), status: "present" }, total: 0, rows: [], nextCursor: null });
  }],
  ["GET", at("/documents"), async ([id]) => ok(await store.listProjectDocuments({ id }))],
  ["GET", at("/documents/([^/]+)"), async ([id, documentId]) => {
    const { document } = await store.getProjectDocument({ id, documentId });
    if (!document) throw refuse("not-found", "no such document");
    return ok({ document });
  }],
  ["DELETE", at("/documents/([^/]+)"), async ([id, documentId]) => { await store.deleteProjectDocument({ id, documentId }); return ok(); }],
  ["POST", at("/documents/([^/]+)/slides"), async ([id, documentId], { body }) => ok({ scenes: await reportSlides({ id, documentId, sections: body.sections, index: body.index ?? 0, total: body.total ?? null }) })],
  ["GET", at("/documents/([^/]+)/docx"), async ([id]) => file(await site("heatwave-report.docx"), DOCX, `${fileName((await opened(id)).title)}.docx`)],
  ["POST", at("/documents/([^/]+)/pages"), (_at, { signal }) => events(signal, async (send, wait) => {
    for (const step of ["word", "numbering", "laying-out", "drawing"]) { send("step", { step }); await wait(450); }
    send("result", { pages });
  })],
  ["POST", at("/report"), ([id], { signal }) => events(signal, (send, wait) => writeReport(id, send, wait))],
  ["POST", at("/script"), ([id], { body, signal }) => events(signal, (send, wait) => writeScript(id, body, send, wait))],
  ["POST", at("/script/docx"), async ([id], { body }) => { const { title, bytes } = await renderProjectScript({ id, scenes: body.scenes ?? null }); return file(bytes, DOCX, `${fileName(title)} - speaker script.docx`); }],
  ["GET", at("/download/(\\w+)"), ([id, format]) => download(id, format)],
  ["GET", at("/export\\.pptx"), async ([id]) => { const doc = await opened(id); return file(await powerpoint(doc), PPTX, `${id}.pptx`, { "X-Forge-Project-Revision": String(doc.revision) }); }],
];
// Every project route finds the trial's presentations already there.
export const routes = routes_.map(([method, pattern, run]) => [method, pattern, async (...args) => { await seeded(); return run(...args); }]);

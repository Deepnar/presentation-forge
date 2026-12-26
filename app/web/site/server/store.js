// In place of src/projects/backend.js: projects kept in this page and nowhere
// else. It answers as src/projects/store.js does, revisions included, so the
// code above it cannot tell. Loading the page again starts afresh.
import { buildProjectDocument, projectSummary, validateProjectDocument, validateSavePayload } from "../../../../packages/projects/document.js";
import { MAX_AUDIT_ROWS, MAX_RECOVERABLE_REVISIONS, buildAudit, computePrunePlan, revisionMeta, validateProvenance } from "../../../../src/projects/history.js";

const refuse = (code, message, details) => Object.assign(new Error(message), { code, ...(details ? { details } : {}) });
const copy = (v) => (v == null ? v : structuredClone(v));
const now = () => new Date().toISOString();

const projects = new Map(); // id → { doc, intent, revisions, documents }
const assets = new Map(); // hash → { hash, mime, width, height, size, bytes | file }
const addresses = new Map();
const layouts = new Map();

const at = (id) => projects.get(id) ?? (() => { throw refuse("not-found", `no such project ${id}`); })();

function record(p, kind, provenance = null, restoredFrom = null) {
  p.revisions.unshift({ project_id: p.doc.id, revision: p.doc.revision, created_at: p.doc.updatedAt, kind, payload: copy(p.doc), audit: JSON.stringify(buildAudit({ doc: p.doc, kind, provenance, restoredFrom })) });
  const plan = computePrunePlan(p.revisions.map((r) => ({ revision: r.revision, hasPayload: Boolean(r.payload) })), restoredFrom);
  p.revisions = p.revisions.filter((r) => !plan.remove.includes(r.revision));
  for (const r of p.revisions) if (plan.nullPayload.includes(r.revision)) r.payload = null;
}

async function put(p, change, kind, provenance, restoredFrom) {
  const said = validateProvenance(provenance ?? undefined);
  if (!said.ok) throw refuse("invalid-document", said.errors[0], said.errors);
  const next = { ...copy(p.doc), ...change, updatedAt: now(), revision: p.doc.revision + 1 };
  for (const key of ["theme", "origin"]) if (next[key] === null) delete next[key];
  const verdict = await validateProjectDocument(next);
  if (!verdict.ok) throw refuse("invalid-document", verdict.errors[0], verdict.errors);
  p.doc = next;
  record(p, kind, said.provenance, restoredFrom ?? null);
  return copy(next);
}
const stale = (p, base) => (base === p.doc.revision ? null : { status: "stale", expected: p.doc.revision, actual: base });

export const store = {
  /** A project as it was recorded, its history beginning here. */
  begin({ project, intent = null, documents = [], updatedAt = now() }) {
    const p = { doc: { ...copy(project), revision: 0, createdAt: updatedAt, updatedAt }, intent: copy(intent), revisions: [], documents: copy(documents) };
    projects.set(project.id, p);
    record(p, "create");
    return copy(p.doc);
  },
  touched: (id) => (projects.get(id)?.doc.revision ?? 0) > 0,

  async getProject({ id }) { return { doc: copy(projects.get(id)?.doc ?? null) }; },
  async listProjects() {
    return { projects: [...projects.values()].map((p) => projectSummary(p.doc)).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)) };
  },
  async createProject({ title, scenes, theme = null, origin = null, assets: with_ = [] }) {
    const doc = buildProjectDocument({ title, scenes, theme, origin }), verdict = await validateProjectDocument(doc);
    if (!verdict.ok) throw refuse("invalid-document", verdict.errors[0], verdict.errors);
    for (const asset of with_) assets.set(asset.hash, asset);
    const p = { doc, intent: null, revisions: [], documents: [] };
    projects.set(doc.id, p);
    record(p, "create");
    return { doc: copy(doc) };
  },
  async saveProject({ id, baseRevision, title, scenes, theme, origin, provenance = null }) {
    const p = at(id), verdict = await validateSavePayload({ baseRevision, title, scenes, theme, origin });
    if (!verdict.ok) throw refuse("invalid-document", verdict.errors[0], verdict.errors);
    const late = stale(p, baseRevision);
    if (late) return late;
    const change = { scenes: copy(scenes), ...(title === undefined ? {} : { title: String(title).trim() }), ...(theme === undefined ? {} : { theme: copy(theme) }), ...(origin === undefined ? {} : { origin: copy(origin) }) };
    const same = Object.entries(change).every(([key, value]) => JSON.stringify(value ?? null) === JSON.stringify(p.doc[key] ?? null));
    if (same) return { status: "noop", doc: copy(p.doc) };
    return { status: "saved", doc: await put(p, change, "save", provenance) };
  },
  async renameProject({ id, baseRevision, title, provenance = null }) {
    const p = at(id), clean = String(title ?? "").trim();
    if (!clean || clean.length > 200) throw refuse("invalid-document", "title must be a non-empty string up to 200 chars");
    const late = stale(p, baseRevision);
    if (late) return late;
    if (clean === p.doc.title) return { status: "noop", doc: copy(p.doc) };
    return { status: "saved", doc: await put(p, { title: clean }, "rename", provenance) };
  },
  async deleteProject({ id }) { return { removed: projects.delete(id) }; },

  async listRevisions({ id }) {
    const p = at(id);
    return { currentRevision: p.doc.revision, retention: { maxRecoverable: MAX_RECOVERABLE_REVISIONS, maxAudit: MAX_AUDIT_ROWS }, revisions: p.revisions.map(revisionMeta) };
  },
  async getRevision({ id, revision }) {
    const row = at(id).revisions.find((r) => r.revision === revision);
    if (!row) throw refuse("not-found", `no such revision ${revision}`);
    return { found: true, pruned: !row.payload, meta: revisionMeta(row), doc: copy(row.payload) };
  },
  async restoreRevision({ id, targetRevision, baseRevision, provenance = null }) {
    const p = at(id), late = stale(p, baseRevision);
    if (late) return late;
    const row = p.revisions.find((r) => r.revision === targetRevision);
    if (!row) throw refuse("not-found", `no such revision ${targetRevision}`);
    if (!row.payload) throw refuse("revision-pruned", `revision ${targetRevision} can no longer be restored`);
    const { scenes, theme } = copy(row.payload);
    return { status: "restored", doc: await put(p, { scenes, ...(theme ? { theme } : {}) }, "restore", provenance, targetRevision), restoredFrom: targetRevision };
  },

  async getProjectIntent({ id }) { return { intent: copy(projects.get(id)?.intent ?? null) }; },
  async putProjectIntent({ id, intent }) { at(id).intent = copy(intent); return { stored: true }; },

  /** A picture that is a file of the site: fetched only when its bytes are needed. */
  publish(asset) { assets.set(asset.hash, asset); addresses.set(asset.hash, asset.file); },
  async putProjectAsset({ asset }) {
    if (!assets.has(asset.hash)) assets.set(asset.hash, asset);
    const { bytes: _, ...about } = asset;
    return { stored: true, asset: about };
  },
  async listProjectAssets({ id }) {
    const held = new Set([...JSON.stringify(at(id).doc.scenes).matchAll(/asset:([0-9a-f]{64})/g)].map((m) => m[1]));
    return [...assets.values()].filter((a) => held.has(a.hash)).map(({ bytes: _, file: __, ...about }) => about);
  },
  async getProjectAssets({ hashes }) {
    const wanted = [...hashes].map((h) => assets.get(h)).filter(Boolean);
    return new Map(await Promise.all(wanted.map(async (a) => {
      a.bytes ??= Buffer.from(new Uint8Array(await (await fetch(a.file)).arrayBuffer()));
      return [a.hash, a];
    })));
  },
  /** Where the page finds a stored picture. */
  addressOf(hash) {
    if (!addresses.has(hash)) {
      const asset = assets.get(hash);
      if (!asset) return "";
      addresses.set(hash, URL.createObjectURL(new Blob([asset.bytes], { type: asset.mime })));
    }
    return addresses.get(hash);
  },

  async listProjectDocuments({ id }) { return { documents: at(id).documents.map(({ body: _, ...about }) => copy(about)) }; },
  async getProjectDocument({ id, documentId }) { return { document: copy(at(id).documents.find((d) => d.id === documentId) ?? null) }; },
  async putProjectDocument({ id, document }) { at(id).documents.unshift(copy(document)); return { stored: true }; },
  async deleteProjectDocument({ id, documentId }) {
    const p = at(id), before = p.documents.length;
    p.documents = p.documents.filter((d) => d.id !== documentId);
    return { removed: p.documents.length < before };
  },

  async listProjectLayouts() { return { layouts: [...layouts.values()].map(copy) }; },
  async putProjectLayout({ layout }) { layouts.set(layout.id, copy(layout)); return { stored: true }; },
  async useProjectLayout({ layoutId }) { return { layout: copy(layouts.get(layoutId) ?? null) }; },
  async deleteProjectLayout({ layoutId }) { return { removed: layouts.delete(layoutId) }; },
};

export const projectStore = async () => store;

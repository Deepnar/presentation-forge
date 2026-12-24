// V2 project store — the one durable adapter for V2-6A.
//
// Interface (ProjectStore) so a future hosted database replaces this
// module without touching the project model, the engine, or the routes:
//
//   create({ owner, title, scenes, theme, origin, provenance? }) -> { doc }
//   get({ owner, id, admin }) -> { doc | null }
//   list({ owner, admin }) -> [summary]
//   save({ owner, id, admin, baseRevision, title?, scenes, theme?, origin?, provenance? })
//     -> { status: "saved"|"noop", doc } | { status: "stale", expected, actual }
//   rename({ owner, id, admin, baseRevision, title, provenance? })
//     -> { status: "saved"|"noop", doc } | { status: "stale", expected, actual }
//   remove({ owner, id, admin }) -> { removed: boolean }
//   listRevisions({ owner, id, admin }) -> { currentRevision, retention, revisions }
//   getRevision({ owner, id, admin, revision }) -> { found, pruned, meta, doc }
//   restoreRevision({ owner, id, admin, targetRevision, baseRevision, provenance? })
//     -> { status: "restored", doc, restoredFrom } | { status: "stale", expected, actual }
//
// Durability: node:sqlite file at CONFIG/forge.db (FORGE_DB_PATH
// override), WAL journal, one row per project holding the full versioned
// JSON. Saves run in BEGIN IMMEDIATE so two concurrent writers serialize;
// the revision check and the write share the transaction, so a stale
// writer cannot overwrite a newer commit. A failed save never touches the
// stored row — validation runs before the transaction opens.
//
// Durability limits (documented, not hidden): this is local disk, not
// cloud storage. It survives process restarts and OS reboots on the same
// volume, but not volume loss, image rebuilds without the mount, or
// multi-host deployments. Hosted mode still requires a session (see the
// routes); the store itself enforces owner scoping but not HTTP auth.
import { assetSchema } from "./asset-schema.js";
import { intentSchema } from "./intent-schema.js";
import { fileSchema, FILE_ROLES, FILE_LIMITS, layoutSchema, LAYOUT_LIMITS, MOVE_PROJECT_LAYOUTS, documentSchema, DOCUMENT_KINDS, DOCUMENT_LIMITS } from "./file-schema.js";
import { seedSources, SEED_SOURCE_SQL, seedSourceBytes } from "./source-seed.js";
import { ASSET_LIMITS, sceneAssetHashes } from "./assets.js";
import { getDb, closeDb } from "../db.js";
import {
  buildProjectDocument,
  validateProjectDocument,
  validateSavePayload,
  projectSummary,
  validProjectId,
  PROJECT_SCHEMA_VERSION,
} from "../../packages/projects/document.js";
import {
  ensureHistorySchema,
  insertRevisionRow,
  pruneHistory,
  ensureBaselineRow,
  revisionMeta,
  validateProvenance,
} from "./history.js";

import { validateImportRequest, replayImportedProject } from "../../packages/projects/import-request.js";
import { sourceSchema } from "./source-schema.js";
import { turnDiscoveryQuery } from './turn-discovery-query.js';

function storageFailure(error) {
  if (error?.code?.startsWith("ERR_SQLITE") || ["EACCES", "EPERM", "EROFS", "ENOSPC"].includes(error?.code)) {
    return Object.assign(new Error("project storage unavailable"), { code: "storage-unavailable" });
  }
  return error;
}

function ensureSchema() {
  const db = getDb();
  db.exec(`
    CREATE TABLE IF NOT EXISTS v2_projects (
      id TEXT PRIMARY KEY,
      owner TEXT,
      title TEXT NOT NULL,
      payload TEXT NOT NULL,
      revision INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_v2_projects_owner ON v2_projects(owner);
    CREATE TABLE IF NOT EXISTS v2_project_imports (
      request_key TEXT PRIMARY KEY,
      source_digest TEXT NOT NULL,
      project_id TEXT NOT NULL
    );
  `);
  db.exec(sourceSchema("sqlite"));
  db.exec(assetSchema("sqlite"));
  db.exec(intentSchema("sqlite"));
  db.exec(fileSchema("sqlite"));
  db.exec(layoutSchema("sqlite"));
  db.exec(documentSchema());
  ensureHistorySchema(db);
  moveProjectLayouts(db);
  return db;
}

// A savepoint, because a caller may be inside a transaction of its own.
function moveProjectLayouts(db) {
  if (!db.prepare("SELECT 1 FROM v2_project_layouts LIMIT 1").get()) return;
  db.exec("SAVEPOINT move_layouts");
  try {
    for (const sql of MOVE_PROJECT_LAYOUTS) db.exec(sql);
    db.exec("RELEASE move_layouts");
  } catch (err) {
    db.exec("ROLLBACK TO move_layouts; RELEASE move_layouts");
    throw err;
  }
}

function rowToDoc(row) {
  try {
    return JSON.parse(row.payload);
  } catch {
    return null;
  }
}

// Writers serialize through one FIFO lane: node:sqlite connections
// hold a single open transaction, and save validation awaits AJV, so
// two concurrent savers would otherwise BEGIN inside each other's
// transaction. Reads stay concurrent; every revision-changing op runs
// its check and its write inside its acquired turn (same shape as the
// engine's own boundary).
let writeTail = Promise.resolve();
function serializeWrite(job) {
  const run = writeTail.then(job, job);
  writeTail = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

// Canonical authorization predicate for every operation. Ownership
// must match EXACTLY: an authenticated caller (owner Alice) sees only
// Alice's rows, an anonymous local caller (owner null) sees only
// ownerless local rows, and nobody treats ownerless rows as public.
// Admins keep the established full-access policy. Every read and every
// write funnels through this one function — no ad hoc checks.
export function canAccessProject(row, { owner, admin }) {
  if (admin) return true;
  return (row.owner ?? null) === (owner ?? null);
}

function insertCreatedProject(db, doc, owner, provenance) {
  db.prepare("INSERT INTO v2_projects (id, owner, title, payload, revision, created_at, updated_at) VALUES (?,?,?,?,?,?,?)")
    .run(doc.id, owner ?? null, doc.title, JSON.stringify(doc), doc.revision, doc.createdAt, doc.updatedAt);
  insertRevisionRow(db, { projectId: doc.id, doc, kind: "create", provenance });
}

async function createProjectInner({ owner = null, title, scenes, theme = null, origin = null, provenance = null, importRequest = null, assets = [], id = null, sources = null }) {
  const request = validateImportRequest(importRequest, owner);
  const db = ensureSchema();
  const prov = validateProvenance(provenance ?? undefined);
  if (!prov.ok) {
    const err = new Error(prov.errors[0]);
    err.code = "invalid-document";
    err.details = prov.errors;
    throw err;
  }
  const doc = buildProjectDocument({ id, title, scenes, theme, origin });
  const seed = seedSources(doc, sources);
  const verdict = await validateProjectDocument(doc);
  if (!verdict.ok) {
    const err = new Error(`invalid project: ${verdict.errors[0]}`);
    err.code = "invalid-document";
    err.details = verdict.errors;
    throw err;
  }
  const now = doc.updatedAt;
  // The project row and its first history entry commit together:
  // a created project always has a recoverable rev-0 baseline.
  db.exec("BEGIN IMMEDIATE");
  try {
    if (request) {
      const link = db.prepare("SELECT * FROM v2_project_imports WHERE request_key=?").get(request.key);
      if (link) {
        const row = db.prepare("SELECT * FROM v2_projects WHERE id=?").get(link.project_id);
        const result = await replayImportedProject(link, request, row, owner);
        db.exec("COMMIT");
        return result;
      }
    }
    insertCreatedProject(db, doc, owner, prov.provenance);
    insertAssets(db, doc.id, assets);
    if (seed) {
      db.prepare(SEED_SOURCE_SQL.catalog).run(doc.id, 0, 1, seed.sources.length, seed.bytes, 1);
      const insert = db.prepare(SEED_SOURCE_SQL.source);
      for (const source of seed.sources) insert.run(doc.id, source.id, JSON.stringify(source), seedSourceBytes(source));
    }
    if (request) db.prepare("INSERT INTO v2_project_imports (request_key,source_digest,project_id) VALUES (?,?,?)").run(request.key, request.digest, doc.id);
    db.exec("COMMIT");
  } catch (err) {
    try {
      db.exec("ROLLBACK");
    } catch { /* already rolled back */ }
    if (err && (err.code === "invalid-document" || err.code === "storage-unavailable" || err.code === "import-source-changed" || err.code === "import-target-deleted" || err.code === "not-found" || err.code === "asset-quota")) throw err;
    const e = new Error(`storage unavailable: ${err.message}`);
    e.code = "storage-unavailable";
    throw e;
  }
  return { doc: structuredClone(doc), ...(request ? { reused: false } : {}) };
}

function assetBudgetError() {
  return Object.assign(new Error(`project images exceed ${ASSET_LIMITS.projectBytes / 1024 / 1024} MB`), { code: "asset-quota" });
}

// Content-addressed: a repeat of a stored image is a no-op, and the budget
// counts each distinct image once.
function insertAssets(db, projectId, assets) {
  if (!assets?.length) return;
  const used = db.prepare("SELECT COALESCE(SUM(size),0) AS n FROM v2_project_assets WHERE project_id=?").get(projectId).n;
  const has = db.prepare("SELECT 1 FROM v2_project_assets WHERE project_id=? AND hash=?");
  const insert = db.prepare("INSERT INTO v2_project_assets (project_id,hash,mime,width,height,size,bytes,created_at) VALUES (?,?,?,?,?,?,?,?)");
  const now = new Date().toISOString();
  let total = Number(used);
  for (const a of assets) {
    if (has.get(projectId, a.hash)) continue;
    total += a.size;
    if (total > ASSET_LIMITS.projectBytes) throw assetBudgetError();
    insert.run(projectId, a.hash, a.mime, a.width, a.height, a.size, a.bytes, now);
  }
}

async function putProjectAssetInner({ owner = null, admin = false, id, asset }) {
  if (!validProjectId(id)) throw Object.assign(new Error(`invalid project id ${id}`), { code: "invalid-id" });
  const db = ensureSchema();
  const row = db.prepare("SELECT owner FROM v2_projects WHERE id=?").get(id);
  if (!row || !canAccessProject(row, { owner, admin })) return { stored: false };
  db.exec("BEGIN IMMEDIATE");
  try {
    insertAssets(db, id, [asset]);
    db.exec("COMMIT");
  } catch (err) {
    try { db.exec("ROLLBACK"); } catch { /* already rolled back */ }
    throw err;
  }
  return { stored: true, asset: { hash: asset.hash, mime: asset.mime, width: asset.width, height: asset.height, size: asset.size } };
}

export function putProjectAsset(args) {
  return serializeWrite(() => putProjectAssetInner(args)).catch(error => { throw error?.code === "asset-quota" || error?.code === "invalid-id" ? error : storageFailure(error); });
}

// Assets a project's scenes may embed, keyed by hash; unknown hashes are
// simply absent.
export async function getProjectAssets({ owner = null, admin = false, id, hashes }) {
  if (!validProjectId(id)) throw Object.assign(new Error(`invalid project id ${id}`), { code: "invalid-id" });
  const out = new Map();
  try {
    const db = ensureSchema();
    const row = db.prepare("SELECT owner FROM v2_projects WHERE id=?").get(id);
    if (!row || !canAccessProject(row, { owner, admin })) return out;
    const get = db.prepare("SELECT hash,mime,width,height,size,bytes FROM v2_project_assets WHERE project_id=? AND hash=?");
    for (const hash of new Set(hashes)) {
      const a = get.get(id, hash);
      if (a) out.set(hash, { ...a, bytes: Buffer.from(a.bytes) });
    }
  } catch (error) { throw storageFailure(error); }
  return out;
}

// What pictures a project holds, newest first, without their bytes.
export async function listProjectAssets({ owner = null, admin = false, id }) {
  if (!validProjectId(id)) throw Object.assign(new Error(`invalid project id ${id}`), { code: "invalid-id" });
  try {
    const db = ensureSchema();
    const row = db.prepare("SELECT owner FROM v2_projects WHERE id=?").get(id);
    if (!row || !canAccessProject(row, { owner, admin })) return null;
    return db.prepare("SELECT hash,mime,width,height,size FROM v2_project_assets WHERE project_id=? ORDER BY created_at DESC, hash LIMIT 200").all(id).map((a) => ({ ...a }));
  } catch (error) { throw storageFailure(error); }
}

// One image by hash, if any project the caller can open holds it. This is
// what lets a renderer resolve `asset:` references without project context.
export async function getAccessibleAsset({ owner = null, admin = false, hash }) {
  try {
    const db = ensureSchema();
    const rows = db.prepare("SELECT p.owner AS owner, a.mime AS mime, a.bytes AS bytes FROM v2_project_assets a JOIN v2_projects p ON p.id=a.project_id WHERE a.hash=?").all(hash);
    const hit = rows.find(r => canAccessProject(r, { owner, admin }))
      ?? db.prepare("SELECT mime,bytes FROM v2_layout_assets WHERE hash=? AND owner=? LIMIT 1").get(hash, owner ?? "");
    return hit ? { mime: hit.mime, bytes: Buffer.from(hit.bytes) } : null;
  } catch (error) { throw storageFailure(error); }
}


export async function lookupImportedProject({ owner = null, importRequest }) {
  const request = validateImportRequest(importRequest, owner);
  if (!request) throw Object.assign(new Error("import identity required"), { code: "invalid-document" });
  try {
    const db = ensureSchema();
    const link = db.prepare("SELECT * FROM v2_project_imports WHERE request_key=?").get(request.key);
    if (!link) return null;
    const row = db.prepare("SELECT * FROM v2_projects WHERE id=?").get(link.project_id);
    return await replayImportedProject(link, request, row, owner);
  } catch (error) { throw storageFailure(error); }
}


// ——— Project files (F8): text and role, owner-checked like the project ———
const FILE_COLUMNS = "id,name,kind,role,size,chars,created_at";
const fileRow = (r) => ({ id: r.id, name: r.name, kind: r.kind, role: r.role, size: Number(r.size), chars: Number(r.chars), createdAt: r.created_at });

function ownedRow(db, id, owner, admin) {
  if (!validProjectId(id)) throw Object.assign(new Error(`invalid project id ${id}`), { code: "invalid-id" });
  const row = db.prepare("SELECT owner FROM v2_projects WHERE id=?").get(id);
  return row && canAccessProject(row, { owner, admin });
}
export async function putProjectFile({ owner = null, admin = false, id, file }) {
  try {
    const db = ensureSchema();
    if (!ownedRow(db, id, owner, admin)) return { stored: false };
    const count = db.prepare("SELECT COUNT(*) AS n FROM v2_project_files WHERE project_id=?").get(id).n;
    if (count >= FILE_LIMITS.perProject) throw Object.assign(new Error(`a project holds at most ${FILE_LIMITS.perProject} files`), { code: "file-quota" });
    db.prepare("INSERT INTO v2_project_files (project_id,id,name,kind,role,size,chars,text,created_at) VALUES (?,?,?,?,?,?,?,?,?)")
      .run(id, file.id, file.name, file.kind, file.role, file.size, file.text.length, file.text, new Date().toISOString());
    return { stored: true, file: listOne(db, id, file.id) };
  } catch (error) { throw storageFailure(error); }
}
function listOne(db, id, fileId) {
  const r = db.prepare(`SELECT ${FILE_COLUMNS} FROM v2_project_files WHERE project_id=? AND id=?`).get(id, fileId);
  return r ? fileRow(r) : null;
}
export async function listProjectFiles({ owner = null, admin = false, id }) {
  try {
    const db = ensureSchema();
    if (!ownedRow(db, id, owner, admin)) return { files: null };
    return { files: db.prepare(`SELECT ${FILE_COLUMNS} FROM v2_project_files WHERE project_id=? ORDER BY created_at, id`).all(id).map(fileRow) };
  } catch (error) { throw storageFailure(error); }
}
export async function readProjectFile({ owner = null, admin = false, id, fileId, offset = 0, limit = 20000 }) {
  try {
    const db = ensureSchema();
    if (!ownedRow(db, id, owner, admin)) return { file: null };
    const r = db.prepare(`SELECT ${FILE_COLUMNS},text FROM v2_project_files WHERE project_id=? AND id=?`).get(id, fileId);
    if (!r) return { file: null };
    return { file: { ...fileRow(r), text: r.text.slice(offset, offset + limit), offset, nextOffset: offset + limit < r.text.length ? offset + limit : null } };
  } catch (error) { throw storageFailure(error); }
}
// The caller's saved layouts, asked for from inside a project they can open.
// Saving one takes copies of the pictures it shows out of that project, and
// using one puts them into the project it is used in.
export async function listProjectLayouts({ owner = null, admin = false, id }) {
  try {
    const db = ensureSchema();
    if (!ownedRow(db, id, owner, admin)) return { layouts: null };
    return { layouts: db.prepare("SELECT id,name,scene,created_at FROM v2_layouts WHERE owner=? ORDER BY created_at, id").all(owner ?? "").map((r) => ({ id: r.id, name: r.name, scene: JSON.parse(r.scene), createdAt: r.created_at })) };
  } catch (error) { throw storageFailure(error); }
}
export function putProjectLayout(args) {
  return serializeWrite(() => putProjectLayoutInner(args)).catch((error) => { throw error?.code === "layout-quota" ? error : storageFailure(error); });
}
async function putProjectLayoutInner({ owner = null, admin = false, id, layout }) {
  const db = ensureSchema(), who = owner ?? "", now = new Date().toISOString();
  if (!ownedRow(db, id, owner, admin)) return { stored: false };
  db.exec("BEGIN IMMEDIATE");
  try {
    if (db.prepare("SELECT COUNT(*) AS n FROM v2_layouts WHERE owner=?").get(who).n >= LAYOUT_LIMITS.perAccount) throw layoutQuota(`you can keep at most ${LAYOUT_LIMITS.perAccount} saved layouts`);
    db.prepare("INSERT INTO v2_layouts (owner,id,name,scene,created_at) VALUES (?,?,?,?,?)").run(who, layout.id, layout.name, JSON.stringify(layout.scene), now);
    const copy = db.prepare("INSERT INTO v2_layout_assets (owner,layout_id,hash,mime,width,height,size,bytes,created_at) SELECT ?,?,hash,mime,width,height,size,bytes,? FROM v2_project_assets WHERE project_id=? AND hash=?");
    for (const hash of sceneAssetHashes([layout.scene])) copy.run(who, layout.id, now, id, hash);
    if (db.prepare("SELECT COALESCE(SUM(size),0) AS n FROM v2_layout_assets WHERE owner=?").get(who).n > LAYOUT_LIMITS.pictureBytes) throw layoutQuota("the pictures in your saved layouts take too much space; remove one first");
    db.exec("COMMIT");
  } catch (err) {
    try { db.exec("ROLLBACK"); } catch { /* already rolled back */ }
    throw err;
  }
  return { stored: true };
}
const layoutQuota = (message) => Object.assign(new Error(message), { code: "layout-quota" });
export function useProjectLayout(args) {
  return serializeWrite(() => useProjectLayoutInner(args)).catch((error) => { throw error?.code === "asset-quota" ? error : storageFailure(error); });
}
async function useProjectLayoutInner({ owner = null, admin = false, id, layoutId }) {
  const db = ensureSchema(), who = owner ?? "";
  const row = ownedRow(db, id, owner, admin) && db.prepare("SELECT id,name,scene FROM v2_layouts WHERE owner=? AND id=?").get(who, layoutId);
  if (!row) return { layout: null };
  db.exec("BEGIN IMMEDIATE");
  try {
    insertAssets(db, id, db.prepare("SELECT hash,mime,width,height,size,bytes FROM v2_layout_assets WHERE owner=? AND layout_id=?").all(who, layoutId));
    db.exec("COMMIT");
  } catch (err) {
    try { db.exec("ROLLBACK"); } catch { /* already rolled back */ }
    throw err;
  }
  return { layout: { id: row.id, name: row.name, scene: JSON.parse(row.scene) } };
}
export async function deleteProjectLayout({ owner = null, admin = false, id, layoutId }) {
  try {
    const db = ensureSchema();
    if (!ownedRow(db, id, owner, admin)) return { removed: false };
    return { removed: db.prepare("DELETE FROM v2_layouts WHERE owner=? AND id=?").run(owner ?? "", layoutId).changes === 1 };
  } catch (error) { throw storageFailure(error); }
}
// With the account: src/auth.js, deleteUserAccount.
export async function deleteOwnerLayouts({ owner }) {
  if (!owner) return;
  try { ensureSchema().prepare("DELETE FROM v2_layouts WHERE owner=?").run(owner); } catch (error) { throw storageFailure(error); }
}
// A project's written documents — newest first, owner-checked like it.
const docRow = (r, withBody) => ({ id: r.id, kind: r.kind, title: r.title, basisRevision: Number(r.basis_revision), createdAt: r.created_at, ...(withBody ? { body: JSON.parse(r.body) } : {}) });
export async function listProjectDocuments({ owner = null, admin = false, id }) {
  try {
    const db = ensureSchema();
    if (!ownedRow(db, id, owner, admin)) return { documents: null };
    return { documents: db.prepare("SELECT id,kind,title,basis_revision,created_at FROM v2_project_documents WHERE project_id=? ORDER BY created_at DESC, id DESC").all(id).map((r) => docRow(r, false)) };
  } catch (error) { throw storageFailure(error); }
}
export async function getProjectDocument({ owner = null, admin = false, id, documentId }) {
  try {
    const db = ensureSchema();
    if (!ownedRow(db, id, owner, admin)) return { document: null };
    const r = db.prepare("SELECT * FROM v2_project_documents WHERE project_id=? AND id=?").get(id, documentId);
    return { document: r ? docRow(r, true) : null };
  } catch (error) { throw storageFailure(error); }
}
export async function putProjectDocument({ owner = null, admin = false, id, document }) {
  if (!DOCUMENT_KINDS.includes(document?.kind)) throw Object.assign(new Error("unknown document kind"), { code: "invalid-document" });
  const body = JSON.stringify(document.body);
  if (body.length > DOCUMENT_LIMITS.bodyChars) throw Object.assign(new Error("the document is too large to keep"), { code: "invalid-document" });
  try {
    const db = ensureSchema();
    if (!ownedRow(db, id, owner, admin)) return { stored: false };
    // The oldest goes when the project is at its limit: documents are
    // regenerated, not curated, and the newest are the ones read.
    const n = db.prepare("SELECT COUNT(*) AS n FROM v2_project_documents WHERE project_id=?").get(id).n;
    if (n >= DOCUMENT_LIMITS.perProject) db.prepare("DELETE FROM v2_project_documents WHERE project_id=? AND id IN (SELECT id FROM v2_project_documents WHERE project_id=? ORDER BY created_at, id LIMIT ?)").run(id, id, n - DOCUMENT_LIMITS.perProject + 1);
    db.prepare("INSERT INTO v2_project_documents (project_id,id,kind,title,body,basis_revision,created_at) VALUES (?,?,?,?,?,?,?)").run(id, document.id, document.kind, String(document.title).slice(0, DOCUMENT_LIMITS.titleChars), body, document.basisRevision, new Date().toISOString());
    return { stored: true };
  } catch (error) { throw storageFailure(error); }
}
export async function deleteProjectDocument({ owner = null, admin = false, id, documentId }) {
  try {
    const db = ensureSchema();
    if (!ownedRow(db, id, owner, admin)) return { removed: false };
    return { removed: db.prepare("DELETE FROM v2_project_documents WHERE project_id=? AND id=?").run(id, documentId).changes === 1 };
  } catch (error) { throw storageFailure(error); }
}
export async function setProjectFileRole({ owner = null, admin = false, id, fileId, role }) {
  if (!FILE_ROLES.includes(role)) throw Object.assign(new Error("unknown file role"), { code: "invalid-document" });
  try {
    const db = ensureSchema();
    if (!ownedRow(db, id, owner, admin)) return { file: null };
    db.prepare("UPDATE v2_project_files SET role=? WHERE project_id=? AND id=?").run(role, id, fileId);
    return { file: listOne(db, id, fileId) };
  } catch (error) { throw storageFailure(error); }
}
export async function deleteProjectFile({ owner = null, admin = false, id, fileId }) {
  try {
    const db = ensureSchema();
    if (!ownedRow(db, id, owner, admin)) return { removed: false };
    return { removed: db.prepare("DELETE FROM v2_project_files WHERE project_id=? AND id=?").run(id, fileId).changes === 1 };
  } catch (error) { throw storageFailure(error); }
}

// The DeckIntent a project compiles from — owner-checked like the project.
export async function getProjectIntent({ owner = null, admin = false, id }) {
  if (!validProjectId(id)) throw Object.assign(new Error(`invalid project id ${id}`), { code: "invalid-id" });
  try {
    const db = ensureSchema();
    const row = db.prepare("SELECT p.owner AS owner, i.intent AS intent FROM v2_projects p LEFT JOIN v2_project_intents i ON i.project_id=p.id WHERE p.id=?").get(id);
    if (!row || !canAccessProject(row, { owner, admin }) || !row.intent) return { intent: null };
    return { intent: JSON.parse(row.intent) };
  } catch (error) { throw storageFailure(error); }
}

export async function putProjectIntent({ owner = null, admin = false, id, intent }) {
  if (!validProjectId(id)) throw Object.assign(new Error(`invalid project id ${id}`), { code: "invalid-id" });
  try {
    const db = ensureSchema();
    const row = db.prepare("SELECT owner FROM v2_projects WHERE id=?").get(id);
    if (!row || !canAccessProject(row, { owner, admin })) return { stored: false };
    db.prepare("INSERT INTO v2_project_intents (project_id,intent,updated_at) VALUES (?,?,?) ON CONFLICT(project_id) DO UPDATE SET intent=excluded.intent, updated_at=excluded.updated_at")
      .run(id, JSON.stringify(intent), new Date().toISOString());
    return { stored: true };
  } catch (error) { throw storageFailure(error); }
}

// Point an import request at the deck version its project now holds, after
// a re-import updated the project in place. Only the request's own project.
export async function relinkImport({ owner = null, importRequest, projectId }) {
  const request = validateImportRequest(importRequest, owner);
  if (!request) throw Object.assign(new Error("import identity required"), { code: "invalid-document" });
  try {
    const db = ensureSchema();
    const changed = db.prepare("UPDATE v2_project_imports SET source_digest=? WHERE request_key=? AND project_id=?").run(request.digest, request.key, projectId).changes;
    return { relinked: changed === 1 };
  } catch (error) { throw storageFailure(error); }
}

// The receipt of a deck whose project was deleted: found, and with `really`
// taken away, so the deck can be opened as a new project.
export async function dropDeletedImport({ owner = null, importRequest, really = false }) {
  const request = validateImportRequest(importRequest, owner);
  if (!request) throw Object.assign(new Error("import identity required"), { code: "invalid-document" });
  try {
    const db = ensureSchema();
    const deleted = Boolean(db.prepare("SELECT 1 FROM v2_project_imports i WHERE request_key=? AND NOT EXISTS (SELECT 1 FROM v2_projects p WHERE p.id=i.project_id)").get(request.key));
    if (!deleted || !really) return { deleted, dropped: false };
    db.prepare("DELETE FROM v2_project_imports WHERE request_key=? AND NOT EXISTS (SELECT 1 FROM v2_projects p WHERE p.id=v2_project_imports.project_id)").run(request.key);
    return { deleted, dropped: true };
  } catch (error) { throw storageFailure(error); }
}

export async function getProject({ owner = null, id, admin = false }) {
  if (!validProjectId(id)) {
    const err = new Error(`invalid project id ${id}`);
    err.code = "invalid-id";
    throw err;
  }
  const db = ensureSchema();
  let row = null;
  try {
    row = db.prepare("SELECT * FROM v2_projects WHERE id=?").get(id);
  } catch (err) {
    const e = new Error(`storage unavailable: ${err.message}`);
    e.code = "storage-unavailable";
    throw e;
  }
  if (!row) return { doc: null };
  if (!canAccessProject(row, { owner, admin })) return { doc: null };
  const doc = rowToDoc(row);
  if (!doc) {
    const err = new Error("stored project is corrupt");
    err.code = "invalid-document";
    throw err;
  }
  return { doc };
}

export async function listProjects({ owner = null, admin = false }) {
  const db = ensureSchema();
  let rows = [];
  try {
    rows = db.prepare("SELECT * FROM v2_projects ORDER BY updated_at DESC").all();
  } catch (err) {
    const e = new Error(`storage unavailable: ${err.message}`);
    e.code = "storage-unavailable";
    throw e;
  }
  const out = [];
  for (const row of rows) {
    if (!canAccessProject(row, { owner, admin })) continue;
    const doc = rowToDoc(row);
    if (!doc) continue;
    out.push(projectSummary(doc));
  }
  return { projects: out };
}

// Optimistic-concurrency save. Validation precedes the transaction;
// the revision check and write share one IMMEDIATE transaction so
// concurrent savers serialize with exactly one winner.
async function saveProjectInner({ owner = null, id, admin = false, baseRevision, title, scenes, theme, origin, provenance = null }) {
  if (!validProjectId(id)) {
    const err = new Error(`invalid project id ${id}`);
    err.code = "invalid-id";
    throw err;
  }
  const payloadVerdict = await validateSavePayload({ baseRevision, title, scenes, theme, origin });
  if (!payloadVerdict.ok) {
    const err = new Error(payloadVerdict.errors[0]);
    err.code = "invalid-document";
    err.details = payloadVerdict.errors;
    throw err;
  }
  const prov = validateProvenance(provenance ?? undefined);
  if (!prov.ok) {
    const err = new Error(prov.errors[0]);
    err.code = "invalid-document";
    err.details = prov.errors;
    throw err;
  }
  const db = ensureSchema();
  db.exec("BEGIN IMMEDIATE");
  try {
    const row = db.prepare("SELECT * FROM v2_projects WHERE id=?").get(id);
    if (!row) {
      db.exec("ROLLBACK");
      const err = new Error(`no such project ${id}`);
      err.code = "not-found";
      throw err;
    }
    if (!canAccessProject(row, { owner, admin })) {
      db.exec("ROLLBACK");
      const err = new Error(`no such project ${id}`);
      err.code = "not-found";
      throw err;
    }
    const stored = rowToDoc(row);
    if (!stored) {
      db.exec("ROLLBACK");
      const err = new Error("stored project is corrupt");
      err.code = "invalid-document";
      throw err;
    }
    if (stored.schemaVersion !== PROJECT_SCHEMA_VERSION) {
      db.exec("ROLLBACK");
      const err = new Error(`stored project uses schemaVersion ${stored.schemaVersion}, this build reads ${PROJECT_SCHEMA_VERSION}`);
      err.code = "invalid-document";
      throw err;
    }
    if (baseRevision !== stored.revision) {
      db.exec("ROLLBACK");
      return { status: "stale", expected: stored.revision, actual: baseRevision };
    }
    const nextScenes = structuredClone(scenes);
    const nextTitle = title !== undefined ? String(title).trim() : stored.title;
    const unchanged =
      JSON.stringify(nextScenes) === JSON.stringify(stored.scenes) &&
      nextTitle === stored.title &&
      JSON.stringify(theme ?? stored.theme ?? null) === JSON.stringify(stored.theme ?? null) &&
      JSON.stringify(origin ?? stored.origin ?? null) === JSON.stringify(stored.origin ?? null);
    if (unchanged) {
      db.exec("ROLLBACK");
      return { status: "noop", doc: structuredClone(stored) };
    }
    const now = new Date().toISOString();
    const next = {
      ...structuredClone(stored),
      title: nextTitle,
      scenes: nextScenes,
      updatedAt: now,
      revision: stored.revision + 1,
      ...(theme !== undefined ? (theme === null ? {} : { theme: structuredClone(theme) }) : {}),
      ...(origin !== undefined ? (origin === null ? {} : { origin: structuredClone(origin) }) : {}),
    };
    if (theme === null) delete next.theme;
    if (origin === null) delete next.origin;
    const verdict = await validateProjectDocument(next);
    if (!verdict.ok) {
      db.exec("ROLLBACK");
      const err = new Error(verdict.errors[0]);
      err.code = "invalid-document";
      err.details = verdict.errors;
      throw err;
    }
    const res = db
      .prepare("UPDATE v2_projects SET title=?, payload=?, revision=?, updated_at=? WHERE id=? AND revision=?")
      .run(next.title, JSON.stringify(next), next.revision, now, id, stored.revision);
    if (res.changes !== 1) {
      db.exec("ROLLBACK");
      const fresh = db.prepare("SELECT revision FROM v2_projects WHERE id=?").get(id);
      return { status: "stale", expected: fresh?.revision ?? stored.revision + 1, actual: baseRevision };
    }
    // The new document and its history entry commit atomically with
    // the same transaction; pruning compacts inside it as well.
    insertRevisionRow(db, { projectId: id, doc: next, kind: "save", provenance: prov.provenance });
    pruneHistory(db, id);
    db.exec("COMMIT");
    return { status: "saved", doc: structuredClone(next) };
  } catch (err) {
    try {
      db.exec("ROLLBACK");
    } catch { /* already rolled back on the stale/noop paths */ }
    if (err && (err.code === "not-found" || err.code === "invalid-document" || err.code === "invalid-id")) throw err;
    const e = new Error(`storage unavailable: ${err.message}`);
    e.code = "storage-unavailable";
    throw e;
  }
}

async function renameProjectInner({ owner = null, id, admin = false, baseRevision, title, provenance = null }) {
  if (!validProjectId(id)) {
    const err = new Error(`invalid project id ${id}`);
    err.code = "invalid-id";
    throw err;
  }
  if (!Number.isInteger(baseRevision) || baseRevision < 0) {
    const err = new Error("baseRevision must be a non-negative integer");
    err.code = "invalid-document";
    throw err;
  }
  const clean = String(title ?? "").trim();
  if (!clean || clean.length > 200) {
    const err = new Error("title must be a non-empty string up to 200 chars");
    err.code = "invalid-document";
    throw err;
  }
  const prov = validateProvenance(provenance ?? undefined);
  if (!prov.ok) {
    const err = new Error(prov.errors[0]);
    err.code = "invalid-document";
    err.details = prov.errors;
    throw err;
  }
  const db = ensureSchema();
  db.exec("BEGIN IMMEDIATE");
  try {
    const row = db.prepare("SELECT * FROM v2_projects WHERE id=?").get(id);
    if (!row || !canAccessProject(row, { owner, admin })) {
      db.exec("ROLLBACK");
      const err = new Error(`no such project ${id}`);
      err.code = "not-found";
      throw err;
    }
    const stored = rowToDoc(row);
    if (!stored) {
      db.exec("ROLLBACK");
      const err = new Error("stored project is corrupt");
      err.code = "invalid-document";
      throw err;
    }
    // The expected-revision check shares the transaction with the
    // write, so two same-base renames serialize to one winner and one
    // stale conflict — the same no-lost-update principle as scene
    // saves, without retransmitting the presentation.
    if (baseRevision !== stored.revision) {
      db.exec("ROLLBACK");
      return { status: "stale", expected: stored.revision, actual: baseRevision };
    }
    if (clean === stored.title) {
      db.exec("ROLLBACK");
      return { status: "noop", doc: structuredClone(stored) };
    }
    const now = new Date().toISOString();
    const next = { ...structuredClone(stored), title: clean, updatedAt: now, revision: stored.revision + 1 };
    const res = db
      .prepare("UPDATE v2_projects SET title=?, payload=?, revision=?, updated_at=? WHERE id=? AND revision=?")
      .run(next.title, JSON.stringify(next), next.revision, now, id, stored.revision);
    if (res.changes !== 1) {
      db.exec("ROLLBACK");
      const fresh = db.prepare("SELECT revision FROM v2_projects WHERE id=?").get(id);
      return { status: "stale", expected: fresh?.revision ?? stored.revision + 1, actual: baseRevision };
    }
    insertRevisionRow(db, { projectId: id, doc: next, kind: "rename", provenance: prov.provenance });
    pruneHistory(db, id);
    db.exec("COMMIT");
    return { status: "saved", doc: structuredClone(next) };
  } catch (err) {
    try {
      db.exec("ROLLBACK");
    } catch { /* path already rolled back */ }
    if (err && (err.code === "not-found" || err.code === "invalid-document" || err.code === "invalid-id")) throw err;
    const e = new Error(`storage unavailable: ${err.message}`);
    e.code = "storage-unavailable";
    throw e;
  }
}

async function deleteProjectInner({ owner = null, id, admin = false }) {
  if (!validProjectId(id)) {
    const err = new Error(`invalid project id ${id}`);
    err.code = "invalid-id";
    throw err;
  }
  const db = ensureSchema();
  try {
    const row = db.prepare("SELECT owner FROM v2_projects WHERE id=?").get(id);
    if (!row || !canAccessProject(row, { owner, admin })) return { removed: false };
    db.exec("BEGIN IMMEDIATE");
    try {
      db.prepare("DELETE FROM v2_project_revisions WHERE project_id=?").run(id);
      const res = db.prepare("DELETE FROM v2_projects WHERE id=?").run(id);
      db.exec("COMMIT");
      return { removed: res.changes === 1 };
    } catch (err) {
      try {
        db.exec("ROLLBACK");
      } catch { /* already rolled back */ }
      throw err;
    }
  } catch (err) {
    const e = new Error(`storage unavailable: ${err.message}`);
    e.code = "storage-unavailable";
    throw e;
  }
}

// Read the project row with the caller's access applied. Returns the
// parsed stored document, or throws not-found / invalid-document.
function readAccessibleProject(db, id, owner, admin) {
  const row = db.prepare("SELECT * FROM v2_projects WHERE id=?").get(id);
  if (!row || !canAccessProject(row, { owner, admin })) {
    const err = new Error(`no such project ${id}`);
    err.code = "not-found";
    throw err;
  }
  const stored = rowToDoc(row);
  if (!stored) {
    const err = new Error("stored project is corrupt");
    err.code = "invalid-document";
    throw err;
  }
  return stored;
}

// List durable revisions (audit metadata, never scene bytes),
// newest first. Pre-history projects capture a baseline from the
// stored document on first touch — no earlier rows fabricated.
export async function listRevisions({ owner = null, id, admin = false }) {
  if (!validProjectId(id)) {
    const err = new Error(`invalid project id ${id}`);
    err.code = "invalid-id";
    throw err;
  }
  const db = ensureSchema();
  let stored = null;
  try {
    stored = readAccessibleProject(db, id, owner, admin);
  } catch (err) {
    if (err && (err.code === "not-found" || err.code === "invalid-document")) throw err;
    const e = new Error(`storage unavailable: ${err.message}`);
    e.code = "storage-unavailable";
    throw e;
  }
  // INSERT OR IGNORE is synchronous and idempotent, so concurrent
  // first-touches cannot duplicate or interleave the baseline.
  ensureBaselineRow(db, id, stored);
  let rows = [];
  try {
    rows = db.prepare("SELECT * FROM v2_project_revisions WHERE project_id=? ORDER BY revision DESC").all(id);
  } catch (err) {
    const e = new Error(`storage unavailable: ${err.message}`);
    e.code = "storage-unavailable";
    throw e;
  }
  const { MAX_RECOVERABLE_REVISIONS, MAX_AUDIT_ROWS } = await import("./history.js");
  return {
    currentRevision: stored.revision,
    retention: { maxRecoverable: MAX_RECOVERABLE_REVISIONS, maxAudit: MAX_AUDIT_ROWS },
    revisions: rows.map(revisionMeta),
  };
}

// Read one recoverable revision: the full validated document as it
// was saved. Never executes stored data — the payload re-validates
// through the project + scene contracts like any load.
export async function getRevision({ owner = null, id, admin = false, revision }) {
  if (!validProjectId(id)) {
    const err = new Error(`invalid project id ${id}`);
    err.code = "invalid-id";
    throw err;
  }
  if (!Number.isInteger(revision) || revision < 0) {
    const err = new Error("revision must be a non-negative integer");
    err.code = "invalid-document";
    throw err;
  }
  const db = ensureSchema();
  let stored = null;
  try {
    stored = readAccessibleProject(db, id, owner, admin);
  } catch (err) {
    if (err && (err.code === "not-found" || err.code === "invalid-document")) throw err;
    const e = new Error(`storage unavailable: ${err.message}`);
    e.code = "storage-unavailable";
    throw e;
  }
  let row = null;
  try {
    ensureBaselineRow(db, id, stored);
    row = db.prepare("SELECT * FROM v2_project_revisions WHERE project_id=? AND revision=?").get(id, revision);
  } catch (err) {
    const e = new Error(`storage unavailable: ${err.message}`);
    e.code = "storage-unavailable";
    throw e;
  }
  if (!row) {
    const err = new Error(`no such revision ${revision} for project ${id}`);
    err.code = "not-found";
    throw err;
  }
  const meta = revisionMeta(row);
  if (row.payload === null || row.payload === undefined) return { found: true, pruned: true, meta, doc: null };
  let doc = null;
  try {
    doc = JSON.parse(row.payload);
  } catch {
    doc = null;
  }
  if (!doc) {
    const err = new Error(`stored revision ${revision} is corrupt`);
    err.code = "invalid-document";
    throw err;
  }
  const verdict = await validateProjectDocument(doc);
  if (!verdict.ok) {
    const err = new Error(`stored revision ${revision} is invalid: ${verdict.errors[0]}`);
    err.code = "invalid-document";
    err.details = verdict.errors;
    throw err;
  }
  return { found: true, pruned: false, meta, doc };
}

// Restore a prior revision as a NEW current revision: the counter
// advances, the target row is preserved, and later rows are kept.
// A stale base refuses with 409 and changes nothing.
async function restoreRevisionInner({ owner = null, id, admin = false, targetRevision, baseRevision, provenance = null }) {
  if (!validProjectId(id)) {
    const err = new Error(`invalid project id ${id}`);
    err.code = "invalid-id";
    throw err;
  }
  if (!Number.isInteger(targetRevision) || targetRevision < 0) {
    const err = new Error("target revision must be a non-negative integer");
    err.code = "invalid-document";
    throw err;
  }
  if (!Number.isInteger(baseRevision) || baseRevision < 0) {
    const err = new Error("baseRevision must be a non-negative integer");
    err.code = "invalid-document";
    throw err;
  }
  const prov = validateProvenance(provenance ?? undefined);
  if (!prov.ok) {
    const err = new Error(prov.errors[0]);
    err.code = "invalid-document";
    err.details = prov.errors;
    throw err;
  }
  const db = ensureSchema();
  db.exec("BEGIN IMMEDIATE");
  try {
    let stored = null;
    try {
      stored = readAccessibleProject(db, id, owner, admin);
    } catch (err) {
      db.exec("ROLLBACK");
      throw err;
    }
    if (stored.schemaVersion !== PROJECT_SCHEMA_VERSION) {
      db.exec("ROLLBACK");
      const err = new Error(`stored project uses schemaVersion ${stored.schemaVersion}, this build reads ${PROJECT_SCHEMA_VERSION}`);
      err.code = "invalid-document";
      throw err;
    }
    if (baseRevision !== stored.revision) {
      db.exec("ROLLBACK");
      return { status: "stale", expected: stored.revision, actual: baseRevision };
    }
    ensureBaselineRow(db, id, stored);
    const row = db.prepare("SELECT * FROM v2_project_revisions WHERE project_id=? AND revision=?").get(id, targetRevision);
    if (!row) {
      db.exec("ROLLBACK");
      const err = new Error(`no such revision ${targetRevision} for project ${id}`);
      err.code = "not-found";
      throw err;
    }
    if (row.payload === null || row.payload === undefined) {
      db.exec("ROLLBACK");
      const err = new Error(`revision ${targetRevision} has been pruned to audit-only and can no longer be restored`);
      err.code = "revision-pruned";
      throw err;
    }
    let target = null;
    try {
      target = JSON.parse(row.payload);
    } catch {
      target = null;
    }
    if (!target) {
      db.exec("ROLLBACK");
      const err = new Error(`stored revision ${targetRevision} is corrupt`);
      err.code = "invalid-document";
      throw err;
    }
    // The restored document carries the historical SCENES and the THEME
    // they were drawn in (with any PowerPoint look), so the project never
    // names a theme its slides do not show; title and origin stay current
    // — a restore does not clobber renames made since.
    const now = new Date().toISOString();
    const next = {
      ...structuredClone(stored),
      scenes: structuredClone(target.scenes),
      // The slides come back in the theme they were drawn in.
      ...(target.theme ? { theme: structuredClone(target.theme) } : {}),
      updatedAt: now,
      revision: stored.revision + 1,
    };
    const verdict = await validateProjectDocument(next);
    if (!verdict.ok) {
      db.exec("ROLLBACK");
      const err = new Error(verdict.errors[0]);
      err.code = "invalid-document";
      err.details = verdict.errors;
      throw err;
    }
    const res = db
      .prepare("UPDATE v2_projects SET title=?, payload=?, revision=?, updated_at=? WHERE id=? AND revision=?")
      .run(next.title, JSON.stringify(next), next.revision, now, id, stored.revision);
    if (res.changes !== 1) {
      db.exec("ROLLBACK");
      const fresh = db.prepare("SELECT revision FROM v2_projects WHERE id=?").get(id);
      return { status: "stale", expected: fresh?.revision ?? stored.revision + 1, actual: baseRevision };
    }
    insertRevisionRow(db, { projectId: id, doc: next, kind: "restore", provenance: prov.provenance, restoredFrom: targetRevision });
    pruneHistory(db, id, targetRevision);
    db.exec("COMMIT");
    return { status: "restored", doc: structuredClone(next), restoredFrom: targetRevision };
  } catch (err) {
    try {
      db.exec("ROLLBACK");
    } catch { /* path already rolled back */ }
    if (err && (err.code === "not-found" || err.code === "invalid-document" || err.code === "invalid-id" || err.code === "revision-pruned")) throw err;
    const e = new Error(`storage unavailable: ${err.message}`);
    e.code = "storage-unavailable";
    throw e;
  }
}

// Serialized writers: see the lane above. Reads (get/list) stay
// concurrent; every mutation runs inside its acquired turn.
// History reads (list/getRevision) stay concurrent; restore is a
// revision-changing op and serializes like save/rename.
export function createProject(args) {
  return serializeWrite(() => createProjectInner(args)).catch(error => { throw storageFailure(error); });
}
export function saveProject(args) {
  return serializeWrite(() => saveProjectInner(args));
}
export function renameProject(args) {
  return serializeWrite(() => renameProjectInner(args));
}
export function deleteProject(args) {
  return serializeWrite(() => deleteProjectInner(args));
}
export function restoreRevision(args) {
  return serializeWrite(() => restoreRevisionInner(args));
}

export function closeProjectStore() { closeDb(); }

export async function readTurnMetadataPage(input) {
  const { sql, params } = turnDiscoveryQuery(input, 'sqlite');
  return serializeWrite(async () => {
    const { RUN_DDL } = await import('../agent/schema.js');
    const db = ensureSchema();
    db.exec(RUN_DDL);
    const rows = db.prepare(sql).all(...params);
    // SQLite permits malformed TEXT; driver replacement decoding loses identity.
    const decoder = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });
    try {
      return rows.map(row => Object.fromEntries(Object.entries(row).map(([key, value]) =>
        [key, value === null ? null : decoder.decode(value)])));
    } catch {
      throw Object.assign(new Error('Invalid discovery metadata.'), { code: 'invalid-document' });
    }
  }).catch(error => { throw storageFailure(error); });
}

// A host-only transaction seam; callbacks must contain local validation, never I/O
// to providers. Project/history and runtime effects share this one commit boundary.
async function withLockedProjectTransaction({ owner = null, id }, job) {
  if (!validProjectId(id))
    throw Object.assign(new Error("Invalid project"), { code: "invalid-id" });
  return serializeWrite(async () => {
    const { RUN_DDL } = await import("../agent/schema.js");
    const { runtimeDocument } = await import("./runtime-document.js");
    const db = ensureSchema();
    db.exec(RUN_DDL);
    db.exec("BEGIN IMMEDIATE");
    try {
      let doc = readAccessibleProject(db, id, owner, false);
      if (!(await validateProjectDocument(doc)).ok)
        throw Object.assign(new Error("Invalid project"), {
          code: "invalid-document",
        });
      let guard = null;
      const tx = {
        beforeCommit(check) {
          guard = check;
        },
        doc: structuredClone(doc),
        async query(sql, params = []) {
          const statement = db.prepare(sql);
          return statement.columns().length
            ? statement.all(...params)
            : (statement.run(...params), []);
        },
        async now() {
          return Math.floor(
            db.prepare("SELECT unixepoch('subsec') * 1000 AS ms").get().ms,
          );
        },
        async insertCopy(destination) {
          if (destination.id === id || destination.revision !== 0 || !(await validateProjectDocument(destination)).ok)
            throw Object.assign(new Error("Invalid copy"), { code: "invalid-document" });
          insertCreatedProject(db, destination, owner, null);
        },
        async saveScenes(scenes, provenance) {
          const next = await runtimeDocument(doc, scenes, provenance);
          if (!next.changed) return doc.revision;
          ensureBaselineRow(db, id, doc);
          const r = db
            .prepare(
              "UPDATE v2_projects SET payload=?, revision=?, updated_at=? WHERE id=? AND revision=?",
            )
            .run(
              JSON.stringify(next.doc),
              next.doc.revision,
              next.doc.updatedAt,
              id,
              doc.revision,
            );
          if (r.changes !== 1)
            throw Object.assign(new Error("Runtime project changed"), {
              code: "invalid-document",
            });
          insertRevisionRow(db, {
            projectId: id,
            doc: next.doc,
            kind: "save",
            provenance: next.provenance,
          });
          pruneHistory(db, id);
          doc = next.doc;
          return doc.revision;
        },
      };
      const result = await job(tx);
      if (guard) await guard();
      db.exec("COMMIT");
      return result;
    } catch (error) {
      try {
        db.exec("ROLLBACK");
      } catch {}
      throw storageFailure(error);
    }
  });
}

export function withRuntimeTransaction(binding, job) {
  return withLockedProjectTransaction(binding, tx => job({ doc: tx.doc, query: tx.query,
    now: tx.now, saveScenes: tx.saveScenes, beforeCommit: tx.beforeCommit }));
}

// Destination insertion is private to copying, never inherited by runtime tools.
export async function withCopyTransaction(binding, job) {
  let completed = false;
  try {
    return await withLockedProjectTransaction(binding, async tx => {
      const result = await job(Object.freeze({ dialect: 'sqlite', doc: tx.doc, query: tx.query, insertCopy: tx.insertCopy }));
      completed = true;
      return result;
    });
  } catch (error) {
    if (completed) throw Object.assign(new Error('Copy commit outcome is unknown.'), { code: 'copy-outcome-unknown' });
    throw error;
  }
}

// Source SQL uses the actual adapter, never an environment-selected decoder.
export function withSourceTransaction(binding, job) {
  return withRuntimeTransaction(binding, tx => job(Object.freeze({
    dialect: 'sqlite', doc: { id: tx.doc.id, revision: tx.doc.revision }, query: tx.query,
  })));
}

// Citation checks share the parent lock but receive no scene-write capability.
export function withCitationReadTransaction(binding, job) {
  return withRuntimeTransaction(binding, tx => job(Object.freeze({
    dialect: 'sqlite', doc: tx.doc, query: tx.query,
  })));
}

// Qualified citation writes share canonical scene/history commit authority only.
export function withCitationTransaction(binding, job) {
  return withRuntimeTransaction(binding, tx => job(Object.freeze({
    dialect: 'sqlite', doc: tx.doc, query: tx.query, saveScenes: tx.saveScenes,
  })));
}

// The trusted compile the Assistant's add_slide uses (see slide-compile.js).
export { compileSlide } from "./slide-compile.js";

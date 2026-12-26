// V2 project client: fetch wrappers plus the save-state machine the
// SceneViewer drives. Framework-free except for fetch/localStorage
// injection points (tests drive it headless with fakes).
//
// Save-state contract (never "Saved" on engine success alone):
//   idle — no project bound yet
//   dirty — engine revision moved past the last confirmed save
//   saving — one PUT in flight (no overlapping saves per project)
//   saved — server confirmed; savedEngineRev === engine rev at submit
//   stale — server reported a newer stored revision; edits kept
//   error — validation failure; edits kept, draft preserved
//   unavailable — network/store failure; editing continues, warned
//
// A save captures a known authoritative revision: the scenes snapshot
// plus the engine revision at submit time. If further edits land while
// the PUT is in flight, the older response never marks them saved —
// savedEngineRev advances only when it still equals the submitted rev.
export const LAST_PROJECT_KEY = "forge.v2.lastProject";
// Session token for hosted accounts, same key and header shape as
// the V1 api client: without it every project call runs anonymous,
// so a signed-in owner's dashboard would list nobody's projects
// and saves would land on ownerless rows. Anonymous local boxes
// send nothing, exactly as before.
const TOKEN_KEY = "forge.token";
export function projectSessionKey() {
  try { return typeof localStorage !== "undefined" ? localStorage.getItem(TOKEN_KEY) : null; }
  catch { return null; }
}
function authHeaders() {
  try {
    const t = projectSessionKey();
    return t ? { Authorization: `Bearer ${t}` } : {};
  } catch {
    return {};
  }
}
export const AUTOSAVE_DELAY_MS = 2000;

export async function apiCover(project, { signal } = {}, fetchFn = fetch) {
  const res = await fetchFn(`/api/v2/projects/${encodeURIComponent(project.id)}/cover?revision=${project.revision}`, {
    headers: authHeaders(), signal, cache: "no-store",
  });
  const body = await res.json().catch(() => null);
  if (!res.ok || !body?.ok || !body.cover) {
    throw Object.assign(new Error(body?.error ?? "preview unavailable"), { status: res.status, code: body?.code });
  }
  return body.cover;
}

export async function apiExport(id, fetchFn = fetch) {
  const res = await fetchFn(`/api/v2/projects/${encodeURIComponent(id)}/export.pptx`, { headers: { ...authHeaders() } });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.error ?? `export failed (${res.status})`);
  }
  return res.blob();
}

export async function apiList(fetchFn = fetch, { signal } = {}) {
  const res = await fetchFn("/api/v2/projects", { headers: { ...authHeaders() }, signal, cache: "no-store" });
  const body = await res.json().catch(() => null);
  if (!res.ok || !body?.ok) {
    const err = new Error(body?.error ?? `list failed (${res.status})`);
    err.code = body?.code ?? null;
    err.status = res.status;
    throw err;
  }
  return body.projects ?? [];
}

export async function apiCreate({ title, scenes, theme, origin }, fetchFn = fetch) {
  const res = await fetchFn("/api/v2/projects", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...authHeaders() },
    body: JSON.stringify({ title, scenes, theme, origin }),
  });
  const body = await res.json().catch(() => null);
  if (!res.ok || !body?.ok) {
    const err = new Error(body?.error ?? `create failed (${res.status})`);
    err.code = body?.code ?? null;
    err.status = res.status;
    throw err;
  }
  return body.project;
}

// Authorization belongs to the action's captured session, including local anonymity.
export function capturedProjectFetch(token, current, fetchFn = fetch) {
  return (url,options = {}) => {
    if (!current() || projectSessionKey() !== token)
      throw Object.assign(new Error('The project session changed.'), { code: 'session-changed' });
    const headers = new Headers(options.headers);
    if (token) headers.set('Authorization',`Bearer ${token}`);
    else headers.delete('Authorization');
    return fetchFn(url,{ ...options, headers, credentials: 'omit' });
  };
}

export async function apiCopy(id, { title, scenes, theme }, fetchFn = fetch) {
  const response = await fetchFn(`/api/v2/projects/${encodeURIComponent(id)}/copy`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', ...authHeaders() },
    body: JSON.stringify({ title, scenes, ...(theme ? { theme } : {}) }),
  });
  const body = await response.json().catch(() => null);
  if (!response.ok || !body?.ok || !body.project) throw Object.assign(
    new Error(body?.error ?? 'Copy could not be confirmed. Check the workspace before trying again.'),
    { code: body?.code, status: response.status });
  return body.project;
}

// Store a picture in the project's asset store; the reply carries the
// asset reference a scene uses and the picture's pixel size.
export async function apiUploadAsset(id, file, fetchFn = fetch) {
  const res = await fetchFn(`/api/v2/projects/${encodeURIComponent(id)}/assets`, {
    method: "POST", headers: { "Content-Type": file.type || "application/octet-stream", ...authHeaders() }, body: file,
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok || !body.asset) throw Object.assign(new Error(body.error ?? `HTTP ${res.status}`), { status: res.status, code: body.code });
  return body.asset;
}

// The pictures the project already holds, newest first.
export async function apiListAssets(id, fetchFn = fetch) {
  const res = await fetchFn(`/api/v2/projects/${encodeURIComponent(id)}/assets`, { headers: authHeaders() });
  const body = await res.json().catch(() => ({}));
  if (!res.ok || !body.assets) throw new Error(body.error ?? `HTTP ${res.status}`);
  return body.assets;
}

export async function apiLoad(id, fetchFn = fetch) {
  const res = await fetchFn(`/api/v2/projects/${encodeURIComponent(id)}`, { headers: { ...authHeaders() } });
  const body = await res.json().catch(() => null);
  if (!res.ok || !body?.ok) {
    const err = new Error(body?.error ?? `load failed (${res.status})`);
    err.code = body?.code ?? null;
    err.status = res.status;
    throw err;
  }
  return body.project;
}

export async function apiSave(id, { baseRevision, title, scenes, theme, origin }, fetchFn = fetch) {
  const res = await fetchFn(`/api/v2/projects/${encodeURIComponent(id)}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json", ...authHeaders() },
    body: JSON.stringify({ baseRevision, title, scenes, theme, origin }),
  });
  const body = await res.json().catch(() => null);
  if (res.status === 409 || body?.code === "stale-revision") {
    const err = new Error(body?.error ?? "stale project revision");
    err.code = "stale-revision";
    err.expectedRevision = body?.expectedRevision ?? null;
    err.actualRevision = body?.actualRevision ?? null;
    throw err;
  }
  if (!res.ok || !body?.ok) {
    const err = new Error(body?.error ?? `save failed (${res.status})`);
    err.code = body?.code ?? null;
    err.status = res.status;
    throw err;
  }
  return body.project;
}

// Project files (F8): add, list, change role, remove.
async function filesCall(url, init, fetchFn) {
  const res = await fetchFn(url, { ...init, headers: { ...(init?.headers ?? {}), ...authHeaders() } });
  const body = await res.json().catch(() => null);
  if (!res.ok || !body?.ok) throw Object.assign(new Error(body?.error ?? `request failed (HTTP ${res.status})`), { code: body?.code ?? "files-failed" });
  return body;
}
export const apiListFiles = (id, fetchFn = fetch) => filesCall(`/api/v2/projects/${encodeURIComponent(id)}/files`, {}, fetchFn).then((b) => b.files);
export const apiAddFile = (id, file, role = "source", fetchFn = fetch) => filesCall(`/api/v2/projects/${encodeURIComponent(id)}/files`, {
  method: "POST", headers: { "Content-Type": "application/octet-stream", "X-File-Name": encodeURIComponent(file.name ?? "file"), "X-File-Role": role }, body: file }, fetchFn);
export const apiReadFile = (id, fileId, fetchFn = fetch) => filesCall(`/api/v2/projects/${encodeURIComponent(id)}/files/${encodeURIComponent(fileId)}`, {}, fetchFn).then((b) => b.file);
export const apiSetFileRole = (id, fileId, role, fetchFn = fetch) => filesCall(`/api/v2/projects/${encodeURIComponent(id)}/files/${encodeURIComponent(fileId)}`, {
  method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ role }) }, fetchFn).then((b) => b.file);
export const apiRemoveFile = (id, fileId, fetchFn = fetch) => filesCall(`/api/v2/projects/${encodeURIComponent(id)}/files/${encodeURIComponent(fileId)}`, { method: "DELETE" }, fetchFn);

// Slide layouts saved in a project (F4c).
export const apiSlideLayouts = (id, slideId, { scene, index, total }, fetchFn = fetch) => filesCall(`/api/v2/projects/${encodeURIComponent(id)}/slides/${encodeURIComponent(slideId)}/layouts`, {
  method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ scene, index, total }) }, fetchFn);
// Every kind of slide in a project's look (or, with no project, a theme's),
// with the pictures behind them put back in place.
export async function apiSlideTypes({ id = null, theme = "" } = {}, fetchFn = fetch) {
  const out = await filesCall(id ? `/api/v2/projects/${encodeURIComponent(id)}/slide-types` : `/api/v2/slide-types?theme=${encodeURIComponent(theme)}`, {}, fetchFn);
  for (const { scene } of out.types) {
    const n = /^ground:(\d+)$/.exec(scene.background?.image?.src ?? "")?.[1];
    if (n) scene.background.image.src = out.grounds[n];
  }
  return out;
}
export const apiSlideOfType = (id, type, { index, total }, fetchFn = fetch) => filesCall(`/api/v2/projects/${encodeURIComponent(id)}/slide-types/${encodeURIComponent(type)}`, {
  method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ index, total }) }, fetchFn).then((b) => b.scene);
export const apiSlideOfWords = (id, { title, text, index, total }, fetchFn = fetch) => filesCall(`/api/v2/projects/${encodeURIComponent(id)}/slides/from-words`, {
  method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ title, text, index, total }) }, fetchFn).then((b) => b.scene);
export const apiStartFromType = ({ title, type, theme }, fetchFn = fetch) => filesCall("/api/v2/projects/from-slide-type", {
  method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ title, type, theme }) }, fetchFn).then((b) => b.project);
export const apiListDocuments = (id, fetchFn = fetch) => filesCall(`/api/v2/projects/${encodeURIComponent(id)}/documents`, {}, fetchFn).then((b) => b.documents);
export const apiGetDocument = (id, documentId, fetchFn = fetch) => filesCall(`/api/v2/projects/${encodeURIComponent(id)}/documents/${encodeURIComponent(documentId)}`, {}, fetchFn).then((b) => b.document);
export const apiReportSlides = (id, documentId, { sections, index, total }, fetchFn = fetch) => filesCall(`/api/v2/projects/${encodeURIComponent(id)}/documents/${encodeURIComponent(documentId)}/slides`, {
  method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ sections, index, total }) }, fetchFn).then((b) => b.scenes);
export const apiRemoveDocument = (id, documentId, fetchFn = fetch) => filesCall(`/api/v2/projects/${encodeURIComponent(id)}/documents/${encodeURIComponent(documentId)}`, { method: "DELETE" }, fetchFn);
// The .docx as a file the browser saves: fetched with the bearer header
// (a plain link would need the cookie), then handed over as a blob.
export async function apiDownloadDocument(id, documentId, fetchFn = fetch) {
  await saveFile(await fetchFn(`/api/v2/projects/${encodeURIComponent(id)}/documents/${encodeURIComponent(documentId)}/docx`, { headers: authHeaders() }), "report.docx");
}
export async function apiDownloadScript(id, scenes, fetchFn = fetch) {
  await saveFile(await fetchFn(`/api/v2/projects/${encodeURIComponent(id)}/script/docx`, {
    method: "POST", headers: { "Content-Type": "application/json", ...authHeaders() }, body: JSON.stringify({ scenes }) }), "speaker script.docx");
}
async function saveFile(res, fallback) {
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.error ?? `download failed (HTTP ${res.status})`);
  }
  const name = /filename="([^"]+)"/.exec(res.headers.get("Content-Disposition") ?? "")?.[1] ?? fallback;
  const url = URL.createObjectURL(await res.blob());
  const a = Object.assign(document.createElement("a"), { href: url, download: name });
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
// Who presents which slide.
export const apiPresenters = (id, fetchFn = fetch) => filesCall(`/api/v2/projects/${encodeURIComponent(id)}/presenters`, {}, fetchFn);
export const apiSetPresenters = (id, change, fetchFn = fetch) => filesCall(`/api/v2/projects/${encodeURIComponent(id)}/presenters`, {
  method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(change) }, fetchFn).then((b) => b.project);
// The saved project as a "pdf", its words as "md", or everything as a "zip".
export async function apiDownloadProject(id, format, fetchFn = fetch) {
  await saveFile(await fetchFn(`/api/v2/projects/${encodeURIComponent(id)}/download/${format}`, { headers: authHeaders() }), `presentation.${format}`);
}
export async function apiDownloadSlide(id, slide, name, fetchFn = fetch) {
  await saveFile(await fetchFn(`/api/v2/projects/${encodeURIComponent(id)}/download/png?slide=${encodeURIComponent(slide)}`, { headers: authHeaders() }), name);
}
export const apiListLayouts = (id, fetchFn = fetch) => filesCall(`/api/v2/projects/${encodeURIComponent(id)}/layouts`, {}, fetchFn).then((b) => b.layouts);
export const apiSaveLayout = (id, name, scene, fetchFn = fetch) => filesCall(`/api/v2/projects/${encodeURIComponent(id)}/layouts`, {
  method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name, scene }) }, fetchFn).then((b) => b.layout);
export const apiUseLayout = (id, layoutId, fetchFn = fetch) => filesCall(`/api/v2/projects/${encodeURIComponent(id)}/layouts/${encodeURIComponent(layoutId)}/use`, { method: "POST" }, fetchFn).then((b) => b.layout);
export const apiRemoveLayout = (id, layoutId, fetchFn = fetch) => filesCall(`/api/v2/projects/${encodeURIComponent(id)}/layouts/${encodeURIComponent(layoutId)}`, { method: "DELETE" }, fetchFn);

// A PowerPoint file in, a new project out: { project, warnings }.
export async function apiImportPptx(file, fetchFn = fetch) {
  const res = await fetchFn("/api/v2/projects/import-pptx", {
    method: "POST",
    headers: { "Content-Type": "application/octet-stream", "X-File-Name": encodeURIComponent(file.name ?? "presentation.pptx"), ...authHeaders() },
    body: file,
  });
  const body = await res.json().catch(() => null);
  if (!res.ok || !body?.ok) throw Object.assign(new Error(body?.error ?? `import failed (HTTP ${res.status})`), { code: body?.code ?? "import-failed" });
  return { project: body.project, warnings: body.warnings ?? [] };
}

// Restyle a saved project in another theme or appearance, server-side,
// keeping the person's edits. The caller saves first and reloads after.
// A PowerPoint's look over the project's theme: read, take (restyles the
// project as one revision), or remove.
export const apiGetLook = (id, fetchFn = fetch) => filesCall(`/api/v2/projects/${encodeURIComponent(id)}/look`, {}, fetchFn).then((b) => b.look);
export const apiTakeLook = (id, file, baseRevision, fetchFn = fetch) => filesCall(`/api/v2/projects/${encodeURIComponent(id)}/look`, {
  method: "POST", headers: { "Content-Type": "application/octet-stream", "X-File-Name": encodeURIComponent(file.name ?? "presentation.pptx"), "X-Base-Revision": String(baseRevision) }, body: file }, fetchFn);
export const apiRemoveLook = (id, baseRevision, fetchFn = fetch) => filesCall(`/api/v2/projects/${encodeURIComponent(id)}/look?baseRevision=${encodeURIComponent(baseRevision)}`, { method: "DELETE" }, fetchFn);

export async function apiChangeTheme(id, { theme, mode, baseRevision }, fetchFn = fetch) {
  const res = await fetchFn(`/api/v2/projects/${encodeURIComponent(id)}/theme`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...authHeaders() },
    body: JSON.stringify({ theme, mode, baseRevision }),
  });
  const body = await res.json().catch(() => null);
  if (!res.ok || !body?.ok) {
    throw Object.assign(new Error(body?.error ?? `theme change failed (HTTP ${res.status})`), { code: body?.code ?? "theme-failed" });
  }
  return body.project;
}

export async function apiRename(id, { title, baseRevision }, fetchFn = fetch) {
  const res = await fetchFn(`/api/v2/projects/${encodeURIComponent(id)}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json", ...authHeaders() },
    body: JSON.stringify({ title, baseRevision }),
  });
  const body = await res.json().catch(() => null);
  if (res.status === 409 || body?.code === "stale-revision") {
    const err = new Error(body?.error ?? "stale project revision");
    err.code = "stale-revision";
    err.expectedRevision = body?.expectedRevision ?? null;
    err.actualRevision = body?.actualRevision ?? null;
    throw err;
  }
  if (!res.ok || !body?.ok) {
    const err = new Error(body?.error ?? `rename failed (${res.status})`);
    err.code = body?.code ?? null;
    throw err;
  }
  return body.project;
}

export async function apiRemove(id, fetchFn = fetch) {
  const res = await fetchFn(`/api/v2/projects/${encodeURIComponent(id)}`, { method: "DELETE", headers: { ...authHeaders() } });
  const body = await res.json().catch(() => null);
  if (!res.ok || !body?.ok) throw new Error(body?.error ?? `delete failed (${res.status})`);
  return true;
}

export async function apiListRevisions(id, fetchFn = fetch) {
  const res = await fetchFn(`/api/v2/projects/${encodeURIComponent(id)}/revisions`, { headers: { ...authHeaders() } });
  const body = await res.json().catch(() => null);
  if (!res.ok || !body?.ok) {
    const err = new Error(body?.error ?? `history failed (${res.status})`);
    err.code = body?.code ?? null;
    err.status = res.status;
    throw err;
  }
  return { currentRevision: body.currentRevision, retention: body.retention, revisions: body.revisions ?? [] };
}

export async function apiGetRevision(id, revision, fetchFn = fetch) {
  const res = await fetchFn(`/api/v2/projects/${encodeURIComponent(id)}/revisions/${encodeURIComponent(String(revision))}`, { headers: { ...authHeaders() } });
  const body = await res.json().catch(() => null);
  if (res.status === 410 || body?.code === "revision-pruned") {
    const err = new Error(body?.error ?? "revision pruned");
    err.code = "revision-pruned";
    err.revision = body?.revision ?? null;
    throw err;
  }
  if (!res.ok || !body?.ok) {
    const err = new Error(body?.error ?? `revision failed (${res.status})`);
    err.code = body?.code ?? null;
    err.status = res.status;
    throw err;
  }
  return { revision: body.revision, project: body.project };
}

export async function apiRestore(id, { revision, baseRevision, provenance }, fetchFn = fetch) {
  const res = await fetchFn(`/api/v2/projects/${encodeURIComponent(id)}/restore`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...authHeaders() },
    body: JSON.stringify({ revision, baseRevision, provenance }),
  });
  const body = await res.json().catch(() => null);
  if (res.status === 409 || body?.code === "stale-revision") {
    const err = new Error(body?.error ?? "stale project revision");
    err.code = "stale-revision";
    err.expectedRevision = body?.expectedRevision ?? null;
    err.actualRevision = body?.actualRevision ?? null;
    throw err;
  }
  if (res.status === 410 || body?.code === "revision-pruned") {
    const err = new Error(body?.error ?? "revision pruned");
    err.code = "revision-pruned";
    throw err;
  }
  if (!res.ok || !body?.ok) {
    const err = new Error(body?.error ?? `restore failed (${res.status})`);
    err.code = body?.code ?? null;
    err.status = res.status;
    throw err;
  }
  return { project: body.project, restoredFrom: body.restoredFrom };
}

export function readLastProject(storage = null) {
  try {
    const s = storage ?? (typeof localStorage !== "undefined" ? localStorage : null);
    return s?.getItem(LAST_PROJECT_KEY) ?? null;
  } catch {
    return null;
  }
}

export function writeLastProject(id, storage = null) {
  try {
    const s = storage ?? (typeof localStorage !== "undefined" ? localStorage : null);
    if (id) s?.setItem(LAST_PROJECT_KEY, id);
    else s?.removeItem(LAST_PROJECT_KEY);
  } catch { /* persistence hint only — never blocks editing */ }
}

// One autosave lane per project session: coalesces rapid edits into a
// single PUT after a quiet period, never overlaps saves, retries one
// transient failure, and reports persistent failure without losing
// edits. The caller supplies authoritative snapshots; drafts
// (open text sessions, unapplied chart/table grids) never enter here.
// Waits before each reconnect attempt, then every 30 s until it lands.
export const RECONNECT_BACKOFF_MS = [2000, 4000, 8000, 15000, 30000];

export function createAutosave({ delayMs = AUTOSAVE_DELAY_MS, saveNow, onState, backoffMs = RECONNECT_BACKOFF_MS }) {
  let timer = null;
  let retryTimer = null;
  let attempt = 0;
  let running = false;
  let queued = false;
  let failures = 0;
  let disposed = false;

  // A save that could not reach the server is not a failure to report
  // and forget: the edits are still on the page, so keep trying — backing
  // off, and at once when the browser says the network is back.
  function retryLater() {
    if (disposed) return;
    const wait = backoffMs[Math.min(attempt, backoffMs.length - 1)];
    attempt += 1;
    if (retryTimer) clearTimeout(retryTimer);
    retryTimer = setTimeout(() => { retryTimer = null; run(); }, wait);
    onState?.({ type: "autosave-waiting", inMs: wait, attempt });
  }
  const onOnline = () => {
    if (disposed || !retryTimer) return;
    clearTimeout(retryTimer);
    retryTimer = null;
    run();
  };
  globalThis.addEventListener?.("online", onOnline);

  async function run() {
    if (disposed || running) {
      queued = true;
      return;
    }
    running = true;
    try {
      const result = await saveNow();
      if (result && result.ok === false && result.retryable) retryLater();
      else { failures = 0; attempt = 0; }
    } catch (err) {
      failures += 1;
      // One retry for a transient failure; a second consecutive
      // failure surfaces and waits for the next edit or manual save.
      if (failures === 1 && !disposed) {
        await new Promise((r) => setTimeout(r, 1500));
        if (!disposed) {
          try {
            await saveNow();
            failures = 0;
          } catch (err2) {
            onState?.({ type: "autosave-failed", error: err2 });
          }
        }
      } else {
        onState?.({ type: "autosave-failed", error: err });
      }
    } finally {
      running = false;
      if (queued && !disposed) {
        queued = false;
        schedule();
      }
    }
  }

  function schedule() {
    if (disposed) return;
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      timer = null;
      run();
    }, delayMs);
  }

  function cancel() {
    if (timer) clearTimeout(timer);
    if (retryTimer) clearTimeout(retryTimer);
    timer = null;
    retryTimer = null;
    queued = false;
  }

  function dispose() {
    disposed = true;
    cancel();
    globalThis.removeEventListener?.("online", onOnline);
  }

  return { schedule, cancel, dispose };
}

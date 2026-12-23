import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "../api.js";
import { catalogEntries, filterCatalog, createCatalogLoader } from "../lib/projectCatalog.js";
import GeneratedProjectCard from "../components/GeneratedProjectCard.jsx";
import ProjectCover from "../components/ProjectCover.jsx";
import { createCoverLoader, createCoverPreparer } from "../lib/projectCovers.js";
import { sceneToSvg } from "../../../../packages/editor/scene-svg.js";
import { validateScene } from "../../../../packages/model/scene.ts";
import { ensureDeckFonts } from "../fonts.js";
import ProjectTile, { RenameForm } from "../components/ProjectTile.jsx";
import StartPresentation from "../components/StartPresentation.jsx";
import { useProjectExport } from "../components/ProjectExportButton.jsx";
import { ProjectExportProvider,useProjectExports } from "../components/ProjectExports.jsx";
import { apiList, apiLoad, apiCopy, apiCreate, apiRename, apiRemove, apiCover, apiImportPptx, projectSessionKey } from "../lib/v2project.js";
import { buildBlankScenes, buildLayoutScenes, defaultProjectTitle } from "../lib/v2create.js";
import { relative } from "../lib/time.js";
import { Button, Empty, ConfirmModal } from "../components/ui.jsx";

const selectCls = "rounded-md border border-line-strong bg-field px-2.5 py-2 text-[14px] text-fg outline-none focus-visible:border-fg focus-visible:ring-1 focus-visible:ring-fg";
const prepareCover = createCoverPreparer({ validate: validateScene, fonts: ensureDeckFonts, render: sceneToSvg });

function metaLine(p) {
  const count = p.slideCount ?? 0, bits = [`${count} slide${count === 1 ? "" : "s"}`];
  if (p.updatedAt) {
    try { bits.push(`edited ${relative(p.updatedAt)}`); } catch { /* timestamp display is best-effort */ }
  }
  return bits.join(" \u00b7 ");
}

// One saved presentation. Its export reports here, where the menu that
// started it was, because the menu itself has closed.
function SavedTile({ project: p, covers, renaming, busy, onOpen, onRefresh, onHistory, onBeside, onDuplicate, onRename, onDelete }) {
  const menuRef = useRef(null);
  const exporting = useProjectExport({ projectId: p.id, title: p.title, revision: p.revision, returnTo: menuRef });
  return (
    <ProjectTile data-project-card={p.id} title={p.title} meta={metaLine(p)} status={exporting.status} rename={renaming} menuRef={menuRef}
      cover={covers && <ProjectCover key={p.revision} project={p} loader={covers} onOpen={onOpen} onRefresh={onRefresh} disabled={Boolean(renaming)} />}
      onOpen={() => onOpen(p.id)} openAttrs={{ "data-project-open": p.id }} menuLabel={`Actions for ${p.title}`} menuDisabled={busy || Boolean(renaming)}
      actions={[
        { key: "open", label: "Open", onSelect: () => onOpen(p.id) },
        { key: "rename", label: "Rename", attrs: { "data-project-rename": p.id }, onSelect: onRename },
        { key: "export", label: "Download PowerPoint", attrs: { "data-project-export": p.id }, disabled: exporting.active, onSelect: exporting.start },
        { key: "history", label: "Version history", attrs: { "data-project-history": p.id }, onSelect: () => onHistory(p.id) },
        { key: "duplicate", label: "Duplicate", attrs: { "data-project-duplicate": p.id }, onSelect: onDuplicate },
        onBeside && { key: "beside", label: "Report, research and script", attrs: { "data-project-beside": p.sourceDeck }, onSelect: onBeside },
        { key: "delete", label: "Delete\u2026", danger: true, attrs: { "data-project-delete": p.id }, onSelect: onDelete },
      ]} />
  );
}

export default function Workspace({ onOpen, onHistory, onStart, onAuth, onOpenGenerated, onOpenBeside, onGeneratedChanged, focusSearch = 0, accountKey = null, navigationStamp }) {
  const [catalog, setCatalog] = useState({ saved: { status: 'idle', items: [] }, generated: { status: 'idle', items: [] }, search: { status: 'idle', query: '', hits: [] } });
  const [catalogLoader, setCatalogLoader] = useState(null);
  const [query, setQuery] = useState(''), [type, setType] = useState('all'), [sort, setSort] = useState(() => { try { return localStorage.getItem('forge.projectSort') || 'recent'; } catch { return 'recent'; } });
  const searchInput = useRef(null);
  const [confirmGenerated, setConfirmGenerated] = useState(null);
  const [deleteError, setDeleteError] = useState(null);
  // A PowerPoint that came in with differences to read before opening it.
  const [imported, setImported] = useState(null);
  const [startError, setStartError] = useState(null);
  const [busy, setBusy] = useState(null); // what is in flight: "blank", "layout", "source", "pptx", rename-, delete-
  const [notice, setNotice] = useState(null);
  const [renamingId, setRenamingId] = useState(null);
  const [renameDraft, setRenameDraft] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(null);
  const [deleteBeside, setDeleteBeside] = useState(false); // the research, report and script go with it

  const [sessionChanged, setSessionChanged] = useState(false);
  const recovery = useRef(null);
  useEffect(() => { if (sessionChanged) recovery.current?.focus(); }, [sessionChanged]);
  const [covers, setCovers] = useState(null);
  useEffect(() => {
    let discovery;
    const loader = createCoverLoader({ request: apiCover, current: projectSessionKey, prepare: prepareCover,
      onExpired: () => { discovery?.dispose(); setSessionChanged(true); setCatalog({ saved: { status: 'idle', items: [] }, generated: { status: 'idle', items: [] }, search: { status: 'idle', query: '', hits: [] } }); } });
    discovery = createCatalogLoader({
      saved: options => apiList(undefined, options),
      generated: options => api.decks(options).then(result => result.decks),
      search: (text, options) => api.searchDecks(text, options).then(result => result.hits),
      isCurrent: () => loader.checkSession(), onChange: setCatalog,
    });
    setCovers(loader); setCatalogLoader(discovery); discovery.refresh();
    const changed = event => { if (event.key === "forge.token" || event.key === null) loader.checkSession(); };
    const check = () => loader.checkSession();
    const timer = setInterval(check, 1000);
    window.addEventListener("storage", changed);
    window.addEventListener("focus", check);
    // Back from the editor in another tab, the list is read again by itself.
    const returned = () => { check(); if (document.visibilityState === "visible" && loader.checkSession()) discovery.refresh(); };
    document.addEventListener("visibilitychange", returned);
    return () => {
      clearInterval(timer); window.removeEventListener("storage", changed);
      window.removeEventListener("focus", check); document.removeEventListener("visibilitychange", returned); discovery.dispose(); loader.dispose();
    };
  }, [accountKey]);

  const refresh = useCallback(source => catalogLoader?.refresh(typeof source === 'string' ? source : undefined), [catalogLoader]);
  useEffect(() => { catalogLoader?.setQuery(query); }, [catalogLoader, query]);
  const current = () => covers?.checkSession();
  const entries = catalogEntries(catalog.saved.items, catalog.generated.items);
  // Ctrl+K from another page arrives before the projects do, and the search
  // box comes with them: the request is kept until there is a box to focus.
  const focused = useRef(0), searchable = entries.length > 0;
  useEffect(() => {
    if (focusSearch <= focused.current || !searchInput.current) return;
    focused.current = focusSearch; searchInput.current.focus();
  }, [focusSearch, searchable]);
  const hits = catalog.search.status === 'ready' && catalog.search.query === query.trim().toLowerCase() ? catalog.search.hits : [];
  const visible = filterCatalog(entries, { query, type, hits, sort });
  const allReady = catalog.saved.status === 'ready' && catalog.generated.status === 'ready';
  const signInRequired = [catalog.saved, catalog.generated].some(source => source.error?.status === 401);

  async function doGeneratedDelete(project) {
    if (!current() || busy) return;
    setBusy(`generated-${project.slug}`);
    setDeleteError(null);
    try {
      await api.deleteDeck(project.slug);
      if (!current()) return;
      setConfirmGenerated(null); refresh('generated'); onGeneratedChanged?.();
    } catch (err) { if (current()) setDeleteError(`Could not delete the generated project: ${err.message}`); }
    finally { setBusy(null); }
  }

  // What a presentation was written with: the deck it came from, unless
  // another presentation came from the same one.
  const besideOf = (p) => (p.sourceDeck && catalog.saved.items.filter((other) => other.sourceDeck === p.sourceDeck).length === 1
    ? catalog.generated.items.find((item) => item.slug === p.sourceDeck) ?? null : null);

  // Runs one way of starting; whichever it is, a failure is said beside it.
  async function begin(kind, run, failed) {
    if (!current() || busy) return;
    setBusy(kind); setStartError(null); setImported(null);
    try { await run(); }
    catch (err) { if (current()) setStartError(`${failed}: ${err.message}`); }
    finally { setBusy(null); }
  }
  const create = (kind, templateId = null, templateName = "") => begin(kind, async () => {
    const scenes = kind === "layout" ? await buildLayoutScenes(templateId) : await buildBlankScenes();
    if (!current()) return;
    const created = await apiCreate({ title: defaultProjectTitle(kind, templateName), scenes, origin: { kind: kind === "layout" ? "layout-gallery" : "blank" } });
    if (current()) onOpen(created.id);
  }, "Could not create the presentation");
  const importPowerPoint = (file) => begin("pptx", async () => {
    const out = await apiImportPptx(file);
    if (!current()) return;
    if (out.warnings.length) { setImported(out); refresh("saved"); } else onOpen(out.project.id);
  }, "Could not open that PowerPoint");
  // A document is read here, so a file that cannot be used is refused before
  // any question is asked. Without a topic the file's name is the start of one.
  const startFromFile = (file, topic) => begin("source", async () => {
    const staged = await api.stageBriefingUpload(file);
    if (current()) onStart({ topic: topic || file.name.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " ").trim(), source: { ...staged, name: file.name } });
  }, "Could not read that file");

  async function doRename(p) {
    if (!current() || busy) return;
    const title = renameDraft.trim();
    if (!title) return;
    setBusy(`rename-${p.id}`);
    try {
      await apiRename(p.id, { title, baseRevision: p.revision });
      if (!current()) return;
      setRenamingId(null);
      refresh('saved');
    } catch (err) {
      if (!current()) return;
      if (err?.code === "stale-revision") {
        setNotice("That project changed somewhere else, so the list was reloaded. Rename it again.");
        await refresh();
      } else {
        setNotice(`Could not rename: ${err.message}`);
      }
    } finally {
      setBusy(null);
    }
  }

  async function doDuplicate(p) {
    if (!current() || busy) return;
    setBusy(`duplicate-${p.id}`); setNotice(null);
    try {
      const { title, scenes, theme } = await apiLoad(p.id);
      if (!current()) return;
      await apiCopy(p.id, { title: `${title} (copy)`.slice(0, 200), scenes, theme });
      if (current()) refresh('saved');
    } catch (err) { if (current()) setNotice(`Could not duplicate: ${err.message}`); }
    finally { setBusy(null); }
  }

  async function doDelete(p) {
    if (!current() || busy) return;
    setBusy(`delete-${p.id}`);
    setDeleteError(null);
    try {
      const beside = deleteBeside ? besideOf(p) : null;
      await apiRemove(p.id);
      if (beside) await api.deleteDeck(beside.slug);
      if (!current()) return;
      setConfirmDelete(null);
      refresh('saved');
      if (beside) { refresh('generated'); onGeneratedChanged?.(); }
    } catch (err) {
      if (current()) setDeleteError(`Could not delete: ${err.message}`);
    } finally {
      setBusy(null);
    }
  }

  const exportState=useRef(null);
  exportState.current={accountKey,sessionChanged,catalog,busy,renamingId,confirmDelete,confirmGenerated};
  const exportScope=useProjectExports(input=>{
    const account=accountKey,route=window.location.href,stamp=navigationStamp?.();
    const current=()=>{
      const value=exportState.current,row=value.catalog.saved.items.find(p=>p.id===input.id);
      return value.accountKey===account&&!value.sessionChanged&&window.location.href===route&&navigationStamp?.()===stamp&&row?.revision===input.revision;
    };
    const clean=()=>{const v=exportState.current;return !v.busy&&!v.renamingId&&!v.confirmDelete&&!v.confirmGenerated;};
    return {...input,current,clean};
  });

  if (sessionChanged) return <div ref={recovery} role="alert" tabIndex={-1} className="m-6 rounded-card border border-line bg-panel p-4 text-sm">Your sign-in changed. Reload before viewing projects. <Button onClick={() => location.reload()}>Reload page</Button></div>;

  return (
    <ProjectExportProvider scope={exportScope}>
    <div className="flex min-h-full flex-col" data-project-catalog onClickCapture={event => {
      if (covers && !covers.checkSession()) { event.preventDefault(); event.stopPropagation(); }
    }}>
      <div className="mx-auto w-full max-w-[88rem] px-5 py-8 sm:px-10 sm:py-10">
        <h1 className="sr-only">Projects</h1>
        {!signInRequired && <StartPresentation busy={busy} error={startError} onTopic={(topic) => onStart({ topic })} onSourceFile={startFromFile}
          onPowerPoint={importPowerPoint} onBlank={() => create("blank")} onLayout={(id, name) => create("layout", id, name)} />}

        {imported && (
          <div role="status" data-pptx-result className="mb-10 rounded-md border border-line-strong bg-panel px-4 py-3 text-[15px]">
            <p className="mb-1">\u201c{imported.project.title}\u201d is ready. A few things came in differently:</p>
            <ul className="mb-3 list-disc pl-5 text-fg-muted">
              {[...new Set(imported.warnings.map((w) => w.message))].slice(0, 6).map((m) => <li key={m}>{m}</li>)}
            </ul>
            <Button size="sm" variant="ink" onClick={() => { const id = imported.project.id; setImported(null); onOpen(id); }}>Open it</Button>
          </div>
        )}

        {entries.length > 0 && <div className="mb-6 flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-line pb-3">
          <h2 className="mr-auto text-[15px] font-medium">Your projects <span role="status" data-catalog-results className="ml-1 font-normal text-fg-faint">{visible.length}{query.trim() ? " found" : ""}{catalog.search.status === "waiting" || catalog.search.status === "loading" ? ", still searching\u2026" : ""}</span></h2>
          <input ref={searchInput} data-catalog-search type="search" value={query} onChange={event => setQuery(event.target.value)} aria-label="Search projects by title, theme or what the slides say" placeholder="Search"
            className="w-full rounded-md border border-line-strong bg-field px-3 py-2 text-[14px] text-fg outline-none placeholder:text-fg-faint focus-visible:border-fg focus-visible:ring-1 focus-visible:ring-fg sm:w-60" />
          <select data-catalog-type value={type} onChange={event => setType(event.target.value)} aria-label="Which projects" className={selectCls}>
            <option value="all">Everything</option><option value="saved">Presentations</option><option value="reports">Reports</option>
          </select>
          <select data-catalog-sort value={sort} onChange={event => { setSort(event.target.value); try { localStorage.setItem("forge.projectSort", event.target.value); } catch { /* the order still changes */ } }} aria-label="Order" className={selectCls}>
            <option value="recent">Last edited</option><option value="oldest">Oldest</option><option value="name">Name</option>
          </select>
        </div>}
        {catalog.search.status === 'error' && <div role="alert" className="mb-6 rounded-md border border-amber/40 p-3 text-[14px] text-amber">Generated content search is unavailable, so these match by title and theme only. <Button size="sm" onClick={() => refresh('search')}>Retry content search</Button></div>}
        {notice && <div role="status" className="mb-6 rounded-md border border-amber/40 px-3 py-2 text-[14px] text-amber">{notice}</div>}

        {['saved', 'generated'].map(source => {
          const read = catalog[source], label = source === 'saved' ? 'saved presentations' : 'generated decks and reports';
          if (read.status === 'loading' || read.status === 'idle') return read.items.length ? null : <p key={source} role="status" className="mb-3 text-sm text-fg-faint">Loading {label}…</p>;
          if (read.status !== 'error' || read.error?.status === 401) return null;
          return <div key={source} role="alert" data-catalog-error={source} className="mb-6 rounded-md border border-amber/40 p-3 text-[14px] text-amber">Could not load {label}: {read.error.message} <Button size="sm" onClick={() => refresh(source)}>Retry {source === 'saved' ? 'saved presentations' : 'generated projects'}</Button></div>;
        })}
        {signInRequired && <Empty title="Sign in to see projects" hint="Your projects belong to an account on hosted installs." action={<Button variant="primary" onClick={onAuth}>Sign in</Button>} />}
        {allReady && entries.length === 0 && <p className="text-[15px] text-fg-muted">No projects yet. What you start above is kept here.</p>}
        {entries.length > 0 && visible.length === 0 && <Empty title="No matching projects" hint="Try other words, or look at everything." action={<Button onClick={() => { setQuery(''); setType('all'); }}>Clear search and filters</Button>} />}

        {visible.length > 0 && (
          <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(17rem,100%),1fr))] gap-x-7 gap-y-9" data-project-grid>
            {visible.map(row => {
              const p = row.value;
              if (row.kind === 'generated') return <li key={row.key}><GeneratedProjectCard project={p} onOpen={type === 'reports' ? onOpenBeside : onOpenGenerated} onDelete={project => { setDeleteError(null); setConfirmGenerated(project); }} disabled={busy !== null} /></li>;
              return <li key={row.key}><SavedTile project={p} covers={covers} busy={busy !== null} onOpen={onOpen} onRefresh={refresh} onHistory={onHistory}
                onBeside={catalog.generated.items.some(item => item.slug === p.sourceDeck) ? () => onOpenBeside(catalog.generated.items.find(item => item.slug === p.sourceDeck)) : null}
                onDuplicate={() => doDuplicate(p)}
                onRename={() => { setNotice(null); setRenamingId(p.id); setRenameDraft(p.title); }} onDelete={() => { setDeleteError(null); setDeleteBeside(false); setConfirmDelete(p); }}
                renaming={renamingId === p.id ? <RenameForm value={renameDraft} onChange={setRenameDraft} busy={busy === `rename-${p.id}`} onSave={() => doRename(p)} onCancel={() => setRenamingId(null)} /> : null} /></li>;
            })}
          </ul>
        )}

        {confirmGenerated && <ConfirmModal title={`Delete “${confirmGenerated.title}”?`} body="Deletes its slides as written, report, research, script and exports. A presentation you already opened from it stays. This cannot be undone."
          busy={busy !== null} error={deleteError} confirmLabel={busy === `generated-${confirmGenerated.slug}` ? 'Deleting…' : 'Delete'} danger onCancel={() => setConfirmGenerated(null)} onConfirm={() => doGeneratedDelete(confirmGenerated)} />}
        {confirmDelete && (
          <ConfirmModal
            title={`Delete “${confirmDelete.title}”?`}
            body="Deletes this presentation and its version history. This cannot be undone."
            confirmLabel={busy === `delete-${confirmDelete.id}` ? "Deleting…" : "Delete"}
            danger busy={busy !== null} error={deleteError}
            onCancel={() => setConfirmDelete(null)}
            onConfirm={() => doDelete(confirmDelete)}
          >
            {besideOf(confirmDelete) && (
              <label className="mt-3 flex items-start gap-2 text-[12.5px] leading-relaxed text-fg">
                <input type="checkbox" data-delete-beside checked={deleteBeside} disabled={busy !== null} onChange={(event) => setDeleteBeside(event.target.checked)} className="mt-0.5" />
                <span>Delete its research, report and script too. Otherwise they stay in your projects, and the presentation can be made again from them.</span>
              </label>
            )}
          </ConfirmModal>
        )}
      </div>
    </div>
    </ProjectExportProvider>
  );
}

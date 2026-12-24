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
import { usualTheme } from "../lib/usualTheme.js";
import SlideTypes, { drawnTypes } from "../components/SlideTypes.jsx";
import ActionMenu from "../components/ActionMenu.jsx";
import { LayoutIcon, PencilNewIcon, PlusIcon, SlideIcon, UploadIcon } from "../components/icons.jsx";
import { useStarts } from "../lib/useStarts.js";
import { useProjectExport } from "../components/ProjectExportButton.jsx";
import { ProjectExportProvider,useProjectExports } from "../components/ProjectExports.jsx";
import { apiList, apiLoad, apiCopy, apiRename, apiRemove, apiCover, projectSessionKey } from "../lib/v2project.js";
import { onProjectsChanged, pinnedProjects, pinProject } from "../lib/projectPins.js";
import { relative } from "../lib/time.js";
import { Button, Empty, ConfirmModal, Loading, Page, SearchField, Select, Skeleton } from "../components/ui.jsx";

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
function SavedTile({ pinned, onPin, project: p, covers, renaming, busy, onOpen, onRefresh, onHistory, onBeside, onDuplicate, onRename, onDelete }) {
  const menuRef = useRef(null);
  const exporting = useProjectExport({ projectId: p.id, title: p.title, revision: p.revision, returnTo: menuRef });
  return (
    <ProjectTile data-project-card={p.id} title={p.title} meta={metaLine(p)} status={exporting.status} pinned={pinned} rename={renaming} menuRef={menuRef}
      cover={covers && <ProjectCover key={p.revision} project={p} loader={covers} onOpen={onOpen} onRefresh={onRefresh} disabled={Boolean(renaming)} />}
      onOpen={() => onOpen(p.id)} openAttrs={{ "data-project-open": p.id }} menuLabel={`Actions for ${p.title}`} menuDisabled={busy || Boolean(renaming)}
      actions={[
        { key: "open", label: "Open", onSelect: () => onOpen(p.id) },
        { key: "pin", label: pinned ? "Unpin" : "Pin", attrs: { "data-project-pin": p.id }, onSelect: onPin },
        { key: "rename", label: "Rename", attrs: { "data-project-rename": p.id }, onSelect: onRename },
        { key: "export", label: "Download PowerPoint", attrs: { "data-project-export": p.id }, disabled: exporting.active, onSelect: exporting.start },
        { key: "history", label: "Version history", attrs: { "data-project-history": p.id }, onSelect: () => onHistory(p.id) },
        { key: "duplicate", label: "Duplicate", attrs: { "data-project-duplicate": p.id }, onSelect: onDuplicate },
        onBeside && { key: "beside", label: "Report, research and script", attrs: { "data-project-beside": p.sourceDeck }, onSelect: onBeside },
        { key: "delete", label: "Delete\u2026", danger: true, attrs: { "data-project-delete": p.id }, onSelect: onDelete },
      ]} />
  );
}

export default function Workspace({ onOpen, onHistory, onStart, onAuth, onOpenGenerated, onOpenBeside, onGeneratedChanged, accountKey = null, navigationStamp }) {
  const [catalog, setCatalog] = useState({ saved: { status: 'idle', items: [] }, generated: { status: 'idle', items: [] }, search: { status: 'idle', query: '', hits: [] } });
  const [catalogLoader, setCatalogLoader] = useState(null);
  const [query, setQuery] = useState(''), [type, setType] = useState('all'), [sort, setSort] = useState(() => { try { return localStorage.getItem('forge.projectSort') || 'recent'; } catch { return 'recent'; } });
  const searchInput = useRef(null);
  const [confirmGenerated, setConfirmGenerated] = useState(null);
  const [deleteError, setDeleteError] = useState(null);
  const [choosing, setChoosing] = useState(false);
  const pptx = useRef(null);
  const [busy, setBusy] = useState(null); // what is in flight: rename-, duplicate-, delete-, generated-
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
  const [pins, setPins] = useState(() => pinnedProjects(accountKey));
  useEffect(() => { const read = () => { setPins(pinnedProjects(accountKey)); refresh("saved"); }; setPins(pinnedProjects(accountKey)); return onProjectsChanged(read); }, [accountKey, refresh]);
  useEffect(() => { catalogLoader?.setQuery(query); }, [catalogLoader, query]);
  const current = () => covers?.checkSession();
  const entries = catalogEntries(catalog.saved.items, catalog.generated.items);
  const hits = catalog.search.status === 'ready' && catalog.search.query === query.trim().toLowerCase() ? catalog.search.hits : [];
  // Pinned ones come first, in whatever order was asked for.
  const matching = filterCatalog(entries, { query, type, hits, sort }), kept = (row) => row.kind === "saved" && pins.includes(row.id);
  const visible = [...matching.filter(kept), ...matching.filter((row) => !kept(row))];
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

  const starts = useStarts({ onOpen, onSaved: () => refresh("saved") }), imported = starts.imported;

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
      <Page title="Projects" className="max-w-[88rem]" actions={!signInRequired && (
        <>
          <input ref={pptx} type="file" hidden data-pptx-file accept=".pptx,application/vnd.openxmlformats-officedocument.presentationml.presentation" onChange={(event) => { const file = event.target.files?.[0]; event.target.value = ""; if (file) starts.importPowerPoint(file); }} />
          <ActionMenu label="New" data-new-project disabled={starts.busy !== null} className="press inline-flex h-10 items-center gap-2 rounded-md bg-ember px-4 text-sm font-medium text-on-ember transition-colors hover:bg-ember-hi disabled:opacity-60" items={[
            { key: "ai", label: "With AI", icon: PencilNewIcon, attrs: { "data-create-ai": true }, onSelect: () => onStart() },
            { key: "line", rule: true },
            { key: "pptx", label: "Open a PowerPoint", icon: UploadIcon, attrs: { "data-import-pptx": true }, onSelect: () => pptx.current.click() },
            { key: "layout", label: "Choose a layout", icon: LayoutIcon, attrs: { "data-create-layout": true }, onSelect: () => setChoosing(true) },
            { key: "blank", label: "Blank slide", icon: SlideIcon, attrs: { "data-create-blank": true }, onSelect: () => starts.create("blank") },
          ]}><PlusIcon className="h-4 w-4" />{starts.busy ? "Opening…" : "New"}</ActionMenu>
        </>
      )}>
        {starts.error && <p role="alert" className="mb-6 text-sm text-danger">{starts.error}</p>}
        {choosing && <SlideTypes title="Choose a first slide" data-layout-chooser busy={starts.busy === "layout"} load={() => drawnTypes({ theme: usualTheme() })} onClose={() => setChoosing(false)} onPick={(type) => starts.create("layout", type, usualTheme())} />}

        {imported && (
          <div role="status" data-pptx-result className="brief-card arrive mb-8 text-sm">
            <p className="mb-1 font-medium text-fg">“{imported.project.title}” is ready. A few things came in differently:</p>
            <ul className="mb-4 list-disc pl-5 text-fg-muted">
              {[...new Set(imported.warnings.map((w) => w.message))].slice(0, 6).map((m) => <li key={m}>{m}</li>)}
            </ul>
            <Button size="sm" variant="ink" onClick={() => { const id = imported.project.id; starts.dismiss(); onOpen(id); }}>Open it</Button>
          </div>
        )}

        {entries.length > 0 && <div className="mb-7 flex flex-wrap items-center gap-2">
          <SearchField inputRef={searchInput} data-catalog-search value={query} onChange={setQuery} label="Search projects by title, theme or what the slides say" placeholder="Search projects" className="w-full sm:w-80" />
          <Select data-catalog-type label="Which projects" value={type} onChange={setType} className="w-40 flex-1 sm:flex-none" options={[{ value: "all", label: "Everything" }, { value: "saved", label: "Presentations" }, { value: "reports", label: "Reports" }]} />
          <Select data-catalog-sort label="Order" value={sort} onChange={(next) => { setSort(next); try { localStorage.setItem("forge.projectSort", next); } catch { /* the order still changes */ } }} className="w-40 flex-1 sm:flex-none" options={[{ value: "recent", label: "Last edited" }, { value: "oldest", label: "Oldest" }, { value: "name", label: "Name" }]} />
          <span role="status" data-catalog-results className={query.trim() ? "text-ui text-fg-muted" : "sr-only"}>{visible.length}{query.trim() ? " found" : ""}{catalog.search.status === "waiting" || catalog.search.status === "loading" ? ", still searching…" : ""}</span>
        </div>}
        {catalog.search.status === 'error' && <div role="alert" className="mb-6 rounded-md border border-amber/40 p-3 text-sm text-amber">The words on the slides could not be searched, so these match by title and theme. <Button size="sm" onClick={() => refresh('search')}>Try again</Button></div>}
        {notice && <div role="status" className="mb-6 rounded-md border border-amber/40 px-3 py-2 text-sm text-amber">{notice}</div>}

        {['saved', 'generated'].map(source => {
          const read = catalog[source], label = source === 'saved' ? 'saved presentations' : 'generated decks and reports';
          if (read.status === 'loading' || read.status === 'idle') return read.items.length || visible.length || source === 'generated' ? null : <Loading key={source} label={`Loading ${label}`}><div className="grid grid-cols-[repeat(auto-fill,minmax(min(17rem,100%),1fr))] gap-x-7 gap-y-9">{[0, 1, 2, 3, 4, 5].map((n) => <Skeleton key={n} className="aspect-video w-full rounded-card" />)}</div></Loading>;
          if (read.status !== 'error' || read.error?.status === 401) return null;
          return <div key={source} role="alert" data-catalog-error={source} className="mb-6 rounded-md border border-amber/40 p-3 text-sm text-amber">Could not load {label}: {read.error.message} <Button size="sm" onClick={() => refresh(source)}>Retry {source === 'saved' ? 'saved presentations' : 'generated projects'}</Button></div>;
        })}
        {signInRequired && <Empty title="Sign in to see projects" hint="Your projects belong to an account on hosted installs." action={<Button variant="primary" onClick={onAuth}>Sign in</Button>} />}
        {allReady && entries.length === 0 && <Empty title="No projects yet" action={<Button variant="primary" onClick={() => onStart()}>Make the first one</Button>} />}
        {entries.length > 0 && visible.length === 0 && <Empty title="No matching projects" hint="Try other words, or look at everything." action={<Button onClick={() => { setQuery(''); setType('all'); }}>Clear search and filters</Button>} />}

        {visible.length > 0 && (
          <ul className="settle grid grid-cols-[repeat(auto-fill,minmax(min(17rem,100%),1fr))] gap-x-7 gap-y-9" data-project-grid>
            {visible.map(row => {
              const p = row.value;
              if (row.kind === 'generated') return <li key={row.key}><GeneratedProjectCard project={p} onOpen={type === 'reports' ? onOpenBeside : onOpenGenerated} onDelete={project => { setDeleteError(null); setConfirmGenerated(project); }} disabled={busy !== null} /></li>;
              return <li key={row.key}><SavedTile pinned={pins.includes(p.id)} onPin={() => pinProject(accountKey, p.id, !pins.includes(p.id))} project={p} covers={covers} busy={busy !== null} onOpen={onOpen} onRefresh={refresh} onHistory={onHistory}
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
              <label className="mt-3 flex items-start gap-2 text-ui leading-relaxed text-fg">
                <input type="checkbox" data-delete-beside checked={deleteBeside} disabled={busy !== null} onChange={(event) => setDeleteBeside(event.target.checked)} className="mt-0.5" />
                <span>Delete its research, report and script too. Otherwise they stay in your projects, and the presentation can be made again from them.</span>
              </label>
            )}
          </ConfirmModal>
        )}
      </Page>
    </div>
    </ProjectExportProvider>
  );
}

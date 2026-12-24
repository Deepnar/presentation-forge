// The files a person added to this project as material, each with the role
// it plays — the truth to follow, a look to take, data to chart. The text
// read from them is what the Assistant can use.
import { useCallback, useEffect, useRef, useState } from "react";
import { apiListFiles, apiAddFile, apiSetFileRole, apiRemoveFile } from "../lib/v2project.js";
import { Button, IconButton, PanelSection, Select, Skeleton } from "./ui.jsx";
import { CloseIcon, PlusIcon } from "./icons.jsx";

const ROLES = [
  ["source", "Source"], ["source-of-truth", "Source of truth"], ["visual-reference", "Visual reference"],
  ["dataset", "Data"], ["template", "Template"], ["brand", "Brand"], ["asset", "Asset"], ["unknown", "Other"],
];
const ACCEPT = ".pdf,.docx,.pptx,.md,.markdown,.txt,.csv";
const KB = (n) => (n > 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

export default function ProjectFiles({ projectId }) {
  const [files, setFiles] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const input = useRef(null);
  const load = useCallback(() => { apiListFiles(projectId).then(setFiles).catch((e) => setError(e.message)); }, [projectId]);
  useEffect(() => { setFiles(null); setError(null); load(); }, [load]);
  async function add(list) {
    setBusy(true); setError(null);
    try { for (const f of list) await apiAddFile(projectId, f); }
    catch (e) { setError(e.message); }
    finally { setBusy(false); load(); }
  }
  const refused = (e) => setError(e.message);
  return (
    <PanelSection data-project-files title="Your files" action={<Button size="sm" variant="outline" data-add-file loading={busy} onClick={() => input.current?.click()} title="PDF, Word, PowerPoint, Markdown, text or CSV">{!busy && <PlusIcon className="h-4 w-4" />}Add</Button>}>
      <input ref={input} type="file" accept={ACCEPT} multiple hidden onChange={(e) => { const l = [...(e.target.files ?? [])]; e.target.value = ""; if (l.length) add(l); }} />
      {error && <p role="alert" className="text-ui text-danger">{error}</p>}
      {!files && !error && <Skeleton className="h-16 w-full" />}
      {files?.length === 0 && <button type="button" onClick={() => input.current?.click()} className="drop-hint">Add a report, data or a deck for the Assistant to use</button>}
      <div className="settle space-y-2">
        {files?.map((f) => (
          <div key={f.id} data-file={f.id} data-row className="rounded-md bg-sunken p-3">
            <div className="flex items-center gap-2">
              <span className="min-w-0 flex-1 truncate text-sm font-medium text-fg" title={f.name}>{f.name}</span>
              <span className="flex-none text-ui text-fg-muted">{KB(f.size)}</span>
              <IconButton size="sm" label={`Remove ${f.name}`} icon={CloseIcon} onClick={() => apiRemoveFile(projectId, f.id).then(load).catch(refused)} className="-my-1 -mr-1" />
            </div>
            <Select label={`Role of ${f.name}`} value={f.role} onChange={(role) => apiSetFileRole(projectId, f.id, role).then(load).catch(refused)} options={ROLES.map(([value, label]) => ({ value, label }))} className="mt-2" selectClassName="h-8! text-ui!" />
          </div>
        ))}
      </div>
    </PanelSection>
  );
}

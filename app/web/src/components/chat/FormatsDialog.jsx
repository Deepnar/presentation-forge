// Formats a person keeps: who presents, how long, how it looks. Picked, one is
// laid over the brief; the topic is never part of it.
import { useEffect, useState } from "react";
import { api } from "../../api.js";
import { presetsStore } from "../../lib/presets.js";
import { applyFormat, formatOf } from "../../lib/chatBrief.js";
import { TrashIcon } from "../icons.jsx";
import { Button, Dialog, IconButton, inputCls } from "../ui.jsx";

export default function FormatsDialog({ u, onChange, onClose }) {
  const [formats, setFormats] = useState(presetsStore.get()), [name, setName] = useState(""), [busy, setBusy] = useState(false), [error, setError] = useState("");
  useEffect(() => { const off = presetsStore.subscribe(setFormats); presetsStore.refresh().catch((e) => setError(e.message)); return off; }, []);
  async function work(run) { setBusy(true); setError(""); try { await run(); } catch (e) { setError(e.message); } finally { setBusy(false); } }
  const save = () => work(async () => {
    const same = formats.find((f) => f.name.toLowerCase() === name.trim().toLowerCase()), body = { ...formatOf(u), name: name.trim() };
    const { preset } = same ? await api.updatePreset(same.id, body) : await api.savePreset(body);
    presetsStore.set([preset, ...formats.filter((f) => f.id !== preset.id)]); setName("");
  });
  const remove = (id) => work(async () => { await api.deletePreset(id); presetsStore.set(formats.filter((f) => f.id !== id)); });
  return (
    <Dialog title="Saved formats" width="28rem" onClose={onClose} data-formats-dialog>
      {formats.length > 0 && (
        <ul className="settle -mx-2 mb-5 space-y-1">
          {formats.map((f) => (
            <li key={f.id} className="flex items-center gap-1">
              <button type="button" disabled={busy} onClick={() => { onChange(applyFormat(u, f)); onClose(); }} className="min-w-0 flex-1 rounded-md px-2 py-2 text-left hover:bg-hover">
                <span className="block truncate text-sm font-medium text-fg">{f.name}</span>
                <span className="block truncate text-ui text-fg-muted">{[f.team?.members?.length && `${f.team.members.length} people`, f.maxSlides && `${f.maxSlides} slides`].filter(Boolean).join(" · ")}</span>
              </button>
              <IconButton size="sm" label={`Delete ${f.name}`} icon={TrashIcon} disabled={busy} onClick={() => remove(f.id)} />
            </li>
          ))}
        </ul>
      )}
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (name.trim()) save(); }}>
        <input aria-label="Name for this format" placeholder="Keep these choices as…" maxLength={60} value={name} onChange={(e) => setName(e.target.value)} className={inputCls} />
        <Button type="submit" variant="ink" loading={busy} disabled={!name.trim()}>Save</Button>
      </form>
      {error && <p role="alert" className="mt-3 text-ui text-danger">{error}</p>}
    </Dialog>
  );
}

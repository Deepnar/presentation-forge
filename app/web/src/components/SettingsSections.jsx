import { useEffect, useRef, useState } from "react";
import { api } from "../api.js";
import ThemeOptions from "./ThemeOptions.jsx";
import EveryoneSpeaks from "./EveryoneSpeaks.jsx";
import { Button, ConfirmModal, Empty, Field, IconButton, Segmented, Select, inputCls } from "./ui.jsx";
import { CloseIcon, PencilIcon, PlusIcon, TrashIcon } from "./icons.jsx";
import { presetsStore } from "../lib/presets.js";

const DENSITIES = [{ value: "sparse", label: "Less" }, { value: "balanced", label: "Normal" }, { value: "dense", label: "More" }];
const BRANDINGS = [{ value: "full", label: "Full" }, { value: "minimal", label: "Crest only" }, { value: "none", label: "None" }];
const SLIDE_COUNTS = [0, 8, 12, 16, 20];
const PER_MEMBER = [null, 1, 2, 3];
const MARKS = [{ id: "crest", label: "Crest" }, { id: "banner", label: "Banner" }, { id: "watermark", label: "Watermark" }];

export function PresetsSection() {
  const [presets, setPresets] = useState(presetsStore.get());
  const [editing, setEditing] = useState(null); // null | "new" | preset
  const [removing, setRemoving] = useState(null), [failed, setFailed] = useState(null);

  useEffect(() => presetsStore.subscribe(setPresets), []);

  async function refresh() {
    try { setPresets(await presetsStore.refresh()); } catch { /* keep what we have */ }
  }

  async function save(draft, isNew) {
    const payload = { name: draft.name, team: draft.team, maxSlides: draft.maxSlides, theme: draft.theme, density: draft.density, branding: draft.branding, slidesPerMember: draft.slidesPerMember };
    const saved = isNew
      ? await api.savePreset(payload)
      : await api.updatePreset(draft.id, payload);
    await refresh();
    setEditing(null);
    return saved;
  }

  async function remove(id) {
    try {
      await api.deletePreset(id);
      await refresh();
      setRemoving(null); setFailed(null);
    } catch (err) { setFailed(err.message); }
  }

  if (editing) return <PresetEditor preset={editing === "new" ? null : editing} onSave={save} onCancel={() => setEditing(null)} />;
  return (
    <div>
      {presets.length === 0
        ? <Empty title="No saved formats" hint="A format keeps your team, slide count and theme, so the next presentation starts filled in." action={<Button variant="ink" onClick={() => setEditing("new")}>New format</Button>} />
        : (
          <>
            <ul className="rows">
              {presets.map((p) => (
                <li key={p.id} className="flex items-center gap-2 py-3">
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-body font-medium text-fg">{p.name}</div>
                    <div className="truncate text-ui text-fg-muted">{presetSummary(p)}</div>
                  </div>
                  <IconButton label={`Edit ${p.name}`} icon={PencilIcon} onClick={() => setEditing(p)} />
                  <IconButton label={`Delete ${p.name}`} icon={TrashIcon} onClick={() => setRemoving(p)} />
                </li>
              ))}
            </ul>
            <Button variant="outline" className="mt-4" onClick={() => setEditing("new")}>New format</Button>
          </>
        )}
      {removing && <ConfirmModal title={`Delete “${removing.name}”?`} body="Presentations already made with it stay as they are." confirmLabel="Delete" danger error={failed} onCancel={() => { setRemoving(null); setFailed(null); }} onConfirm={() => remove(removing.id)} />}
    </div>
  );
}

function presetSummary(p) {
  const members = (p.team?.members ?? []).filter((m) => m.name?.trim()).length;
  return [
    p.maxSlides ? `${p.maxSlides} slides` : "auto slides",
    `${members} ${members === 1 ? "person" : "people"}`,
    p.theme ? (p.theme.startsWith("my:") ? "your own theme" : p.theme.replaceAll("-", " ")) : null,
  ].filter(Boolean).join(" · ");
}

function PresetEditor({ preset, onSave, onCancel }) {
  const [themes, setThemes] = useState([]);
  const [name, setName] = useState(preset?.name ?? "");
  const [team, setTeam] = useState({ label: preset?.team?.label ?? "", members: (preset?.team?.members ?? []).map((m) => ({ ...m })) });
  const [maxSlides, setMaxSlides] = useState(preset?.maxSlides ?? 0);
  const [slidesPerMember, setSlidesPerMember] = useState(preset?.slidesPerMember ?? null);
  const [density, setDensity] = useState(preset?.density ?? "balanced");
  const [theme, setTheme] = useState(preset?.theme ?? "");
  const [branding, setBranding] = useState(preset?.branding ?? "full");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => { api.allThemes().then((r) => setThemes(r.themes ?? [])).catch(() => {}); }, []);

  const editMember = (i, patch) => setTeam((t) => ({ ...t, members: t.members.map((m, j) => (j === i ? { ...m, ...patch } : m)) }));
  const addMember = () => setTeam((t) => ({ ...t, members: [...t.members, { name: "", roll: "", presenting: true }] }));
  const named = team.members.filter((m) => m.name?.trim());
  const canSave = name.trim() && named.length > 0;

  async function submit() {
    if (!canSave || busy) return;
    setBusy(true);
    setError("");
    try {
      await onSave({
        id: preset?.id,
        name: name.trim(),
        team: { label: team.label.trim(), members: named.map((m) => ({ ...m, name: m.name.trim() })) },
        maxSlides,
        slidesPerMember,
        density,
        theme,
        branding,
      }, !preset);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="space-y-6" onSubmit={(e) => { e.preventDefault(); submit(); }}>
      <Field label="Name" placeholder="Database seminar" value={name} onChange={setName} autoFocus />

      <fieldset>
        <legend className="mb-1.5 text-ui font-medium text-fg-muted">Team</legend>
        <div className="space-y-2">
          <EveryoneSpeaks people={team.members} onChange={(members) => setTeam((t) => ({ ...t, members }))} />
          {team.members.map((m, i) => (
            <div key={i} className="flex flex-wrap items-center gap-2">
              <input aria-label={`Name of person ${i + 1}`} value={m.name ?? ""} onChange={(e) => editMember(i, { name: e.target.value })} placeholder="Full name" className={`${inputCls} min-w-40 flex-1`} />
              <input aria-label={`Roll number of person ${i + 1}`} value={m.roll ?? ""} onChange={(e) => editMember(i, { roll: e.target.value })} placeholder="Roll no." className={`${inputCls} w-24! tabular-nums`} />
              <label className="flex h-10 cursor-pointer items-center gap-2 text-sm text-fg-muted">
                <input type="checkbox" checked={Boolean(m.presenting)} onChange={(e) => editMember(i, { presenting: e.target.checked })} className="h-4 w-4 accent-[var(--color-ember)]" />Speaks
              </label>
              <IconButton label={`Remove person ${i + 1}`} icon={CloseIcon} onClick={() => setTeam((t) => ({ ...t, members: t.members.filter((_, j) => j !== i) }))} />
            </div>
          ))}
          <Button variant="ghost" size="sm" onClick={addMember}><PlusIcon className="h-4 w-4" />Add a person</Button>
        </div>
      </fieldset>
      <Field label="Group name (optional)" value={team.label} onChange={(v) => setTeam((t) => ({ ...t, label: v }))} />

      <div className="grid gap-5 sm:grid-cols-2">
        <Choice label="Slides"><Segmented label="Slides" value={maxSlides} onChange={setMaxSlides} className="w-full" options={SLIDE_COUNTS.map((n) => ({ value: n, label: n === 0 ? "Auto" : `${n}` }))} /></Choice>
        <Choice label="Slides for each person"><Segmented label="Slides for each person" value={slidesPerMember} onChange={setSlidesPerMember} className="w-full" options={PER_MEMBER.map((n) => ({ value: n, label: n === null ? "Auto" : `${n}` }))} /></Choice>
        <Choice label="Amount of text"><Segmented label="Amount of text" value={density} onChange={setDensity} className="w-full" options={DENSITIES} /></Choice>
        <Choice label="College branding"><Segmented label="College branding" value={branding} onChange={setBranding} className="w-full" options={BRANDINGS} /></Choice>
        <Choice label="Theme">
          <Select label="Theme" value={theme} onChange={setTheme}>
            <option value="">Your default</option>
            <ThemeOptions themes={themes} value={theme} />
          </Select>
        </Choice>
      </div>

      <div className="flex flex-wrap items-center justify-end gap-2">
        {error && <span role="alert" className="mr-auto text-sm text-danger">{error}</span>}
        <Button variant="outline" onClick={onCancel} disabled={busy}>Cancel</Button>
        <Button type="submit" variant="ink" disabled={!canSave} loading={busy}>Save format</Button>
      </div>
    </form>
  );
}

const Choice = ({ label, children }) => <div><div className="mb-1.5 text-ui font-medium text-fg-muted">{label}</div>{children}</div>;

export function IdentitySection({ identity, onIdentityChanged }) {
  const [draft, setDraft] = useState(null);
  const [state, setState] = useState({ status: "idle", message: "" });
  const [brand, setBrand] = useState(null);
  const [brandBusy, setBrandBusy] = useState(false);
  const [brandState, setBrandState] = useState({ status: "idle", message: "" });
  const [donor, setDonor] = useState(null);
  const [donorBusy, setDonorBusy] = useState(false);
  const [donorState, setDonorState] = useState({ status: "idle", message: "" });
  const donorRef = useRef(null), [removing, setRemoving] = useState(null);
  const fileRefs = { crest: useRef(null), banner: useRef(null), watermark: useRef(null) };

  useEffect(() => {
    setDraft(structuredClone(identity ?? {}));
  }, [identity]);

  useEffect(() => {
    api.brand().then((r) => setBrand(r.brand)).catch(() => {});
    api.donor().then(setDonor).catch(() => {});
  }, []);

  const set = (pathStr, value) => {
    setDraft((prev) => {
      const next = structuredClone(prev ?? {});
      const keys = pathStr.split(".");
      let node = next;
      for (const k of keys.slice(0, -1)) node = node[k] ??= {};
      node[keys.at(-1)] = value;
      return next;
    });
    setState({ status: "dirty", message: "" });
  };

  async function save() {
    if (!draft) return;
    setState({ status: "saving", message: "" });
    try {
      const next = structuredClone(draft);
      delete next.academic;
      delete next.team;
      await api.saveIdentity(next);
      setState({ status: "saved", message: "Saved" });
      onIdentityChanged?.(next);
    } catch (err) {
      setState({ status: "error", message: err.message });
    }
  }

  async function uploadBrand(name, file) {
    if (!file) return;
    setBrandBusy(true);
    setBrandState({ status: "busy", message: `Uploading ${name}…` });
    try {
      await api.brandUpload(name, file);
      const r = await api.brand();
      setBrand(r.brand);
      setBrandState({ status: "saved", message: "Added. New slides carry it." });
    } catch (err) {
      setBrandState({ status: "error", message: err.message });
    } finally {
      setBrandBusy(false);
      if (fileRefs[name]?.current) fileRefs[name].current.value = "";
    }
  }

  async function uploadDonor(file) {
    if (!file) return;
    setDonorBusy(true);
    setDonorState({ status: "busy", message: `Uploading ${file.name}…` });
    try {
      await api.donorUpload(file);
      setDonor(await api.donor());
      setDonorState({ status: "saved", message: "Your reports use it from now on." });
    } catch (err) {
      setDonorState({ status: "error", message: err.message });
    } finally {
      setDonorBusy(false);
    }
  }

  async function removeDonor() {
    setDonorBusy(true);
    setDonorState({ status: "busy", message: "Removing…" });
    try {
      await api.donorRemove();
      setDonor(await api.donor());
      setDonorState({ status: "saved", message: "Removed." });
    } catch (err) {
      setDonorState({ status: "error", message: err.message });
    } finally {
      setDonorBusy(false);
    }
  }

  async function removeBrand(name) {
    setBrandBusy(true);
    setBrandState({ status: "busy", message: `Removing ${name}…` });
    try {
      const r = await api.brandRemove(name);
      setBrand(r.brand);
      setBrandState({ status: "saved", message: "Removed." });
    } catch (err) {
      setBrandState({ status: "error", message: err.message });
    } finally {
      setBrandBusy(false);
    }
  }

  if (!draft) return null;
  const said = (note) => note.status === "idle" || !note.message ? null
    : <p role={note.status === "error" ? "alert" : "status"} className={`mt-2 text-sm ${note.status === "error" ? "text-danger" : "text-fg-muted"}`}>{note.message}</p>;

  return (
    <div className="space-y-8">
      <form onSubmit={(e) => { e.preventDefault(); save(); }}>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field className="sm:col-span-2" label="Institution" value={draft.institution?.name} onChange={(v) => set("institution.name", v)} />
          <Field label="Short name" value={draft.institution?.short} onChange={(v) => set("institution.short", v)} />
          <Field className="sm:col-span-2" label="Department" value={draft.institution?.department} onChange={(v) => set("institution.department", v)} />
          <Field label="University" value={draft.institution?.university} onChange={(v) => set("institution.university", v)} />
          <Field className="sm:col-span-2" label="Guide" value={draft.guide?.name} onChange={(v) => set("guide.name", v)} />
          <Field label="Their designation" value={draft.guide?.designation} onChange={(v) => set("guide.designation", v)} />
        </div>
        <div className="mt-4 flex items-center gap-3">
          <Button type="submit" variant="ink" loading={state.status === "saving"} disabled={state.status !== "dirty" && state.status !== "error"}>Save</Button>
          {state.status === "saved" && <span role="status" className="text-sm text-success">Saved</span>}
          {state.status === "error" && <span role="alert" className="text-sm text-danger">{state.message}</span>}
        </div>
      </form>

      <section>
        <h3 className="text-body font-medium text-fg">Pictures on every slide</h3>
        <ul className="rows mt-2">
          {MARKS.map(({ id, label }) => {
            const has = Boolean(brand?.sources?.[id]);
            return (
              <li key={id} className="flex items-center gap-2 py-2.5">
                <span className="flex-1 text-sm text-fg">{label}</span>
                {brand && !has && <span className="mr-1 text-ui text-fg-faint">Not added</span>}
                <Button size="sm" variant="outline" disabled={brandBusy} onClick={() => fileRefs[id].current?.click()}>{has ? "Replace" : "Upload"}</Button>
                {has && <IconButton size="sm" label={`Remove the ${label.toLowerCase()}`} icon={TrashIcon} disabled={brandBusy} onClick={() => setRemoving({ what: "brand", id, label })} />}
                <input ref={fileRefs[id]} type="file" accept="image/png,image/jpeg,image/webp,image/tiff,image/gif" hidden onChange={(e) => uploadBrand(id, e.target.files?.[0])} />
              </li>
            );
          })}
        </ul>
        {said(brandState)}
      </section>

      <section>
        <h3 className="text-body font-medium text-fg">Report template</h3>
        <div className="mt-2 flex flex-wrap items-center gap-2 border-t border-line py-2.5">
          <span className="min-w-0 flex-1 truncate text-sm text-fg">{donor?.own?.ok ? donor.own.detail : donor?.effective?.plain ? "A plain one. Upload your college's or company's to use that" : donor?.effective?.ok ? "This site's own" : "None that can be used"}</span>
          <Button size="sm" variant="outline" disabled={donorBusy} onClick={() => donorRef.current?.click()}>{donor?.own?.ok ? "Replace" : "Upload a Word file"}</Button>
          {donor?.own?.ok && <IconButton size="sm" label="Remove your report template" icon={TrashIcon} disabled={donorBusy} onClick={() => setRemoving({ what: "donor", label: "Your report template" })} />}
          <input ref={donorRef} type="file" accept=".docx" hidden onChange={(e) => uploadDonor(e.target.files?.[0])} />
        </div>
        {said(donorState)}
      </section>
      {removing && <ConfirmModal title={removing.what === "donor" ? "Remove your report template?" : `Remove the ${removing.label.toLowerCase()}?`} body={removing.what === "donor" ? "Reports go back to the template they had before." : "New slides are made without it."} confirmLabel="Remove" danger
        onCancel={() => setRemoving(null)} onConfirm={() => { const r = removing; setRemoving(null); if (r.what === "donor") removeDonor(); else removeBrand(r.id); }} />}
    </div>
  );
}

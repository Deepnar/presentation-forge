import ActionMenu from "./ActionMenu.jsx";

// A project is its first slide, its name and one quiet line. What can be done
// to it is behind one button, where five used to wrap under every card.
export default function ProjectTile({ cover, title, meta, status = null, menuLabel, actions, menuRef, menuDisabled, rename = null, onOpen, openAttrs = {}, disabled = false, ...props }) {
  return (
    <article className="group/tile relative" {...props}>
      {cover}
      <div className="flex items-start gap-1">
        <div className="min-w-0 flex-1 pt-2.5">
          {rename ?? (
            <h3 className="text-[15px] font-medium leading-snug">
              <button type="button" onClick={onOpen} disabled={disabled} {...openAttrs} title={title} className="line-clamp-2 text-left text-fg underline-offset-4 outline-offset-2 hover:underline">{title}</button>
            </h3>
          )}
          <p className="mt-0.5 text-[13px] text-fg-faint">{meta}</p>
          {status}
        </div>
        <ActionMenu label={menuLabel} items={actions} triggerRef={menuRef} disabled={menuDisabled} data-project-menu
          className="mt-1.5 grid h-9 w-9 shrink-0 place-items-center rounded-md text-fg-faint transition-colors hover:bg-hover hover:text-fg aria-expanded:bg-hover aria-expanded:text-fg">
          <svg viewBox="0 0 24 24" aria-hidden="true" className="h-5 w-5" fill="currentColor"><circle cx="5" cy="12" r="1.6" /><circle cx="12" cy="12" r="1.6" /><circle cx="19" cy="12" r="1.6" /></svg>
        </ActionMenu>
      </div>
    </article>
  );
}

export function RenameForm({ value, onChange, busy, onSave, onCancel }) {
  return (
    <form onSubmit={(event) => { event.preventDefault(); onSave(); }} className="flex flex-wrap items-center gap-2"
      onKeyDown={(event) => { if (event.key === "Escape") { event.stopPropagation(); onCancel(); } }}>
      <input autoFocus aria-label="Project name" value={value} onChange={(event) => onChange(event.target.value)} onFocus={(event) => event.target.select()} maxLength={200}
        className="w-full rounded-md border border-line-strong bg-field px-2.5 py-1.5 text-[15px] text-fg outline-none focus-visible:border-fg focus-visible:ring-1 focus-visible:ring-fg" />
      <button type="submit" disabled={busy || !value.trim()} className="rounded-md bg-accent px-3 py-1.5 text-[13px] font-medium text-on-accent disabled:opacity-50">{busy ? "Saving…" : "Save"}</button>
      <button type="button" onClick={onCancel} className="rounded-md px-2 py-1.5 text-[13px] text-fg-muted hover:text-fg">Cancel</button>
    </form>
  );
}

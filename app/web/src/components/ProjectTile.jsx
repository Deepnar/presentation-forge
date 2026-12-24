import ActionMenu from "./ActionMenu.jsx";
import { MoreIcon, PinIcon } from "./icons.jsx";
import { Button, inputCls } from "./ui.jsx";

// A project is its first slide, its name and one quiet line. What can be done
// to it is behind one button, where five used to wrap under every card.
export default function ProjectTile({ cover, title, meta, status = null, menuLabel, actions, menuRef, menuDisabled, rename = null, onOpen, openAttrs = {}, disabled = false, pinned = false, ...props }) {
  return (
    <article className="group/tile relative" {...props}>
      {cover}
      <div className="flex items-start gap-1">
        <div className="min-w-0 flex-1 pt-2.5">
          {rename ?? (
            <h3 className="text-body font-medium leading-snug">
              <button type="button" onClick={onOpen} disabled={disabled} {...openAttrs} title={title} className="line-clamp-2 text-left text-fg outline-offset-2">{title}</button>
            </h3>
          )}
          <p className="mt-0.5 text-ui text-fg-muted">{pinned && <PinIcon role="img" aria-label="Pinned" className="mr-1.5 inline h-3.5 w-3.5 align-[-0.15em]" />}{meta}</p>
          {status}
        </div>
        <ActionMenu label={menuLabel} items={actions} triggerRef={menuRef} disabled={menuDisabled} data-project-menu
          className="reveal tap mt-1.5 grid h-9 w-9 shrink-0 place-items-center rounded-md text-fg-muted transition-colors hover:bg-hover hover:text-fg aria-expanded:bg-hover aria-expanded:text-fg">
          <MoreIcon aria-hidden="true" className="h-5 w-5" />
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
        className={inputCls} />
      <Button type="submit" size="sm" variant="ink" loading={busy} disabled={!value.trim()}>Save</Button>
      <Button size="sm" onClick={onCancel}>Cancel</Button>
    </form>
  );
}

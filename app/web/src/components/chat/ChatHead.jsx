// The top of a chat: its name, which opens what can be done with it, and the
// two ways out of the app.
import { useEffect, useRef, useState } from "react";
import ActionMenu from "../ActionMenu.jsx";
import { BookmarkIcon, ChevronDown, GithubIcon, HomeIcon, PencilIcon, SlidesIcon, TrashIcon } from "../icons.jsx";
import { ConfirmModal } from "../ui.jsx";

const corner = "press tap grid h-9 w-9 place-items-center rounded-md text-fg-muted transition-colors hover:bg-hover hover:text-fg";

export default function ChatHead({ chat, onPatch, onDelete, onOpen = null }) {
  const [renaming, setRenaming] = useState(false), [deleting, setDeleting] = useState(false), field = useRef(null), done = useRef(false);
  useEffect(() => { if (renaming) { done.current = false; field.current.select(); } }, [renaming]);
  const finish = (title) => { if (done.current) return; done.current = true; setRenaming(false); if (title && title !== chat.title) onPatch({ title }); };
  return (
    <header className="chat-head">
      {chat.topic && (renaming
        ? <input ref={field} autoFocus defaultValue={chat.title} maxLength={120} aria-label="Name of this chat" className="h-9 w-[min(26rem,60vw)] rounded-md bg-field px-3 text-sm font-semibold text-fg ring-2 ring-ember"
            onBlur={(e) => finish(e.target.value.trim())} onKeyDown={(e) => { if (e.key === "Enter") finish(e.currentTarget.value.trim()); if (e.key === "Escape") finish(null); }} />
        : (
          <ActionMenu label={`${chat.title}, what to do with this chat`} data-chat-menu className="chat-title press" items={[
            onOpen && { key: "open", label: "Open in editor", icon: SlidesIcon, onSelect: onOpen },
            onOpen && { key: "line0", rule: true },
            { key: "pin", label: chat.pinned ? "Unpin" : "Pin", icon: BookmarkIcon, onSelect: () => onPatch({ pinned: !chat.pinned }) },
            { key: "rename", label: "Rename", icon: PencilIcon, onSelect: () => setRenaming(true) },
            { key: "line", rule: true },
            { key: "delete", label: "Delete…", icon: TrashIcon, danger: true, onSelect: () => setDeleting(true) },
          ]}><span className="truncate">{chat.title}</span><ChevronDown aria-hidden="true" className="h-4 w-4 flex-none text-fg-muted" /></ActionMenu>
        ))}
      <span className="flex-1" />
      <a href="#/home" className={`${corner} max-sm:hidden`} aria-label="About Presentation Forge" title="About Presentation Forge"><HomeIcon className="h-[18px] w-[18px]" /></a>
      <a href="https://github.com/Deepnar/presentation-forge" target="_blank" rel="noreferrer" className={`${corner} max-sm:hidden`} aria-label="Source on GitHub" title="Source on GitHub"><GithubIcon className="h-[18px] w-[18px]" /></a>
      {deleting && <ConfirmModal title="Delete this chat?" body={`“${chat.title}” goes from your chats. A presentation made from it stays in Projects.`} confirmLabel="Delete" danger onCancel={() => setDeleting(false)} onConfirm={() => { setDeleting(false); onDelete(); }} />}
    </header>
  );
}

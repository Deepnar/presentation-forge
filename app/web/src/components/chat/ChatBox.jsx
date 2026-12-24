// The one place to write in the chat: words and files, sent together.
import { useEffect, useRef, useState } from "react";
import ActionMenu from "../ActionMenu.jsx";
import FileRow from "./FileRow.jsx";
import FileTile from "./FileTile.jsx";
import { DOCUMENTS, PICTURES, POWERPOINT, extOf } from "../../lib/chatFiles.js";
import { MOD } from "../../lib/shortcuts.js";
import { ClipIcon, DocIcon, ImageIcon, ListIcon, NotesIcon, PlusIcon, SendIcon, StopIcon, UploadIcon } from "../icons.jsx";

const TAKES = { any: [...DOCUMENTS, ...PICTURES], document: DOCUMENTS, picture: PICTURES };

export default function ChatBox({ value, onChange, onSend, files = null, onAddFiles, onFile, onRemoveFile, onPowerPoint, starts = [], busy = false, onStop = null, disabled = false, canSend = true, placeholder, inputRef, big = false }) {
  const chooser = useRef(null), meant = useRef(null), over = useRef(0);
  const [dragging, setDragging] = useState(false);
  const reading = files?.some((f) => f.reading);
  const ready = canSend && !disabled && !busy && !reading && (value.trim() || files?.some((f) => f.token));
  function take(list, use = null) {
    const all = [...list], deck = all.find((f) => extOf(f.name) === POWERPOINT);
    if (deck && onPowerPoint) onPowerPoint(deck);
    const rest = all.filter((f) => f !== deck || !onPowerPoint);
    if (rest.length) onAddFiles(rest, use);
  }
  // The same chooser for every line of the menu: what was pressed says what
  // the files are for, and which kinds to show.
  function choose(use = null) {
    meant.current = use;
    chooser.current.accept = (use === "deck" ? [POWERPOINT] : use === "picture" ? TAKES.picture : use ? TAKES.document : [...TAKES.any, ...(onPowerPoint ? [POWERPOINT] : [])]).join(",");
    chooser.current.click();
  }
  useEffect(() => {
    if (!files || disabled) return undefined;
    const onKey = (e) => { if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === "u" && !document.querySelector("dialog[open]")) { e.preventDefault(); choose(); } };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  });
  const adds = files && [
    { key: "any", label: "Add files or pictures", icon: ClipIcon, hint: `${MOD}U`, onSelect: () => choose() },
    { key: "say", heading: "Say what it is for" },
    { key: "material", label: "Something to write from", icon: DocIcon, onSelect: () => choose("material") },
    { key: "instructions", label: "The assignment or its rules", icon: ListIcon, onSelect: () => choose("instructions") },
    { key: "format", label: "A format to follow", icon: NotesIcon, onSelect: () => choose("format") },
    { key: "picture", label: "Pictures for the slides", icon: ImageIcon, onSelect: () => choose("picture") },
    onPowerPoint && { key: "rule", rule: true },
    onPowerPoint && { key: "deck", label: "Open a PowerPoint", icon: UploadIcon, onSelect: () => choose("deck") },
    ...starts,
  ];
  const drops = files && !disabled ? {
    onDragEnter: (e) => { if ([...e.dataTransfer.items].some((i) => i.kind === "file")) { over.current++; setDragging(true); } },
    onDragLeave: () => { over.current = Math.max(0, over.current - 1); if (!over.current) setDragging(false); },
    onDragOver: (e) => e.preventDefault(),
    onDrop: (e) => { e.preventDefault(); over.current = 0; setDragging(false); if (e.dataTransfer.files.length) take(e.dataTransfer.files); },
  } : {};
  return (
    <form data-chat-box data-dragging={dragging || undefined} className={`chat-box ${big ? "chat-box-big" : ""}`} onSubmit={(e) => { e.preventDefault(); if (ready) onSend(); }} {...drops}>
      {files?.length > 0 && (
        <FileRow>
          {files?.map((f) => <FileTile key={f.id} file={f} onRemove={() => onRemoveFile(f.id)} onUse={(is) => onFile(f.id, { is: is ?? undefined, set: Boolean(is) })} onShows={(shows) => onFile(f.id, { shows })} />)}
        </FileRow>
      )}
      <textarea ref={inputRef} rows={1} value={value} disabled={disabled} aria-label="Message" placeholder={dragging ? "Let go to add it" : placeholder} onChange={(e) => onChange(e.target.value)}
        onPaste={(e) => { if (files && e.clipboardData.files.length) { e.preventDefault(); take(e.clipboardData.files); } }}
        onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); if (ready) onSend(); } }} />
      <div className="flex items-center gap-1.5">
        {files && (
          <>
            <input ref={chooser} type="file" multiple hidden data-chat-files onChange={(e) => { take(e.target.files, meant.current === "deck" ? null : meant.current); e.target.value = ""; }} />
            <ActionMenu label="Add" items={adds} disabled={disabled} data-chat-add className="chat-add press"><PlusIcon className="h-5 w-5" /></ActionMenu>
          </>
        )}
        {files?.length > 1 && <span data-chat-count className="arrive pl-1 text-ui max-sm:hidden tabular-nums text-fg-muted">{files.length} files</span>}
        <span className="flex-1" />
        {busy && onStop
          ? <button type="button" aria-label="Stop" title="Stop" onClick={onStop} className="send-button press"><StopIcon className="h-4 w-4" /></button>
          : <button type="submit" aria-label="Send" title="Send" disabled={!ready} className="send-button press"><SendIcon className="h-[18px] w-[18px]" /></button>}
      </div>
    </form>
  );
}

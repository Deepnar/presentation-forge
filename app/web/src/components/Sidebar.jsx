import { useEffect, useId, useRef, useState } from "react";
import ActionMenu from "./ActionMenu.jsx";
import { ConfirmModal, IconButton } from "./ui.jsx";
import { MOD } from "../lib/shortcuts.js";
import { useNarrow } from "../lib/viewport.js";
import { RowName, useSideProjects } from "./SideProjects.jsx";
import { Wordmark } from "./Brand.jsx";
import { ChevronIcon, FolderIcon, GearIcon, MenuIcon, MoreIcon, PaletteIcon, PanelLeftOpen, PencilIcon, PencilNewIcon, PinIcon, SearchIcon, SlidesIcon, TrashIcon } from "./icons.jsx";
import { LOGO } from "../lib/logo.js";

const PROJECT_VIEWS = ["projects", "project", "deck", "report", "research", "script"];

// The one way around the app. Shut, only the logo is left beside the work;
// pointing at it brings the list out over the work, and pressing it keeps the
// list there. A phone has no pointing, so it has a bar under the work instead.
export default function Sidebar({ open, onOpen, chats, activeChatId, activeProjectId = null, view, user, org = "", isAdmin, onOpenChat, onOpenProject, onHistory, onNewChat, onSearch, onPatchChat, onDeleteChat, onSettings, onLogout, go }) {
  const [renaming, setRenaming] = useState(null), [deleting, setDeleting] = useState(null), [moved, setMoved] = useState(false);
  const [peek, setPeek] = useState(false), [ready, setReady] = useState(open);
  const nav = useRef(null), account = useRef(null), timer = useRef(0), arrived = useRef(false);
  const phone = useNarrow(), out = open || peek;
  // Over the work, going somewhere puts it away again.
  const over = () => matchMedia("(width < 64rem)").matches;
  const leave = (run) => (...args) => { if (over()) onOpen(false); setPeek(false); run(...args); };
  useEffect(() => {
    if (!out) return undefined;
    const key = (e) => { if (e.key === "Escape" && (peek || over()) && !document.querySelector("dialog[open], :popover-open")) { setPeek(false); if (over()) onOpen(false); } };
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  }, [out, peek]);
  // The lists are read before they are first pointed at, so they come out full.
  useEffect(() => { if (out) setReady(true); const t = setTimeout(() => setReady(true), 1200); return () => clearTimeout(t); }, [out]);
  useEffect(() => () => clearTimeout(timer.current), []);
  // Pressing Back in the editor leaves the pointer where the logo then appears.
  // Only a pointer that came here from elsewhere is pointing at it.
  useEffect(() => {
    const move = (e) => { if (e.target.closest?.(".side-toggle")) return; arrived.current = true; window.removeEventListener("pointermove", move); };
    window.addEventListener("pointermove", move);
    return () => window.removeEventListener("pointermove", move);
  }, []);
  const press = (to) => { clearTimeout(timer.current); setPeek(false); onOpen(to); };
  const wait = (ms, run) => { clearTimeout(timer.current); timer.current = setTimeout(run, ms); };
  const pointAt = (e) => { if (e.pointerType === "mouse" && arrived.current && !open && !phone) wait(peek ? 0 : 90, () => setPeek(true)); };
  // It stays while something of its own is open: a menu, a name being typed.
  const goAway = () => wait(260, () => { if (nav.current?.querySelector(":popover-open, dialog[open], input:focus")) goAway(); else setPeek(false); });

  const projects = useSideProjects({ on: ready && !(phone && !open) && Boolean(user), account: user?.email, stamp: view, activeId: view === "project" ? activeProjectId : null, leave, onOpenChat, onHistory,
    chatOf: (p) => chats.find((c) => c.editorProjectId === p.id || (c.deckSlug && c.deckSlug === p.sourceDeck)) ?? null });

  const here = view === "chat" ? activeChatId : null, name = user?.name ?? "Account";
  const listed = chats.filter((c) => c.topic || c.produced || c.plan).sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
  const pinned = listed.filter((c) => c.pinned), recent = listed.filter((c) => !c.pinned);
  const row = (c) => (
    <ChatRow key={c.id} chat={c} active={here === c.id} renaming={renaming === c.id} onOpen={leave(() => onOpenChat(c.id))} onPin={() => onPatchChat(c.id, { pinned: !c.pinned })}
      onRename={(title) => { setRenaming(null); if (title && title !== c.title) onPatchChat(c.id, { title }); }}
      items={[
        projects.has(c.editorProjectId) && { key: "open", icon: SlidesIcon, label: "Open the presentation", onSelect: leave(() => onOpenProject(c.editorProjectId)) },
        projects.has(c.editorProjectId) && { key: "line", rule: true },
        { key: "pin", icon: PinIcon, label: c.pinned ? "Unpin" : "Pin", onSelect: () => onPatchChat(c.id, { pinned: !c.pinned }) },
        { key: "rename", icon: PencilIcon, label: "Rename", onSelect: () => setRenaming(c.id) },
        { key: "delete", icon: TrashIcon, label: "Delete…", danger: true, onSelect: () => setDeleting(c) },
      ]} />
  );
  const newChat = leave(() => onNewChat("deck"));

  const toggle = (
    <button type="button" {...(open ? { "data-sidebar-close": "" } : { "data-sidebar-open": "" })} aria-expanded={open} aria-label={open ? "Close sidebar" : "Open sidebar"} title={out ? `${open ? "Close it" : "Keep it open"}  ${MOD}Shift+S` : undefined}
      onPointerEnter={pointAt} onPointerLeave={() => { if (!peek) clearTimeout(timer.current); }} onClick={() => press(!open)} className="side-logo side-toggle">
      <img src={LOGO} alt="" className="h-7 w-7" /><PanelLeftOpen aria-hidden="true" className={`h-5 w-5 ${open ? "rotate-180" : ""}`} />
    </button>
  );
  return (
    <nav ref={nav} aria-label="Main" data-sidebar={open ? "open" : peek ? "peek" : "shut"} className={`sidebar ${open ? "sidebar-open" : peek ? "sidebar-peek" : ""}`} onPointerLeave={peek ? goAway : undefined} onPointerEnter={peek ? () => clearTimeout(timer.current) : undefined}>
      {open && <div aria-hidden="true" data-sidebar-scrim className="sidebar-scrim" onClick={() => onOpen(false)} />}
      {/* One button in one place: it brings the list out, keeps it, and puts it away. */}
      {!phone && toggle}
      <div className="sidebar-panel">
        <div className="sidebar-head">
          {phone && !open ? (
            <button type="button" data-sidebar-open aria-expanded="false" aria-label="Open sidebar" onClick={() => press(true)} className="side-logo"><MenuIcon aria-hidden="true" className="h-5 w-5" /><span className="side-word">Menu</span></button>
          ) : <>
            {phone && toggle}
            <a key={out ? "out" : "in"} href="#/chat" data-home onClick={(e) => { if (e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); newChat(); }} aria-label="Presentation Forge, new chat" className="side-brand"><img src={LOGO} alt="" className="h-7 w-7" /><Wordmark className="side-name" /></a>
            <IconButton label="Search" title={`Search  ${MOD}K`} icon={SearchIcon} data-search-open className="ml-auto" onClick={leave(onSearch)} />
          </>}
        </div>
        <div className={`sidebar-ways sidebar-top ${moved ? "sidebar-top-line" : ""}`}>
          <Way icon={PencilNewIcon} label="New chat" hint={`${MOD}Shift+O`} on={view === "chat" && !listed.some((c) => c.id === activeChatId)} onClick={newChat} data-new-chat />
        </div>
        <div className="sidebar-rest" onScroll={(e) => setMoved(e.currentTarget.scrollTop > 2)}>
        <div className="sidebar-ways">
          <p className="side-title">Library</p>
          <Way icon={FolderIcon} label="Projects" href="#/projects" on={PROJECT_VIEWS.includes(view)} onClick={leave(() => {})} />
          <Way icon={PaletteIcon} label="Themes" href="#/themes" on={view === "themes"} onClick={leave(() => {})} data-in-menu />
        </div>
        <div className="sidebar-chats">
          {pinned.length + projects.pinned.length > 0 && <Fold name="Pinned"><ul>{projects.pinned}{pinned.map(row)}</ul></Fold>}
          {projects.rows.length > 0 && <Fold name="Recent projects" about="Presentations you can open, edit and download"><ul>{projects.rows}</ul></Fold>}
          {projects.status}
          {(recent.length > 0 || !pinned.length) && <Fold name="Chats" about="Where a presentation is talked through before it is made">{recent.length ? <ul>{recent.map(row)}</ul> : <p className="px-3 py-1.5 text-ui text-fg-faint">Plan a presentation in a chat. What it makes goes to Projects.</p>}</Fold>}
        </div>
        </div>
        <div className="sidebar-foot">
          <ActionMenu label={`Account and settings, ${name}`} triggerRef={account} data-account-menu className={`side-way ${view === "admin" ? "side-way-on" : ""}`} items={[
            { key: "settings", label: "Settings", onSelect: () => onSettings() },
            isAdmin && { key: "admin", label: "Admin", onSelect: () => go("admin") },
            { key: "line", rule: true },
            { key: "guide", label: "Guide", onSelect: () => go("docs") },
            { key: "home", label: "About Presentation Forge", onSelect: () => go("home") },
            { key: "source", label: "Source on GitHub", onSelect: () => window.open("https://github.com/Deepnar/presentation-forge", "_blank", "noopener") },
            { key: "issue", label: "Report a problem", onSelect: () => window.open("https://github.com/Deepnar/presentation-forge/issues/new", "_blank", "noopener") },
            { key: "line2", rule: true },
            { key: "out", label: "Log out", onSelect: onLogout },
          ]}>
            <span className="side-icon"><span className="grid h-7 w-7 place-items-center rounded-full bg-ember text-ui font-semibold uppercase text-on-ember">{name[0] ?? "?"}</span></span>
            <span className="side-word">{phone && !open ? "Account" : <>{name}{org && <span className="side-org">{org}</span>}</>}</span>
          </ActionMenu>
          {!(phone && !open) && <IconButton label="Settings" icon={GearIcon} onClick={() => onSettings()} />}
        </div>
      </div>
      {projects.windows}
      {deleting && <ConfirmModal title="Delete this chat?" body={`“${deleting.title}” goes from this list. A presentation made from it stays in Projects.`} confirmLabel="Delete" danger
        onCancel={() => setDeleting(null)} onConfirm={() => { onDeleteChat(deleting.id); setDeleting(null); }} />}
    </nav>
  );
}

// A group of chats that can be put away.
function Fold({ name, about, children }) {
  const kept = `forge.side.${name.toLowerCase()}`, [open, setOpen] = useState(() => localStorage.getItem(kept) !== "shut");
  const list = useId();
  return (
    <section aria-label={name}>
      <button type="button" aria-expanded={open} aria-controls={list} title={about} className="side-title side-fold" onClick={() => { localStorage.setItem(kept, open ? "shut" : "open"); setOpen(!open); }}>{name}<ChevronIcon aria-hidden="true" /></button>
      <div id={list} hidden={!open}>{children}</div>
    </section>
  );
}

function Way({ icon: Icon, label, hint = null, href = null, on = false, onClick, ...props }) {
  const Tag = href ? "a" : "button";
  return (
    <Tag {...(href ? { href } : { type: "button" })} aria-current={on ? "page" : undefined} onClick={onClick}
      className={`side-way ${on ? "side-way-on" : ""}`} {...props}>
      <span className="side-icon"><Icon aria-hidden="true" className="h-5 w-5" /></span>
      <span className="side-word">{label}</span>
      {hint && <kbd aria-hidden="true" className="side-hint">{hint}</kbd>}
    </Tag>
  );
}

function ChatRow({ chat, active, renaming, onOpen, onPin, onRename, items }) {
  if (renaming) return <li><RowName value={chat.title} label="Name of this chat" onDone={onRename} /></li>;
  return (
    <li data-chat-row={chat.id} className={`side-chat ${active ? "side-chat-on" : ""}`}>
      <a href={`#/chat/${chat.id}`} aria-current={active ? "page" : undefined} title={chat.title}
        onClick={(e) => { if (e.metaKey || e.ctrlKey || e.shiftKey || e.button === 1) return; e.preventDefault(); onOpen(); }}>
        <span className="side-long"><span>{chat.title}</span></span>
      </a>
      <span className="side-acts">
      <button type="button" aria-label={`${chat.pinned ? "Unpin" : "Pin"} ${chat.title}`} title={chat.pinned ? "Unpin" : "Pin"} aria-pressed={Boolean(chat.pinned)} onClick={onPin} className="tap"><PinIcon className="h-4 w-4" /></button>
      <ActionMenu label={`Actions for ${chat.title}`} items={items} className="tap"><MoreIcon className="h-4 w-4" /></ActionMenu>
      </span>
    </li>
  );
}

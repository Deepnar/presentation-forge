import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import { api } from "./api.js";
import { parseHash, hashFor, READING } from "./lib/router.js";
import { createGuardedHashRouter } from "./lib/guarded-hash-router.js";
import { projectSessionKey } from './lib/v2project.js';
import HeaderBar from "./components/HeaderBar.jsx";
import Sidebar from "./components/Sidebar.jsx";
import VerifyBanner from "./components/VerifyBanner.jsx";
import { defaultProjectPage } from "./components/ProjectNav.jsx";
import { Button, Empty, PageSkeleton } from "./components/ui.jsx";
import LimitDialog from "./components/LimitDialog.jsx";
import RunNotice from "./components/RunNotice.jsx";
import { loadChats, saveChat, createChat, deleteChat as deleteChatStore, chatsKey, findEmptyChat, normalizeChat } from "./lib/chats.js";
import ErrorBoundary from "./components/ErrorBoundary.jsx";
import { LOGO } from "./lib/logo.js";

// Windows nobody has opened yet. They are fetched when the page has settled
// (below), so opening one never waits for it.
const WINDOWS = {
  settings: () => import("./components/SettingsDialog.jsx"),
  search: () => import("./components/SearchDialog.jsx"),
  signIn: () => import("./components/AuthModal.jsx"),
};
const SettingsDialog = lazy(WINDOWS.settings), SearchDialog = lazy(WINDOWS.search), AuthModal = lazy(WINDOWS.signIn);
const VIEWS = {
  chat: () => import("./views/ChatView.jsx"),
  workspace: () => import("./views/Workspace.jsx"),
  editor: () => import("./components/SceneViewer.jsx"),
};
const RecoveryScreen = lazy(() => import("./components/RecoveryScreen.jsx"));

const Home = lazy(() => import("./views/Home.jsx"));
const ChatView = lazy(VIEWS.chat);
const DeckGate = lazy(() => import("./views/DeckGate.jsx"));
const ReportView = lazy(() => import("./views/ReportView.jsx"));
const ResearchView = lazy(() => import("./views/ResearchView.jsx"));
const ScriptView = lazy(() => import("./views/ScriptView.jsx"));
const Themes = lazy(() => import("./views/Themes.jsx"));
const Workspace = lazy(VIEWS.workspace);
const SceneViewer = lazy(VIEWS.editor);
const TourThemes = lazy(() => import("./views/TourThemes.jsx"));
const Admin = lazy(() => import("./views/Admin.jsx"));
const ConnectApp = lazy(() => import("./views/ConnectApp.jsx"));
const page = (load, name) => lazy(() => load().then((module) => ({ default: module[name] })));
const legal = () => import("./views/Legal.jsx"), help = () => import("./views/Help.jsx");
const PAGE = {
  privacy: page(legal, "Privacy"), terms: page(legal, "Terms"), contact: page(legal, "Contact"), docs: page(legal, "Docs"), usage: page(legal, "Usage"),
  faq: page(help, "Faq"), install: page(() => import("./views/Install.jsx"), "Install"), accessibility: page(help, "Accessibility"), news: page(help, "News"),
};

function AppContent() {
  const [user, setUser] = useState(undefined); // undefined = auth still checking
  const [authConfig, setAuthConfig] = useState(undefined);
  const [verifyRequired, setVerifyRequired] = useState(false);
  const [hash, setHash] = useState(() => window.location.hash);
  const [identity, setIdentity] = useState(null);
  const [org, setOrg] = useState("");
  const [view, setView] = useState("chat"); // chat | deck | report | research | themes | home
  const [settingsTab, setSettingsTab] = useState(null); // null while closed
  const [chats, setChats] = useState([]);
  const [activeChatId, setActiveChatId] = useState(null);
  const [pendingChat, setPendingChat] = useState(null);
  const [activeSlug, setActiveSlug] = useState(null);
  const [activeProjectId, setActiveProjectId] = useState(null);
  const [projectHistoryOpen, setProjectHistoryOpen] = useState(false);
  const routerRef = useRef(null);
  const editorGuardRef = useRef(null);
  const copiedProjectRef = useRef(null);
  const navigationEpochRef = useRef(0);
  const navigationStamp = useCallback(() => navigationEpochRef.current, []);
  const registerNavigationGuard = useCallback((guard) => {
    editorGuardRef.current = guard;
    return () => { if (editorGuardRef.current === guard) editorGuardRef.current = null; };
  }, []);
  const [decks, setDecks] = useState([]);
  const [deckVersion, setDeckVersion] = useState(0);
  const [authOpen, setAuthOpen] = useState(false);
  const [authMode, setAuthMode] = useState("login"); // login | register — the landing's auth modal
  const [searching, setSearching] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(() => { try { return sessionStorage.getItem("forge.sidebar") === "open"; } catch { return false; } });
  const openSidebar = useCallback((open) => { setSidebarOpen(open); try { sessionStorage.setItem("forge.sidebar", open ? "open" : "shut"); } catch { /* it still opens */ } }, []);

  useEffect(() => {
    Promise.all([
      api.me().catch(() => ({ user: null, verifyRequired: false })),
      api.authConfig().catch(() => null),
    ]).then(([me, config]) => {
      setUser(me.user);
      setVerifyRequired(me.verifyRequired === true);
      setAuthConfig(config);
    });
  }, []);

  // Once the page has settled, what is likely to be opened next.
  useEffect(() => {
    if (navigator.connection?.saveData) return undefined;
    const next = user ? [WINDOWS.settings, WINDOWS.search, VIEWS.chat, VIEWS.workspace, VIEWS.editor] : [WINDOWS.signIn];
    const id = setTimeout(async () => { for (const load of next) await load().catch(() => {}); }, 2500);
    return () => clearTimeout(id);
  }, [Boolean(user)]);

  useEffect(() => {
    if (!user) { setIdentity({}); setOrg(""); return; }
    api.identity()
      .then((r) => { setIdentity(r.identity ?? {}); setOrg(r.identity?.institution?.short ?? ""); })
      .catch(() => {});
  }, [user?.email]);

  useEffect(() => {
    if (!user) { setChats([]); setActiveChatId(null); setPendingChat(null); return; }
    const list = loadChats(user.email);
    setChats(list);
    if (pendingChat && !pendingChat.topic) return;
    if (!list.length) {
      const c = createChat();
      setPendingChat(c);
      setActiveChatId(c.id);
      return;
    }
    const empty = findEmptyChat(list, "deck");
    if (empty) {
      setActiveChatId(empty.id);
      setPendingChat(null);
      return;
    }
    const c = createChat();
    setPendingChat(c);
    setActiveChatId(c.id);
  }, [user?.email]);

  useEffect(() => {
    if (!user) return;
    const onStorage = (e) => {
      if (e.key !== chatsKey(user.email)) return;
      const list = loadChats(user.email);
      setChats(list);
      if (list.some((c) => c.produced)) bumpDeck();
      setActiveChatId((prev) =>
        list.some((c) => c.id === prev) ? prev : (list[0]?.id ?? null),
      );
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [user?.email]);

  const bumpDeck = () => setDeckVersion((v) => v + 1);

  useEffect(() => {
    if (!user) { setDecks([]); return; }
    api.decks().then((r) => setDecks(r.decks)).catch(() => setDecks([]));
  }, [user?.email, deckVersion]);

  const isAdminUser = Boolean(user && user.role === "admin");

  const isTourView = view === "home" || view === "tour-themes" || READING.includes(view);
  useEffect(() => {
    if (view !== "home") return;
    const header = document.querySelector("header");
    if (!header) return;
    header.style.transition = "transform var(--dur-shell) var(--ease-shell)";
    let lastY = window.scrollY;
    let ticking = false;
    const onScroll = () => {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(() => {
        const y = window.scrollY;
        const delta = y - lastY;
        lastY = y;
        const footer = document.querySelector("footer");
        const footerVisible = footer && footer.getBoundingClientRect().top < window.innerHeight;
        if (footerVisible || y < 80 || delta < 0) {
          header.style.transform = "translateY(0)";
        } else if (delta > 0 && y > 100) {
          header.style.transform = "translateY(-100%)";
        }
        ticking = false;
      });
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [isTourView, view]);

  // `look` is a theme this one presentation is to be in.
  function newChat(kind = "deck", look = null) {
    if (!user) return;
    if (typeof kind !== "string") kind = "deck";
    if (kind !== "deck" && kind !== "report") kind = "deck";
    if (pendingChat && !pendingChat.topic && pendingChat.kind === kind) {
      if (typeof look === "string") setPendingChat({ ...pendingChat, look });
      setActiveChatId(pendingChat.id);
      navigate("chat", { chatId: pendingChat.id });
      return;
    }
    const list = loadChats(user.email);
    const existing = typeof look === "string" ? null : findEmptyChat(list, kind);
    if (existing) {
      setActiveChatId(existing.id);
      navigate("chat", { chatId: existing.id });
      setChats(list);
      setPendingChat(null);
      return;
    }
    const c = { ...createChat({ kind }), ...(typeof look === "string" ? { look } : {}) };
    setPendingChat(c);
    setActiveChatId(c.id);
    navigate("chat", { chatId: c.id });
  }

  function openChat(id) {
    setActiveChatId(id);
    navigate("chat", { chatId: id });
  }

  function handleChatChanged(chat) {
    if (!user) return;
    const isPending = pendingChat && chat.id === pendingChat.id;
    const shouldSave = Boolean(chat.topic || chat.produced || chat.plan);
    if (isPending) {
      if (!shouldSave) {
        setPendingChat(chat);
        setActiveChatId(chat.id);
        return;
      }
      setPendingChat(null);
    }
    saveChat(user.email, chat);
    setChats((list) => {
      const i = list.findIndex((c) => c.id === chat.id);
      return i === -1 ? [chat, ...list] : list.map((c) => (c.id === chat.id ? chat : c));
    });
    if (chat.produced && chat.deckSlug) bumpDeck();
  }

  // What a person says about a chat in the list: its name, whether it is pinned.
  function patchChat(id, patch) {
    const chat = chats.find((c) => c.id === id);
    if (!user || !chat) return;
    const next = { ...chat, ...patch };
    saveChat(user.email, next);
    setChats((list) => list.map((c) => (c.id === id ? next : c)));
  }

  const watched = useRef({}); watched.current = { view, activeChatId, chats };
  const isWatchingRun = useCallback((id) => !document.hidden && watched.current.view === "chat" && watched.current.activeChatId === id, []);
  const runTitle = (id) => { const c = watched.current.chats.find((x) => x.id === id); return c?.title ? `“${c.title}”` : "Your presentation"; };

  function navigate(view, opts = {}) {
    const hash = hashFor(view, opts);
    return routerRef.current?.navigate(hash, { replace: opts.replace === true });
  }

  async function adoptProjectCopy(handoff) {
    const hash = hashFor('project',{ projectId: handoff.project.id });
    const current = () => handoff.current() && projectSessionKey() === handoff.token;
    try {
      return await routerRef.current?.navigate(hash,{ transfer: {
        authorize: (guard,target) => current() && target === hash && guard?.prepareCopy?.(handoff,target) === true,
        commit: () => {
          handoff.committed = true;
          handoff.transfer();
          copiedProjectRef.current = handoff;
          return true;
        },
      } }) ?? false;
    } finally {
      if (copiedProjectRef.current === handoff && window.location.hash !== hash) copiedProjectRef.current = null;
    }
  }

  function applyHash(hash = window.location.hash) {
    navigationEpochRef.current += 1;
    setHash(hash);
    const r = parseHash(hash);
    switch (r.view) {
      case "deck":
      case "report":
      case "research":
      case "script":
        if (r.slug) {
          setActiveSlug(r.slug);
          setView(r.view);
        } else {
          setView("chat");
        }
        break;
      case "project":
        if (r.projectId) {
          setActiveProjectId(r.projectId);
          setProjectHistoryOpen(r.history === true);
          setView("project");
        } else {
          setView("projects");
        }
        break;
      case "themes":
      case "tour-themes":
      case "home":
      case "projects":
      case "admin":
        setView(r.view);
        break;
      case "chat":
      default:
        if (READING.includes(r.view)) { setView(r.view); break; }
        setView("chat");
        if (r.chatId) {
          let fresh = chats;
          try { if (user?.email) fresh = loadChats(user.email); } catch {}
          if (fresh.some((c) => c.id === r.chatId)) setActiveChatId(r.chatId);
          else if (r.chatId) setActiveChatId(r.chatId); // allow direct navigation even if list lags
        }
        break;
    }
  }

  const applyHashRef = useRef(applyHash);
  applyHashRef.current = applyHash;
  useEffect(() => {
    const router = createGuardedHashRouter({
      window,
      apply: (hash) => applyHashRef.current(hash),
      getGuard: (hash) => {
        const guard = editorGuardRef.current;
        const target = parseHash(hash);
        return target.view === "project" && target.projectId === guard?.projectId ? null : guard;
      },
    });
    routerRef.current = router;
    return () => { router.dispose(); routerRef.current = null; };
  }, []);

  useEffect(() => {
    if (!user) return;
    const r = parseHash(window.location.hash);
    // A chat named in the address is where the person was: a refresh or a
    // bookmark returns to it. Only a chat that is not theirs is dropped.
    const explicit = r.view !== "chat" || (r.chatId && loadChats(user.email).some((c) => c.id === r.chatId));
    if (explicit) { routerRef.current?.sync(); return; }
    window.history.replaceState(window.history.state, "", "#/chat");
    routerRef.current?.sync();
  }, [user?.email]);

  useEffect(() => {
    if (user) return;
    // Another app sent them here: they sign in first, then are asked.
    if (user === null && parseHash(window.location.hash).view === "connect") setAuthOpen(true);
    if (!window.location.hash) {
      window.history.replaceState(window.history.state, "", "#/home");
      routerRef.current?.sync();
    }
  }, [user]);

  // The public page has no accounts: any page of the app begins the trial.
  const toured = parseHash(hash).view, entering = user === null && authConfig?.trial && Boolean(hash) && ![...READING, "home", "tour-themes"].includes(toured);
  useEffect(() => { if (entering) api.startTrial().then((r) => setUser(r.user)); }, [Boolean(entering)]);

  const rawActiveChat = chats.find((c) => c.id === activeChatId) ?? (pendingChat?.id === activeChatId ? pendingChat : null);
  const activeChat = rawActiveChat ? normalizeChat(rawActiveChat) : null;
  const openProjectPage = (page) => navigate(page, { slug: activeSlug });
  useEffect(() => {
    const onKey = event => {
      if (!(event.ctrlKey || event.metaKey)) return;
      const key = event.key.toLowerCase(), run = key === 'k' && !event.shiftKey ? () => setSearching(true)
        : key === 'n' || (key === 'o' && event.shiftKey) ? () => newChat('deck')
        : key === 's' && event.shiftKey && !isTourView && view !== 'project' ? () => openSidebar(!sidebarOpen) : null;
      if (!run || !user) return;
      event.preventDefault();
      if (!document.querySelector('[role="dialog"][aria-modal="true"], dialog[open]')) run();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [navigate, user, newChat, sidebarOpen, view]);


  async function doLogout() {
    if (!await navigate("home")) return;
    try { await api.logout(); } catch { /* token already gone */ }
    setUser(null);
  }

  const openDeck = (slug) => {
    const entry = decks.find((d) => d.slug === slug);
    navigate(defaultProjectPage(entry), { slug });
  };
  const openReport = (slug) => navigate("report", { slug });

  function handleDeleteChat(id) {
    if (!user) return;
    if (pendingChat?.id === id) {
      setPendingChat(null);
    }
    const remaining = deleteChatStore(user.email, id);
    setChats(remaining);
    if (activeChatId !== id) return;
    const next = remaining[0] ?? null;
    if (next) {
      setActiveChatId(next.id);
      navigate("chat", { chatId: next.id });
    } else {
      const c = createChat();
      setPendingChat(c);
      setActiveChatId(c.id);
      navigate("chat", { chatId: c.id });
    }
  }

  function startCompanionChat(slug, plan, theme = "") {
    const c = createChat();
    const now = new Date().toISOString();
    const companion = {
      ...c,
      title: plan.title ?? "Companion deck",
      topic: plan.title ?? "Companion deck",
      briefing: { theme, title: plan.title ?? "" },
      plan,
      deckSlug: slug,
      updatedAt: now,
    };
    if (user) saveChat(user.email, companion);
    setChats((list) => [companion, ...list]);
    setActiveChatId(companion.id);
    navigate("chat", { chatId: companion.id });
  }

  const recovery = parseHash(hash);
  if (recovery.view === "reset" || recovery.view === "verify") {
    return (
      <RecoveryScreen
        kind={recovery.view}
        token={recovery.token}
        onDone={() => api.me().then((r) => setUser(r.user)).catch(() => {})}
        onSignIn={() => {
          window.location.hash = "#/home";
          setHash("#/home");
          setAuthMode("login");
          setAuthOpen(true);
        }}
      />
    );
  }

  if (user === undefined || entering) {
    return (
      <div className="grid h-full place-items-center bg-base">
        <img src={LOGO} alt="Presentation Forge is opening" className="fade-late h-12 w-12" />
      </div>
    );
  }

  if (!user) {
    const localAuthMode = authConfig?.localOwner
      ? (authConfig.ownerConfigured ? "login" : "register")
      : null;
    const openAuth = (preferred = "login") => {
      if (authConfig?.trial) { window.location.hash = "#/chat"; return; }
      setAuthMode(localAuthMode ?? preferred);
      setAuthOpen(true);
    };
    const tourView = parseHash(window.location.hash).view;
    const tourExtra = [...READING, "tour-themes", "themes", "projects"].includes(tourView) ? tourView : null;
    const Page = PAGE[tourExtra];
    return (
      <div className="relative min-h-screen bg-base">
        <div className="relative z-10 flex min-h-screen flex-col pt-14">
          <HeaderBar
            onOpenProfile={() => {}}
            user={null}
            view={tourExtra ?? "home"}
            authConfig={authConfig}
            onAuthClick={(mode) => openAuth(mode === "register" ? "register" : "login")}
          />
          <div className="flex-1">
            {Page ? <Page /> : tourExtra === "tour-themes" ? <TourThemes onAuth={() => openAuth("register")} startLabel={authConfig?.trial ? "Try it here" : undefined} /> : tourExtra === "themes" ? <TourThemes onAuth={() => openAuth("register")} startLabel={authConfig?.trial ? "Try it here" : undefined} /> : tourExtra === "projects" ? (
              <Workspace navigationStamp={navigationStamp}
                onOpen={() => openAuth("login")}
                onHistory={() => openAuth("login")}
                onCreateAI={() => openAuth("register")}
                onAuth={() => openAuth("login")}
              />
            ) : (
              <Home
                user={null}
                authConfig={authConfig}
                onStartChat={() => openAuth("register")}
                onBrowseThemes={() => { window.location.hash = "#/tour-themes"; }}
                onAuth={openAuth}
              />
            )}
          </div>
        </div>
        {authOpen && (
          <Suspense fallback={null}>
            <AuthModal
              mode={authMode}
              onDone={(u) => { setUser(u); setAuthOpen(false); }}
              onClose={() => setAuthOpen(false)}
            />
          </Suspense>
        )}
      </div>
    );
  }

  if (recovery.view === "connect") return <main className="h-full overflow-y-auto bg-base"><Suspense fallback={null}><ConnectApp id={recovery.token} /></Suspense></main>;

  const OpenPage = PAGE[view];
  return (
    <div className={`relative bg-base ${isTourView ? "min-h-screen" : "h-screen overflow-hidden overflow-x-hidden"}`}>

      <div className={`relative z-10 flex ${isTourView ? "min-h-screen flex-col pt-14" : "h-full flex-col overflow-x-hidden"}`}>
        {/* An unconfirmed account can read everything and create nothing. The
            state lasts the whole session, so it is a strip at the top of the
            shell rather than a toast that disappears before the refusal it
            explains. */}
        {verifyRequired && user && !user.verified && <VerifyBanner email={user.email} />}
        {isTourView && (
          <HeaderBar
            onOpenProfile={() => setSettingsTab("general")}
            user={user}
            view={view}
            authConfig={authConfig}
            onAuthClick={() => setAuthOpen(true)}
          />
        )}

        <div className={`isolate flex ${isTourView ? "flex-1" : "workspace-frame min-h-0 flex-1"}`}>
          {!isTourView && view !== "project" && (
            <Sidebar open={sidebarOpen} onOpen={openSidebar} chats={chats} activeProjectId={activeProjectId} activeChatId={activeChatId} view={view} user={user} org={org} isAdmin={isAdminUser}
              onOpenChat={openChat} onOpenProject={(id) => navigate("project", { projectId: id })} onHistory={(id) => navigate("project", { projectId: id, history: true })} onNewChat={newChat} onSearch={() => setSearching(true)} onPatchChat={patchChat} onDeleteChat={handleDeleteChat}
              onSettings={() => setSettingsTab("general")} onLogout={doLogout} go={(to) => navigate(to)} />
          )}

          {/* A tour view scrolls the DOCUMENT, and its landing scenes hold
              themselves in place with position: sticky. That needs NO overflow
              property here at all — not even the "visible" this used to try to
              set alongside overflow-x-hidden, because one axis hidden and the
              other visible is invalid CSS: the browser promotes the visible
              axis to auto, which makes this a scroll container, which makes
              the scenes stick to IT instead of the viewport. Signed out the
              landing was fine and signed in it scrolled past every pinned
              frame into blank page. */}
          <main
            key={view === "chat" ? `chat-${activeChatId ?? "none"}` : view}
            className={`view-in relative min-w-0 flex-1 ${isTourView ? "" : "overflow-x-hidden overflow-y-auto"}`}
          >
            <Suspense fallback={<PageSkeleton />}>
            {view === "chat" && activeChat && (
              <ErrorBoundary key={`chat-err-${activeChat.id}`}>
                <ChatView
                  chat={activeChat}
                  onChatChanged={handleChatChanged}
                  onPatchChat={patchChat}
                  onDeleteChat={handleDeleteChat}
                  onOpenDeck={openDeck}
                  onOpenProject={(id) => navigate("project", { projectId: id })}
                  onAllProjects={() => navigate("projects")}
                  accountKey={user.email}
                  name={authConfig?.trial ? "" : user.name ?? ""}
                  example={authConfig?.trial?.example}
                  onOpenReport={openReport}
                  onDeckChanged={bumpDeck}
                  onOpenAccount={() => setSettingsTab("model")}
                  unverified={verifyRequired && !user.verified}
                />
              </ErrorBoundary>
            )}
            {view === "chat" && !activeChat && (
              <Empty title="This chat is not here any more" action={<Button variant="ink" onClick={() => newChat()}>Start a new one</Button>} />
            )}
            {view === "deck" && activeSlug && (
              <ErrorBoundary key={`deck-err-${activeSlug}`}>
                <DeckGate
                  slug={activeSlug}
                  refreshToken={deckVersion}
                  onBack={() => navigate("projects")}
                  onDeckChanged={bumpDeck}
                  onNavigate={openProjectPage}
                  // The gate leaves no history entry: Back would only open the editor again.
                  onOpenProject={(id) => navigate("project", { projectId: id, replace: true })}
                  accountKey={user.email}
                  onOpenAccount={() => setSettingsTab("model")}
                  onOpenChat={chats.some((c) => c.deckSlug === activeSlug) ? () => openChat(chats.find((c) => c.deckSlug === activeSlug).id) : null}
                />
              </ErrorBoundary>
            )}
            {view === "report" && activeSlug && (
              <ErrorBoundary key={`report-err-${activeSlug}`}>
                <ReportView
                  slug={activeSlug}
                  refreshToken={deckVersion}
                  onBack={() => navigate("projects")}
                  onDeckChanged={bumpDeck}
                  onPlanReady={(plan) => startCompanionChat(activeSlug, plan)}
                  onNavigate={openProjectPage}
                />
              </ErrorBoundary>
            )}
            {view === "research" && activeSlug && (
              <ErrorBoundary key={`research-err-${activeSlug}`}>
                <ResearchView
                  slug={activeSlug}
                  refreshToken={deckVersion}
                  onBack={() => navigate("projects")}
                  onNavigate={openProjectPage}
                />
              </ErrorBoundary>
            )}
            {view === "script" && activeSlug && (
              <ErrorBoundary key={`script-err-${activeSlug}`}>
                <ScriptView
                  slug={activeSlug}
                  refreshToken={deckVersion}
                  onBack={() => navigate("projects")}
                  onNavigate={openProjectPage}
                />
              </ErrorBoundary>
            )}
            {view === "themes" && <Themes onStart={(look) => newChat("deck", look)} />}
            {view === "projects" && (
              <ErrorBoundary key="workspace-err">
                <Workspace key={user.email} accountKey={user.email} navigationStamp={navigationStamp}
                  onOpenGenerated={project => navigate(defaultProjectPage(project), { slug: project.slug })}
                  onOpenBeside={project => navigate(project.report ? "report" : "research", { slug: project.slug })}
                  onGeneratedChanged={bumpDeck}
                  onOpen={(id) => navigate("project", { projectId: id })}
                  onHistory={(id) => navigate("project", { projectId: id, history: true })}
                  onStart={() => newChat()}
                  onAuth={() => { setAuthMode("login"); setAuthOpen(true); }}
                />
              </ErrorBoundary>
            )}
            {view === "project" && activeProjectId && (
              <ErrorBoundary key={`project-err-${activeProjectId}`}>
                <SceneViewer
                  key={activeProjectId}
                  projectId={activeProjectId}
                  autoOpenHistory={projectHistoryOpen}
                  registerNavigationGuard={registerNavigationGuard}
                  onBack={() => navigate("projects")}
                  onChat={(p) => { const c = chats.find((x) => x.editorProjectId === p.id || (x.deckSlug && x.deckSlug === p.sourceDeck)); return c ? () => openChat(c.id) : null; }}
                  onOpenProject={(id) => navigate("project", { projectId: id })}
                  onProjectDeleted={() => navigate("projects")}
                  onAdoptProjectCopy={adoptProjectCopy}
                  navigationStamp={navigationStamp}
                  copyHandoff={copiedProjectRef.current?.project.id === activeProjectId ? copiedProjectRef.current : null}
                  onCopyConsumed={(handoff) => { if (copiedProjectRef.current === handoff) copiedProjectRef.current = null; }}
                />
              </ErrorBoundary>
            )}
            {view === "tour-themes" && <TourThemes onAuth={() => navigate("themes")} authed />}
            {view === "home" && (
              <Home
                user={user}
                authConfig={authConfig}
                onStartChat={newChat}
                onBrowseThemes={() => navigate("tour-themes")}
              />
            )}
            {OpenPage && <OpenPage />}
            {view === "admin" && <Admin user={user} />}
            </Suspense>
          </main>
        </div>

        {authOpen && (
          <Suspense fallback={null}>
            <AuthModal
              mode={authMode}
              onDone={(u) => { setUser(u); setAuthOpen(false); }}
              onClose={() => setAuthOpen(false)}
            />
          </Suspense>
        )}

        <Suspense fallback={null}>
        {settingsTab && <SettingsDialog tab={settingsTab} onTab={setSettingsTab} onClose={() => setSettingsTab(null)} user={user} identity={identity} onLogout={doLogout}
          onIdentityChanged={(next) => { setIdentity(next); setOrg(next?.institution?.short ?? ""); }} />}
        {searching && <SearchDialog chats={chats} onClose={() => setSearching(false)} onNew={() => newChat("deck")} onChat={openChat}
          onProject={(id) => navigate("project", { projectId: id })} onGenerated={(p) => navigate(defaultProjectPage(p), { slug: p.slug })} onThemes={() => navigate("themes")} />}
        </Suspense>
        <LimitDialog />
        <RunNotice titleOf={runTitle} isWatching={isWatchingRun} onOpen={(id) => navigate("chat", { chatId: id })} />
      </div>
    </div>
  );
}
export default function App() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <AppContent />
    </Suspense>
  );
}

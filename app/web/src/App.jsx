import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import { api } from "./api.js";
import { parseHash, hashFor } from "./lib/router.js";
import { createGuardedHashRouter } from "./lib/guarded-hash-router.js";
import { projectSessionKey } from './lib/v2project.js';
import { useNarrow } from "./lib/viewport.js";
import HeaderBar from "./components/HeaderBar.jsx";
import Sidebar from "./components/Sidebar.jsx";
import AuthModal from "./components/AuthModal.jsx";
import RecoveryScreen from "./components/RecoveryScreen.jsx";
import VerifyBanner from "./components/VerifyBanner.jsx";
import { defaultProjectPage } from "./components/ProjectNav.jsx";
import SettingsModal from "./components/SettingsModal.jsx";
import ProfileModal from "./components/ProfileModal.jsx";
import LimitDialog from "./components/LimitDialog.jsx";
import RunNotice from "./components/RunNotice.jsx";
import { loadChats, saveChat, createChat, deleteChat as deleteChatStore, chatsKey, findEmptyChat, normalizeChat } from "./lib/chats.js";
import { BRIEFING_QUESTIONS, chatName, initialBriefing, rememberBriefing, stepForTier, suggestTitle } from "./lib/briefing.js";
import ErrorBoundary from "./components/ErrorBoundary.jsx";

const Home = lazy(() => import("./views/Home.jsx"));
const ChatView = lazy(() => import("./views/ChatView.jsx"));
const DeckGate = lazy(() => import("./views/DeckGate.jsx"));
const ReportView = lazy(() => import("./views/ReportView.jsx"));
const ResearchView = lazy(() => import("./views/ResearchView.jsx"));
const ScriptView = lazy(() => import("./views/ScriptView.jsx"));
const Themes = lazy(() => import("./views/Themes.jsx"));
const Workspace = lazy(() => import("./views/Workspace.jsx"));
const SceneViewer = lazy(() => import("./components/SceneViewer.jsx"));
const TourThemes = lazy(() => import("./views/TourThemes.jsx"));
const Admin = lazy(() => import("./views/Admin.jsx"));
const legalView = (name) => lazy(() => import("./views/Legal.jsx").then((module) => ({ default: module[name] })));
const Privacy = legalView("Privacy");
const Terms = legalView("Terms");
const Contact = legalView("Contact");
const Docs = legalView("Docs");
const Usage = legalView("Usage");

function AppContent() {
  const [user, setUser] = useState(undefined); // undefined = auth still checking
  const [authConfig, setAuthConfig] = useState(undefined);
  const [verifyRequired, setVerifyRequired] = useState(false);
  const [hash, setHash] = useState(() => window.location.hash);
  const [identity, setIdentity] = useState(null);
  const [org, setOrg] = useState("");
  const [view, setView] = useState("chat"); // chat | deck | report | research | themes | home
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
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
  const [leftOpen, setLeftOpen] = useState(() => localStorage.getItem("forge.leftNav") !== "0");
  const narrow = useNarrow();
  useEffect(() => { if (narrow) setLeftOpen(false); }, [narrow]);
  const [authOpen, setAuthOpen] = useState(false);
  const [authMode, setAuthMode] = useState("login"); // login | register — the landing's auth modal
  const [focusSearch, setFocusSearch] = useState(0);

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

  useEffect(() => {
    rememberBriefing(null);
    if (!user) { setIdentity({}); setOrg(""); return; }
    api.identity()
      .then((r) => { rememberBriefing(r.briefing); setIdentity(r.identity ?? {}); setOrg(r.identity?.institution?.short ?? ""); })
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

  useEffect(() => localStorage.setItem("forge.leftNav", leftOpen ? "1" : "0"), [leftOpen]);

  const isAdminUser = Boolean(user && user.role === "admin");

  const isTourView = view === "home" || ["privacy","terms","contact","docs","tour-themes","usage"].includes(view);
  const isChatView = view === "chat";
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

  function newChat(kind = "deck") {
    if (!user) return;
    if (typeof kind !== "string") kind = "deck";
    if (kind !== "deck" && kind !== "report") kind = "deck";
    if (pendingChat && !pendingChat.topic && pendingChat.kind === kind) {
      setActiveChatId(pendingChat.id);
      navigate("chat", { chatId: pendingChat.id });
      return;
    }
    const list = loadChats(user.email);
    const existing = findEmptyChat(list, kind);
    if (existing) {
      setActiveChatId(existing.id);
      navigate("chat", { chatId: existing.id });
      setChats(list);
      setPendingChat(null);
      return;
    }
    const c = createChat({ kind });
    setPendingChat(c);
    setActiveChatId(c.id);
    navigate("chat", { chatId: c.id });
  }

  function openChat(id) {
    setActiveChatId(id);
    navigate("chat", { chatId: id });
  }

  // A topic typed in the workspace opens the chat with it already sent, and a
  // document already chosen as the only source.
  function startPresentation({ topic, source = null }) {
    if (!user) return;
    const title = suggestTitle(topic), chat = createChat({ kind: "deck" });
    const next = {
      ...chat, topic, title: chatName(title, topic), briefStep: stepForTier("deck", "required"),
      briefing: { ...initialBriefing(identity), title, ...(source ? { researchSource: "upload", research: false, uploadedSource: source } : {}) },
    };
    saveChat(user.email, next);
    setChats((list) => [next, ...list]);
    setPendingChat(null);
    setActiveChatId(next.id);
    navigate("chat", { chatId: next.id });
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
      case "privacy":
      case "terms":
      case "contact":
      case "docs":
      case "usage":
      case "admin":
        setView(r.view);
        break;
      case "chat":
      default:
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
    if (!window.location.hash) {
      window.history.replaceState(window.history.state, "", "#/home");
      routerRef.current?.sync();
    }
  }, [user]);

  const rawActiveChat = chats.find((c) => c.id === activeChatId) ?? (pendingChat?.id === activeChatId ? pendingChat : null);
  const activeChat = rawActiveChat ? normalizeChat(rawActiveChat) : null;
  const goHome = () => navigate("chat");
  const openProjectPage = (page) => navigate(page, { slug: activeSlug });
  useEffect(() => {
    const onKey = event => {
      if (!(event.ctrlKey || event.metaKey)) return;
      if (['k', 'n'].includes(event.key.toLowerCase()) && document.querySelector('[role="dialog"][aria-modal="true"]')) { event.preventDefault(); return; }
      if (event.key.toLowerCase() === 'k') {
        event.preventDefault();
        navigate('projects').then(opened => { if (opened) setFocusSearch(count => count + 1); });
      } else if (event.key.toLowerCase() === 'n') { event.preventDefault(); newChat('deck'); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [navigate, user, newChat]);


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
  const openResearch = (slug) => navigate("research", { slug });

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
      briefStep: BRIEFING_QUESTIONS.length,
      briefing: { ...c.briefing, theme, title: plan.title ?? "" },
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

  if (user === undefined) {
    return (
      <div className="grid h-full place-items-center bg-base">
        <div className="flex flex-col items-center gap-4">
          <img src="/logo.svg" alt="" className="h-12 w-12 animate-pulse rounded-xl shadow-sm ring-1 ring-line" />
          <div className="h-1 w-24 overflow-hidden rounded-full bg-line">
            <div className="h-full w-1/2 animate-[shimmer_1s_ease-in-out_infinite] bg-accent" />
          </div>
          <div className="text-[12px] tracking-wide text-fg-faint">Loading Presentation Forge…</div>
        </div>
      </div>
    );
  }

  if (!user) {
    const localAuthMode = authConfig?.localOwner
      ? (authConfig.ownerConfigured ? "login" : "register")
      : null;
    const openAuth = (preferred = "login") => {
      setAuthMode(localAuthMode ?? preferred);
      setAuthOpen(true);
    };
    const tourView = parseHash(window.location.hash).view;
    const tourExtra = ["privacy","terms","contact","docs","usage","tour-themes","themes","projects"].includes(tourView) ? tourView : null;
    return (
      <div className="relative min-h-screen bg-base">
        <div className="relative z-10 flex min-h-screen flex-col pt-14">
          <HeaderBar
            leftOpen={leftOpen}
            onToggleLeft={() => setLeftOpen((o) => !o)}
            onOpenSettings={() => setAuthMode("register")}
            onOpenProfile={() => {}}
            user={null}
            view={tourExtra ?? "home"}
            authConfig={authConfig}
            onAuthClick={(mode) => openAuth(mode === "register" ? "register" : "login")}
          />
          <div className="flex-1">
            {tourExtra === "privacy" ? <Privacy /> : tourExtra === "terms" ? <Terms /> : tourExtra === "contact" ? <Contact /> : tourExtra === "docs" ? <Docs /> : tourExtra === "usage" ? <Usage /> : tourExtra === "tour-themes" ? <TourThemes onAuth={() => openAuth("register")} /> : tourExtra === "themes" ? <TourThemes onAuth={() => openAuth("register")} /> : tourExtra === "projects" ? (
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
          <AuthModal
            mode={authMode}
            onDone={(u) => { setUser(u); setAuthOpen(false); }}
            onClose={() => setAuthOpen(false)}
          />
        )}
      </div>
    );
  }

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
            leftOpen={leftOpen}
            onToggleLeft={() => setLeftOpen((o) => !o)}
            onHome={goHome}
            onOpenSettings={() => setSettingsOpen(true)}
            onOpenProfile={() => setProfileOpen(true)}
            user={user}
            view={view}
            onAuthClick={() => setAuthOpen(true)}
          />
        )}

        <div className={`isolate flex ${isTourView ? "flex-1" : "min-h-0 flex-1"}`}>
          {view !== "home" && !["privacy","terms","contact","docs","tour-themes","usage"].includes(view) && (
            <>
            {narrow && leftOpen && (
              <div
                className="fade-in fixed inset-0 z-30 bg-[var(--color-overlay)]"
                onClick={() => setLeftOpen(false)}
                aria-hidden
              />
            )}
            <div
              className={
                narrow
                  ? `fixed inset-y-0 left-0 z-40 flex transition-transform duration-[var(--dur-shell)] ease-[var(--ease-shell)] ${
                      leftOpen ? "translate-x-0" : "-translate-x-full"
                    }`
                  : "flex"
              }
            >
              <Sidebar
                chats={chats}
                activeChatId={activeChatId}
                view={view}
                open={narrow ? true : leftOpen}
                onOpenChat={openChat}
                onNewChat={newChat}
                onDeleteChat={handleDeleteChat}
                user={user}
                identity={identity}
                onOpenSettings={() => setSettingsOpen(true)}
                onOpenProfile={() => setProfileOpen(true)}
                onToggleLeft={() => setLeftOpen((o) => !o)}
                onNavigate={narrow ? () => setLeftOpen(false) : undefined}
                isAdmin={isAdminUser}
              />
            </div>
            </>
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
            {narrow && !isTourView && view !== "chat" && view !== "project" && (
              // The sidebar is off the page at this width; the chat and the
              // editor carry their own way back to it.
              <div className="sticky top-0 z-20 flex h-12 items-center border-b border-line bg-base px-3">
                <button type="button" onClick={() => setLeftOpen(true)} aria-label="Open the menu" className="grid h-10 w-10 place-items-center rounded-md text-fg-muted hover:bg-hover hover:text-fg">
                  <svg viewBox="0 0 24 24" aria-hidden="true" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M4 7h16M4 12h16M4 17h16" /></svg>
                </button>
              </div>
            )}
            {view === "chat" && activeChat && (
              <ErrorBoundary key={`chat-err-${activeChat.id}`}>
                <ChatView
                  chat={activeChat}
                  identity={identity}
                  onChatChanged={handleChatChanged}
                  leftOpen={leftOpen}
                  onToggleLeft={() => setLeftOpen((o) => !o)}
                  onOpenDeck={openDeck}
                  onOpenProject={(id) => navigate("project", { projectId: id })}
                  accountKey={user.email}
                  onOpenReport={openReport}
                  onDeckChanged={bumpDeck}
                  onOpenSettings={() => setSettingsOpen(true)}
                  unverified={verifyRequired && !user.verified}
                />
              </ErrorBoundary>
            )}
            {view === "chat" && !activeChat && (
              <div className="flex h-full items-center justify-center">
                <button onClick={() => newChat()} className="pill px-3 py-1.5 text-[12px] text-fg-muted transition hover:bg-hover hover:text-fg">
                  Start a new chat
                </button>
              </div>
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
                  onOpenAccount={() => setProfileOpen(true)}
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
            {view === "themes" && <Themes leftOpen={leftOpen} onToggleLeft={() => setLeftOpen((o) => !o)} />}
            {view === "projects" && (
              <ErrorBoundary key="workspace-err">
                <Workspace key={user.email} accountKey={user.email} focusSearch={focusSearch} navigationStamp={navigationStamp}
                  onOpenGenerated={project => navigate(defaultProjectPage(project), { slug: project.slug })}
                  onOpenBeside={project => navigate(project.report ? "report" : "research", { slug: project.slug })}
                  onGeneratedChanged={bumpDeck}
                  onOpen={(id) => navigate("project", { projectId: id })}
                  onHistory={(id) => navigate("project", { projectId: id, history: true })}
                  onStart={startPresentation}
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
                onStartChat={newChat}
                onBrowseThemes={() => navigate("tour-themes")}
              />
            )}
            {view === "privacy" && <Privacy />}
            {view === "terms" && <Terms />}
            {view === "contact" && <Contact />}
            {view === "docs" && <Docs />}
            {view === "usage" && <Usage />}
            {view === "admin" && <Admin onBack={goHome} />}
          </main>
        </div>

        {authOpen && (
          <AuthModal
            mode={authMode}
            onDone={(u) => { setUser(u); setAuthOpen(false); }}
            onClose={() => setAuthOpen(false)}
          />
        )}

        <SettingsModal
          open={settingsOpen}
          onClose={() => setSettingsOpen(false)}
          identity={identity}
          user={user}
          isAdmin={isAdminUser}
          onIdentityChanged={(next) => {
            setIdentity(next);
            setOrg(next?.institution?.short ?? "");
          }}
        />
        <ProfileModal
          open={profileOpen}
          onClose={() => setProfileOpen(false)}
          user={user}
          onLogout={doLogout}
        />
        <LimitDialog />
        <RunNotice titleOf={runTitle} isWatching={isWatchingRun} onOpen={(id) => navigate("chat", { chatId: id })} />
      </div>
    </div>
  );
}
export default function App() {
  return (
    <Suspense fallback={<div className="flex h-screen items-center justify-center text-fg-muted">Loading…</div>}>
      <AppContent />
    </Suspense>
  );
}

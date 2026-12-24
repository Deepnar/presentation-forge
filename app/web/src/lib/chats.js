
export const chatsKey = (email) => `forge.chats.${email.toLowerCase()}`;

export function normalizeChat(raw) {
  if (!raw || typeof raw !== "object") return createChat();
  const c = { ...raw };
  c.kind = c.kind === "report" ? "report" : "deck";
  c.title = typeof c.title === "string" && c.title.trim() ? c.title : (typeof c.topic === "string" && c.topic.trim() ? c.topic.trim().slice(0, 48) : "New chat");
  c.topic = typeof c.topic === "string" ? c.topic : "";
  c.createdAt = c.createdAt || c.updatedAt || new Date().toISOString();
  c.updatedAt = c.updatedAt || c.createdAt || new Date().toISOString();
  c.plan = c.plan ?? null;
  c.deckSlug = c.deckSlug ?? null;
  c.turns = Array.isArray(c.turns) ? c.turns : [];
  c.produced = Boolean(c.produced);
  if (typeof c.error === "string" && c.error.trim()) c.error = c.error;
  else delete c.error;
  if (typeof c.model === "string" && c.model.trim()) c.model = c.model;
  else delete c.model;
  if (typeof c.editorProjectId !== "string" || !c.editorProjectId) delete c.editorProjectId;
  // Kept by older chats for pictures and choices the editor has now.
  delete c.deckThumbs; delete c.selectedSlides;

  // The form older chats were filled in with; lib/chatBrief.js reads it.
  if (!c.briefing || typeof c.briefing !== "object") delete c.briefing;
  for (const key of ["said", "wanted"]) if (key in c && !Array.isArray(c[key])) delete c[key];
  for (const key of ["brief", "answers"]) if (key in c && (typeof c[key] !== "object" || !c[key])) delete c[key];
  delete c.briefStep;
  return c;
}

export function loadChats(email) {
  if (!email) return [];
  try {
    const raw = localStorage.getItem(chatsKey(email));
    const list = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(list)) return [];
    let migrated = false;
    const normalized = list.map((c) => {
      const n = normalizeChat(c);
      if (JSON.stringify(n) !== JSON.stringify(c)) migrated = true;
      return n;
    });
    if (migrated) {
      try { localStorage.setItem(chatsKey(email), JSON.stringify(normalized)); } catch {}
    }
    return normalized;
  } catch {
    return [];
  }
}

function persist(email, chats) {
  try {
    localStorage.setItem(chatsKey(email), JSON.stringify(chats));
  } catch { /* storage full or blocked — the conversation is best-effort */ }
}

export function saveChat(email, chat) {
  const chats = loadChats(email);
  const i = chats.findIndex((c) => c.id === chat.id);
  if (i === -1) chats.unshift(chat);
  else chats[i] = chat;
  persist(email, chats);
  return chats;
}

export function deleteChat(email, id) {
  const chats = loadChats(email).filter((c) => c.id !== id);
  persist(email, chats);
  return chats;
}

export function findEmptyChat(chats, kind = "deck") {
  return (chats ?? []).find((c) => c.kind === kind && !c.topic && !c.produced) ?? null;
}

export function createChat({ kind = "deck" } = {}) {
  const now = new Date().toISOString();
  return {
    id: (globalThis.crypto?.randomUUID?.() ?? `chat-${Date.now()}-${Math.random().toString(36).slice(2)}`),
    kind,
    title: "New chat",
    topic: "",
    createdAt: now,
    updatedAt: now,
    said: [],              // what was written before the outline, with its files
    plan: null,            // approved outline (title/subtitle/sections/slides)
    deckSlug: null,        // the deck or report this chat produced
    turns: [],             // post-production deck-edit turn log (user/assistant pairs)
  };
}

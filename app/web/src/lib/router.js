
/** The pages of plain reading, the same signed in or not. */
export const READING = ["privacy", "terms", "contact", "docs", "usage", "faq", "accessibility", "news", "install"];

export function parseHash(hash) {
  const parts = String(hash ?? "")
    .replace(/^#/, "")
    .split("/")
    .filter(Boolean);
  const [kind, ...rest] = parts;
  switch (kind) {
    case "deck":
    case "report":
    case "research":
    case "script":
      return rest[0] ? { view: kind, slug: rest[0] } : { view: "chat" };
    case "reset":
    case "verify":
      return { view: kind, token: rest[0] ?? null };
    case "connect":
      return rest[0] ? { view: "connect", token: rest[0] } : { view: "chat" };
    case "themes":
      return { view: "themes" };
    case "tour-themes":
      return { view: "tour-themes" };
    case "home":
      return { view: "home" };
    case "chat":
      return { view: "chat", chatId: rest[0] || null };
    case "projects":
      return { view: "projects" };
    case "project":
      return rest[0] ? { view: "project", projectId: rest[0], history: rest[1] === "history" } : { view: "projects" };
    case "admin":
      return { view: "admin" };
    default:
      return { view: READING.includes(kind) ? kind : "chat" };
  }
}

export function hashFor(view, { slug, chatId, token, projectId, history } = {}) {
  switch (view) {
    case "projects":
      return "#/projects";
    case "project":
      if (!projectId) return "#/projects";
      return history ? `#/project/${projectId}/history` : `#/project/${projectId}`;
    case "deck":
      return slug ? `#/deck/${slug}` : "#/chat";
    case "report":
      return slug ? `#/report/${slug}` : "#/chat";
    case "research":
      return slug ? `#/research/${slug}` : "#/chat";
    case "script":
      return slug ? `#/script/${slug}` : "#/chat";
    case "reset":
    case "verify":
      return token ? `#/${view}/${token}` : "#/chat";
    case "connect":
      return token ? `#/connect/${token}` : "#/chat";
    case "themes":
      return "#/themes";
    case "tour-themes":
      return "#/tour-themes";
    case "home":
      return "#/home";
    case "admin":
      return "#/admin";
    case "chat":
    default:
      return READING.includes(view) ? `#/${view}` : chatId ? `#/chat/${chatId}` : "#/chat";
  }
}

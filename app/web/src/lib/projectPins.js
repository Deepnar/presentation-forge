// Which projects a person keeps at the top, per account in this browser, the
// way their pinned chats are kept. Every list that shows projects hears of a
// change made in another.
const key = (account) => `forge.pins.${String(account ?? "").toLowerCase()}`;
const CHANGED = "forge:projects";

export function pinnedProjects(account) {
  try { const ids = JSON.parse(localStorage.getItem(key(account)) ?? "[]"); return Array.isArray(ids) ? ids.filter((id) => typeof id === "string") : []; }
  catch { return []; }
}

export function pinProject(account, id, on) {
  const rest = pinnedProjects(account).filter((x) => x !== id);
  try { localStorage.setItem(key(account), JSON.stringify(on ? [id, ...rest] : rest)); } catch { /* it stays where it was */ }
  projectsChanged();
}

export const projectsChanged = () => dispatchEvent(new Event(CHANGED));
export function onProjectsChanged(run) { addEventListener(CHANGED, run); return () => removeEventListener(CHANGED, run); }

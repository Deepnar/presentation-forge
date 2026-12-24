// The look a person set as their usual one, on this browser. Nothing is kept
// until they choose, so a new presentation is free to suit its topic.
const KEY = "forge.defaultTheme";
export function usualTheme() { try { return localStorage.getItem(KEY) ?? ""; } catch { return ""; } }
export function setUsualTheme(name) { try { if (name) localStorage.setItem(KEY, name); else localStorage.removeItem(KEY); } catch { /* chosen again next time */ } }
/** A theme the person deleted is not offered to their next presentation. */
export function forgetTheme(name) { if (usualTheme() === name) setUsualTheme(""); }

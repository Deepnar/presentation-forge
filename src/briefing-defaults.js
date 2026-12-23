// What a person filled in for their last deck and will mean for the next:
// who is presenting, the guide, the course, and how they like their slides.
// The topic and everything about it starts empty.
import { getDb } from "./db.js";

const text = (v, max = 160) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const oneOf = (v, list) => (list.includes(v) ? v : undefined);

export function cleanDefaults(raw) {
  const b = raw && typeof raw === "object" ? raw : {};
  const members = (Array.isArray(b.team?.members) ? b.team.members : []).slice(0, 60)
    .map((m) => ({ name: text(m?.name), roll: text(m?.roll, 60), presenting: Boolean(m?.presenting) }))
    .filter((m) => m.name);
  const kept = {
    team: { label: text(b.team?.label), members },
    guide: { name: text(b.guide?.name), designation: text(b.guide?.designation) },
    academic: Object.fromEntries(["subject", "year", "semester", "exam_type"].map((k) => [k, text(b.academic?.[k])])),
    mode: oneOf(b.mode, ["team", "solo"]),
    density: oneOf(b.density, ["sparse", "balanced", "dense"]),
    branding: oneOf(b.branding, ["full", "minimal", "none"]),
    theme: text(b.theme, 80) || undefined,
  };
  return JSON.parse(JSON.stringify(kept));
}

export function briefingDefaults(userId) {
  if (!userId) return null;
  try { return JSON.parse(getDb().prepare("SELECT briefing FROM user_prefs WHERE user_id=?").get(userId)?.briefing ?? "null"); } catch { return null; }
}

export function saveBriefingDefaults(userId, raw) {
  const kept = cleanDefaults(raw);
  getDb().prepare(`
    INSERT INTO user_prefs (user_id, briefing, updated_at) VALUES (?,?,?)
    ON CONFLICT(user_id) DO UPDATE SET briefing=excluded.briefing, updated_at=excluded.updated_at
  `).run(userId, JSON.stringify(kept), new Date().toISOString());
  return kept;
}

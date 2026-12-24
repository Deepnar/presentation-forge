import { atomically, getDb } from "./db.js";
import { AsyncLocalStorage } from "node:async_hooks";

export const DEFAULT_BYOK_DAILY_TOKENS = 500_000;
export const MIN_BYOK_DAILY_TOKENS = 10_000;
export const MAX_BYOK_DAILY_TOKENS = 5_000_000;
export const BYOK_OUTPUT_CAP = 12_000;
export const BYOK_WINDOW_MS = 24 * 60 * 60 * 1000;

const positiveInt = (value) => {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : null;
};

export function defaultByokDailyTokens() {
  return positiveInt(process.env.FORGE_BYOK_DAILY_TOKENS) ?? DEFAULT_BYOK_DAILY_TOKENS;
}

export function byokBudgetFor(userId) {
  if (!userId) return defaultByokDailyTokens();
  const row = getDb().prepare("SELECT byok_daily_tokens FROM user_prefs WHERE user_id=?").get(userId);
  return positiveInt(row?.byok_daily_tokens) ?? defaultByokDailyTokens();
}

export function setByokBudget(userId, value) {
  if (!userId) throw new Error("log in to change your daily limit");
  const n = positiveInt(value);
  if (n == null || n < MIN_BYOK_DAILY_TOKENS || n > MAX_BYOK_DAILY_TOKENS) {
    throw new Error(`dailyTokens must be between ${MIN_BYOK_DAILY_TOKENS.toLocaleString("en-US")} and ${MAX_BYOK_DAILY_TOKENS.toLocaleString("en-US")}`);
  }
  getDb().prepare(`
    INSERT INTO user_prefs (user_id, byok_daily_tokens, updated_at) VALUES (?,?,?)
    ON CONFLICT(user_id) DO UPDATE SET byok_daily_tokens=excluded.byok_daily_tokens, updated_at=excluded.updated_at
  `).run(userId, n, new Date().toISOString());
  return n;
}

export function recordByokCostAcceptance(userId) {
  if (!userId) throw new Error("log in before connecting a key");
  const at = new Date().toISOString();
  getDb().prepare(`
    INSERT INTO user_prefs (user_id, byok_terms_accepted_at, updated_at) VALUES (?,?,?)
    ON CONFLICT(user_id) DO UPDATE SET byok_terms_accepted_at=excluded.byok_terms_accepted_at, updated_at=excluded.updated_at
  `).run(userId, at, at);
  return at;
}

export function byokCostAcceptedAt(userId) {
  if (!userId) return null;
  return getDb().prepare("SELECT byok_terms_accepted_at FROM user_prefs WHERE user_id=?").get(userId)?.byok_terms_accepted_at ?? null;
}

export function byokUsage(userId, { now = Date.now() } = {}) {
  const since = now - BYOK_WINDOW_MS;
  const row = getDb().prepare(
    "SELECT COUNT(*) AS calls, COALESCE(SUM(tokens),0) AS tokens, MIN(created_at) AS oldest FROM byok_events WHERE user_id=? AND created_at>=?",
  ).get(userId, since);
  const byKind = getDb().prepare(
    "SELECT COALESCE(kind,'other') AS kind, SUM(tokens) AS tokens FROM byok_events WHERE user_id=? AND created_at>=? GROUP BY 1 ORDER BY 2 DESC",
  ).all(userId, since).map((r) => ({ kind: r.kind, tokens: Number(r.tokens) }));
  const limit = byokBudgetFor(userId);
  const tokens = Number(row?.tokens) || 0;
  return {
    byKind,
    calls: Number(row?.calls) || 0,
    tokens,
    limit,
    remaining: Math.max(0, limit - tokens),
    resetsAt: new Date(row?.oldest ? Number(row.oldest) + BYOK_WINDOW_MS : now).toISOString(),
  };
}

export class ByokBudgetError extends Error {
  constructor({ used, limit, requested }) {
    super(
      `Your daily limit is reached: ${used.toLocaleString("en-US")} of ${limit.toLocaleString("en-US")} tokens used in the last ` +
      `24 hours, and this may need up to ${requested.toLocaleString("en-US")} more. Raise the limit in your account, or wait for it to free up.`,
    );
    this.name = "ByokBudgetError";
    this.status = 429;
    this.code = "limit";
    this.budget = { used, limit, requested, remaining: Math.max(0, limit - used) };
  }
}

export function reserveByokCall({ userId, provider, tokens, kind = null, now = Date.now() }) {
  if (!userId) return null;
  const amount = Math.max(1, Math.ceil(Number(tokens) || 0));
  const db = getDb();
  return atomically(db, () => {
    const limit = byokBudgetFor(userId);
    const since = now - BYOK_WINDOW_MS;
    const used = Number(db.prepare(
      "SELECT COALESCE(SUM(tokens),0) AS tokens FROM byok_events WHERE user_id=? AND created_at>=?",
    ).get(userId, since)?.tokens) || 0;
    if (used + amount > limit) throw new ByokBudgetError({ used, limit, requested: amount });
    const result = insertByokEvent(db, { userId, provider, tokens: amount, kind, now });
    return { eventId: Number(result.lastInsertRowid), reserved: amount };
  });
}

function insertByokEvent(db, { userId, provider, tokens, kind, now }) {
  return db.prepare(
    "INSERT INTO byok_events (user_id,provider,tokens,kind,created_at) VALUES (?,?,?,?,?)",
  ).run(userId, String(provider || "cloud"), tokens, kind, now);
}

export function settleByokCall(eventId, tokens) {
  if (!eventId) return false;
  const amount = Math.max(1, Math.ceil(Number(tokens) || 0));
  const result = getDb().prepare("UPDATE byok_events SET tokens=? WHERE id=?").run(amount, eventId);
  return result.changes > 0;
}

const runStore = new AsyncLocalStorage();

export function currentByokRun() {
  return runStore.getStore() ?? null;
}

export function runByokWith(run, fn) {
  if (!run?.eventId) return fn();
  return runStore.run(run, fn);
}

export function startByokRun({ userId, provider, estimate, kind = null, allowOverrun = false, now = Date.now() }) {
  if (!userId) return null;
  const amount = Math.max(1, Math.ceil(Number(estimate) || 0));
  const db = getDb();
  return atomically(db, () => {
    const limit = byokBudgetFor(userId);
    const since = now - BYOK_WINDOW_MS;
    const used = Number(db.prepare(
      "SELECT COALESCE(SUM(tokens),0) AS tokens FROM byok_events WHERE user_id=? AND created_at>=?",
    ).get(userId, since)?.tokens) || 0;
    if (used + amount > limit && !allowOverrun) {
      throw new ByokBudgetError({ used, limit, requested: amount });
    }
    const result = insertByokEvent(db, { userId, provider, tokens: amount, kind, now });
    return {
      eventId: Number(result.lastInsertRowid),
      userId,
      reserved: amount,
      overrun: used + amount > limit,
      actual: 0,
      reported: false,
    };
  });
}

export function reportByokRunUsage(run, tokens) {
  if (!run?.eventId) return;
  run.actual += Math.max(0, Number(tokens) || 0);
  run.reported = true;
}

export function settleByokRun(run) {
  if (!run?.eventId) return false;
  // Every request reports what it used, one cut off half-way too; a run that
  // reports none used none, and gives back what was set aside for it.
  return settleByokCall(run.eventId, Math.max(1, Math.ceil(run.actual)));
}

export async function withByokRun({ userId, provider, estimate, kind = null, allowOverrun = false } = {}, fn) {
  const run = startByokRun({ userId, provider, estimate, kind, allowOverrun });
  try {
    return await runByokWith(run, fn);
  } finally {
    settleByokRun(run);
  }
}

export function clearByokUsage(userId) {
  return getDb().prepare("DELETE FROM byok_events WHERE user_id=?").run(userId).changes;
}

export function pruneByokUsage({ now = Date.now() } = {}) {
  return getDb().prepare("DELETE FROM byok_events WHERE created_at<?").run(now - 30 * BYOK_WINDOW_MS).changes;
}

function contentChars(content) {
  if (typeof content === "string") return content.length;
  if (!Array.isArray(content)) return JSON.stringify(content ?? "").length;
  return content.reduce((sum, part) => {
    if (part?.type === "text") return sum + String(part.text ?? "").length;
    if (part?.type === "image_url") return sum + 6_000;
    return sum + JSON.stringify(part ?? "").length;
  }, 0);
}

export function estimateByokInput(body) {
  const messageChars = (body?.messages ?? []).reduce((sum, m) => sum + contentChars(m?.content) + 16, 0);
  const toolChars = body?.tools?.length ? JSON.stringify(body.tools).length : 0;
  return Math.max(1, Math.ceil((messageChars + toolChars) / 4));
}

export function estimateByokReservation(body) {
  return estimateByokInput(body) + Math.max(1, Number(body?.max_tokens) || BYOK_OUTPUT_CAP);
}

export function estimateByokActual(body, output, reportedPrompt = 0, reportedCompletion = 0) {
  const reported = (Number(reportedPrompt) || 0) + (Number(reportedCompletion) || 0);
  if (reported > 0) return reported;
  return estimateByokInput(body) + Math.max(1, Math.ceil(String(output ?? "").length / 4));
}

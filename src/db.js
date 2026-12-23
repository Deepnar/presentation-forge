import { DatabaseSync } from "node:sqlite";
import { mkdirSync, existsSync, readFileSync } from "node:fs";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { CONFIG } from "./paths.js";

const dbPath = () => process.env.FORGE_DB_PATH || path.join(CONFIG, "forge.db");

let db = null;
let initDone = false;

function getDb() {
  if (db) return db;
  const file = dbPath();
  mkdirSync(path.dirname(file), { recursive: true });
  db = new DatabaseSync(file);
  // Separate headless writers may initialize or import concurrently. Bound lock
  // contention before WAL/schema setup as well as later project transactions.
  db.exec("PRAGMA busy_timeout=5000;");
  db.exec("PRAGMA journal_mode=WAL;");
  db.exec("PRAGMA foreign_keys=ON;");
  ensureSchema(db);
  if (!initDone) {
    initDone = true;
    try { migrateJsonIfNeeded(db); } catch {}
  }
  return db;
}

function ensureSchema(d) {
  d.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      password_hash TEXT,
      salt TEXT,
      google_sub TEXT UNIQUE,
      google_email TEXT,
      role TEXT,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
    CREATE INDEX IF NOT EXISTS idx_users_google_sub ON users(google_sub);

    CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      email TEXT NOT NULL,
      created_at TEXT NOT NULL,
      last_used TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_sessions_email ON sessions(email);

    CREATE TABLE IF NOT EXISTS user_keys (
      user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      provider TEXT NOT NULL,
      iv TEXT NOT NULL,
      ciphertext TEXT NOT NULL,
      tag TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS global_keys (
      provider TEXT PRIMARY KEY,
      iv TEXT NOT NULL,
      ciphertext TEXT NOT NULL,
      tag TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS user_prefs (
      user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      routing TEXT,
      byok_daily_tokens INTEGER,
      byok_terms_accepted_at TEXT,
      briefing TEXT,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS user_themes (
      id TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      base TEXT NOT NULL,
      look TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_user_themes_user ON user_themes(user_id, created_at);

    CREATE TABLE IF NOT EXISTS auto_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      event_type TEXT NOT NULL,
      slides INTEGER NOT NULL DEFAULT 0,
      tokens INTEGER NOT NULL DEFAULT 0,
      provider TEXT NOT NULL DEFAULT 'auto',
      created_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_auto_events_user_time ON auto_events(user_id, created_at);

    CREATE TABLE IF NOT EXISTS byok_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      provider TEXT NOT NULL,
      tokens INTEGER NOT NULL,
      kind TEXT,
      created_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_byok_events_user_time ON byok_events(user_id, created_at);

    CREATE TABLE IF NOT EXISTS auth_tokens (
      token_hash TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      email TEXT NOT NULL,
      purpose TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      expires_at INTEGER NOT NULL,
      used_at INTEGER
    );
    CREATE INDEX IF NOT EXISTS idx_auth_tokens_user ON auth_tokens(user_id, purpose);
    CREATE INDEX IF NOT EXISTS idx_auth_tokens_expiry ON auth_tokens(expires_at);
  `);
  addVerifiedColumn(d);
  addPlanColumn(d);
  addLifetimeTokensColumn(d);
  addByokBudgetColumn(d);
  addByokAcceptanceColumn(d);
  addByokKindColumn(d);
  addBriefingColumn(d);
  addConnectionColumns(d);
  renameAutoProviderRows(d);
}

function addConnectionColumns(d) {
  for (const column of ["base_url", "model"]) {
    try {
      d.exec(`ALTER TABLE user_keys ADD COLUMN ${column} TEXT`);
    } catch { /* column already present on a current database */ }
  }
}

function addBriefingColumn(d) {
  try {
    d.exec("ALTER TABLE user_prefs ADD COLUMN briefing TEXT");
  } catch { /* column already present on a current database */ }
}

function addByokKindColumn(d) {
  try {
    d.exec("ALTER TABLE byok_events ADD COLUMN kind TEXT");
  } catch { /* column already present on a current database */ }
}

function addByokBudgetColumn(d) {
  try {
    d.exec("ALTER TABLE user_prefs ADD COLUMN byok_daily_tokens INTEGER");
  } catch { /* column already present on a current database */ }
}

function addByokAcceptanceColumn(d) {
  try {
    d.exec("ALTER TABLE user_prefs ADD COLUMN byok_terms_accepted_at TEXT");
  } catch { /* column already present on a current database */ }
}

function addPlanColumn(d) {
  try {
    d.exec("ALTER TABLE users ADD COLUMN plan TEXT");
  } catch {
    return; // column already present
  }
  d.exec("UPDATE users SET plan = 'free' WHERE plan IS NULL");
}

function addLifetimeTokensColumn(d) {
  try {
    d.exec("ALTER TABLE users ADD COLUMN lifetime_tokens INTEGER NOT NULL DEFAULT 0");
  } catch {
    return; // column already present
  }
  d.exec(`UPDATE users SET lifetime_tokens =
            (SELECT COALESCE(SUM(tokens), 0) FROM auto_events WHERE auto_events.user_id = users.id)`);
}

function renameAutoProviderRows(d) {
  for (const table of ["auto_events", "global_keys"]) {
    try {
      d.exec(`UPDATE ${table} SET provider='auto' WHERE provider='tcet-auto'`);
    } catch { /* table not present on a fresh database */ }
  }
}

function addVerifiedColumn(d) {
  try {
    d.exec("ALTER TABLE users ADD COLUMN verified_at TEXT");
  } catch {
    return; // column already present — nothing to migrate
  }
  d.exec("UPDATE users SET verified_at = created_at WHERE verified_at IS NULL");
}

function migrateJsonIfNeeded(d) {
  const usersFile = path.join(CONFIG, "users.json");
  const sessionsFile = path.join(CONFIG, "sessions.json");
  const hasUsers = d.prepare("SELECT COUNT(*) as c FROM users").get()?.c ?? 0;
  if (hasUsers > 0) return;
  if (!existsSync(usersFile)) return;
  try {
    const raw = readFileSync(usersFile, "utf8");
    const arr = JSON.parse(raw);
    if (!Array.isArray(arr) || !arr.length) return;
    const ins = d.prepare(`INSERT OR IGNORE INTO users (email,name,password_hash,salt,google_sub,role,created_at) VALUES (?,?,?,?,?,?,?)`);
    for (const u of arr) {
      if (!u.email) continue;
      ins.run(
        String(u.email).trim().toLowerCase(),
        String(u.name ?? u.email).trim() || u.email,
        u.hash ?? null,
        u.salt ?? null,
        u.google_sub ?? null,
        u.role ?? null,
        u.createdAt ?? new Date().toISOString()
      );
    }
    if (existsSync(sessionsFile)) {
      const sRaw = readFileSync(sessionsFile, "utf8");
      const sObj = JSON.parse(sRaw);
      if (sObj && typeof sObj === "object") {
        const sIns = d.prepare(`INSERT OR IGNORE INTO sessions (token,user_id,email,created_at,last_used) VALUES (?,?,?,?,?)`);
        for (const [token, sess] of Object.entries(sObj)) {
          if (!sess?.email) continue;
          const user = d.prepare("SELECT id FROM users WHERE email=?").get(String(sess.email).trim().toLowerCase());
          if (!user) continue;
          const ts = sess.createdAt ?? new Date().toISOString();
          sIns.run(token, user.id, String(sess.email).trim().toLowerCase(), ts, ts);
        }
      }
    }
  } catch {}
}

export function setDbPathForTest(p) {
  if (db) { try { db.close(); } catch {} db = null; }
  process.env.FORGE_DB_PATH = p;
  initDone = false;
}

export function closeDb() {
  if (db) { try { db.close(); } catch {} db = null; }
}

/**
 * A synchronous all-or-nothing write on the shared connection. A project save
 * holds its transaction open across awaits, so another request can arrive
 * inside it: a plain BEGIN there fails, and its ROLLBACK would throw away the
 * save. Inside an open transaction this is a savepoint, which can only undo
 * its own work.
 */
export function atomically(d, job) {
  const nested = d.isTransaction;
  d.exec(nested ? "SAVEPOINT atomically" : "BEGIN IMMEDIATE");
  try {
    const result = job();
    d.exec(nested ? "RELEASE atomically" : "COMMIT");
    return result;
  } catch (err) {
    if (d.isTransaction) d.exec(nested ? "ROLLBACK TO atomically; RELEASE atomically" : "ROLLBACK");
    throw err;
  }
}

export { getDb, dbPath };

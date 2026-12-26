// Keys a person makes for another app to work on their presentations with.
// Not a session: a key opens /mcp and nothing else, it is kept as a hash, and
// the person can see when it was last used and take it back.
import { createHash, randomBytes } from "node:crypto";
import { getDb } from "./db.js";

export const KEY_LIMITS = Object.freeze({ perAccount: 10, nameChars: 60 });
const PREFIX = "forge_";
const hashed = (key) => createHash("sha256").update(key).digest("hex");
const refuse = (code, message) => Object.assign(new Error(message), { code });

function table() {
  const d = getDb();
  d.exec(`CREATE TABLE IF NOT EXISTS access_keys (
    id TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    key_hash TEXT UNIQUE NOT NULL,
    hint TEXT NOT NULL,
    created_at TEXT NOT NULL,
    last_used TEXT
  )`);
  return d;
}

const shown = (r) => ({ id: r.id, name: r.name, hint: r.hint, createdAt: r.created_at, lastUsed: r.last_used });

export const listAccessKeys = (userId) => table().prepare("SELECT * FROM access_keys WHERE user_id=? ORDER BY created_at DESC, id").all(userId).map(shown);

/** A new key. Its text is in this answer and nowhere after it. */
export function createAccessKey(userId, name) {
  const called = String(name ?? "").replace(/\s+/g, " ").trim().slice(0, KEY_LIMITS.nameChars) || "My app";
  const d = table();
  if (d.prepare("SELECT COUNT(*) AS n FROM access_keys WHERE user_id=?").get(userId).n >= KEY_LIMITS.perAccount) throw refuse("key-quota", `An account can have ${KEY_LIMITS.perAccount} keys. Remove one first.`);
  const key = PREFIX + randomBytes(32).toString("base64url"), id = randomBytes(8).toString("hex");
  d.prepare("INSERT INTO access_keys (id,user_id,name,key_hash,hint,created_at) VALUES (?,?,?,?,?,?)").run(id, userId, called, hashed(key), key.slice(-4), new Date().toISOString());
  return { ...shown(d.prepare("SELECT * FROM access_keys WHERE id=?").get(id)), key };
}

export const deleteAccessKey = (userId, id) => table().prepare("DELETE FROM access_keys WHERE id=? AND user_id=?").run(String(id), userId).changes > 0;

/** Whose key this is, or null. */
export function accountForAccessKey(key) {
  if (typeof key !== "string" || !/^forge_[\w-]{43}$/.test(key)) return null;
  const d = table();
  const row = d.prepare("SELECT k.id, u.id AS user_id, u.email, u.verified_at FROM access_keys k JOIN users u ON u.id=k.user_id WHERE k.key_hash=?").get(hashed(key));
  if (!row) return null;
  d.prepare("UPDATE access_keys SET last_used=? WHERE id=?").run(new Date().toISOString(), row.id);
  return { userId: row.user_id, email: row.email, verified: Boolean(row.verified_at), keyId: row.id };
}

// Other apps: one address, /mcp, that Claude Code, Cursor, VS Code and any
// other client of the Model Context Protocol can work through, and the keys a
// person makes for them. The work is src/mcp/; this carries it.
import { randomBytes } from "node:crypto";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { answer, statusOf } from "../../src/mcp/protocol.js";
import { callTool, INSTRUCTIONS, TOOLS } from "../../src/mcp/tools.js";
import { accountForAccessKey, createAccessKey, deleteAccessKey, listAccessKeys } from "../../src/access-keys.js";
import { accountForPass, challenge } from "../../src/oauth.js";
import { bearerToken, getUserId, verificationRequired } from "../../src/auth.js";
import { isHosted } from "../../src/cloud.js";
import { runAsAccount } from "../../src/account.js";
import { linkBase } from "../../src/mail.js";
import { requireAuth } from "./auth-routes.js";
import { fail, ok, wrap } from "./http.js";

const INFO = { name: "presentation-forge", title: "Presentation Forge", version: "2.0.0" };
const PER_MINUTE = 60, LINK_MS = 10 * 60 * 1000, MOST_LINKS = 500;

const calls = new Map(); // key id -> when it asked in the last minute
function tooMany(keyId) {
  const now = Date.now(), recent = (calls.get(keyId) ?? []).filter((t) => now - t < 60_000);
  recent.push(now); calls.set(keyId, recent);
  return recent.length > PER_MINUTE;
}

const links = new Map(); // token -> what it hands over, and until when
function handoff(owner, { id, format }) {
  for (const [token, l] of links) if (l.until < Date.now() || links.size >= MOST_LINKS) links.delete(token);
  const token = randomBytes(24).toString("base64url");
  links.set(token, { owner, id, format, until: Date.now() + LINK_MS });
  return token;
}

const keys = (run) => wrap(async (req, res) => {
  const user = await requireAuth(req, res, "log in to connect an app");
  if (!user) return;
  try { ok(res, await run(req, getUserId(user.email))); } catch (err) {
    if (err?.code !== "key-quota") throw err;
    res.status(422).json({ ok: false, error: err.message, code: err.code });
  }
});

export function registerMcpRoutes(app, { withRenderSlot }) {
  app.get("/api/access-keys", keys(async (_req, userId) => ({
    keys: listAccessKeys(userId),
    // An app that starts a program needs one on its own computer, which a
    // container's file is not.
    ...(isHosted() || existsSync("/.dockerenv") ? {} : { program: fileURLToPath(new URL("../../src/mcp/stdio.js", import.meta.url)) }),
  })));
  app.post("/api/access-keys", keys(async (req, userId) => ({ key: createAccessKey(userId, req.body?.name) })));
  app.delete("/api/access-keys/:id", keys(async (req, userId) => ({ removed: deleteAccessKey(userId, req.params.id) })));

  app.get("/api/handoff/:token", withRenderSlot(async (req, res) => {
    const link = links.get(String(req.params.token));
    if (!link || link.until < Date.now()) return fail(res, 404, "This link has run out. Ask for a new one.");
    const { projectDownload } = await import("../../src/projects/downloads.js");
    const out = await projectDownload({ owner: link.owner, id: link.id, format: link.format });
    const base = String(out.title).replace(/[^\w .-]+/g, "").trim().slice(0, 80) || "presentation";
    res.set("Content-Type", out.type);
    res.set("Content-Disposition", `attachment; filename="${base}.${link.format}"`);
    res.set("Cache-Control", "private, no-store");
    res.send(Buffer.from(out.bytes));
  }));

  // Every request stands alone, so there is no stream to open or session to end.
  app.all("/mcp", wrap(async (req, res) => {
    if (req.method !== "POST") return res.status(405).set("Allow", "POST").end();
    // Only a key a person made or a pass they agreed to is taken, never a
    // cookie or a session: another site open in their browser has nothing to
    // send here.
    const token = bearerToken(req.headers.authorization), account = accountForAccessKey(token) ?? accountForPass(token);
    if (!account || (verificationRequired() && !account.verified)) {
      return res.status(401).set("WWW-Authenticate", challenge()).json({ jsonrpc: "2.0", id: null, error: { code: -32000, message: "Sign in to Presentation Forge, or use an access key. Make one in Presentation Forge under Settings, Connected apps." } });
    }
    if (tooMany(account.keyId)) return res.status(429).set("Retry-After", "60").json({ jsonrpc: "2.0", id: req.body?.id ?? null, error: { code: -32000, message: "Too many requests. Wait a minute." } });
    const base = linkBase(), who = {
      email: account.email, userId: account.userId,
      link: (hash) => `${base}/${hash}`,
      handoff: (what) => `${base}/api/handoff/${handoff(account.email, what)}`,
    };
    const server = { info: INFO, instructions: INSTRUCTIONS, tools: TOOLS, call: (name, args) => callTool(name, args, who) };
    const out = await runAsAccount({ email: account.email, userId: account.userId }, () => answer(req.body, server, { headers: (name) => req.headers[name] }));
    if (!out) return res.status(202).end();
    res.set("Cache-Control", "private, no-store").status(statusOf(out)).json(out);
  }));
}

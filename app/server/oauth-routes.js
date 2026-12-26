// The sign-in other apps use (src/oauth.js), and the person's yes or no.
import express from "express";
import { decide, exchange, listGrants, openRequest, registerClient, removeGrant, requestFor, resourceMetadata, serverMetadata } from "../../src/oauth.js";
import { getUserId, verificationRequired } from "../../src/auth.js";
import { linkBase } from "../../src/mail.js";
import { requireAuth } from "./auth-routes.js";
import { fail, ok, wrap } from "./http.js";

const PER_MINUTE = 30;
const hits = new Map();
setInterval(() => hits.clear(), 60_000).unref();
// Opening a request reads an address on the web and registering keeps a row,
// and nobody is signed in yet for either.
function slowly(req, res, next) {
  const ip = req.ip ?? "unknown", n = (hits.get(ip) ?? 0) + 1;
  hits.set(ip, n);
  if (n > PER_MINUTE) return res.status(429).set("Retry-After", "60").json({ error: "temporarily_unavailable", error_description: "Too many requests. Wait a minute." });
  next();
}
const spoken = (run) => wrap(async (req, res) => {
  res.set("Cache-Control", "no-store");
  try { await run(req, res); } catch (err) {
    if (!err?.oauth) throw err;
    res.status(err.oauth === "temporarily_unavailable" ? 503 : 400).json({ error: err.oauth, error_description: err.message });
  }
});
const mine = (run) => wrap(async (req, res) => {
  const user = await requireAuth(req, res, "log in to connect an app");
  if (!user) return;
  if (verificationRequired() && !user.verified) return fail(res, 403, "Confirm your email first, then connect the app.");
  res.set("Cache-Control", "no-store");
  await run(req, res, getUserId(user.email));
});

export function registerOauthRoutes(app) {
  // Asked for with and without the path of what it protects.
  app.get(["/.well-known/oauth-protected-resource", "/.well-known/oauth-protected-resource/mcp"], (_req, res) => res.json(resourceMetadata()));
  app.get("/.well-known/oauth-authorization-server", (_req, res) => res.json(serverMetadata()));

  app.post("/oauth/register", slowly, spoken(async (req, res) => { res.status(201).json(registerClient(req.body)); }));
  app.post("/oauth/token", express.urlencoded({ extended: false, limit: "16kb" }), spoken(async (req, res) => { res.json(exchange(req.body)); }));
  app.get("/oauth/authorize", slowly, wrap(async (req, res) => {
    res.set("Cache-Control", "no-store");
    try {
      const { id, to } = await openRequest(req.query);
      res.redirect(302, to ?? `${linkBase()}/#/connect/${id}`);
    } catch (err) {
      if (!err?.oauth) throw err;
      res.status(400).type("text/plain").send(`${err.message}\n\nGo back to the app and try to connect again.`);
    }
  }));

  app.get("/api/oauth/requests/:id", mine(async (req, res) => {
    const request = requestFor(req.params.id);
    if (!request) return fail(res, 404, "This request has run out. Go back to the app and connect again.");
    ok(res, { request });
  }));
  app.post("/api/oauth/requests/:id", mine(async (req, res, userId) => {
    const to = decide(req.params.id, userId, req.body?.allow === true);
    if (!to) return fail(res, 404, "This request has run out. Go back to the app and connect again.");
    ok(res, { to });
  }));
  app.get("/api/oauth/grants", mine(async (_req, res, userId) => ok(res, { apps: listGrants(userId) })));
  app.delete("/api/oauth/grants/:id", mine(async (req, res, userId) => ok(res, { removed: removeGrant(userId, req.params.id) })));
}


import { bearerToken, getUserId, userForToken } from "../../src/auth.js";
import {
  autoStatus,
  cloudStatus,
  routingPreference,
  setRoutingPreference,
  testAutoConnection,
  isHosted,
} from "../../src/cloud.js";
import { chooseModel, connect, connectionStatus, disconnect } from "../../src/connection.js";
import { PROVIDERS } from "../../src/ai-providers.js";
import {
  byokUsage, recordByokCostAcceptance, setByokBudget,
} from "../../src/byok-budget.js";
import {
  getUsage, lifetimeTokens, limitConfig, planFor, PLANS,
} from "../../src/limits.js";
import { estimateTokens } from "../../src/usage.js";
import { requireAuth, resolveUser } from "./auth-routes.js";
import { fail, ok, wrap } from "./http.js";

const budgetStatus = (userId) => ({
  ...byokUsage(userId),
  typicalDeckEstimate: estimateTokens({ slides: 22, research: true, deck: true }),
});

export function registerAccountRoutes(app) {
  app.get("/api/cloud", wrap(async (req, res) => {
    const user = await resolveUser(req);
    const userId = user ? getUserId(user.email) : null;
    ok(res, {
      cloud: await cloudStatus(userId),
      budget: userId ? budgetStatus(userId) : null,
      keyStorageReady: !isHosted() || Boolean(process.env.FORGE_KEY_PEPPER || process.env.FORGE_KEY),
    });
  }));

  app.put("/api/cloud/budget", wrap(async (req, res) => {
    const user = await requireAuth(req, res, "log in to change your daily limit");
    if (!user) return;
    const userId = getUserId(user.email);
    if (!userId) return fail(res, 404, "no such user");
    setByokBudget(userId, req.body?.dailyTokens);
    ok(res, { budget: budgetStatus(userId) });
  }));

  app.put("/api/cloud/routing", wrap(async (req, res) => {
    const user = await requireAuth(req, res, "log in to change routing");
    if (!user) return;
    const userId = getUserId(user.email);
    await setRoutingPreference(req.body?.route, userId);
    ok(res, { route: await routingPreference(userId) });
  }));

  app.get("/api/auto/status", wrap(async (req, res) => {
    const user = await resolveUser(req);
    ok(res, { auto: await autoStatus(user ? getUserId(user.email) : null), limits: limitConfig() });
  }));

  app.post("/api/auto/test", wrap(async (req, res) => {
    if (!(await requireAuth(req, res, "log in to test the gateway"))) return;
    ok(res, await testAutoConnection());
  }));

  app.get("/api/auto/usage", wrap(async (req, res) => {
    const user = await userForToken(bearerToken(req.headers.authorization));
    if (!user) return fail(res, 401, "log in to see usage");
    const userId = getUserId(user.email);
    if (!userId) return fail(res, 404, "no such user");
    const plan = planFor(userId);
    const limits = limitConfig(plan);
    const usage = getUsage({ userId });
    const spentEver = lifetimeTokens(userId);
    ok(res, {
      usage, limits, plan, planLabel: PLANS[plan]?.label ?? plan,
      trial: limits.lifetimeTokens === Infinity ? null : {
        spent: spentEver,
        cap: limits.lifetimeTokens,
        remaining: Math.max(0, limits.lifetimeTokens - spentEver),
      },
      remaining: {
        windowRequests: Math.max(0, limits.windowRequests - usage.window.requests),
        weeklyRequests: Math.max(0, limits.weeklyRequests - usage.week.requests),
        windowSlides: Math.max(0, limits.windowSlides - usage.window.slides),
        weeklySlides: Math.max(0, limits.weeklySlides - usage.week.slides),
        weeklyTokens: Math.max(0, limits.weeklyTokens - usage.week.tokens),
        lifetimeTokens: limits.lifetimeTokens === Infinity
          ? null
          : Math.max(0, limits.lifetimeTokens - spentEver),
      },
    });
  }));

  // The account's AI connection. A refusal is something the person can act on.
  const connecting = (fn) => wrap(async (req, res) => {
    const user = await requireAuth(req, res, "log in to connect an AI service");
    if (!user) return;
    const userId = getUserId(user.email);
    if (!userId) return fail(res, 404, "no such user");
    try {
      ok(res, { ...(await fn(userId, req.body ?? {})), connection: await connectionStatus(userId, { models: true }) });
    } catch (err) {
      if (!err.expose) throw err;
      res.status(err.status).json({ ok: false, code: err.code, error: err.message });
    }
  });
  app.get("/api/connection", connecting(async () => ({
    providers: PROVIDERS.map(({ id, label, keyPage, keys }) => ({ id, label, keyPage, keys })),
  })));
  app.put("/api/connection", connecting(async (userId, body) => {
    if (body.acceptCosts !== true) {
      throw Object.assign(new Error("Confirm that your provider bills your key and that a spending cap with them is yours to set."), { code: "accept-costs", status: 400, expose: true });
    }
    const made = await connect({ userId, provider: body.provider, baseURL: body.address, key: body.key, model: typeof body.model === "string" ? body.model.trim().slice(0, 200) : null });
    recordByokCostAcceptance(userId);
    await setRoutingPreference("cloud", userId);
    return { warning: made.warning };
  }));
  app.put("/api/connection/model", connecting(async (userId, body) => {
    await chooseModel(userId, String(body.model ?? "").trim());
    return {};
  }));
  app.delete("/api/connection", connecting(async (userId) => {
    disconnect(userId);
    await setRoutingPreference("auto", userId);
    return {};
  }));
}

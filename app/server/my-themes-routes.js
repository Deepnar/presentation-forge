// The signed-in person's own themes — the work is src/my-themes.js; this
// carries it. Bearer only: a cookie never changes an account's themes.
import express from "express";
import { getUserId } from "../../src/auth.js";
import {
  createMyTheme, deleteMyTheme, describeMyTheme, listMyThemes, previewMyTheme, saveLookAsTheme, updateMyTheme,
} from "../../src/my-themes.js";
import { briefingDefaults, saveBriefingDefaults } from "../../src/briefing-defaults.js";
import { listPresets, updatePreset } from "../../src/presets.js";
import { requireAuth } from "./auth-routes.js";
import { fail, ok, wrap } from "./http.js";

const STATUS = {
  "invalid-theme": 422, unreadable: 422, "file-unreadable": 422, "file-unsupported": 422, "no-theme": 422, "no-look": 422,
  "not-found": 404, "theme-quota": 413,
};
const LOGIN = "log in to keep your own themes";

const mine = (fn) => wrap(async (req, res) => {
  const user = await requireAuth(req, res, LOGIN);
  if (!user) return;
  try { await fn(req, res, getUserId(user.email), user); } catch (err) {
    if (!STATUS[err?.code]) throw err;
    res.status(STATUS[err.code]).json({ ok: false, error: err.message, code: err.code });
  }
});
const fields = ({ name, base, colours, fonts } = {}) => ({ name, base, colours, fonts });

export function registerMyThemeRoutes(app) {
  app.get("/api/my-themes", mine(async (_req, res, userId) => {
    ok(res, { themes: await Promise.all(listMyThemes(userId).map(describeMyTheme)) });
  }));

  app.post("/api/my-themes", mine(async (req, res, userId, user) => {
    const { fromProject } = req.body ?? {};
    if (fromProject === undefined) return ok(res.status(201), { theme: await describeMyTheme(await createMyTheme(userId, fields(req.body))) });
    // The look a project already took from a PowerPoint.
    const { projectStore } = await import("../../src/projects/backend.js");
    const store = await projectStore();
    const { doc } = await store.getProject({ owner: user.email, id: String(fromProject) });
    if (!doc) return fail(res, 404, "no such project");
    const look = doc.theme?.look ?? (await store.getProjectIntent({ owner: user.email, id: doc.id })).intent?.look ?? null;
    ok(res.status(201), { theme: await describeMyTheme(await saveLookAsTheme(userId, { name: req.body.name, base: doc.theme?.name, look })) });
  }));

  app.post("/api/my-themes/from-pptx",
    express.raw({ type: () => true, limit: 41 * 1024 * 1024 }),
    mine(async (req, res, userId) => {
      let filename = "My theme.pptx";
      try { filename = decodeURIComponent(String(req.get("X-File-Name") ?? filename)).slice(0, 200) || filename; } catch { /* keep the default */ }
      const { extractLook } = await import("../../src/projects/pptx-look.js");
      const look = await extractLook(Buffer.isBuffer(req.body) ? new Uint8Array(req.body) : new Uint8Array(), filename);
      ok(res.status(201), { theme: await describeMyTheme(await saveLookAsTheme(userId, { look })) });
    }));

  // Two slides in colours and fonts that are not saved yet.
  app.post("/api/my-themes/preview", mine(async (req, res) => {
    ok(res, await previewMyTheme(fields(req.body)));
  }));

  app.put("/api/my-themes/:id", mine(async (req, res, userId) => {
    ok(res, { theme: await describeMyTheme(await updateMyTheme(userId, req.params.id, fields(req.body))) });
  }));

  app.delete("/api/my-themes/:id", mine(async (req, res, userId, user) => {
    const ref = `my:${req.params.id}`;
    if (!deleteMyTheme(userId, req.params.id)) return fail(res, 404, "this theme no longer exists");
    // Nothing the account starts a deck from may go on naming it.
    const briefing = briefingDefaults(userId);
    if (briefing?.theme === ref) saveBriefingDefaults(userId, { ...briefing, theme: "" });
    for (const preset of await listPresets(user.email)) if (preset.theme === ref) await updatePreset(user.email, preset.id, { ...preset, theme: "" });
    ok(res, {});
  }));
}

// Who presents which slide, and a project as a PDF, Markdown or a zip. The
// work is src/projects/presenters.js and downloads.js; this carries it.
import { fail, failure, ok, wrap } from "./http.js";
import { validProjectId } from "../../packages/projects/document.js";
import { projectsAllowed, resolveProjectOwner } from "./v2-projects-routes.js";

const STATUS = { "not-found": 404, "bad-presenters": 422, "bad-format": 404, "export-unsafe": 422, "invalid-document": 422, "no-donor": 409 };

export function registerV2OutputRoutes(app, { withRenderSlot, startSSE }) {
  const gate = (run) => async (req, res) => {
    if (!projectsAllowed()) return fail(res, 403, "project storage is disabled on this host");
    if (!validProjectId(req.params.id)) return fail(res, 400, "invalid project id");
    const who = await resolveProjectOwner(req);
    if (who.denied) return fail(res, 401, "log in to use saved projects");
    try { await run(req, res, { owner: who.owner, admin: who.admin, id: req.params.id }); }
    catch (err) {
      if (!STATUS[err?.code]) throw err;
      res.status(STATUS[err.code]).json({ ok: false, error: err.message, code: err.code });
    }
  };

  app.get("/api/v2/projects/:id/presenters", wrap(gate(async (_req, res, who) => {
    const { projectPresenters } = await import("../../src/projects/presenters.js");
    ok(res, await projectPresenters(who));
  })));

  app.post("/api/v2/projects/:id/presenters", wrap(gate(async (req, res, who) => {
    const { slides = {}, share = null, baseRevision } = req.body ?? {};
    const name = (v) => v === null || (typeof v === "string" && v.length <= 120);
    if (!Number.isInteger(baseRevision) || baseRevision < 0) return fail(res, 422, "baseRevision must be a non-negative integer");
    if (!slides || typeof slides !== "object" || Array.isArray(slides) || !Object.values(slides).every(name)) return fail(res, 422, "slides must map a slide to a name");
    if (share !== null && !(Array.isArray(share) && share.length <= 60 && share.every((n) => typeof n === "string" && name(n)))) return fail(res, 422, "share must be a list of names");
    const { setPresenters } = await import("../../src/projects/presenters.js");
    const out = await setPresenters({ ...who, baseRevision, slides, share });
    if (out.status === "stale") {
      return res.status(409).json({ ok: false, error: `stale project revision: based on ${out.actual}, stored is ${out.expected}`, code: "stale-revision", expectedRevision: out.expected, actualRevision: out.actual });
    }
    ok(res, { project: out.doc });
  })));

  // Drawing the pages takes long enough to be told how it is going.
  app.post("/api/v2/projects/:id/documents/:documentId/pages", withRenderSlot(gate(async (req, res, who) => {
    const { projectReportPages } = await import("../../src/projects/report.js");
    const sse = startSSE(res), ctrl = new AbortController();
    sse.done.catch(() => ctrl.abort());
    try { sse.send("result", { pages: await projectReportPages({ ...who, documentId: String(req.params.documentId), signal: ctrl.signal, onStep: (step) => sse.send("step", { step }) }) }); }
    catch (err) { sse.send("error", { code: err.code ?? null, ...failure(err) }); }
    sse.close();
  })));

  app.get("/api/v2/projects/:id/download/:format", withRenderSlot(gate(async (req, res, who) => {
    const { projectDownload } = await import("../../src/projects/downloads.js");
    const out = await projectDownload({ ...who, format: req.params.format, slide: typeof req.query.slide === "string" ? req.query.slide : null });
    const base = String(out.title).replace(/[^\w .-]+/g, "").trim().slice(0, 80) || "presentation";
    res.set("Content-Type", out.type);
    res.set("Content-Disposition", `attachment; filename="${base}${out.part ? `, ${out.part}` : ""}.${req.params.format}"`);
    res.set("Cache-Control", "private, no-store");
    res.send(Buffer.from(out.bytes));
  })));
}

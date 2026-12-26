
import { deckSchema, typeDescriptions } from "../../src/ai/catalog.js";
import { createDeck, createDeckFromReport, createReport, finalizeDeck, generateFromPlan, resumeGeneration } from "../../src/ai/pipeline.js";
import { modelChoices } from "../../src/ai/ollama.js";
import { isHosted } from "../../src/cloud.js";
import { estimateTokens, meterTotal, newMeter, withMeter } from "../../src/usage.js";
import { settleAuto } from "../../src/limits.js";
import { getUserId } from "../../src/auth.js";
import { withByokRun } from "../../src/byok-budget.js";
import { openQuestions } from "../../packages/brief/brief.js";
import { stagedDocuments, themeChoices, understand } from "../../src/ai/understand.js";
import { briefingDefaults } from "../../src/briefing-defaults.js";
import { failure, ok, wrap } from "./http.js";

const generationRuns = new Map();

export function generationRunInfo(slug) {
  const run = generationRuns.get(slug);
  return {
    active: Boolean(run && !run.finished),
    status: run?.statusData?.status ?? null,
    runId: run?.runId ?? null,
    kind: run?.kind ?? null,
  };
}

export function registerGenerationRoutes(app, {
  withRenderSlot, startSSE, isAutoRoute, reserveAutoOrThrow, settleRequest,
}) {
app.get("/api/types", wrap(async (_req, res) => {
  const schema = await deckSchema();
  const descriptions = await typeDescriptions();
  ok(res, {
    types: schema.definitions.slide.properties.type.enum,
    descriptions,
  });
}));

// What somebody wrote and attached, read once: the brief it makes, and what is
// still worth asking them. Nothing is created here.
app.post("/api/briefing/understand", (req, res) => {
  const sse = startSSE(res);
  const ctrl = new AbortController();
  sse.done.catch(() => ctrl.abort());

  const { documents, before, model, allowOverrun } = req.body ?? {};
  const words = typeof req.body?.words === "string" ? req.body.words.slice(0, 60_000) : "";
  let reservation = null;
  (async () => {
    const userId = getUserId(req.user.email);
    const [attached, themes] = await Promise.all([stagedDocuments(documents), themeChoices(userId)]);
    const chars = Math.min(60_000, words.length + attached.reduce((n, d) => n + d.text.length, 0));
    const estimate = estimateTokens({ slides: 1, excerptChars: chars });
    if (await isAutoRoute(model, req.user.email)) reservation = reserveAutoOrThrow(req.user.email, 0, estimate);
    sse.send("status", { status: "understanding", documents: attached.length });
    const brief = await withByokRun(
      { userId, provider: "cloud", kind: "research", estimate, allowOverrun: allowOverrun === true },
      () => understand({ words, documents: attached, themes, kept: briefingDefaults(userId), before, model, signal: ctrl.signal }),
    );
    sse.send("result", { brief, questions: openQuestions(brief) });
    sse.close();
  })().finally(() => settleRequest(req, reservation)).catch((err) => {
    if (ctrl.signal.aborted) return;
    sse.send("error", failure(err));
    sse.close();
  });
});

app.post("/api/decks", (req, res) => {
  const sse = startSSE(res);
  const ctrl = new AbortController();
  sse.done.catch(() => ctrl.abort());

  const { brief, briefing, sources, readings, research, papers, researchSource, upload, theme, maxSlides, model, identity, slidesPerMember, density, imageSupply, mode, subtopicCount, covers, pictures, level, allowOverrun } = req.body ?? {};
  let reservation = null;
  (async () => {
    if (await isAutoRoute(model, req.user.email)) {
      const upcoming = Number(maxSlides) > 0 ? Number(maxSlides) : 12;
      reservation = reserveAutoOrThrow(req.user.email, 0, estimateTokens({ research: Boolean(research) }));
      settleAuto({ eventId: reservation.eventId, slides: upcoming });
    }
    const parts = Number(subtopicCount) > 0 ? Number(subtopicCount) : 0;
    const r = await withByokRun(
      {
        userId: getUserId(req.user.email),
        provider: "cloud",
        kind: "research",
        estimate: estimateTokens({ slides: 2, research: Boolean(research) }) + parts * estimateTokens({ slides: 1 }),
        allowOverrun: allowOverrun === true,
      },
      () => createDeck({
        brief, briefing, sources, readings, research, papers, researchSource, upload, theme, maxSlides, model, identity, slidesPerMember, density, imageSupply, mode, subtopicCount, covers, pictures, level,
        owner: req.user.email,
        signal: ctrl.signal,
        onProgress: (p) => sse.send("status", p),
      }),
    );
    sse.send("plan", { slug: r.slug, plan: r.plan, stats: r.stats, ...(r.unread ? { unread: r.unread } : {}) });
    sse.close();
  })().finally(() => settleRequest(req, reservation)).catch((err) => {
    if (ctrl.signal.aborted) return;
    sse.send("error", failure(err));
    sse.close();
  });
});
app.get("/api/models", wrap(async (_req, res) => {
  const { models, default: def, cloud, auto, route } = await modelChoices();
  ok(res, { models, default: def, cloud, auto, route, hosted: isHosted() });
}));

app.post("/api/reports", (req, res) => {
  const sse = startSSE(res);
  const ctrl = new AbortController();
  sse.done.catch(() => ctrl.abort());

  const { brief, briefing, sources, readings, research, papers, researchSource, upload, depth, density, level, model, identity, allowOverrun } = req.body ?? {};
  if (!brief?.trim()) {
    sse.send("error", { error: "body must include a `brief`" });
    return sse.close();
  }

  let reservation = null;
  (async () => {
    if (await isAutoRoute(model, req.user.email)) {
      reservation = reserveAutoOrThrow(
        req.user.email, 0,
        estimateTokens({ slides: 8, research: true, depth: depth ?? "full" }),
      );
    }
    const r = await withByokRun(
      {
        userId: getUserId(req.user.email),
        provider: "cloud",
        kind: "report",
        estimate: estimateTokens({ slides: 8, research: true, depth: depth ?? "full" }),
        allowOverrun: allowOverrun === true,
      },
      () => createReport({
        brief, briefing, sources, readings, research, papers, researchSource, upload, depth, density, level, model, identity,
        owner: req.user.email,
        signal: ctrl.signal,
        onProgress: (p) => sse.send("status", p),
      }),
    );
    sse.send("result", {
      slug: r.slug,
      title: r.title,
      sections: r.sections,
      skipped: r.skipped,
      depth: r.depth ?? depth,
      docx: `/api/decks/${r.slug}/download/report.docx`,
    });
    sse.close();
  })().finally(() => settleRequest(req, reservation)).catch((err) => {
    if (ctrl.signal.aborted) return;
    sse.send("error", failure(err));
    sse.close();
  });
});

app.post("/api/decks/:slug/report/deck", (req, res) => {
  const sse = startSSE(res);
  const ctrl = new AbortController();
  sse.done.catch(() => ctrl.abort());

  const { theme, model, allowOverrun } = req.body ?? {};
  let reservation = null;
  (async () => {
    if (await isAutoRoute(model, req.user.email)) {
      reservation = reserveAutoOrThrow(req.user.email, 0, estimateTokens({}));
    }
    const r = await withByokRun(
      {
        userId: getUserId(req.user.email),
        provider: "cloud",
        kind: "research",
        estimate: estimateTokens({ slides: 2 }),
        allowOverrun: allowOverrun === true,
      },
      () => createDeckFromReport({
        slug: req.params.slug, theme, model,
        signal: ctrl.signal,
        onProgress: (p) => sse.send("status", p),
      }),
    );
    sse.send("plan", { slug: r.slug, plan: r.plan, stats: r.stats });
    sse.close();
  })().finally(() => settleRequest(req, reservation)).catch((err) => {
    if (ctrl.signal.aborted) return;
    sse.send("error", failure(err));
    sse.close();
  });
});

function deckRunEstimate(kind, plan) {
  if (kind === "finalize") return estimateTokens({ slides: 6 });
  if (kind === "resume") return estimateTokens({ slides: 8, deck: true });
  return estimateTokens({ slides: plan?.slides?.length ?? 12, deck: true });
}

function startDeckRun({ slug, kind, plan, theme, model, reservation = null, userEmail = null, allowOverrun = false }) {
  const ctrl = new AbortController();
  const run = {
    slug,
    runId: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
    kind,
    plan,
    abort: () => ctrl.abort(),
    statusData: { status: "Queued…" },
    subscribers: new Set(),
    finished: false,
    error: null,
    failure: null,
    result: null,
  };
  generationRuns.set(slug, run);

  const broadcast = (event, data) => {
    if (event === "status") run.statusData = data;
    for (const s of run.subscribers) s.send(event, data);
  };
  const meter = newMeter();
  run.meter = meter;

  // The reservation is part of the run: refused, the run is over and says so,
  // or every later try would join one that never started.
  withMeter(meter, async () => withByokRun(
    {
      userId: userEmail ? getUserId(userEmail) : null,
      provider: "cloud",
      kind: "slides",
      estimate: deckRunEstimate(kind, plan),
      allowOverrun,
    },
    async () => {
    const job = kind === "finalize"
      ? () => finalizeDeck({ slug, theme, model, signal: ctrl.signal, onProgress: (p) => broadcast("status", p) })
      : kind === "resume"
        ? () => resumeGeneration({ slug, theme, model, signal: ctrl.signal, onProgress: (p) => broadcast("status", p) })
        : () => generateFromPlan({ slug, plan, theme, model, signal: ctrl.signal, onProgress: (p) => broadcast("status", p) });
    const r = await job();
    run.result = {
      slug,
      problems: r.problems,
      skipped: r.skipped,
      stats: r.stats,
      // The deck's editor project, or why it has none; the UI opens it.
      ...(r.editor ? { editor: r.editor.projectId
        ? { projectId: r.editor.projectId, fitWarnings: r.editor.fitWarnings.length }
        : { error: r.editor.error, code: r.editor.code } } : {}),
    };
    run.finished = true;
    broadcast("result", run.result);
  })).catch((err) => {
    if (ctrl.signal.aborted) {
      run.error = "Stopped — the deck's progress is preserved; resume from where it left off.";
    } else {
      run.error = err.message;
    }
    run.finished = true;
    run.failure = { ...failure(err), error: run.error };
    broadcast("error", run.failure);
  }).finally(() => {
    if (reservation?.eventId) {
      try {
        settleAuto({ eventId: reservation.eventId, tokens: meterTotal(meter) });
      } catch { /* metering must never break a run's teardown */ }
    }
    for (const s of run.subscribers) s.close();
    run.subscribers.clear();
    setTimeout(() => {
      if (generationRuns.get(slug) === run) generationRuns.delete(slug);
    }, 5 * 60 * 1000).unref();
  });

  return run;
}

function attachToRun(res, run) {
  const sse = startSSE(res);
  const sub = { send: sse.send, close: sse.close };
  run.subscribers.add(sub);
  sse.done.catch(() => run.subscribers.delete(sub));
  if (run.finished) {
    if (run.error) sse.send("error", run.failure);
    else sse.send("result", run.result);
    sse.close();
  } else if (run.statusData) {
    sse.send("status", run.statusData);
  }
  return sse;
}

app.post("/api/decks/:slug/generate", async (req, res) => {
  const { plan, theme, model, resume, allowOverrun } = req.body ?? {};

  const live = generationRuns.get(req.params.slug);
  if (live && !live.finished) {
    attachToRun(res, live);
    return;
  }
  if (!resume && (!plan || !Array.isArray(plan.slides) || !plan.slides.length)) {
    const sse = startSSE(res);
    sse.send("error", { error: "body must include an approved `plan` with slides" });
    return sse.close();
  }
  let reservation = null;
  if (await isAutoRoute(model, req.user.email)) {
    const slides = plan?.slides?.length ?? 0;
    try {
      reservation = reserveAutoOrThrow(req.user.email, slides, estimateTokens({ slides, deck: true }));
    } catch (e) {
      const sse = startSSE(res);
      sse.send("error", failure(e));
      return sse.close();
    }
  }
  startDeckRun({
    slug: req.params.slug,
    kind: resume ? "resume" : "generate",
    plan,
    theme,
    model,
    reservation,
    userEmail: req.user.email,
    allowOverrun: allowOverrun === true,
  });
  attachToRun(res, generationRuns.get(req.params.slug));
});

app.post("/api/decks/:slug/generate/resume", async (req, res) => {
  const live = generationRuns.get(req.params.slug);
  if (live && !live.finished) {
    attachToRun(res, live);
    return;
  }
  const { theme, model, allowOverrun } = req.body ?? {};
  let reservation = null;
  if (await isAutoRoute(model, req.user.email)) {
    try {
      reservation = reserveAutoOrThrow(req.user.email, 0, deckRunEstimate("resume"));
    } catch (e) {
      const sse = startSSE(res);
      sse.send("error", failure(e));
      return sse.close();
    }
  }
  startDeckRun({ slug: req.params.slug, kind: "resume", plan: null, theme, model, reservation, userEmail: req.user.email, allowOverrun: allowOverrun === true });
  attachToRun(res, generationRuns.get(req.params.slug));
});

app.post("/api/decks/:slug/finalize", async (req, res) => {
  const live = generationRuns.get(req.params.slug);
  if (live && !live.finished) {
    attachToRun(res, live);
    return;
  }
  const { theme, model, allowOverrun } = req.body ?? {};
  let reservation = null;
  if (await isAutoRoute(model, req.user.email)) {
    try {
      reservation = reserveAutoOrThrow(req.user.email, 0, estimateTokens({ slides: 6 }));
    } catch (e) {
      const sse = startSSE(res);
      sse.send("error", failure(e));
      return sse.close();
    }
  }
  startDeckRun({ slug: req.params.slug, kind: "finalize", plan: null, theme, model, reservation, userEmail: req.user.email, allowOverrun: allowOverrun === true });
  attachToRun(res, generationRuns.get(req.params.slug));
});

app.post("/api/decks/:slug/generate/stop", wrap(async (req, res) => {
  const run = generationRuns.get(req.params.slug);
  if (run && !run.finished) run.abort();
  ok(res, { stopped: Boolean(run && !run.finished) });
}));

}

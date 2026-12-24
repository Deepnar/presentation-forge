import { createHash } from "node:crypto";

import express from "express";
import { access, mkdir, readFile, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import YAML from "yaml";
import { readCredits, isCitable } from "../../src/credits.js";
import { reportPreview } from "../../src/preview.js";
import { renderReport, validateReport, donorStatus, donorDirForDeck } from "../../src/report.js";
import { DECKS } from "../../src/paths.js";
import { sweepDensity, reportUnavailable } from "../../src/ai/pipeline.js";
import { generateScript } from "../../src/ai/script.js";
import { ingestUpload, PICTURE_EXT, stagePicture, stageUpload, sweepStagedUploads, UPLOAD_MAX_BYTES, UPLOAD_EXT, requireSource } from "../../src/ai/upload.js";
import { firstPage, listPictures, pictureFile } from "../../src/ai/document-pictures.js";
import { generateReport } from "../../src/ai/report.js";
import { researchSummary } from "../../src/ai/research.js";
import { loadIdentity } from "../../src/ai/identity.js";
import { deckFigures } from "../../src/ai/grounding.js";
import { estimateTokens } from "../../src/usage.js";
import { getUserId } from "../../src/auth.js";
import { withByokRun } from "../../src/byok-budget.js";
import { failure, fail, ok, wrap } from "./http.js";

export function sniffImage(buf, ext) {
  if (ext === "png") return buf.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10]));
  if (ext === "jpg" || ext === "jpeg") return buf[0] === 0xff && buf[1] === 0xd8 && buf.at(-2) === 0xff && buf.at(-1) === 0xd9;
  if (ext === "webp") return buf.subarray(0, 4).toString() === "RIFF" && buf.subarray(8, 12).toString() === "WEBP";
  if (ext === "gif") return ["GIF87a", "GIF89a"].includes(buf.subarray(0, 6).toString());
  if (ext === "avif") return buf.subarray(4, 12).toString().includes("ftyp");
  if (ext === "tiff") return ["49492a00", "4d4d002a"].includes(buf.subarray(0, 4).toString("hex"));
  return false;
}

export function registerArtifactRoutes(app, {
  withRenderSlot, startSSE, isAutoRoute, reserveAutoOrThrow, settleRequest,
}) {
app.post("/api/briefing/upload", (req, res, next) => {
  const ext = String(req.headers["x-file-ext"] ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");
  let name = "";
  try { name = decodeURIComponent(String(req.headers["x-file-name"] ?? "")); } catch { name = ""; }
  name = name.replace(/[^\w .()-]/g, "").slice(0, 120);
  const picture = PICTURE_EXT.has(ext);
  if (!picture && !UPLOAD_EXT.has(ext)) {
    return fail(res, 400, `this kind of file cannot be read here: use Word, PDF, text or a picture`);
  }
  express.raw({ type: () => true, limit: UPLOAD_MAX_BYTES })(req, res, (err) => {
    if (err) return fail(res, 413, `file too large — max ${Math.round(UPLOAD_MAX_BYTES / 1024 / 1024)} MB`);
    (async () => {
      try {
        if (picture) return ok(res, await stagePicture(req.body, name));
        // An assignment sheet can be three lines long and still say it all.
        const ingested = requireSource(await ingestUpload(req.body, { name, ext }), 3);
        const [staged, thumb] = await Promise.all([stageUpload(ingested, { bytes: req.body }), ext === "pdf" ? firstPage(req.body).catch(() => null) : null]);
        ok(res, { ...staged, preview: ingested.text.slice(0, 500), ...(thumb ? { thumb } : {}) });
      } catch (err) {
        fail(res, 400, err.message);
      }
    })();
  });
});

sweepStagedUploads().catch(() => {});

app.post("/api/decks/:slug/sweep", (req, res) => {
  const sse = startSSE(res);
  const ctrl = new AbortController();
  sse.done.catch(() => ctrl.abort());

  const { density, theme, model } = req.body ?? {};
  if (!["sparse", "balanced", "dense"].includes(density)) {
    sse.send("error", { error: "density must be one of sparse|balanced|dense" });
    return sse.close();
  }

  let reservation = null;
  (async () => {
    if (await isAutoRoute(model, req.user.email)) {
      reservation = reserveAutoOrThrow(req.user.email, 0, estimateTokens({ slides: 12 }));
    }
    const r = await withByokRun(
      { userId: getUserId(req.user.email), provider: "cloud", kind: "edit", estimate: estimateTokens({ slides: 12 }), allowOverrun: req.body?.allowOverrun === true },
      () => sweepDensity({
        slug: req.params.slug, density, theme, model,
        signal: ctrl.signal,
        onProgress: (p) => sse.send("status", p),
      }),
    );
    sse.send("result", {
      slug: r.slug,
      density: r.density,
      problems: r.problems,
      swept: r.swept,
    });
    sse.close();
  })().finally(() => settleRequest(req, reservation)).catch((err) => {
    if (ctrl.signal.aborted) return;
    sse.send("error", failure(err));
    sse.close();
  });
});

app.post("/api/decks/:slug/script", (req, res) => {
  const sse = startSSE(res);
  const ctrl = new AbortController();
  sse.done.catch(() => ctrl.abort());

  const { index, model } = req.body ?? {};
  let reservation = null;
  (async () => {
    if (await isAutoRoute(model, req.user.email)) {
      reservation = reserveAutoOrThrow(
        req.user.email, 0,
        index != null ? estimateTokens({}) : estimateTokens({ slides: 12 }),
      );
    }
    const r = await withByokRun(
      { userId: getUserId(req.user.email), provider: "cloud", kind: "script", estimate: index != null ? estimateTokens({}) : estimateTokens({ slides: 12 }), allowOverrun: req.body?.allowOverrun === true },
      () => generateScript({
        slug: req.params.slug,
        index: index != null ? Number(index) : null,
        model,
        signal: ctrl.signal,
        onProgress: (p) => sse.send("status", p),
      }),
    );
    sse.send("result", {
      slides: r.slides,
      regenerated: r.regenerated,
      problems: r.problems,
      file: `/api/decks/${req.params.slug}/download/script.md`,
    });
    sse.close();
  })().finally(() => settleRequest(req, reservation)).catch((err) => {
    if (ctrl.signal.aborted) return;
    sse.send("error", failure(err));
    sse.close();
  });
});

app.get("/api/decks/:slug/script", wrap(async (req, res) => {
  const file = path.join(DECKS, req.params.slug, "script.md");
  let markdown = null;
  try {
    markdown = await readFile(file, "utf8");
  } catch { /* no script yet */ }

  if (markdown == null) return ok(res, { exists: false, slides: [] });

  let deck = {};
  try { deck = YAML.parse(await readFile(path.join(DECKS, req.params.slug, "deck.yaml"), "utf8")) ?? {}; } catch { /* legacy */ }
  const deckSlides = deck.slides ?? [];

  const blocks = parseScriptBlocks(markdown);
  const slides = deckSlides.map((s, i) => {
    const raw = blocks.get(i);
    return {
      index: i,
      presenter: s.presenter ?? null,
      type: s.type,
      headline: s.headline ?? s.quote ?? s.title ?? s.type,
      written: Boolean(raw),
      body: raw
        ? raw
            .replace(/^<!-- slide:\d+ -->\s*/, "")
            .replace(/\s*<!-- \/slide:\d+ -->$/, "")
            .replace(/^##[^\n]*\n+\s*_[^\n]*_\s*\n*/m, "") // drop the heading + presenter line; the card shows those from deck.yaml
            .trim()
        : "",
    };
  });
  ok(res, { exists: true, title: deck.title ?? "", slides });
}));

function parseScriptBlocks(markdown) {
  const blocks = new Map();
  const re = /<!-- slide:(\d+) -->([\s\S]*?)<!-- \/slide:\1 -->/g;
  let m;
  while ((m = re.exec(markdown))) blocks.set(Number(m[1]), m[0]);
  return blocks;
}

app.get("/api/decks/:slug/preview/report/thumbs/:file", wrap(async (req, res) => {
  const file = path.join(DECKS, req.params.slug, "out", "report-preview", "thumbs", path.basename(req.params.file));
  try {
    await stat(file);
    res.sendFile(file);
  } catch {
    res.status(404).end();
  }
}));

app.get("/api/decks/:slug/preview/report/:file", wrap(async (req, res) => {
  const file = path.join(DECKS, req.params.slug, "out", "report-preview", path.basename(req.params.file));
  try {
    await stat(file);
    res.sendFile(file);
  } catch {
    res.status(404).end();
  }
}));

app.get("/api/decks/:slug/preview/thumbs/:file", wrap(async (req, res) => {
  const file = path.join(DECKS, req.params.slug, "out", "preview", "thumbs", path.basename(req.params.file));
  try {
    await stat(file);
    res.sendFile(file);
  } catch {
    res.status(404).end();
  }
}));

app.get("/api/decks/:slug/download/:file", wrap(async (req, res) => {
  let file = path.join(DECKS, req.params.slug, "out", path.basename(req.params.file));
  try {
    await stat(file);
  } catch {
    file = path.join(DECKS, req.params.slug, path.basename(req.params.file));
  }
  try {
    await stat(file);
    let title = "";
    try {
      const meta = YAML.parse(await readFile(path.join(DECKS, req.params.slug, "meta.yaml"), "utf8"));
      title = String(meta.title ?? "").trim();
    } catch { /* no meta */ }
    if (!title) {
      try {
        const deck = YAML.parse(await readFile(path.join(DECKS, req.params.slug, "deck.yaml"), "utf8"));
        title = String(deck.title ?? "").trim();
      } catch { /* no deck */ }
    }
    const ext = path.extname(req.params.file);
    const base = path.basename(req.params.file, ext);
    const name = (title || base).replace(/[\\/:*?"<>|]/g, "-").replace(/\s+/g, " ").trim() || base;
    res.setHeader("Content-Disposition", `attachment; filename="${name}${ext}"`);
    res.download(file, `${name}${ext}`);
  } catch {
    res.status(404).end();
  }
}));

app.get("/api/decks/:slug/research", wrap(async (req, res) => {
  const dir = path.join(DECKS, req.params.slug, "research");
  let notes = null;
  try {
    notes = await readFile(path.join(dir, "notes.md"), "utf8");
  } catch { /* no research pass yet */ }

  let sources = [];
  try {
    sources = JSON.parse(await readFile(path.join(dir, "sources.json"), "utf8")) ?? [];
  } catch { /* malformed or missing — the notes may still be valid */ }

  let figures = [];
  try {
    const deck = YAML.parse(await readFile(path.join(DECKS, req.params.slug, "deck.yaml"), "utf8")) ?? {};
    figures = deckFigures(deck);
  } catch { /* no deck — a report-only folder has nothing to verify yet */ }
  const imageCredits = (await readCredits(path.join(DECKS, req.params.slug)))
    .map((c) => ({ ...c, citable: isCitable(c) }));

  ok(res, { exists: notes != null, notes, sources, summary: researchSummary(sources, notes), figures, imageCredits });
}));

// The pictures of the document a deck was made from, for the frames that ask for them.
app.get("/api/decks/:slug/figures", wrap(async (req, res) => {
  const list = await listPictures(path.join(DECKS, req.params.slug, "research"));
  // Named by its content too, so one already on a slide is known to be.
  const hashes = await Promise.all(list.map((p) => readFile(pictureFile(path.join(DECKS, req.params.slug, "research"), p.file)).then((b) => `asset:${createHash("sha256").update(b).digest("hex")}`)));
  ok(res, { figures: list.map((p, i) => ({ ...p, src: hashes[i], url: `/api/decks/${req.params.slug}/preview/figures/${p.file}` })) });
}));

// Under preview/, where a picture tag may use the session cookie.
app.get("/api/decks/:slug/preview/figures/:file", wrap(async (req, res) => {
  const dir = path.join(DECKS, req.params.slug, "research");
  const known = (await listPictures(dir)).find((p) => p.file === req.params.file);
  if (!known) return res.status(404).end();
  res.setHeader("Cache-Control", "private, max-age=3600");
  res.sendFile(pictureFile(dir, known.file));
}));

app.put("/api/decks/:slug/research", wrap(async (req, res) => {
  const { notes, sources } = req.body ?? {};
  if (notes != null && typeof notes !== "string") {
    return fail(res, 400, "notes must be a string");
  }
  if (sources != null && !Array.isArray(sources)) {
    return fail(res, 400, "sources must be an array");
  }

  const dir = path.join(DECKS, req.params.slug, "research");
  await mkdir(dir, { recursive: true });
  if (notes != null) await writeFile(path.join(dir, "notes.md"), notes, "utf8");
  if (sources != null) await writeFile(path.join(dir, "sources.json"), JSON.stringify(sources, null, 2), "utf8");
  ok(res, { exists: true });
}));

app.get("/api/decks/:slug/report", wrap(async (req, res) => {
  const dir = path.join(DECKS, req.params.slug);
  const file = path.join(dir, "report.yaml");
  let report;
  try {
    report = YAML.parse(await readFile(file, "utf8"));
  } catch {
    return fail(res, 404, "no report.yaml saved for this deck");
  }
  let identity = {};
  try {
    identity = await loadIdentity(dir);
  } catch { /* identity may be absent on a bare clone */ }
  let rendered = false;
  try { await access(path.join(dir, "out", "report.docx")); rendered = true; } catch { /* not yet */ }
  ok(res, { report, identity, rendered });
}));

app.put("/api/decks/:slug/report", wrap(async (req, res) => {
  const { report } = req.body ?? {};
  if (!report) return fail(res, 400, "body must include `report`");

  const { ok: valid, errors } = await validateReport(report);
  if (!valid) return res.status(422).json({ ok: false, error: "validation failed", errors });

  const dir = path.join(DECKS, req.params.slug);
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, "report.yaml"), YAML.stringify(report), "utf8");
  ok(res, {});
}));

app.post("/api/decks/:slug/report/render", withRenderSlot(async (req, res) => {
  const reportFile = path.join(DECKS, req.params.slug, "report.yaml");
  let saved = true;
  try { await access(reportFile); } catch { saved = false; }
  if (!saved) {
    return fail(res, 404, "no report.yaml saved for this deck — save report content first");
  }
  const donor = await donorStatus(await donorDirForDeck(path.join(DECKS, req.params.slug)));
  if (!donor.ok) {
    return res.status(503).json({ ok: false, error: reportUnavailable(donor), code: "no_donor" });
  }
  const toc = req.body?.toc !== false;
  const r = await renderReport({ reportFile, toc });
  ok(res, {
    sections: r.sections,
    pages: r.pages,
    problems: r.problems,
    docx: `/api/decks/${req.params.slug}/download/report.docx`,
  });
}));

app.post("/api/decks/:slug/report/preview", withRenderSlot(async (req, res) => {
  const docx = path.join(DECKS, req.params.slug, "out", "report.docx");
  try { await access(docx); } catch {
    return fail(res, 404, "no rendered report — render it first");
  }
  const base = `/api/decks/${req.params.slug}/preview`;
  try {
    const p = await reportPreview(docx);
    ok(res, {
      previewPages: p.pages.map((f) => `${base}/report/${path.basename(f)}`),
      previewThumbs: p.thumbs.map((f) => `${base}/report/thumbs/${path.basename(f)}`),
    });
  } catch (err) {
    fail(res, 500, `report preview failed: ${err.message}`);
  }
}));

app.post("/api/decks/:slug/report/generate", (req, res) => {
  const sse = startSSE(res);
  const ctrl = new AbortController();
  sse.done.catch(() => ctrl.abort());

  const { depth, model, allowOverrun } = req.body ?? {};
  let reservation = null;
  (async () => {
    if (await isAutoRoute(model, req.user.email)) {
      reservation = reserveAutoOrThrow(
        req.user.email, 0,
        estimateTokens({ slides: 8, depth: depth ?? "full" }),
      );
    }
    const r = await withByokRun(
      {
        userId: getUserId(req.user.email),
        provider: "cloud",
        kind: "report",
        estimate: estimateTokens({ slides: 8, depth: depth ?? "full" }),
        allowOverrun: allowOverrun === true,
      },
      () => generateReport({
        slug: req.params.slug,
        depth,
        model,
        signal: ctrl.signal,
        onProgress: (p) => sse.send("status", p),
      }),
    );
    sse.send("result", { sections: r.sections, skipped: r.skipped, depth: r.depth });
    sse.close();
  })().finally(() => settleRequest(req, reservation)).catch((err) => {
    if (ctrl.signal.aborted) return;
    sse.send("error", failure(err));
    sse.close();
  });
});

}

import { useEffect, useState } from "react";
import { api } from "../api.js";
import { Button, Empty, Segmented } from "../components/ui.jsx";
import Making from "../components/Making.jsx";
import { DownloadIcon, MoreIcon, SlidesIcon } from "../components/icons.jsx";
import ActionMenu from "../components/ActionMenu.jsx";
import { progressLabel } from "../lib/progress.js";
import { withBudgetRetry } from "../lib/budget.js";
import { reportWrites } from "../lib/reportWrites.js";
import ReportDocument from "../components/ReportDocument.jsx";
import ProjectPage, { Notice, TextSkeleton, useProject } from "../components/ProjectNav.jsx";

const REPORT_SECTIONS = [
  "Abstract", "Acknowledgement", "Introduction", "Theoretical Background",
  "Application", "Future Scope", "Conclusion", "References",
];

export default function ReportView({ slug, refreshToken, onBack, onPlanReady, onDeckChanged, onNavigate }) {
  const project = useProject(slug, refreshToken);
  const [data, setData] = useState(null);
  const [identity, setIdentity] = useState(null);
  const [depth, setDepth] = useState("full");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [job, setJob] = useState(null);
  const [rendered, setRendered] = useState(false);
  const [preview, setPreview] = useState(null); // { pages, thumbs } after render
  const [previewing, setPreviewing] = useState(false); // the second pass, after the download
  const [notFound, setNotFound] = useState(false);
  const [writing, setWriting] = useState(null); // { status } | null

  useEffect(() => {
    setNotFound(false);
    api.report(slug)
      .then((r) => {
        setData(r.report);
        setIdentity(r.identity ?? {});
        setRendered(r.rendered === true);
      })
      .catch((e) => { setNotFound(e.status === 404); setError(e.message); });
    api.decks().then((r) => {
      const d = r.decks.find((x) => x.slug === slug);
      if (d?.meta?.reportDepth) setDepth(d.meta.reportDepth);
    }).catch(() => {});
  }, [slug, refreshToken]);

  useEffect(() => {
    const run = reportWrites.get(slug);
    if (run && !run.finished) setWriting({ status: run.status });
    const onPatch = (patch) => {
      if (patch.finished) setWriting(null);
      else if (patch.status != null) setWriting((w) => ({ status: patch.status }));
    };
    reportWrites.subscribe(slug, onPatch);
    return () => reportWrites.unsubscribe(slug, onPatch);
  }, [slug]);

  async function renderDoc() {
    setBusy(true);
    setError("");
    setStatus("Making the Word file…");
    try {
      const r = await api.renderReport(slug);
      setRendered(true);
      setStatus("");
      const href = r.docx ?? `/api/decks/${slug}/download/report.docx`;
      const a = document.createElement("a");
      a.href = href;
      a.download = href.split("/").pop();
      document.body.appendChild(a);
      a.click();
      a.remove();

      setPreviewing(true);
      api.reportPreview(slug)
        .then((p) => {
          if (!p.previewPages?.length) return;
          const stamp = Date.now();
          setPreview({
            pages: p.previewPages.map((s) => `${s}?t=${stamp}`),
            thumbs: (p.previewThumbs ?? p.previewPages).map((s) => `${s}?t=${stamp}`),
          });
        })
        .catch(() => { /* the document rendered; only its pictures did not */ })
        .finally(() => setPreviewing(false));
    } catch (err) {
      setError(err.message);
      setStatus("");
    } finally {
      setBusy(false);
    }
  }

  async function generateFromDeck() {
    setBusy(true);
    setError("");
    setStatus("Queued…");
    reportWrites.begin(slug, { abort: () => {}, status: "Queued…" });
    const attempt = (allowOverrun) => {
      const j = api.generateReport(
        slug,
        { depth, allowOverrun },
      {
        status: (p) => {
          const label = progressLabel(p);
          setStatus(label);
          reportWrites.update(slug, { status: label });
        },
        result: () => {
          api.report(slug)
            .then((r) => {
              setData(r.report);
              setIdentity(r.identity ?? {});
              setRendered(r.rendered === true);
              setNotFound(false);
              onDeckChanged?.();
            })
            .catch((e) => setError(e.message));
          setStatus("");
        },
      },
    );
      reportWrites.update(slug, { abort: j.abort });
      setJob(j);
      return j.promise;
    };
    try {
      await withBudgetRetry(attempt);
    } catch (err) {
      setError(err.name === "AbortError" ? "" : err.message);
      setStatus("");
    } finally {
      setBusy(false);
      reportWrites.end(slug);
    }
  }

  async function planDeck() {
    setBusy(true);
    setError("");
    setStatus("Queued…");
    const j = api.planDeckFromReport(
      slug,
      { depth },
      {
        status: (p) => setStatus(progressLabel(p)),
        plan: (d) => onPlanReady(d.plan),
      },
    );
    setJob(j);
    try {
      await j.promise;
    } catch (err) {
      setError(err.name === "AbortError" ? "" : err.message);
      setStatus("");
    } finally {
      setBusy(false);
    }
  }

  async function addSectionAsSlide(name) {
    setBusy(true);
    setError("");
    setStatus("Adding slide…");
    try {
      const d = await api.deck(slug);
      const section = data.content[name];
      const paras = [...(section.paragraphs ?? []), ...(section.entries ?? [])].filter((s) => String(s).trim());
      const slide = {
        type: "bullets",
        headline: name.length > 60 ? name.slice(0, 57) + "…" : name,
        bullets: paras.slice(0, 4),
      };
      await api.saveDeck(slug, { ...d.deck, slides: [...d.deck.slides, slide] }, d.meta);
      onDeckChanged?.();
      setStatus("");
    } catch (err) {
      setError(err.message);
      setStatus("");
    } finally {
      setBusy(false);
    }
  }

  function stop() {
    reportWrites.get(slug)?.abort?.();
    job?.abort();
    setWriting(null);
    setStatus("");
  }

  const acad = identity?.academic ?? {};
  const guide = identity?.guide ?? {};
  const team = identity?.team ?? {};
  const members = team?.members ?? [];

  const at = [acad.subject, acad.year, guide.name && `Guide: ${guide.name}`, team.label].filter(Boolean);
  const loading = !data && !notFound, working = busy || Boolean(writing);
  return (
    <ProjectPage project={project} active="report" onNavigate={onNavigate} onBack={onBack} data-report-view
      actions={data && (
        <>
          <Button variant="primary" data-report-word onClick={renderDoc} disabled={working}><DownloadIcon className="h-4 w-4" /><span className="max-sm:sr-only">Download Word</span></Button>
          <ActionMenu label="More for this report" disabled={working} className="press tap grid h-9 w-9 place-items-center rounded-md text-fg-muted hover:bg-hover hover:text-fg" items={[
            { key: "slides", label: "Make slides from it", icon: SlidesIcon, onSelect: planDeck },
            rendered && { key: "last", label: "Download the last Word file", icon: DownloadIcon, onSelect: () => { location.href = `/api/decks/${slug}/download/report.docx`; } },
          ]}><MoreIcon className="h-[18px] w-[18px]" /></ActionMenu>
        </>
      )}>
      {(status || writing) && <div className="mb-5"><Making kind="page" label={writing?.status ?? status} words={data?.title} onStop={job || writing ? stop : null} /></div>}
      {error && !notFound && <div className="mb-5"><Notice>{error}</Notice></div>}
      {loading && !error && <TextSkeleton />}
      {notFound && !writing && (
        <Empty title="No report yet" hint="It is written from the same research as the slides."
          action={<div className="flex flex-wrap items-center justify-center gap-3">
            <Segmented label="How long" value={depth} onChange={setDepth} options={[{ value: "full", label: "Full" }, { value: "brief", label: "Short" }]} />
            <Button variant="primary" onClick={generateFromDeck} loading={busy}>Write the report</Button>
          </div>} />
      )}
      {data && (
        <ReportDocument report={data} order={REPORT_SECTIONS} facts={[at.join(" · "), members.map((m) => (m.roll ? `${m.name} (${m.roll})` : m.name)).join(", ")]}
          onAdd={project?.deck ? addSectionAsSlide : null} busy={working} />
      )}
      {previewing && <div className="mt-6"><Making kind="page" words={data?.title} label="Drawing the pages. Your Word file is already downloaded." /></div>}
      {preview && (
        <section aria-label="The pages as they print" className="settle mt-10 space-y-6">
          <h2 className="text-title font-semibold text-fg">As it prints</h2>
          {preview.pages.map((src, i) => <img key={src} src={src} alt={`Page ${i + 1}`} loading={i ? "lazy" : undefined} className="w-full rounded-card shadow-[var(--shadow-card)]" />)}
        </section>
      )}
    </ProjectPage>
  );
}

import { useEffect, useState } from "react";
import { api } from "../api.js";
import { Badge, Button, Empty, inputCls } from "../components/ui.jsx";
import ProjectPage, { Notice, TextSkeleton, useProject } from "../components/ProjectNav.jsx";

export default function ResearchView({ slug, refreshToken, onBack, onNavigate }) {
  const project = useProject(slug, refreshToken);
  const [state, setState] = useState({ loading: true, exists: false, notes: "", sources: [], summary: null, figures: [], imageCredits: [] });
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const load = () => {
    setState((s) => ({ ...s, loading: true }));
    setError("");
    api.research(slug)
      .then((r) => setState({
        loading: false, exists: r.exists, notes: r.notes ?? "", sources: r.sources ?? [],
        summary: r.summary ?? null, figures: r.figures ?? [], imageCredits: r.imageCredits ?? [],
      }))
      .catch((err) => { setState((s) => ({ ...s, loading: false })); setError(err.message); });
  };

  useEffect(() => load(), [slug, refreshToken]);

  async function save() {
    setSaving(true);
    setError("");
    try {
      await api.saveResearch(slug, { notes: draft });
      setState((s) => ({ ...s, notes: draft, exists: true }));
      setEditing(false);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  const s = state.summary ?? {}, sources = state.sources;
  const count = (n, one, many = `${one}s`) => n > 0 && `${n} ${n === 1 ? one : many}`;
  const facts = [count(s.total ?? sources.length, "source"), count(s.distinctDomains, "website"), count(s.paperCount, "paper")].filter(Boolean).join(" · ");
  return (
    <ProjectPage project={project} active="research" onNavigate={onNavigate} onBack={onBack} data-research-view>
      {error && <div className="mb-5"><Notice>{error}</Notice></div>}
      {state.loading ? <TextSkeleton /> : !state.exists ? !error && (
        <Empty title="Nothing was looked up for this one" hint="Ask for the web, or attach your own files, when you start the next." />
      ) : (
        <div className="space-y-10">
          <section>
            <div className="mb-3 flex items-baseline justify-between gap-4"><h2 className="text-title font-semibold text-fg">Sources</h2><p className="text-ui text-fg-muted">{facts}</p></div>
            {s.userProvided > 0 && s.userProvided === sources.length ? <Notice tone="plain">Everything here comes from your own files.</Notice>
              : s.distinctDomains > 0 && s.distinctDomains < 3 && <Notice tone="warn">Only {s.distinctDomains === 1 ? "one website stands" : "two websites stand"} behind this. Check the main claims somewhere else too.</Notice>}
            <ul className="source-list">{sources.map((src, i) => <Source key={i} src={src} />)}</ul>
          </section>
          {state.figures.length > 0 && (
            <section>
              <h2 className="mb-3 text-title font-semibold text-fg">Numbers on the slides</h2>
              <ul className="flex flex-wrap gap-2">{state.figures.map((f, i) => <li key={i} className="rounded-full bg-sunken px-3 py-1 text-ui tabular-nums text-fg">{f}</li>)}</ul>
            </section>
          )}
          <section>
            <div className="mb-3 flex items-center justify-between gap-4">
              <h2 className="text-title font-semibold text-fg">Notes</h2>
              {!editing && <Button size="sm" variant="outline" onClick={() => { setDraft(state.notes); setEditing(true); }}>Edit</Button>}
            </div>
            {editing ? (
              <div className="space-y-3">
                <textarea autoFocus aria-label="Notes" value={draft} onChange={(e) => setDraft(e.target.value)} spellCheck={false} className={`${inputCls} h-[60vh] resize-y p-4 leading-relaxed`} />
                <div className="flex justify-end gap-2"><Button onClick={() => setEditing(false)} disabled={saving}>Cancel</Button><Button variant="primary" onClick={save} loading={saving}>Save</Button></div>
              </div>
            ) : <Notes text={state.notes} />}
          </section>
          {state.imageCredits.length > 0 && (
            <section>
              <h2 className="mb-3 text-title font-semibold text-fg">Pictures found for you</h2>
              <ul className="source-list">{state.imageCredits.map((c, i) => (
                <li key={i}>
                  <span className="min-w-0 flex-1">{c.landing ? <a href={c.landing} target="_blank" rel="noreferrer">{c.title || c.query}</a> : c.title || c.query}<small>{[c.creator && `by ${c.creator}`, c.source, c.slide != null && `slide ${c.slide}`].filter(Boolean).join(" · ")}</small></span>
                  <Badge tone={c.attribution_required ? "warn" : "plain"}>{c.licence_url ? <a href={c.licence_url} target="_blank" rel="noreferrer">{c.licence}</a> : c.licence}{c.attribution_required && ", keep the credit"}</Badge>
                </li>
              ))}</ul>
            </section>
          )}
        </div>
      )}
    </ProjectPage>
  );
}

function domainOf(url) {
  try { return new URL(url).hostname.replace(/^www\./, ""); } catch { return ""; }
}

function kindOf(src) {
  if (String(src.kind).toLowerCase() === "user-provided") return "Your file";
  if (String(src.kind).toLowerCase() === "paper" || /arxiv\.org|doi\.org/.test(src.url ?? "")) return "Paper";
  return /\.(edu|ac\.|gov|int)\b|ncbi/i.test(src.url ?? "") ? "Official" : null;
}

function Source({ src }) {
  const kind = kindOf(src);
  return (
    <li>
      <span className="min-w-0 flex-1">
        {src.url ? <a href={src.url} target="_blank" rel="noreferrer">{src.title || src.url}</a> : src.title || "Untitled"}
        {src.url && <small>{domainOf(src.url)}</small>}
      </span>
      {kind && <Badge>{kind}</Badge>}
    </li>
  );
}

const plain = (s) => s.replace(/\*\*(.+?)\*\*/g, "$1").replace(/\*([^*]+)\*/g, "$1").replace(/`([^`]+)`/g, "$1").replace(/[*`]/g, "");
const START = 14;

/** The notes as something to read. They run to thousands of words, so the rest opens when asked for. */
function Notes({ text }) {
  const [all, setAll] = useState(false);
  const blocks = String(text ?? "").split(/\n{2,}/).map((b) => b.trim()).filter(Boolean);
  if (!blocks.length) return <p className="text-sm text-fg-muted">Nothing written.</p>;
  return (
    <div className="document">
      {(all ? blocks : blocks.slice(0, START)).map((block, i) => (/^#{1,3}\s/.test(block)
        ? <h3 key={i}>{plain(block.split("\n")[0].replace(/^#{1,3}\s*/, ""))}</h3>
        : <p key={i}>{plain(block.split("\n").map((l) => l.replace(/^[-*•]\s*/, "").trim()).filter(Boolean).join(" "))}</p>))}
      {!all && blocks.length > START && <Button variant="outline" onClick={() => setAll(true)}>Show all of it</Button>}
    </div>
  );
}

import { useEffect, useMemo, useState } from "react";
import { api } from "../api.js";
import { SearchIcon } from "../components/icons.jsx";
import Footer from "../components/Footer.jsx";
import { CTA } from "../components/landing/parts.jsx";

export default function TourThemes({ onAuth, authed = false }) {
  const [themes, setThemes] = useState(null);
  const [query, setQuery] = useState("");
  useEffect(() => {
    api.themes().then((r) => setThemes(r.themes)).catch(() => setThemes([]));
  }, []);
  const filtered = useMemo(() => {
    if (!themes) return null;
    const q = query.trim().toLowerCase();
    if (!q) return themes;
    return themes.filter((t) => t.label?.toLowerCase().includes(q) || t.name?.toLowerCase().includes(q) || t.summary?.toLowerCase().includes(q));
  }, [themes, query]);

  return (
    <div className="min-h-full">
      <div className="px-5 pb-12 pt-16 sm:px-8 sm:pt-20">
        <div className="mx-auto max-w-7xl">
          <div className="font-mono text-[12px] uppercase tracking-[0.14em] text-ember-ink">
            {themes?.length ?? "\u2014"} themes
          </div>
          <h1 className="mt-4 text-fg">
            <span className="block font-display uppercase leading-[0.92]" style={{ fontSize: "clamp(2.6rem, 8vw, 6.5rem)" }}>Every design.</span>
            <span className="block font-voice italic leading-[1] text-ember-ink" style={{ fontSize: "clamp(2.4rem, 7vw, 5.6rem)" }}>the same words.</span>
          </h1>
          <p className="mt-5 max-w-xl text-[16px] leading-relaxed text-fg-muted">
            Each theme owns its colours, type and layout. Pick one, change it any time, and the
            whole deck is laid out again around what you wrote.
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-3">
            {authed
              ? <CTA onClick={() => { window.location.hash = "#/themes"; }}>Choose your default</CTA>
              : <CTA onClick={() => onAuth?.("register")}>Start free</CTA>}
            <div className="relative w-full max-w-xs">
              <SearchIcon className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-faint" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Editorial, dark, playful"
                aria-label="Search themes"
                className="w-full rounded-pill border border-line-strong bg-panel py-3 pl-10 pr-4 text-[14px] text-fg outline-none placeholder:text-fg-faint focus:border-ember"
              />
            </div>
          </div>
        </div>
      </div>

      {/* gallery — light, full height */}
      <div className="px-5 pb-28 sm:px-8">
        <div className="mx-auto max-w-7xl">
          {themes === null && (
            <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
              {[0, 1, 2, 3, 4, 5].map((i) => <div key={i} className="h-[300px] rounded-2xl bg-sunken skeleton" />)}
            </div>
          )}
          {filtered?.length === 0 && (
            <div className="rounded-2xl border border-line bg-panel p-12 text-center text-fg-muted">
              No themes match “{query.trim()}”.
            </div>
          )}
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3 auto-rows-fr">
            {filtered?.map((t) => (
              <MarketingThemeCard key={t.name} theme={t} onAuth={onAuth} authed={authed} />
            ))}
          </div>
        </div>
      </div>
      <Footer />
    </div>
  );
}

function MarketingThemeCard({ theme, onAuth, authed }) {
  const p = theme.palette;
  const title = theme.surfaces?.title ?? {};
  const [thumbFailed, setThumbFailed] = useState(false);
  const showThumb = Boolean(theme.thumb) && !thumbFailed;

  const body = (
    <>
      {/* 32:9 is the thumbnail's real shape — tools/gallery.mjs composites a
          title and a body slide side by side, each 480x270. Any other ratio
          with object-cover crops both of them, which is how the specimen ended
          up showing half a word from each. */}
      <div className="relative aspect-[32/9] overflow-hidden" style={{ background: title.bg ?? p.ink }}>
        {showThumb && (
          <img
            src={theme.thumb}
            alt={`The ${theme.label} theme, rendered`}
            className="absolute inset-0 h-full w-full object-cover"
            loading="lazy"
            decoding="async"
            onError={() => setThumbFailed(true)}
          />
        )}
      </div>
      <div className="flex flex-1 flex-col border-t border-line p-5">
        <div className="flex items-center justify-between gap-3">
          <div className="text-[17px] font-medium text-fg">{theme.label}</div>
          <div className="flex shrink-0 gap-1" aria-hidden="true">
            {[p.bg, p.ink, p.accent, p.accent_alt].filter(Boolean).slice(0, 4).map((c, i) => (
              <span key={`${c}-${i}`} className="h-3.5 w-3.5 rounded-full ring-1 ring-line" style={{ background: c }} />
            ))}
          </div>
        </div>
        {theme.summary && <p className="mt-1.5 line-clamp-2 text-[14px] leading-relaxed text-fg-muted">{theme.summary}</p>}
      </div>
    </>
  );

  const shell =
    "group flex flex-col overflow-hidden rounded-2xl border border-line bg-panel text-left shadow-[var(--shadow-card)] transition hover:border-line-strong hover:shadow-[var(--shadow-card-hover)]";

  if (!authed) return <div className={shell}>{body}</div>;
  return <a href="#/themes" className={shell}>{body}</a>;
}

import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { api } from "../api.js";
import { SearchIcon } from "../components/icons.jsx";
import Footer from "../components/Footer.jsx";
import { CTA } from "../components/landing/parts.jsx";
import { SceneSlide } from "../components/landing/slides.jsx";
import { ensureDeckFonts } from "../fonts.js";

const luminance = (hex) => {
  const h = String(hex ?? "").replace("#", "");
  if (!/^[0-9a-f]{6}$/i.test(h)) return 1;
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const toneOf = (t) => (luminance(t.palette?.bg) < 0.35 ? "dark" : "light");
const TONES = [["all", "All"], ["light", "Light"], ["dark", "Dark"]];

// The same sample deck compiled in every theme (npm run landing:scenes),
// so a visitor compares designs, not content. A theme whose background is
// painted has no scenes there and shows its rendered picture instead.
function useGallery() {
  const [byName, setByName] = useState(null);
  useEffect(() => {
    let live = true;
    fetch("/api/landing/themes-gallery.json")
      .then((r) => (r.ok ? r.json() : { themes: [] }))
      .then(async (j) => {
        const map = new Map((j.themes ?? []).filter((t) => t.scenes).map((t) => [t.name, t.scenes]));
        await ensureDeckFonts([...map.values()].flat()).catch(() => {});
        if (live) setByName(map);
      })
      .catch(() => { if (live) setByName(new Map()); });
    return () => { live = false; };
  }, []);
  return byName;
}

// One slide of a theme: the compiled scene when there is one, else the
// left half of the rendered picture (a title and a body slide side by side).
function Preview({ theme, scenes, index = 0, label }) {
  if (scenes?.[index]) return <SceneSlide scene={scenes[index]} label={label} />;
  return (
    <div className="relative aspect-video overflow-hidden rounded-[6px] shadow-[var(--shadow-slide)]" style={{ background: theme.surfaces?.title?.bg ?? theme.palette?.bg }}>
      {theme.thumb && <img src={theme.thumb} alt={label ?? ""} loading="lazy" decoding="async" className="absolute inset-y-0 left-0 h-full w-[200%] max-w-none object-cover object-left" style={index ? { transform: "translateX(-50%)" } : undefined} />}
    </div>
  );
}

export default function TourThemes({ onAuth, authed = false }) {
  const [themes, setThemes] = useState(null);
  const [query, setQuery] = useState("");
  const [tone, setTone] = useState("all");
  const [open, setOpen] = useState(null);
  const gallery = useGallery();
  useEffect(() => {
    api.themes().then((r) => setThemes(r.themes)).catch(() => setThemes([]));
  }, []);
  const filtered = useMemo(() => {
    if (!themes) return null;
    const q = query.trim().toLowerCase();
    return themes.filter((t) =>
      (tone === "all" || toneOf(t) === tone) &&
      (!q || t.label?.toLowerCase().includes(q) || t.summary?.toLowerCase().includes(q)));
  }, [themes, query, tone]);
  const choose = () => (authed ? (window.location.hash = "#/themes") : onAuth?.("register"));
  const current = open && themes?.find((t) => t.name === open);

  return (
    <div className="min-h-full">
      <div className="px-5 pb-10 pt-16 sm:px-8 sm:pt-20">
        <div className="mx-auto max-w-7xl">
          <div className="font-mono text-[12px] uppercase tracking-[0.14em] text-ember-ink">
            {themes?.length ?? "—"} themes
          </div>
          <h1 className="mt-4 text-fg">
            <span className="block font-display uppercase leading-[0.92]" style={{ fontSize: "clamp(2.6rem, 8vw, 6.5rem)" }}>Every design.</span>
            <span className="block font-voice italic leading-[1] text-ember-ink" style={{ fontSize: "clamp(2.4rem, 7vw, 5.6rem)" }}>the same words.</span>
          </h1>
          <p className="mt-5 max-w-xl text-[17px] leading-relaxed text-fg-muted">
            Each card is the same four-slide deck, drawn live in that theme. Open one to see every
            slide, its colours and its type. Change it any time; your writing and your edits stay.
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-3">
            <div className="relative w-full max-w-xs">
              <SearchIcon className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-faint" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Editorial, bold, calm"
                aria-label="Search themes"
                className="w-full rounded-pill border border-line-strong bg-panel py-3 pl-10 pr-4 text-[15px] text-fg outline-none placeholder:text-fg-faint focus:border-ember"
              />
            </div>
            <div role="radiogroup" aria-label="Ground" className="flex rounded-pill bg-sunken p-1">
              {TONES.map(([value, label]) => (
                <button key={value} role="radio" aria-checked={tone === value} onClick={() => setTone(value)}
                  className={`rounded-pill px-4 py-2 text-[14px] font-medium transition ${tone === value ? "bg-panel text-fg shadow-[var(--shadow-card)]" : "text-fg-muted hover:text-fg"}`}>
                  {label}
                </button>
              ))}
            </div>
            {filtered && <span className="text-[14px] text-fg-muted">{filtered.length} shown</span>}
          </div>
        </div>
      </div>

      <div className="px-5 pb-28 sm:px-8">
        <div className="mx-auto max-w-7xl">
          {themes === null && (
            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 xl:grid-cols-3">
              {[0, 1, 2, 3, 4, 5].map((i) => <div key={i} className="aspect-[4/3] rounded-2xl bg-sunken skeleton" />)}
            </div>
          )}
          {filtered?.length === 0 && (
            <div className="rounded-2xl border border-line bg-panel p-12 text-center">
              <p className="text-[16px] text-fg-muted">No themes match “{query.trim()}”.</p>
              <button onClick={() => { setQuery(""); setTone("all"); }} className="mt-3 text-[15px] font-medium text-ember-ink underline underline-offset-2">Show every theme</button>
            </div>
          )}
          <ul className="grid grid-cols-1 gap-6 sm:grid-cols-2 xl:grid-cols-3">
            {filtered?.map((t) => (
              <li key={t.name}>
                <button
                  onClick={() => setOpen(t.name)}
                  className="group w-full rounded-2xl border border-line bg-panel p-4 text-left transition hover:border-line-strong hover:shadow-[var(--shadow-card-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ember"
                >
                  <div className="relative">
                    <Preview theme={t} scenes={gallery?.get(t.name)} index={0} label={`The ${t.label} theme`} />
                    <div className="absolute -bottom-3 right-3 w-[42%] transition group-hover:-translate-y-1">
                      <Preview theme={t} scenes={gallery?.get(t.name)} index={gallery?.get(t.name) ? 2 : 1} />
                    </div>
                  </div>
                  <div className="mt-6 flex items-center justify-between gap-3">
                    <span className="text-[17px] font-medium text-fg">{t.label}</span>
                    <span className="flex shrink-0 gap-1" aria-hidden="true">
                      {[t.palette?.bg, t.palette?.ink, t.palette?.accent, t.palette?.accent_alt].filter(Boolean).map((c, i) => (
                        <span key={`${c}-${i}`} className="h-3.5 w-3.5 rounded-full ring-1 ring-line" style={{ background: c }} />
                      ))}
                    </span>
                  </div>
                  {t.summary && <p className="mt-1.5 line-clamp-2 text-[14px] leading-relaxed text-fg-muted">{t.summary}</p>}
                </button>
              </li>
            ))}
          </ul>
        </div>
      </div>
      {current && <ThemeDetail theme={current} scenes={gallery?.get(current.name)} authed={authed} onChoose={choose} onClose={() => setOpen(null)} />}
      <Footer />
    </div>
  );
}

function ThemeDetail({ theme, scenes, authed, onChoose, onClose }) {
  useEffect(() => {
    const onKey = (e) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);
  const p = theme.palette ?? {};
  const swatches = [["Ground", p.bg], ["Text", p.ink], ["Accent", p.accent], ["Second accent", p.accent_alt]].filter(([, c]) => c);
  // Rendered at the document's top level: inside the page's layer the
  // site header, which sits in a higher one, would cover it.
  return createPortal(
    <div className="fade-in fixed inset-0 z-50 grid place-items-center bg-[var(--color-overlay)] p-4 backdrop-blur-md" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div role="dialog" aria-modal="true" aria-labelledby="theme-title" className="fade-in flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-[1.5rem] border border-line bg-base shadow-[var(--shadow-float)]">
        <header className="flex items-start gap-4 px-6 pb-2 pt-6 sm:px-8">
          <div className="min-w-0 flex-1">
            <h2 id="theme-title" className="font-display text-[2.4rem] uppercase leading-none text-fg">{theme.label}</h2>
            {theme.summary && <p className="mt-2 max-w-2xl text-[16px] leading-relaxed text-fg-muted">{theme.summary}</p>}
          </div>
          <button onClick={onClose} aria-label="Close" className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-fg-muted transition hover:bg-hover hover:text-fg">
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M18 6 6 18M6 6l12 12" /></svg>
          </button>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto px-6 pb-6 pt-4 sm:px-8">
          {scenes ? (
            <div className="grid gap-4 sm:grid-cols-2">
              {scenes.map((s, i) => <SceneSlide key={s.id} scene={s} label={`Slide ${i + 1} in the ${theme.label} theme`} />)}
            </div>
          ) : (
            <div className="overflow-hidden rounded-lg shadow-[var(--shadow-slide)]">
              {theme.thumb && <img src={theme.thumb} alt={`A title and a content slide in the ${theme.label} theme`} className="block w-full" />}
            </div>
          )}
          <div className="mt-6 grid gap-4 sm:grid-cols-2">
            <div className="rounded-2xl border border-line bg-panel p-5">
              <div className="text-[15px] font-medium text-fg">Colours</div>
              <ul className="mt-3 space-y-2">
                {swatches.map(([name, c]) => (
                  <li key={name} className="flex items-center gap-3 text-[14px] text-fg-muted">
                    <span className="h-6 w-6 shrink-0 rounded-md ring-1 ring-line" style={{ background: c }} />
                    {name}
                  </li>
                ))}
              </ul>
            </div>
            <div className="rounded-2xl border border-line bg-panel p-5">
              <div className="text-[15px] font-medium text-fg">Type</div>
              <p className="mt-3 text-[14px] text-fg-muted">Headings in</p>
              <p className="text-[22px] leading-tight text-fg" style={{ fontFamily: theme.fonts?.heading }}>{theme.fonts?.heading}</p>
              <p className="mt-3 text-[14px] text-fg-muted">Text in</p>
              <p className="text-[18px] leading-tight text-fg" style={{ fontFamily: theme.fonts?.body }}>{theme.fonts?.body}</p>
            </div>
          </div>
        </div>
        <footer className="flex flex-wrap items-center justify-end gap-3 border-t border-line px-6 py-4 sm:px-8">
          <button onClick={onClose} className="press rounded-pill px-5 py-2.5 text-[15px] font-medium text-fg-muted transition hover:text-fg">Back to themes</button>
          <CTA onClick={onChoose}>{authed ? "Set your default theme" : "Start free"}</CTA>
        </footer>
      </div>
    </div>,
    document.body,
  );
}

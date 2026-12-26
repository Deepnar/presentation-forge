// A theme shown for what it is: the same sample deck drawn in it, its colours
// and its type. Used where a visitor looks through the themes and where the
// person who has an account picks theirs.
import { useEffect, useState } from "react";
import { SceneSlide } from "./landing/slides.jsx";
import { ensureDeckFonts } from "../fonts.js";
import { Segmented } from "./ui.jsx";
import { MoonIcon, SunIcon } from "./icons.jsx";

const luminance = (hex) => {
  const h = String(hex ?? "").replace("#", "");
  if (!/^[0-9a-f]{6}$/i.test(h)) return 1;
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
export const toneOf = (t) => (luminance(t.palette?.bg) < 0.35 ? "dark" : "light");
export const TONES = [["all", "All"], ["light", "Light"], ["dark", "Dark"]];

/** Light or dark: the two versions of one theme. */
export const Ground = ({ value, onChange, ...rest }) => (
  <Segmented label="Light or dark" value={value} onChange={onChange} {...rest}
    options={[{ value: "light", label: "Light", icon: <SunIcon className="h-4 w-4" /> }, { value: "dark", label: "Dark", icon: <MoonIcon className="h-4 w-4" /> }]} />
);

// The same sample deck compiled in every theme (npm run landing:scenes),
// so a visitor compares designs, not content. A theme whose background is
// painted has no scenes there and shows its rendered picture instead.
export function useGallery() {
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
export function Preview({ theme, scenes, index = 0, label }) {
  if (scenes?.[index]) return <SceneSlide scene={scenes[index]} label={label} />;
  return (
    <div className="relative aspect-video overflow-hidden rounded-[6px] shadow-[var(--shadow-slide)]" style={{ background: theme.surfaces?.title?.bg ?? theme.palette?.bg }}>
      {theme.thumb && <img src={theme.thumb} alt={label ?? ""} loading="lazy" decoding="async" className="absolute inset-y-0 left-0 h-full w-[200%] max-w-none object-cover object-left" style={index ? { transform: "translateX(-50%)" } : undefined} />}
    </div>
  );
}

export const Swatches = ({ theme, className = "h-3.5 w-3.5" }) => (
  <span className="flex shrink-0 gap-1" aria-hidden="true">
    {[theme.palette?.bg, theme.palette?.ink, theme.palette?.accent, theme.palette?.accent_alt].filter(Boolean).map((c, i) => (
      <span key={`${c}-${i}`} className={`${className} rounded-full ring-1 ring-line`} style={{ background: c }} />
    ))}
  </span>
);

/** Every slide of the sample, then the colours and the type. */
export function ThemeSheet({ theme, scenes, onPair = null }) {
  const p = theme.palette ?? {};
  const swatches = [["Ground", p.bg], ["Text", p.ink], ["Accent", p.accent], ["Second accent", p.accent_alt]].filter(([, c]) => c);
  return (
    <>
          {theme.pair && onPair && <Ground className="mb-5" value={toneOf(theme)} onChange={() => onPair(theme.pair)} />}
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
              <p className="text-[22px] leading-tight text-fg" style={{ fontFamily: `"${theme.fonts?.heading}"` }}>{theme.fonts?.heading}</p>
              <p className="mt-3 text-[14px] text-fg-muted">Text in</p>
              <p className="text-[18px] leading-tight text-fg" style={{ fontFamily: `"${theme.fonts?.body}"` }}>{theme.fonts?.body}</p>
            </div>
          </div>
    </>
  );
}

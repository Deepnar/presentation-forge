import { useRef } from "react";
import { prefersReducedMotion, useScrollScene } from "../../lib/landingMotion.js";
import { SceneSlide } from "./slides.jsx";

const SLIDE = 2; // the figures slide: it shows a theme's type, colour and rules at once
const STEP = 1.35; // one wipe plus its hold, in timeline seconds
const pad = (n) => String(n).padStart(2, "0");

// Scene 4: the same compiled slide wipes through every showcase theme, a
// line of heat riding the edge of each wipe. The words never change.
export default function ThemeScene({ themes, themeCount, onBrowseThemes }) {
  const ref = useRef(null);
  const n = themes?.length ?? 0;

  useScrollScene(ref, (gsap, _ST, section) => {
    const layers = gsap.utils.toArray("[data-layer]", section);
    const line = section.querySelector("[data-heatline]");
    const name = section.querySelector("[data-theme-name]");
    const count = section.querySelector("[data-theme-count]");
    let shown = 0;
    const show = (i) => {
      if (i === shown) return;
      shown = i;
      name.textContent = themes[i].label;
      count.textContent = `${pad(i + 1)} / ${pad(n)}`;
    };
    gsap.set(layers.slice(1), { clipPath: "inset(100% 0% 0% 0%)" });
    // The label follows the timeline's own playhead, which the scrub eases
    // toward the scroll position after scrolling stops; the scroll trigger's
    // update would leave it on the theme that was showing when it fired.
    const tl = gsap.timeline({
      scrollTrigger: { trigger: section, start: "top top", end: `+=${n * 40}%`, pin: true, scrub: 0.5 },
      onUpdate: () => {
        const t = tl.time();
        show(t < 0.5 ? 0 : Math.min(n - 1, Math.floor((t - 0.5) / STEP) + 1));
      },
    });
    gsap.set(line, { opacity: 0 });
    for (let i = 1; i < n; i++) {
      tl.to(layers[i], { clipPath: "inset(0% 0% 0% 0%)", duration: 1, ease: "power1.inOut" })
        .fromTo(line, { top: "100%", opacity: 1 }, { top: "0%", duration: 1, ease: "power1.inOut", immediateRender: false }, "<")
        .set(line, { opacity: 0 })
        .to({}, { duration: STEP - 1 });
    }
  }, [n]);

  if (!n) return null;
  const reduced = prefersReducedMotion();

  return (
    <section ref={ref} className="relative flex min-h-[100svh] flex-col justify-center px-5 py-16 sm:px-8">
      <div className="mx-auto grid w-full max-w-7xl items-center gap-10 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.6fr)]">
        <div>
          <h2 className="text-fg">
            <span className="block font-display uppercase leading-[0.92]" style={{ fontSize: "clamp(2.4rem, 5.6vw, 5.2rem)" }}>Same words.</span>
            <span className="block font-voice italic leading-[1] text-ember-ink" style={{ fontSize: "clamp(2.3rem, 5.2vw, 4.8rem)" }}>every design.</span>
          </h2>
          <p className="mt-5 max-w-sm text-[16px] leading-relaxed text-fg-muted">
            A theme owns every colour, typeface and position. Change it, and the whole deck is
            laid out again around the same writing.
          </p>
          <button
            onClick={() => onBrowseThemes?.()}
            className="press mt-7 inline-flex items-center gap-2 rounded-pill border border-line-strong bg-panel px-5 py-2.5 text-[14px] font-medium text-fg transition-colors hover:bg-hover"
          >
            {themeCount ? `See all ${themeCount} themes` : "See every theme"}
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h14m0 0-5-5m5 5-5 5" /></svg>
          </button>
        </div>

        {reduced ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {themes.map((t) => (
              <figure key={t.name}>
                <SceneSlide scene={t.scenes[SLIDE]} label={`The figures slide in the ${t.label} theme`} />
                <figcaption className="mt-1.5 text-[13px] text-fg-muted">{t.label}</figcaption>
              </figure>
            ))}
          </div>
        ) : (
          <div>
            <div className="relative aspect-video w-full">
              {themes.map((t, i) => (
                <div key={t.name} data-layer className="absolute inset-0" style={{ zIndex: i }}>
                  <SceneSlide scene={t.scenes[SLIDE]} label={i === 0 ? `The same slide in each theme, starting with ${t.label}` : undefined} />
                </div>
              ))}
              <div data-heatline aria-hidden className="pointer-events-none absolute inset-x-[-2%] z-[60] h-[3px] -translate-y-1/2 rounded-full bg-ember opacity-0 shadow-[0_0_28px_8px_var(--color-ember-glow)]" />
            </div>
            <div className="mt-6 flex items-baseline justify-between gap-4">
              <div data-theme-name className="font-display uppercase leading-none text-fg" style={{ fontSize: "clamp(1.8rem, 4vw, 3.4rem)" }}>{themes[0].label}</div>
              <div data-theme-count className="font-mono text-[14px] text-fg-faint">{`01 / ${pad(n)}`}</div>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

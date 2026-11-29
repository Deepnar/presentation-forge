import { useRef } from "react";
import { useScrollScene } from "../../lib/landingMotion.js";
import { SceneSlide } from "./slides.jsx";

const FILES = [
  { ext: ".pptx", name: "The deck", note: "Native PowerPoint: every box, run and chart stays editable." },
  { ext: ".docx", name: "The report", note: "A matching written report, section by section." },
  { ext: ".docx", name: "The speaker script", note: "What to say on each slide, in your own words." },
];

// Scene 6: the finished deck splits into the three files it leaves with.
export default function ExportScene({ slides }) {
  const ref = useRef(null);

  useScrollScene(ref, (gsap, _ST, section) => {
    const deck = section.querySelector("[data-deck]");
    const cards = gsap.utils.toArray("[data-file]", section);
    // Each card starts tucked behind the deck, read from layout so a
    // re-measure is stable.
    const fromX = (i) => deck.offsetLeft + deck.offsetWidth / 2 - (cards[i].offsetLeft + cards[i].offsetWidth / 2);
    const fromY = (i) => deck.offsetTop + deck.offsetHeight / 2 - (cards[i].offsetTop + cards[i].offsetHeight / 2);
    gsap.timeline({
      defaults: { ease: "power3.out" },
      scrollTrigger: { trigger: section, start: "top top", end: "+=180%", pin: true, scrub: 0.6, invalidateOnRefresh: true },
    })
      .from("[data-export-head] > * > *", { yPercent: 110, duration: 0.6, stagger: 0.1 }, 0)
      .from("[data-deck] > *", { y: 40, opacity: 0, duration: 0.5, stagger: 0.06 }, 0.2)
      .to("[data-deck-glow]", { opacity: 1, duration: 0.4 }, 0.8)
      .from(cards, { x: fromX, y: fromY, scale: 0.4, opacity: 0, rotation: (i) => (i - 1) * 8, duration: 0.9, stagger: 0.15 }, 1)
      .to("[data-deck-glow]", { opacity: 0, duration: 0.5 }, 1.6)
      .to({}, { duration: 0.6 });
  }, [!!slides]);

  return (
    <section ref={ref} className="relative flex min-h-[100svh] flex-col items-center justify-center gap-10 overflow-hidden px-5 py-14 sm:px-8">
      <h2 data-export-head className="text-center text-fg">
        <span className="block overflow-hidden">
          <span className="block font-display uppercase leading-[0.92]" style={{ fontSize: "clamp(2.3rem, 5.6vw, 5rem)" }}>Three files out.</span>
        </span>
        <span className="block overflow-hidden pb-[0.1em]">
          <span className="block font-voice italic leading-[1] text-ember-ink" style={{ fontSize: "clamp(2.1rem, 5vw, 4.4rem)" }}>all of them editable.</span>
        </span>
      </h2>

      <div className="relative w-full max-w-[1000px]">
        <div data-deck className="relative mx-auto aspect-video w-[46%] max-w-[380px] sm:w-[34%]">
          <div data-deck-glow aria-hidden className="absolute -inset-6 rounded-[28px] bg-ember opacity-0 blur-2xl" style={{ background: "var(--color-ember-glow)" }} />
          {slides?.slice(0, 4).map((s, i) => (
            <div key={s.id} className="absolute inset-0" style={{ translate: `${(i - 1.5) * 6}px ${(1.5 - i) * -6}px`, zIndex: i }}>
              <SceneSlide scene={s} />
            </div>
          ))}
        </div>

        <ul className="mt-10 grid gap-3 sm:mt-12 sm:grid-cols-3 sm:gap-5">
          {FILES.map((f) => (
            <li key={f.name} data-file className="relative overflow-hidden rounded-2xl border border-line bg-panel p-5 shadow-[var(--shadow-card)]">
              <div className="font-display text-[34px] uppercase leading-none text-ember-ink sm:text-[40px]">{f.ext}</div>
              <div className="mt-3 text-[16px] font-medium text-fg">{f.name}</div>
              <p className="mt-1 text-[14px] leading-snug text-fg-muted">{f.note}</p>
              <div aria-hidden className="absolute inset-x-0 bottom-0 h-[3px] bg-ember" />
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

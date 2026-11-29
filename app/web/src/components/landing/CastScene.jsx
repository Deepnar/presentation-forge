import { useRef } from "react";
import { useScrollScene } from "../../lib/landingMotion.js";
import { SceneSlide } from "./slides.jsx";

const MARQUEE = "Composed — not templated — ";
// Where each slide lands when the four close into a deck.
const FAN = [
  { rotation: -10, x: -0.42, y: 0.06 },
  { rotation: -3.5, x: -0.14, y: -0.02 },
  { rotation: 3.5, x: 0.14, y: -0.02 },
  { rotation: 10, x: 0.42, y: 0.06 },
];

// Scene 3: each outline card heats to ember, then cools into its real,
// compiled slide; the four close into a fanned deck.
export default function CastScene({ outline, slides }) {
  const ref = useRef(null);

  useScrollScene(ref, (gsap, _ST, section) => {
    const grid = section.querySelector("[data-grid]");
    const items = gsap.utils.toArray("[data-cast]", section);
    // Offsets from each slide's place in the grid to its place in the fan,
    // read from layout (not from transforms) so a re-measure is stable.
    const fanX = (i) => grid.clientWidth / 2 - (items[i].offsetLeft + items[i].offsetWidth / 2) + FAN[i].x * grid.clientWidth * 0.5;
    const fanY = (i) => grid.clientHeight / 2 - (items[i].offsetTop + items[i].offsetHeight / 2) + FAN[i].y * grid.clientHeight;

    gsap.set("[data-face]", { opacity: 1 });
    gsap.set("[data-slide]", { opacity: 0 });
    const tl = gsap.timeline({
      scrollTrigger: { trigger: section, start: "top top", end: "+=300%", pin: true, scrub: 0.6, invalidateOnRefresh: true },
    });
    tl.from("[data-cast-head] > * > *", { yPercent: 110, duration: 0.6, stagger: 0.1, ease: "power3.out" }, 0);
    items.forEach((item, i) => {
      const at = 0.4 + i * 0.35;
      tl.to(item.querySelector("[data-face]"), { borderColor: "var(--color-ember)", boxShadow: "0 0 0 1px var(--color-ember), 0 0 48px 6px var(--color-ember-glow)", duration: 0.35 }, at)
        .to(item.querySelector("[data-heat]"), { opacity: 0.9, duration: 0.3 }, at + 0.2)
        .set(item.querySelector("[data-slide]"), { opacity: 1 }, at + 0.5)
        .set(item.querySelector("[data-face]"), { opacity: 0 }, at + 0.5)
        .to(item.querySelector("[data-heat]"), { opacity: 0, duration: 0.7, ease: "power1.in" }, at + 0.5);
    });
    tl.to(items, {
      x: (i) => fanX(i), y: (i) => fanY(i), rotation: (i) => FAN[i].rotation, scale: 0.92,
      duration: 1, ease: "power3.inOut", stagger: 0.04,
    }, "+=0.3")
      .to({}, { duration: 0.5 });
    // The line of outlined type crosses the whole scene.
    tl.fromTo("[data-marquee]", { xPercent: 0 }, { xPercent: -50, ease: "none", duration: tl.duration() }, 0);
  }, [!!slides]);

  return (
    <section ref={ref} className="relative flex min-h-[100svh] flex-col justify-center gap-10 overflow-hidden px-5 py-16 sm:px-8">
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2 overflow-hidden whitespace-nowrap">
        <div data-marquee className="inline-block font-display uppercase leading-none landing-outline" style={{ fontSize: "clamp(6rem, 22vw, 22rem)" }}>
          {MARQUEE.repeat(4)}
        </div>
      </div>

      <h2 data-cast-head className="relative mx-auto max-w-5xl text-center text-fg">
        <span className="block overflow-hidden">
          <span className="block font-display uppercase leading-[0.92]" style={{ fontSize: "clamp(2.4rem, 6.4vw, 5.8rem)" }}>Every slide,</span>
        </span>
        <span className="block overflow-hidden pb-[0.1em]">
          <span className="block font-voice italic leading-[1] text-ember-ink" style={{ fontSize: "clamp(2.3rem, 6vw, 5.4rem)" }}>composed for what it says.</span>
        </span>
      </h2>

      <div data-grid className="relative mx-auto grid w-full max-w-[min(860px,calc((100svh-330px)*1.78))] grid-cols-2 gap-3 sm:gap-5">
        {outline?.map((item, i) => (
          <div key={i} data-cast className="relative aspect-video">
            <div data-slide className="absolute inset-0">
              {slides?.[i] && <SceneSlide scene={slides[i]} label={`Slide ${i + 1}: ${item.headline}`} />}
            </div>
            <div data-face aria-hidden className="absolute inset-0 flex flex-col justify-end rounded-[6px] border-2 border-line bg-panel p-3 opacity-0 sm:p-5">
              <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-fg-faint sm:text-[11.5px]">{item.kind}</span>
              <span className="mt-1 text-[13px] font-medium leading-snug text-fg sm:text-[18px]">{item.headline}</span>
            </div>
            <div data-heat aria-hidden className="pointer-events-none absolute inset-0 rounded-[6px] opacity-0" style={{ background: "linear-gradient(90deg, #FFB547 0%, var(--color-ember) 45%, #7A2A0E 100%)", mixBlendMode: "multiply" }} />
          </div>
        ))}
      </div>
    </section>
  );
}

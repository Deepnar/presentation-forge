import { useRef } from "react";
import { useScrollScene } from "../../lib/landingMotion.js";
import { SceneSlide } from "./slides.jsx";
import { CTA } from "./parts.jsx";

// Three slides fanned under the headline, as if just drawn from the fire.
// Placed as fractions of the fan's own box, so the fan keeps its shape at
// any width instead of spilling past the edge of a narrow window.
const FAN = [
  { left: "3%", top: "16%", rotate: "-8deg" },
  { left: "32%", top: "0%", rotate: "0deg" },
  { left: "61%", top: "16%", rotate: "8deg" },
];

export default function Hero({ slides, start, startLabel, onBrowseThemes }) {
  const ref = useRef(null);

  // The entrance: each line rises out of its own mask, in about a second.
  useScrollScene(ref, (gsap) => {
    gsap.from("[data-rise]", { yPercent: 115, duration: 1.1, ease: "expo.out", stagger: 0.09 });
    gsap.from("[data-fade]", { opacity: 0, y: 18, duration: 0.9, ease: "power3.out", delay: 0.35, stagger: 0.07 });
    // Scrolling away pulls the two lines apart.
    gsap.timeline({ scrollTrigger: { trigger: ref.current, start: "top top", end: "bottom top", scrub: true } })
      .to("[data-line=a]", { xPercent: -16, ease: "none" }, 0)
      .to("[data-line=b]", { xPercent: 12, ease: "none" }, 0);
  }, []);

  useScrollScene(ref, (gsap, _ST, section) => {
    // The fan leans toward a mouse pointer; touch has none to follow.
    if (window.matchMedia("(pointer: fine)").matches) {
      const tilt = section.querySelector("[data-tilt]");
      gsap.set(tilt, { transformPerspective: 1400 });
      const rx = gsap.quickTo(tilt, "rotationX", { duration: 0.8, ease: "power3.out" });
      const ry = gsap.quickTo(tilt, "rotationY", { duration: 0.8, ease: "power3.out" });
      const move = (e) => {
        const r = section.getBoundingClientRect();
        ry(((e.clientX - r.left) / r.width - 0.5) * 12);
        rx(((e.clientY - r.top) / r.height - 0.5) * -8);
      };
      const leave = () => { rx(0); ry(0); };
      section.addEventListener("pointermove", move);
      section.addEventListener("pointerleave", leave);
      // The context reverts tweens, not listeners.
      return () => { section.removeEventListener("pointermove", move); section.removeEventListener("pointerleave", leave); };
    }
  }, [!!slides]);

  useScrollScene(ref, (gsap) => {
    gsap.from("[data-tilt] > *", { y: 220, opacity: 0, duration: 1.3, ease: "expo.out", delay: 0.2, stagger: 0.1 });
    gsap.to("[data-fan]", {
      y: -140, scale: 1.06, ease: "none",
      scrollTrigger: { trigger: ref.current, start: "top top", end: "bottom top", scrub: true },
    });
  }, [!!slides]);

  return (
    // Full height only in landscape: in a tall, narrow window it left a
    // screen of empty paper between the words and the slides.
    <section ref={ref} className="relative flex flex-col overflow-hidden px-5 pt-[10vh] landscape:min-h-[100svh] sm:px-8">
      <div className="mx-auto w-full max-w-7xl">
        <h1 className="text-fg">
          <span data-line="a" className="block overflow-hidden pb-[0.04em]">
            <span data-rise className="block font-display uppercase leading-[0.9] tracking-[0.005em]" style={{ fontSize: "clamp(3.2rem, 11.2vw, 11.5rem)" }}>
              Bring the topic.
            </span>
          </span>
          <span data-line="b" className="block overflow-hidden pb-[0.12em] text-right">
            <span data-rise className="block font-voice italic leading-[0.95] text-ember-ink" style={{ fontSize: "clamp(2.9rem, 9.6vw, 10rem)" }}>
              leave with the deck.
            </span>
          </span>
        </h1>
        <div className="mt-8 flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
          <p data-fade className="max-w-md text-[17px] leading-relaxed text-fg-muted">
            Forge reads around your subject, plans the deck with you, then writes and designs every
            slide. You get a deck and its report, both yours to edit.
          </p>
          <div data-fade className="flex flex-wrap gap-3">
            <CTA onClick={start}>{startLabel}</CTA>
            <CTA variant="secondary" onClick={onBrowseThemes}>See the themes</CTA>
          </div>
        </div>
      </div>

      <div className="flex flex-1 items-center justify-center pb-12 pt-14">
        <div data-fan aria-hidden className="pointer-events-none relative aspect-[100/30] w-full max-w-[1180px]">
          <div data-tilt className="absolute inset-0">
            {slides?.slice(0, 3).map((scene, i) => (
              <div
                key={scene.id}
                className="absolute w-[36%]"
                style={{ left: FAN[i].left, top: FAN[i].top, rotate: FAN[i].rotate, zIndex: i === 1 ? 2 : 1 }}
              >
                <SceneSlide scene={scene} />
                {/* The fresh edge: still hot where it left the fire. */}
                <div className="absolute inset-x-0 -bottom-px h-[5px] rounded-b-[6px] bg-ember shadow-[0_0_24px_6px_var(--color-ember-glow)]" />
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

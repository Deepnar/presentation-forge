import { useRef } from "react";
import { useScrollScene } from "../../lib/landingMotion.js";

// Scene 1–2: a topic types itself, breaks into the outline, and waits for
// the person's approval. Pinned; the scroll is the playhead.
export default function PlanScene({ topic, outline }) {
  const ref = useRef(null);

  useScrollScene(ref, (gsap, _ST, section) => {
    const typed = section.querySelector("[data-typed]");
    const prompt = section.querySelector("[data-prompt]");
    const check = section.querySelector("[data-check] path");
    const length = check.getTotalLength();
    // Where the prompt sits before the outline exists: the middle of the
    // screen. offsetTop ignores transforms, so a re-measure is stable.
    const toCentre = () => section.clientHeight / 2 - (prompt.offsetTop + prompt.offsetHeight / 2);
    const counter = { n: 0 };
    typed.textContent = "";

    gsap.timeline({
      defaults: { ease: "power2.inOut" },
      scrollTrigger: { trigger: section, start: "top top", end: "+=260%", pin: true, scrub: 0.6, invalidateOnRefresh: true },
    })
      .set(prompt, { y: toCentre })
      .to(counter, {
        n: topic.length, duration: 1.4, ease: "none",
        onUpdate: () => { typed.textContent = topic.slice(0, Math.round(counter.n)); },
      })
      .to(prompt, { y: 0, duration: 0.8 }, "+=0.2")
      .from("[data-card]", { opacity: 0, y: -140, scale: 0.6, duration: 0.8, stagger: 0.14, ease: "power3.out" }, "<0.25")
      .from("[data-step='2']", { opacity: 0.25, duration: 0.3 }, ">-0.2")
      .to("[data-step='1']", { opacity: 0.25, duration: 0.3 }, "<")
      // Hidden until it draws: a round cap at offset zero length is a dot.
      .fromTo(check, { strokeDashoffset: length, opacity: 0 }, { strokeDashoffset: 0, opacity: 1, duration: 0.7, ease: "power1.out" })
      .from("[data-approve]", { opacity: 0, y: 24, duration: 0.6 }, "<0.15")
      .to("[data-card]", { borderColor: "var(--color-ember)", duration: 0.4, stagger: 0.06 }, "<")
      .to({}, { duration: 0.6 });
    gsap.set(check, { strokeDasharray: length });
  }, [topic, outline?.length]);

  return (
    <section ref={ref} className="relative flex min-h-[100svh] flex-col items-center justify-center gap-7 px-5 py-16 sm:px-8">
      <div className="flex gap-4 whitespace-nowrap font-mono text-[11px] uppercase tracking-[0.12em] sm:gap-6 sm:text-[13px] sm:tracking-[0.14em]">
        <span data-step="1" className="text-fg">01 · Type a topic</span>
        <span data-step="2" className="text-fg">02 · Approve the plan</span>
      </div>

      <div data-prompt className="w-full max-w-[680px] rounded-2xl border border-line bg-panel p-4 shadow-[var(--shadow-float)] sm:p-5">
        <div className="flex items-center gap-3">
          <p className="min-h-[1.5em] flex-1 text-[18px] text-fg sm:text-[20px]">
            <span data-typed>{topic}</span>
            <span aria-hidden className="landing-caret" />
          </p>
          <span aria-hidden className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-ember text-on-ember">
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 19V5m0 0-6 6m6-6 6 6" /></svg>
          </span>
        </div>
      </div>

      <ol className="grid w-full max-w-[880px] gap-3 sm:grid-cols-2">
        {outline?.map((item, i) => (
          <li key={i} data-card className="flex items-baseline gap-4 rounded-xl border-2 border-line bg-panel px-5 py-4">
            <span className="font-display text-[28px] leading-none text-fg-faint">{String(i + 1).padStart(2, "0")}</span>
            <span className="min-w-0">
              <span className="block font-mono text-[11.5px] uppercase tracking-[0.12em] text-fg-faint">{item.kind}</span>
              <span className="mt-1 block text-[17px] font-medium text-fg">{item.headline}</span>
            </span>
          </li>
        ))}
      </ol>

      <div className="flex items-center gap-5">
        <svg data-check aria-hidden viewBox="0 0 64 64" className="h-14 w-14 shrink-0 sm:h-16 sm:w-16">
          <path d="M10 34 L26 49 L54 16" fill="none" stroke="var(--color-ember)" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        <p data-approve className="font-display uppercase leading-[0.95] text-fg" style={{ fontSize: "clamp(1.9rem, 4.6vw, 3.6rem)" }}>
          Nothing is written<br />until <span className="font-voice normal-case italic text-ember-ink">you</span> approve.
        </p>
      </div>
    </section>
  );
}

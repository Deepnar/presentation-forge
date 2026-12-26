import { useLayoutEffect, useRef, useState } from "react";
import gsap from "gsap";
import InstallSteps, { ORDER, thisSystem } from "../InstallSteps.jsx";
import { prefersReducedMotion, useScrollScene } from "../../lib/landingMotion.js";

// Air above and below the steps while the section holds: py-10, in pixels.
const ROOM = 40 * 2;

// Where the public page leads: the trial shows Forge, this gets it. The
// section holds while the scroll goes through the three systems.
export default function InstallScene() {
  const ref = useRef(null), inner = useRef(null), held = useRef(null), shown = useRef(null);
  const [on, setOn] = useState(thisSystem);
  // Held only where all of it can be seen at once. On a phone the steps are
  // taller than the screen, and a held section would hide the last of them.
  const [fits, setFits] = useState(false);

  useLayoutEffect(() => {
    // The systems differ by a line or two. The tallest seen at this width
    // decides, or the section would let go halfway through.
    let width = 0, tallest = 0;
    const measure = () => {
      if (width !== window.innerWidth) { width = window.innerWidth; tallest = 0; }
      tallest = Math.max(tallest, inner.current.offsetHeight);
      setFits(tallest + ROOM <= window.innerHeight);
    };
    const watch = new ResizeObserver(measure);
    watch.observe(inner.current);
    window.addEventListener("resize", measure);
    return () => { watch.disconnect(); window.removeEventListener("resize", measure); };
  }, []);

  useScrollScene(ref, (_gsap, ScrollTrigger, section) => {
    if (!fits) return undefined;
    const follow = (self) => setOn(ORDER[Math.min(ORDER.length - 1, Math.floor(self.progress * ORDER.length))]);
    held.current = ScrollTrigger.create({ trigger: section, start: "top top", end: "+=240%", pin: true, onUpdate: follow, onRefresh: follow });
    return () => { held.current = null; };
  }, [fits]);

  useLayoutEffect(() => {
    const first = shown.current === null;
    if (shown.current === on) return;
    shown.current = on;
    if (first || prefersReducedMotion()) return;
    gsap.fromTo(inner.current.querySelectorAll("li"), { opacity: 0, y: 16 }, { opacity: 1, y: 0, duration: 0.45, ease: "power3.out", stagger: 0.05, overwrite: true, clearProps: "opacity,transform" });
  }, [on]);

  // A choice made by hand moves the page to that system's place, or the next
  // turn of the wheel would undo it.
  const choose = (value) => {
    setOn(value);
    const pin = held.current;
    if (pin) window.scrollTo({ top: pin.start + ((ORDER.indexOf(value) + 0.5) / ORDER.length) * (pin.end - pin.start), behavior: "instant" });
  };

  return (
    <section ref={ref} id="get" className={`flex items-center px-5 sm:px-8 ${fits ? "min-h-[100svh] py-10" : "py-28"}`}>
      <div ref={inner} className="mx-auto grid w-full max-w-7xl grid-cols-[minmax(0,1fr)] gap-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] lg:gap-20">
        <div>
          <h2 className="font-display uppercase leading-[0.92] text-fg" style={{ fontSize: "clamp(2.6rem, 7vw, 6rem)" }}>Run it <span className="block text-ember-ink">yourself.</span></h2>
          <p className="mt-6 max-w-md text-[18px] leading-relaxed text-fg-muted">The trial shows how Forge works. To make decks on your own subjects, run it on your own computer: free, open source, and your work stays with you.</p>
        </div>
        <InstallSteps on={on} onChange={choose} />
      </div>
    </section>
  );
}

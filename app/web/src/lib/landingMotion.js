// The landing page's motion: weighted smooth scrolling (Lenis) and scroll
// timelines (GSAP ScrollTrigger), driven from one ticker so both agree on
// where the page is. Every scene's markup is authored in its finished,
// readable state; motion only sets the starting states, so a visitor with
// reduced motion, or a script that never runs, still gets the whole story.
import { useLayoutEffect } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";
import "lenis/dist/lenis.css";

gsap.registerPlugin(ScrollTrigger);

export const prefersReducedMotion = () =>
  typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export function useSmoothScroll() {
  useLayoutEffect(() => {
    if (prefersReducedMotion()) return;
    const lenis = new Lenis({ duration: 1.15, smoothWheel: true });
    lenis.on("scroll", ScrollTrigger.update);
    const tick = (time) => lenis.raf(time * 1000);
    gsap.ticker.add(tick);
    gsap.ticker.lagSmoothing(0);
    return () => {
      gsap.ticker.remove(tick);
      gsap.ticker.lagSmoothing(500, 33);
      lenis.destroy();
    };
  }, []);
}

// `build(gsap)` runs inside a GSAP context scoped to `ref`, only when motion
// is allowed, and is reverted (start states and pins undone) on unmount or
// when `deps` change. Selectors inside it are scoped to the section.
export function useScrollScene(ref, build, deps = []) {
  useLayoutEffect(() => {
    if (!ref.current || prefersReducedMotion()) return;
    const ctx = gsap.context(() => build(gsap, ScrollTrigger, ref.current), ref);
    // A section built late (its slides arrived after the ones above it were
    // measured) moves every later trigger; measure them all again. Triggers
    // are measured in creation order, so put them in page order first, or a
    // scene built late is measured after the scenes below it and they pin
    // on top of one another.
    ScrollTrigger.sort((a, b) => {
      const x = a.trigger, y = b.trigger;
      if (!x || !y || x === y) return 0;
      return x.compareDocumentPosition(y) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1;
    });
    ScrollTrigger.refresh();
    return () => ctx.revert();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
}

import { useEffect, useRef, useState } from "react";
import { api } from "../api.js";
import Footer from "../components/Footer.jsx";
import { CTA } from "../components/landing/parts.jsx";
import { useLandingScenes } from "../components/landing/slides.jsx";
import Hero from "../components/landing/Hero.jsx";
import PlanScene from "../components/landing/PlanScene.jsx";
import CastScene from "../components/landing/CastScene.jsx";
import ThemeScene from "../components/landing/ThemeScene.jsx";
import EditorScene from "../components/landing/EditorScene.jsx";
import ExportScene from "../components/landing/ExportScene.jsx";
import InstallScene from "../components/landing/InstallScene.jsx";
import { useScrollScene, useSmoothScroll } from "../lib/landingMotion.js";

// The landing tells how a deck is made, one scroll from topic to deck
// (docs/ROADMAP.md, F5 → "The direction is Ember"). The slides on it are
// real compiled scenes, drawn by the same renderer as the editor.
const TOPIC = "Green hydrogen: what the cost curve says, and what it does not";

export default function Home({ user, onStartChat, onBrowseThemes, onAuth, authConfig }) {
  const data = useLandingScenes();
  const [themeCount, setThemeCount] = useState(null);
  useEffect(() => { api.themes().then((r) => setThemeCount(r.themes?.length ?? null)).catch(() => {}); }, []);
  useSmoothScroll();
  const showcase = data?.themes?.[0]?.scenes;
  const start = () => (user ? onStartChat?.() : onAuth?.("register"));
  const startLabel = user
    ? (authConfig?.trial ? "Back to the trial" : "Go to your decks")
    : authConfig?.trial ? "Try it here"
    : authConfig?.localOwner
      ? (authConfig.ownerConfigured ? "Open your workspace" : "Set up your workspace")
      : "Start free";

  return (
    <div className="w-full overflow-x-clip">
      <Hero slides={showcase} start={start} startLabel={startLabel} onBrowseThemes={onBrowseThemes} />
      {/* Each pinned scene sits in a wrapper React owns. A pin moves its
          section into a spacer; without the wrapper, React inserting a
          scene that arrives later (its slides loaded) looks for a sibling
          that is no longer where it left it, and the page unmounts. */}
      <div><PlanScene topic={TOPIC} outline={data?.outline} /></div>
      <div><CastScene outline={data?.outline} slides={showcase} /></div>
      <div><ThemeScene themes={data?.themes} themeCount={themeCount} onBrowseThemes={onBrowseThemes} /></div>
      <div><EditorScene slides={showcase} /></div>
      <div><ExportScene slides={showcase} /></div>
      {authConfig?.trial && <div><InstallScene /></div>}
      <div><Closing start={start} startLabel={startLabel} user={user} authConfig={authConfig} onAuth={onAuth} /></div>
      <Footer />
    </div>
  );
}

function Closing({ start, startLabel, user, authConfig, onAuth }) {
  const ref = useRef(null);
  // The two lines arrive from opposite sides as the section comes up; then
  // the section holds for a moment, so the button can be reached before the
  // footer arrives.
  useScrollScene(ref, (gsap, ScrollTrigger, section) => {
    gsap.timeline({ scrollTrigger: { trigger: section, start: "top bottom", end: "top top", scrub: true } })
      .from("[data-from='left']", { xPercent: -35, ease: "none" }, 0)
      .from("[data-from='right']", { xPercent: 35, ease: "none" }, 0);
    ScrollTrigger.create({ trigger: section, start: "top top", end: "+=75%", pin: true });
  }, []);
  return (
    <section ref={ref} className="flex min-h-[100svh] flex-col items-center justify-center overflow-hidden px-5 py-28 text-center sm:px-8">
      <h2 className="text-fg">
        <span data-from="left" className="block font-display uppercase leading-[0.9]" style={{ fontSize: "clamp(3rem, 12vw, 12rem)" }}>Forge a deck</span>
        <span data-from="right" className="block font-voice italic leading-[1] text-ember-ink" style={{ fontSize: "clamp(2.6rem, 9vw, 9rem)" }}>this afternoon.</span>
      </h2>
      <div className="mt-12 flex flex-wrap items-center justify-center gap-3">
        <CTA onClick={start}>{startLabel}</CTA>
        {authConfig?.trial && <a href="#/install" className="press inline-flex items-center rounded-pill border border-line-strong bg-panel px-6 py-3 text-[14px] font-medium text-fg transition-colors hover:bg-hover">Get Forge</a>}
        {!user && !authConfig?.localOwner && !authConfig?.trial && (
          <button
            onClick={() => onAuth?.("login")}
            className="press rounded-pill px-5 py-3 text-[14px] font-medium text-fg-muted transition-colors hover:text-fg"
          >
            I already have an account
          </button>
        )}
      </div>
    </section>
  );
}

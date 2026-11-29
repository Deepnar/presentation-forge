import { useEffect, useMemo, useRef } from "react";
import { useScrollScene } from "../../lib/landingMotion.js";
import { ensureDeckFonts } from "../../fonts.js";
import { SceneSlide } from "./slides.jsx";

const SLIDE = 3; // the comparison slide: a headline worth restyling
const FROM = { family: "Inter", size: 30 };
const TO = { family: "Fraunces", size: 38 };

// The same compiled slide after a person's edit: the headline in another
// face and size, one selected word in ember. An edit to the scene, as the
// editor makes it, not a picture of one.
function edited(scene) {
  if (!scene) return null;
  const copy = structuredClone(scene);
  const head = copy.elements.find((e) => e.paragraphs?.[0]?.runs?.[0]?.role === "heading");
  if (!head) return copy;
  const run = head.paragraphs[0].runs[0];
  const word = "trade-off";
  const at = run.text.lastIndexOf(word);
  const styled = { ...run, family: TO.family, size: TO.size, weight: 600 };
  head.paragraphs[0].runs = at < 0
    ? [styled]
    : [{ ...styled, text: run.text.slice(0, at) }, { ...styled, text: word, color: "C2410C", weight: 700 }];
  return copy;
}

// The headline's box as fractions of the slide, for the selection outline.
function headBox(scene) {
  const head = scene?.elements.find((e) => e.paragraphs?.[0]?.runs?.[0]?.role === "heading");
  if (!head) return null;
  const pct = (v, of) => `${(v / of) * 100}%`;
  return { left: pct(head.x, scene.width), top: pct(head.y, scene.height), width: pct(head.w, scene.width), height: pct(head.h, scene.height) };
}

// Scene 5: the deck opens in the editor. The rail slides in, the headline is
// selected, the text toolbar rises, and the headline takes a new face.
export default function EditorScene({ slides }) {
  const ref = useRef(null);
  const before = slides?.[SLIDE];
  const after = useMemo(() => edited(before), [before]);
  const box = useMemo(() => headBox(before), [before]);
  // The edit's face (Fraunces) is not in the showcase theme's own set.
  useEffect(() => { if (after) ensureDeckFonts([after]).catch(() => {}); }, [after]);

  useScrollScene(ref, (gsap, _ST, section) => {
    const family = section.querySelector("[data-family]");
    const size = section.querySelector("[data-size]");
    const n = { v: FROM.size };
    family.textContent = FROM.family;
    size.textContent = String(FROM.size);
    gsap.timeline({
      defaults: { ease: "power3.out" },
      scrollTrigger: { trigger: section, start: "top top", end: "+=220%", pin: true, scrub: 0.6 },
    })
      .from("[data-editor-head] > * > *", { yPercent: 110, duration: 0.6, stagger: 0.1 }, 0)
      .from("[data-window]", { y: 80, scale: 0.92, opacity: 0, duration: 0.8 }, 0.1)
      .from("[data-thumb]", { x: -40, opacity: 0, duration: 0.5, stagger: 0.08 }, 0.6)
      .from("[data-select]", { opacity: 0, scale: 1.04, duration: 0.4 }, 1.1)
      .from("[data-toolbar]", { y: 24, opacity: 0, duration: 0.5 }, 1.3)
      .to(n, {
        v: TO.size, duration: 0.6, ease: "none",
        onUpdate: () => { size.textContent = String(Math.round(n.v)); },
        onStart: () => { family.textContent = TO.family; },
        onReverseComplete: () => { family.textContent = FROM.family; },
      }, 1.9)
      .from("[data-after]", { opacity: 0, duration: 0.6, ease: "none" }, 1.9)
      .from("[data-saved]", { opacity: 0, y: 8, duration: 0.3 }, 2.6)
      .to({}, { duration: 0.6 });
  }, [!!before]);

  if (!before) return null;
  return (
    <section ref={ref} className="relative flex min-h-[100svh] flex-col items-center justify-center gap-8 overflow-hidden px-5 py-14 sm:px-8">
      <h2 data-editor-head className="text-center text-fg">
        <span className="block overflow-hidden">
          <span className="block font-display uppercase leading-[0.92]" style={{ fontSize: "clamp(2.3rem, 5.6vw, 5rem)" }}>Then it's yours.</span>
        </span>
        <span className="block overflow-hidden pb-[0.1em]">
          <span className="block font-voice italic leading-[1] text-ember-ink" style={{ fontSize: "clamp(2.1rem, 5vw, 4.4rem)" }}>every edit survives a redesign.</span>
        </span>
      </h2>

      <div data-window className="w-full max-w-[min(1060px,calc((100svh-280px)*1.62))] overflow-hidden rounded-2xl border border-line bg-panel shadow-[var(--shadow-float)]">
        <div className="flex items-center gap-2 border-b border-line px-4 py-2.5">
          <span className="h-2.5 w-2.5 rounded-full bg-line-strong" />
          <span className="h-2.5 w-2.5 rounded-full bg-line-strong" />
          <span className="h-2.5 w-2.5 rounded-full bg-line-strong" />
          <span className="ml-3 truncate text-[13px] font-medium text-fg">Green hydrogen</span>
          <span data-saved className="ml-auto text-[12px] text-fg-faint">Saved</span>
        </div>
        <div className="flex">
          <div className="hidden w-[17%] shrink-0 flex-col gap-2 border-r border-line bg-sunken p-2.5 sm:flex">
            {slides.slice(0, 4).map((s, i) => (
              <div key={s.id} data-thumb className={`rounded-[4px] ${i === SLIDE ? "ring-2 ring-ember" : ""}`}>
                <SceneSlide scene={s} className="shadow-none" />
              </div>
            ))}
          </div>
          <div className="relative flex-1 bg-sunken p-[4%] pt-[9%]">
            <div data-toolbar className="absolute left-1/2 top-[2.5%] flex -translate-x-1/2 items-center gap-1 whitespace-nowrap rounded-xl border border-line bg-panel px-2 py-1.5 text-[12px] text-fg shadow-[var(--shadow-card)] sm:gap-2 sm:text-[13px]">
              <span className="rounded-md border border-line px-2 py-0.5"><span data-family>{TO.family}</span> ▾</span>
              <span className="rounded-md border border-line px-2 py-0.5 tabular-nums" data-size>{TO.size}</span>
              <span className="px-1 font-bold">B</span>
              <span className="px-1 italic">I</span>
              <span className="hidden px-1 underline sm:inline">U</span>
              <span className="mx-1 hidden h-4 w-px bg-line sm:block" />
              <span className="h-4 w-4 rounded-full bg-ember" title="Text colour" />
            </div>
            <div className="relative">
              <SceneSlide scene={before} label="A comparison slide open in the editor" />
              <div data-after className="absolute inset-0">
                <SceneSlide scene={after} className="shadow-none" />
              </div>
              {box && (
                <div data-select aria-hidden className="pointer-events-none absolute rounded-[2px] border-2 border-dashed border-ember" style={box}>
                  {["-left-1.5 -top-1.5", "-right-1.5 -top-1.5", "-left-1.5 -bottom-1.5", "-right-1.5 -bottom-1.5"].map((p) => (
                    <span key={p} className={`absolute h-2.5 w-2.5 rounded-[2px] border-2 border-ember bg-panel ${p}`} />
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

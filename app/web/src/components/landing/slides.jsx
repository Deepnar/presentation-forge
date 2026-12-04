import { useEffect, useMemo, useState } from "react";
import { sceneToSvg } from "../../../../../packages/editor/scene-svg.js";
import { ensureDeckFonts } from "../../fonts.js";

// The landing deck compiled by the V2 compiler in each showcase theme
// (tools/landing-scenes.mjs). Null until it and its fonts have loaded.
export function useLandingScenes() {
  const [data, setData] = useState(null);
  useEffect(() => {
    let live = true;
    fetch("/api/landing/scenes.json")
      .then((r) => (r.ok ? r.json() : null))
      .then(async (json) => {
        if (!json?.themes?.length) return;
        // Draw with the theme's own faces, not a substitute that swaps later.
        await ensureDeckFonts(json.themes.flatMap((t) => t.scenes)).catch(() => {});
        if (live) setData(json);
      })
      .catch(() => {});
    return () => { live = false; };
  }, []);
  return data;
}

// The neutral specimen deck compiled in every theme (themes-gallery.json),
// for anything that shows a theme rather than a topic. Themes whose
// background is painted come without scenes and are left out here.
export function useSpecimenScenes() {
  const [themes, setThemes] = useState(null);
  useEffect(() => {
    let live = true;
    fetch("/api/landing/themes-gallery.json")
      .then((r) => (r.ok ? r.json() : null))
      .then(async (json) => {
        const usable = (json?.themes ?? []).filter((t) => t.scenes);
        await ensureDeckFonts(usable.flatMap((t) => t.scenes)).catch(() => {});
        if (live) setThemes(usable);
      })
      .catch(() => {});
    return () => { live = false; };
  }, []);
  return themes;
}

// One compiled slide drawn as SVG, filling its container's width.
export function SceneSlide({ scene, label, className = "", style }) {
  // Wrapped as the editor wraps: without it every line is drawn on one row
  // and long text runs off the slide.
  const html = useMemo(() => (scene ? sceneToSvg(scene, { wrapText: true }) : ""), [scene]);
  return (
    <div
      role="img"
      aria-label={label}
      className={`overflow-hidden rounded-[6px] bg-white shadow-[var(--shadow-slide)] [&>svg]:block [&>svg]:h-auto [&>svg]:w-full ${className}`}
      style={style}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}

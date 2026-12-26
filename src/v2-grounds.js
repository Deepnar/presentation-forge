// What a slide stands on, once its painted ground (src/v2-plates.js) is made:
// no files and no browser here, so the pages that run without a server
// (app/web/site) use it as it is.
export function flatFallbackFor(design, surface) {
  if (surface === "title") return `#${design.surfaces.title.bg.hex}`;
  if (surface === "section") return `#${design.surfaces.section.bg.hex}`;
  return `#${design.palette.bg.hex}`;
}

// Strip adapter-only metadata down to the compiler seam: opaque
// {src, hash} per surface. Missing surfaces stay missing so the
// compiler falls back to its flat ground for them.
export function slideBackgrounds(resolved) {
  const out = {};
  for (const [surface, asset] of Object.entries(resolved?.assets ?? {})) {
    if (asset) out[surface] = { src: asset.src, hash: asset.hash };
  }
  return out;
}

// What page numbers and names are judged against: the painted ground's own
// corner, or the flat one the theme gives the slide.
export function contrastBackground(resolved, surface, design) {
  return resolved?.assets?.[surface]?.contrastBg ?? flatFallbackFor(design, surface);
}

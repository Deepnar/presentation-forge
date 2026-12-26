// Which part of a picture its box shows. A crop is kept as fractions of the
// picture with the picture's own proportions beside it, so the kept part can
// be shown without bending in a box of any shape.
export interface PictureCrop { x: number; y: number; w: number; h: number; ratio: number }
export interface PictureWindow { x: number; y: number; w: number; h: number }

export function cropWindow(crop: PictureCrop, boxW: number, boxH: number): PictureWindow {
  const want = boxW / boxH, have = (crop.w * crop.ratio) / crop.h;
  if (have > want) {
    const w = (crop.h * want) / crop.ratio;
    return { x: crop.x + (crop.w - w) / 2, y: crop.y, w, h: crop.h };
  }
  const h = (crop.w * crop.ratio) / want;
  return { x: crop.x, y: crop.y + (crop.h - h) / 2, w: crop.w, h };
}

const part = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= 1;
export function pictureError(image: Record<string, unknown>): string | null {
  if (image.alt !== undefined && typeof image.alt !== "string") return "alt must be text";
  if (image.fit !== undefined && image.fit !== "cover" && image.fit !== "contain") return "fit must be cover or contain";
  for (const k of ["flipH", "flipV"]) if (image[k] !== undefined && typeof image[k] !== "boolean") return `${k} must be true or false`;
  if (image.radius !== undefined && !part(image.radius)) return "radius must be a share from 0 to 1";
  if (image.stroke !== undefined && !(typeof image.stroke === "string" && /^[0-9A-Fa-f]{6}$/.test(image.stroke))) return "stroke must be a 6-digit hex color";
  if (image.strokeWidth !== undefined && !(typeof image.strokeWidth === "number" && image.strokeWidth >= 0 && image.strokeWidth <= 40)) return "strokeWidth must be from 0 to 40";
  if (image.crop !== undefined) {
    const c = image.crop as Record<string, unknown> | null;
    if (!c || typeof c !== "object" || ![c.x, c.y, c.w, c.h].every(part) || (c.w as number) < 0.01 || (c.h as number) < 0.01
      || (c.x as number) + (c.w as number) > 1.0001 || (c.y as number) + (c.h as number) > 1.0001
      || !(typeof c.ratio === "number" && c.ratio > 0.01 && c.ratio < 100)) return "crop must lie inside the picture";
  }
  return null;
}

const WEB_SEARCH = "https://www.google.com/search?udm=2&q=";

/** Every picture of something the web has, for when no single one was picked out. */
export const pictureSearch = (subject: string): { url: string } => ({ url: `${WEB_SEARCH}${encodeURIComponent(subject.slice(0, 200))}` });

/** The line in an empty frame that says where a picture for it can be seen. */
export const seenAt = (find: { url: string; site?: string }): string => find.url.startsWith(WEB_SEARCH) ? "Look for one on the web"
  : `One is at ${find.site ?? new URL(find.url).hostname.replace(/^www\./, "")}`;

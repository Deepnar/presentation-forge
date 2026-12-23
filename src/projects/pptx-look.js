// A PowerPoint file's look — its theme's colour scheme and fonts — as a token
// overlay on the project's theme (F8, a PPTX as visual reference). The
// values come from a file a person chose, read deterministically; the model
// never sees them, so the layer rule holds. What cannot carry over is kept
// from the theme and said plainly: a font this server does not have, or a
// colour pair that would not read.
import JSZip from "jszip";
import { DOMParser } from "linkedom";
import path from "node:path";
import { installedFamilies } from "../fonts.js";
import { colourTokens, fontTokens, hex } from "./look.js";

export { contrast, withLook } from "./look.js";

const refuse = (code, message) => Object.assign(new Error(message), { code });

const kids = (el) => [...(el?.children ?? [])];
const kid = (el, tag) => kids(el).find((c) => c.tagName === tag) ?? null;

// A scheme colour: an explicit sRGB value, or a system colour's last value.
function schemeColour(slot) {
  const c = kids(slot)[0];
  if (!c) return null;
  if (c.tagName === "a:srgbClr") return hex(c.getAttribute("val"));
  if (c.tagName === "a:sysClr") return hex(c.getAttribute("lastClr"));
  return null;
}

// The theme the first slide master uses, else theme1.
async function themeXml(zip) {
  const rels = await zip.file("ppt/slideMasters/_rels/slideMaster1.xml.rels")?.async("string");
  const target = rels ? /Target="([^"]*theme[^"]*\.xml)"/.exec(rels)?.[1] : null;
  const name = target ? path.posix.normalize(path.posix.join("ppt/slideMasters", target)).replace(/^\/+/, "") : "ppt/theme/theme1.xml";
  return (await zip.file(name)?.async("string")) ?? (await zip.file("ppt/theme/theme1.xml")?.async("string")) ?? null;
}

// { source, scheme, fonts, tokens, notes } for a .pptx's bytes.
export async function extractLook(bytes, filename = "presentation.pptx") {
  let zip;
  try { zip = await JSZip.loadAsync(bytes); } catch { throw refuse("file-unreadable", "this file could not be opened as a PowerPoint"); }
  if (!zip.file("ppt/presentation.xml")) throw refuse("file-unsupported", "choose a PowerPoint (.pptx) file");
  const xml = await themeXml(zip);
  if (!xml) throw refuse("no-theme", "this PowerPoint has no theme to take a look from");
  const doc = new DOMParser().parseFromString(xml, "text/xml");
  const scheme = {};
  const clr = doc.getElementsByTagName("a:clrScheme")[0];
  for (const slot of kids(clr)) scheme[slot.tagName.replace(/^a:/, "")] = schemeColour(slot);
  const font = (which) => kid(kid(doc.getElementsByTagName("a:fontScheme")[0], which), "a:latin")?.getAttribute("typeface") || null;
  const fonts = { heading: font("a:majorFont"), body: font("a:minorFont") };
  const { tokens, notes } = colourTokens(scheme);
  const { type, notes: missing } = fontTokens(fonts, await installedFamilies());
  notes.push(...missing);
  if (Object.keys(type).length) tokens.type = type;

  if (!tokens.palette && !tokens.type) throw refuse("no-look", `nothing in this PowerPoint's theme could be used: ${notes.join("; ")}`);
  return { source: String(filename).slice(0, 200), scheme, fonts, tokens, notes };
}

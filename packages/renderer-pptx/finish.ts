// What the PowerPoint library has no word for, put into the file once written.
import JSZip from "jszip";
import { moves, withMovement, type Drawn } from "./movement.ts";
import type { SlideScene, SceneElement } from "../model/scene.generated.ts";

// The library writes a picture square-cornered and without an outline. What
// this one should have travels in its name and is put in once it is written.
export const pictureName = (el: SceneElement): string => `forge-picture:${Math.round((el.image?.radius ?? 0) * 50000)}:${el.image?.stroke ?? ""}:${Math.round((el.image?.strokeWidth ?? 2) * 12700)}`;

// An icon is written as a freeform; its name says which one it is, and brings
// it back on import.
export const iconName = (name: string): string => `Icon ${name}`;

export async function finishDrawing(bytes: Uint8Array): Promise<Uint8Array> {
  const zip = await JSZip.loadAsync(bytes);
  for (const part of zip.file(/^ppt\/slides\/slide\d+\.xml$/)) {
    const xml = await part.async("string");
    if (!xml.includes("forge-picture:") && !xml.includes('name="Icon ')) continue;
    let count = 0;
    // An icon's lines end and meet round; the library has no word for it.
    const rounded = xml.replace(/<p:sp>(?:(?!<\/p:sp>)[\s\S])*?name="Icon [a-z0-9-]+"(?:(?!<\/p:sp>)[\s\S])*<\/p:sp>/g, (sp) => sp.replace(/<a:ln w="(\d+)">([\s\S]*?)<\/a:ln>/, (_, w, inner) => `<a:ln w="${w}" cap="rnd">${inner.replace(/(<a:prstDash[^>]*\/>|(?=<a:headEnd|<a:tailEnd)|$)/, "$1<a:round/>")}</a:ln>`));
    zip.file(part.name, rounded.replace(/<p:pic>(?:(?!<\/p:pic>)[\s\S])*<\/p:pic>/g, (pic) => {
      const m = /name="forge-picture:(\d+):([0-9A-Fa-f]{6})?:(\d+)"/.exec(pic);
      if (!m) return pic;
      const [named, radius, stroke, width] = m;
      return pic.replace(named, `name="Picture ${++count}"`)
        .replace(/<a:prstGeom prst="rect"><a:avLst\/><\/a:prstGeom>/, `${Number(radius) ? `<a:prstGeom prst="roundRect"><a:avLst><a:gd name="adj" fmla="val ${radius}"/></a:avLst></a:prstGeom>` : '<a:prstGeom prst="rect"><a:avLst/></a:prstGeom>'}${stroke ? `<a:ln w="${width}"><a:solidFill><a:srgbClr val="${stroke}"/></a:solidFill></a:ln>` : ""}`);
    }));
  }
  return zip.generateAsync({ type: "uint8array" });
}

/** Slides in the order they were added, each with what its moving elements became. */
export async function finishMovement(bytes: Uint8Array, scenes: readonly SlideScene[], drawn: readonly Drawn[]): Promise<Uint8Array> {
  const zip = await JSZip.loadAsync(bytes);
  for (const [i, scene] of scenes.entries()) {
    const part = zip.file(`ppt/slides/slide${i + 1}.xml`);
    if (part && moves(scene)) zip.file(part.name, withMovement(await part.async("string"), scene, drawn[i]));
  }
  return zip.generateAsync({ type: "uint8array" });
}

// PptxGenJS writes a theme's painted ground once for every slide that stands
// on it, and packs nothing: nine slides came to 10 MB, too much for a mail.
// Equal pictures become one part, and the text parts are compressed.
export async function compactPptx(bytes: Uint8Array): Promise<Uint8Array> {
  const zip = await JSZip.loadAsync(bytes);
  const kept: { name: string; data: Uint8Array }[] = [], instead = new Map<string, string>();
  for (const part of zip.file(/^ppt\/media\/[^/]+$/)) {
    const data = await part.async("uint8array"), kind = part.name.split(".").pop();
    const same = kept.find((k) => k.data.length === data.length && k.name.endsWith(`.${kind}`) && k.data.every((b, i) => b === data[i]));
    if (!same) { kept.push({ name: part.name, data }); continue; }
    instead.set(part.name.slice("ppt/".length), same.name.slice("ppt/".length));
    zip.remove(part.name);
  }
  if (instead.size) for (const rels of zip.file(/^ppt\/.*\.rels$/)) {
    const xml = await rels.async("string");
    const pointed = xml.replace(/(Target=")\.\.\/(media\/[^"]+)(")/g, (all, a, target, z) => instead.has(target) ? `${a}../${instead.get(target)}${z}` : all);
    if (pointed !== xml) zip.file(rels.name, pointed);
  }
  return zip.generateAsync({ type: "uint8array", compression: "DEFLATE" });
}

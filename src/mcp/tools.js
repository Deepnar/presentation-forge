// What another app can do here. Its own model writes the words; the slides
// are laid out, themed and kept by Forge. No tool runs a model of ours, and
// none takes a coordinate, a colour or a font.
import sharp from "sharp";
import { catalogForType, typeDescriptions } from "../ai/catalog.js";
import { STARTERS } from "../slide-starters.js";
import { listThemeNames, loadThemeDocument } from "../theme-loader.js";
import { listMyThemes, myThemeRef } from "../my-themes.js";
import { projectStore } from "../projects/backend.js";
import { scenesForExport } from "../projects/assets.js";
import { scenesToMarkdown } from "../projects/downloads.js";
import { chooseProjectTheme } from "../projects/retheme.js";
import { sceneToSvg } from "../../packages/editor/scene-svg.js";
import { createPresentation, MOST_SLIDES, noTheme, openPresentation, placeOf, putSlides, refuse, removeSlide } from "./slides.js";

const text = (type, description, more = {}) => ({ type, description, ...more });
const ID = text("string", "The presentation's id, from list_presentations or create_presentation.");
const SLIDE = { type: ["string", "integer"], description: "A slide's id, or its place counted from 1." };
const SLIDES = {
  type: "array", minItems: 1, maxItems: MOST_SLIDES,
  description: "Slides in order. Each has a `type` from slide_types and that type's fields, usually a `headline`, plus optional `notes` (what the speaker says) and `picture` (a description of a picture that would help; the person puts it in).",
  items: { type: "object", properties: { type: text("string", "A kind of slide, e.g. bullets, cards, stats, chart, timeline, compare, quote, closing."), headline: { type: "string" }, notes: { type: "string" }, picture: { type: "string" } }, required: ["type"], additionalProperties: true },
};
const tool = (name, title, description, properties, required, hints) => ({
  name, title, description, inputSchema: { type: "object", properties, required, additionalProperties: false },
  annotations: { title, readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false, ...hints },
});
const READS = { readOnlyHint: true, idempotentHint: true };

export const TOOLS = [
  tool("slide_types", "Kinds of slide", "The kinds of slide and when each is right. With `type`, the fields that kind takes and an example. Look here before writing slides.", { type: text("string", "One kind, for its fields and an example.") }, [], READS),
  tool("list_themes", "Themes", "The looks a presentation can have, with what each suits.", {}, [], READS),
  tool("list_presentations", "Presentations", "The person's presentations, newest first.", {}, [], READS),
  tool("read_presentation", "Read a presentation", "What every slide says, with each slide's id and speaker notes.", { id: ID }, ["id"], READS),
  tool("look_at_slide", "Look at a slide", "A picture of one slide as it is now. Look after adding or changing slides, and shorten what is cramped.", { id: ID, slide: SLIDE }, ["id", "slide"], READS),
  tool("create_presentation", "Make a presentation", "Makes a presentation from the slides you write. Forge lays them out in the theme and the person can change everything in its editor. Good slides make one point each in their headline, prove it with three or four short facts, and use different kinds of slide.",
    { title: text("string", "The presentation's title."), theme: text("string", "A name from list_themes. Left out: warm-humanist."), slides: SLIDES }, ["title", "slides"]),
  tool("add_slides", "Add slides", "Adds slides after a place, or at the end.", { id: ID, after: { ...SLIDE, description: "The slide they follow: its id, or its place counted from 1. 0 puts them first. Left out: at the end." }, slides: SLIDES }, ["id", "slides"]),
  tool("replace_slide", "Rewrite a slide", "Puts one new slide in the place of an old one. The old one stays in the presentation's History.", { id: ID, slide: SLIDE, with: SLIDES.items }, ["id", "slide", "with"], { destructiveHint: true }),
  tool("remove_slide", "Remove a slide", "Takes one slide out. It can be brought back from History in the editor.", { id: ID, slide: SLIDE }, ["id", "slide"], { destructiveHint: true }),
  tool("change_theme", "Change the look", "Lays the whole presentation out again in another theme. The words stay.", { id: ID, theme: text("string", "A name from list_themes.") }, ["id", "theme"], { idempotentHint: true }),
  tool("export_presentation", "Download link", "A link to the presentation as an editable PowerPoint file or a PDF. It works for ten minutes.", { id: ID, format: { type: "string", enum: ["pptx", "pdf"], description: "Left out: pptx." } }, ["id"], READS),
];

export const INSTRUCTIONS = "Presentation Forge makes and keeps presentations that stay editable. You write what the slides say; Forge decides how they look, so never describe positions, colours or fonts. Start with slide_types. After making or changing slides, look_at_slide and give the person the editor link.";

const said = (words, structured) => ({ content: [{ type: "text", text: words }], ...(structured ? { structuredContent: structured } : {}) });
const own = (o, k) => (Object.hasOwn(o, k) ? o[k] : null);

const RUN = {
  async slide_types({ type }) {
    const all = await typeDescriptions();
    if (type) {
      if (type === "freeform" || !own(all, type)) throw refuse("bad-type", `There is no kind of slide called "${type}". slide_types without a type names them all.`);
      const example = STARTERS.find((s) => s.type === type)?.slide;
      return said(`${await catalogForType(type)}${example ? `\n\nExample:\n${JSON.stringify(example, null, 1)}` : ""}`);
    }
    return said(Object.entries(all).filter(([k]) => k !== "freeform").map(([k, t]) => `- ${k}: ${t.description} Use it when: ${t.use_when}`).join("\n"));
  },
  async list_themes(_args, who) {
    const themes = await Promise.all((await listThemeNames()).map(async (name) => { const d = await loadThemeDocument(name); return `- ${name}: ${d.meta?.summary ?? d.summary ?? d.meta?.label ?? name}`; }));
    const mine = listMyThemes(who.userId).map((t) => `- ${myThemeRef(t.id)}: ${t.name}, made by the person`);
    return said([...mine, ...themes].join("\n"));
  },
  async list_presentations(_args, who) {
    const { projects } = await (await projectStore()).listProjects({ owner: who.email });
    const list = projects.slice(0, 100).map((p) => ({ id: p.id, title: p.title, slides: p.slideCount, updated: p.updatedAt ?? null }));
    return said(list.length ? list.map((p) => `- ${p.id}: ${p.title}${p.slides ? `, ${p.slides} slides` : ""}`).join("\n") : "There are no presentations yet.", { presentations: list });
  },
  async read_presentation({ id }, who) {
    const { doc } = await openPresentation({ owner: who.email, id });
    const body = doc.scenes.map((s, i) => `<!-- slide ${i + 1}, id ${s.id}${s.hidden ? ", hidden" : ""} -->\n${scenesToMarkdown("", [{ ...s, hidden: false }]).replace(/^#\s*\n+## 1\. /, "## ").trim()}`).join("\n\n");
    return said(`# ${doc.title}\n${doc.scenes.length} slides, theme ${doc.theme?.name ?? "none"}. Edit: ${who.link(`#/project/${doc.id}`)}\n\n${body}`);
  },
  async look_at_slide({ id, slide }, who) {
    const { store, doc } = await openPresentation({ owner: who.email, id }), at = placeOf(doc, slide);
    const [scene] = await scenesForExport(store, { owner: who.email, id }, [doc.scenes[at]]);
    const png = await sharp(Buffer.from(sceneToSvg(scene, { wrapText: true })), { density: 96 }).resize({ width: 1280 }).png().toBuffer();
    return { content: [{ type: "text", text: `Slide ${at + 1} of ${doc.scenes.length}` }, { type: "image", data: png.toString("base64"), mimeType: "image/png" }] };
  },
  async create_presentation({ title, theme, slides }, who) {
    const doc = await createPresentation({ owner: who.email, title, theme, slides });
    return changed(doc, who, `Made "${doc.title}" with ${doc.scenes.length} slides.`);
  },
  async add_slides({ id, after, slides }, who) {
    const { doc, first, count } = await putSlides({ owner: who.email, id, slides, after: after ?? null });
    return changed(doc, who, count === 1 ? `Added slide ${first}.` : `Added slides ${first} to ${first + count - 1}.`);
  },
  async replace_slide({ id, slide, with: fresh }, who) {
    const { doc, first } = await putSlides({ owner: who.email, id, slides: [fresh], replaces: slide });
    return changed(doc, who, `Rewrote slide ${first}.`);
  },
  async remove_slide({ id, slide }, who) {
    return changed(await removeSlide({ owner: who.email, id, slide }), who, "Removed the slide.");
  },
  async change_theme({ id, theme }, who) {
    const { doc } = await openPresentation({ owner: who.email, id });
    const out = await chooseProjectTheme({ owner: who.email, id, theme, mode: "light", baseRevision: doc.revision }).catch((e) => { throw e.code === "bad-theme" || /unsupported theme/.test(e.message) ? noTheme(theme) : e; });
    if (out.status === "stale") throw refuse("stale", "The presentation was changed by somebody else just now. Try again.");
    return changed(out.doc ?? doc, who, `The look is now ${theme}.`);
  },
  async export_presentation({ id, format = "pptx" }, who) {
    if (!["pptx", "pdf"].includes(format)) throw refuse("bad-format", "format is pptx or pdf.");
    const { doc } = await openPresentation({ owner: who.email, id }), url = who.handoff({ id, format });
    return said(`"${doc.title}" as ${format}: ${url}\nThe link works for ten minutes.`, { url, title: doc.title, format });
  },
};

function changed(doc, who, words) {
  const url = who.link(`#/project/${doc.id}`);
  return said(`${words} Its id is ${doc.id}.\nOpen it in the editor: ${url}`, { id: doc.id, url, slides: doc.scenes.map((s, i) => ({ place: i + 1, id: s.id })) });
}

/** The tools as one person has them. `who`: { email, userId, link(hash), handoff({ id, format }) }. */
export const callTool = (name, args, who) => RUN[name](args && typeof args === "object" && !Array.isArray(args) ? args : {}, who);

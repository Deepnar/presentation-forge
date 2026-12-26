// The brief of a chat as the screen says it: each line's name, its value in
// words and where it came from. What a brief is, and what may stand in it, is
// packages/brief/brief.js.
import { LEVELS } from "../../../../packages/brief/levels.js";
import { FIELDS, setField, withDefaults } from "../../../../packages/brief/brief.js";

export const LABELS = {
  makes: "Making", topic: "About", title: "Title", audience: "For", level: "Level", team: "Presenting", maxSlides: "Length", theme: "Look", researchSource: "Facts from", readings: "Read these",
  thesis: "Main point", emphasis: "Most weight on", cover: "Has to cover", evidence: "Keep to", density: "Text on a slide", imageSupply: "Pictures",
  slidesPerMember: "Slides each", subtopicCount: "Parts", papers: "Research papers", guide: "Guide", academic: "Course", branding: "College branding", depth: "Report length",
};
// Always on the card, in this order; the rest stand on it once something is said.
export const ALWAYS = ["topic", "audience", "level", "team", "maxSlides", "theme", "imageSupply", "researchSource", "readings"];
export const SOMETIMES = ["title", "thesis", "emphasis", "cover", "evidence", "subtopicCount", "slidesPerMember", "density", "papers", "guide", "academic", "branding", "depth"];

export const CHOICES = {
  makes: [["deck", "Slides"], ["report", "Report"], ["script", "Speaker script"]],
  researchSource: [["web", "The web"], ["upload", "Only what I give"], ["both", "What I give, then the web"], ["none", "Nothing, only the topic"]],
  level: Object.entries(LEVELS).map(([key, l]) => [key, l.label, l.hint, l.sample]),
  density: [["sparse", "Little"], ["balanced", "Balanced"], ["dense", "A lot"]],
  imageSupply: [["none", "None", "Words, charts and diagrams only"], ["few", "A few", "The cover and the points that need one most"], ["auto", "Where they help", "Where seeing it says more than words"], ["all", "Every slide", "Wherever the words leave room"]],
  papers: [[true, "Search them too"], [false, "Not needed"]],
  branding: [["full", "Full"], ["minimal", "Small"], ["none", "None"]],
  depth: [["full", "Full"], ["brief", "Brief"]],
};
const inWords = (key, value) => CHOICES[key]?.find(([v]) => v === value)?.[1] ?? null;
const several = (n, one) => `${n} ${one}${n === 1 ? "" : "s"}`;

/** A line's value in words, or "" when nothing is known. */
export function sayField(u, key, { themeLabel = (t) => t } = {}) {
  const value = u.fields[key]?.value;
  if (key === "team") {
    if (u.fields.mode?.value === "solo") return "Just me";
    const members = value?.members ?? [], names = members.filter((m) => m.presenting).map((m) => m.name);
    if (names.length) return names.length > 4 ? `${names.slice(0, 3).join(", ")} and ${names.length - 3} more` : names.join(", ");
    return value?.size ? several(value.size, "person").replace("persons", "people") : "";
  }
  if (key === "theme") return value ? themeLabel(value) : "";
  if (key === "maxSlides") {
    if (value) return several(value, "slide");
    const each = u.fields.slidesPerMember?.value;
    return each ? `${several(each, "slide")} each` : "";
  }
  if (value === undefined) return "";
  if (key === "makes") return value.map((v, i) => (i ? inWords("makes", v).toLowerCase() : inWords("makes", v))).join(" and ");
  if (key === "slidesPerMember") return several(value, "slide");
  if (key === "subtopicCount") return several(value, "part");
  if (key === "guide") return [value.name, value.designation].filter(Boolean).join(", ");
  if (key === "academic") return [value.subject, value.year, value.semester && `semester ${value.semester}`, value.exam_type].filter(Boolean).join(", ");
  if (key === "cover") return value.join(" · ");
  if (key === "readings") return value.map((r) => r.replace(/^https?:\/\/(?:www\.)?/i, "").replace(/\/$/, "")).join(" · ");
  return inWords(key, value) ?? String(value);
}
/** What stands on a line nobody has filled. */
export const UNSAID = { audience: "Anyone", level: "Whoever hears it", team: "Add who presents", maxSlides: "As long as it needs", theme: "Picked for the topic", readings: "Add links or paper names", topic: "Say what it is about" };

const ORIGIN = { kept: ["last time", "From your last presentation"], assumed: ["my guess", "Nobody said this. Press to change it"] };
/** Where a line came from, when it was not the person's own message: [word, sentence]. */
export function sayOrigin(u, key) {
  const field = u.fields[key === "team" && u.fields.mode?.value === "solo" ? "mode" : key];
  if (!field || field.set) return null;
  if (field.from === "document") return u.documents?.length === 1 ? [u.documents[0].name, `From ${u.documents[0].name}`] : ["your files", "From the files you attached"];
  return ORIGIN[field.from] ? [ORIGIN[field.from][0], field.why ?? ORIGIN[field.from][1]] : null;
}

/** Which lines the card shows, for what is being made. */
export function cardLines(u) {
  const makes = u.fields.makes?.value ?? ["deck"], deck = makes.some((m) => m !== "report");
  const fits = (key) => (key === "depth" ? makes.includes("report") : deck || !["maxSlides", "slidesPerMember", "subtopicCount", "theme", "imageSupply"].includes(key))
    && !(key === "slidesPerMember" && u.fields.mode?.value === "solo") && !(key === "papers" && !["web", "both"].includes(u.fields.researchSource?.value));
  const usual = (key) => u.fields[key] === undefined || (FIELDS[key].unsaid !== undefined && u.fields[key].from === "assumed") || (key === "slidesPerMember" && !u.fields.maxSlides);
  return { shown: [...ALWAYS, ...SOMETIMES.filter((k) => !usual(k))].filter(fits), more: SOMETIMES.filter((k) => usual(k) && fits(k) && !(k === "slidesPerMember" && u.fields[k])) };
}

/** The team line set from the editor: rows of people, or one person alone. */
export const setTeam = (u, { solo = false, members = [], size = null }) => (solo ? setField(u, "mode", "solo") : setField(setField(u, "mode", "team"), "team", { ...(u.fields.team?.value ?? {}), members, size: members.length ? null : size }));

const FORMAT = ["maxSlides", "slidesPerMember", "subtopicCount", "density", "theme", "branding"];
/** A saved format laid over a brief: names, length and look. */
export function applyFormat(u, format) {
  let out = u;
  for (const k of FORMAT) if (format[k]) out = setField(out, k, format[k]);
  return format.team?.members?.length ? setField(out, "team", format.team) : out;
}
export function formatOf(u) {
  const v = (k) => u.fields[k]?.value;
  return { team: v("team") ?? { label: "", members: [] }, maxSlides: v("maxSlides") ?? null, slidesPerMember: v("slidesPerMember") ?? null, subtopicCount: v("subtopicCount") ?? 0, density: v("density"), theme: v("theme") ?? "", branding: v("branding") };
}
/** What the next presentation can start from: people and taste, never the subject. */
export function keptOf(u) {
  const v = (k) => u.fields[k]?.value;
  return { team: v("team"), guide: v("guide"), academic: v("academic"), mode: v("mode"), density: v("density"), branding: v("branding"), theme: u.fields.theme?.from === "assumed" ? "" : v("theme") };
}

/** The look a person set as their usual one stands in for a guess. */
export function withUsualTheme(u, name) {
  const now = u.fields.theme;
  return name && (!now || now.from === "assumed") ? { ...u, fields: { ...u.fields, theme: { value: name, from: "kept" } } } : u;
}

/** A chat from before the brief: its topic and the form that was filled in. */
export function briefOf(chat) {
  if (chat.brief?.fields) return chat.brief;
  const b = chat.briefing ?? {}, fields = {};
  const put = (k, v) => { const clean = FIELDS[k].clean(v); if (clean !== undefined) fields[k] = { value: clean, from: "said", set: true }; };
  put("topic", chat.topic);
  put("makes", chat.kind === "report" ? ["report"] : ["deck"]);
  for (const k of ["title", "thesis", "audience", "emphasis", "evidence", "density", "theme", "branding", "depth", "maxSlides", "slidesPerMember", "subtopicCount", "imageSupply", "guide", "academic", "papers"]) if (b[k]) put(k, b[k]);
  if (b.mode === "solo") put("mode", "solo"); else if (b.team?.members?.some((m) => m.name?.trim())) put("team", b.team);
  put("researchSource", b.researchSource);
  const file = b.uploadedSource;
  return withDefaults({ words: chat.topic ?? "", fields, own: [], asked: true, documents: file?.token ? [{ token: file.token, name: file.name ?? "document", words: file.words ?? 0, is: "material" }] : [] });
}

/** A name for the list of chats. */
export function nameOf(words, documents = []) {
  const first = String(words ?? "").replace(/\s+/g, " ").trim() || (documents[0]?.name ?? "").replace(/\.[^.]+$/, "").replace(/[-_]+/g, " ").trim();
  return !first ? "New chat" : first.length > 60 ? `${first.slice(0, 58).replace(/\s+\S*$/, "")}…` : first;
}

/** Everything said so far, as the reading takes it. */
export const wordsOf = (said = []) => said.map((s) => s.text).filter(Boolean).join("\n\n");
export const documentsOf = (said = []) => said.flatMap((s) => s.documents ?? []);

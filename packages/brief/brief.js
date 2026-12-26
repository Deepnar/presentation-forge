// What is known about a piece of work before it starts: what to make, about
// what, for whom, how long, who presents. Filled from what a person wrote and
// attached (src/ai/understand.js), corrected and completed by them, then turned into
// what the pipeline takes. Nothing here asks a model or touches a disk, so the
// screen and the server run the same code.

import { LEVEL_KEYS, LEVELS } from "./levels.js";

const text = (max) => (v) => (typeof v === "string" || typeof v === "number" ? String(v).replace(/\s+/g, " ").trim().slice(0, max) || undefined : undefined);
const count = (most) => (v) => { const n = Math.floor(Number(v)); return n >= 1 && n <= most ? n : undefined; };
const oneOf = (...list) => Object.assign((v) => (list.includes(v) ? v : undefined), { options: list });
const flag = (v) => (typeof v === "boolean" ? v : undefined);
const lines = (max, most) => (v) => {
  const out = [...new Set((Array.isArray(v) ? v : [v]).map(text(max)).filter(Boolean))].slice(0, most);
  return out.length ? out : undefined;
};
const record = (keys, max = 160) => (v) => {
  const out = Object.fromEntries(keys.map((k) => [k, text(max)(v?.[k]) ?? ""]));
  return Object.values(out).some(Boolean) ? out : undefined;
};
export const MAKES = ["deck", "report", "script"];
const PEOPLE_MOST = 60;

function team(v) {
  const members = (Array.isArray(v?.members) ? v.members : [])
    .map((m) => ({ name: text(80)(m?.name) ?? "", roll: text(60)(m?.roll) ?? "", presenting: m?.presenting !== false, ...(text(160)(m?.covers) ? { covers: text(160)(m.covers) } : {}) }))
    .filter((m) => m.name).slice(0, PEOPLE_MOST);
  const size = count(PEOPLE_MOST)(v?.size);
  const label = text(80)(v?.label) ?? "";
  return members.length || size || label ? { label, members, ...(size ? { size } : {}) } : undefined;
}

/** Every line of a brief: how it is checked, and what it is when nobody says. */
export const FIELDS = {
  topic: { clean: text(300) },
  makes: { clean: (v) => { const out = MAKES.filter((m) => (Array.isArray(v) ? v : [v]).includes(m)); return out.length ? out : undefined; }, unsaid: ["deck"] },
  title: { clean: text(90) },
  thesis: { clean: text(240) },
  audience: { clean: text(240) },
  level: { clean: oneOf(...LEVEL_KEYS) },
  emphasis: { clean: text(300) },
  cover: { clean: lines(160, 12) },
  evidence: { clean: text(500) },
  mode: { clean: oneOf("team", "solo") },
  team: { clean: team },
  guide: { clean: record(["name", "designation"]) },
  academic: { clean: record(["subject", "year", "semester", "exam_type"]) },
  maxSlides: { clean: count(60) },
  slidesPerMember: { clean: count(20) },
  subtopicCount: { clean: count(12) },
  density: { clean: oneOf("sparse", "balanced", "dense"), unsaid: "balanced" },
  theme: { clean: text(80) },
  imageSupply: { clean: oneOf("none", "few", "auto", "all"), unsaid: "auto" },
  researchSource: { clean: oneOf("web", "upload", "both", "none") },
  readings: { clean: lines(400, 12) },
  papers: { clean: flag, unsaid: false },
  depth: { clean: oneOf("full", "brief"), unsaid: "full" },
  branding: { clean: oneOf("full", "minimal", "none"), unsaid: "full" },
};

/** Where a line came from, the surest first. */
export const FROM = ["said", "document", "kept", "assumed"];

const valueOf = (u, key) => u.fields[key]?.value;
/** What an attached file is for. Left unsaid, the model works it out from what is in it. */
export const FILE_USES = ["material", "instructions", "format", "picture"];
const contentOf = (u) => (u.documents ?? []).filter((d) => !d.is || d.is === "material");

/** The same brief with one line set by the person. An empty value clears it. */
export function setField(u, key, value) {
  if (!FIELDS[key]) return u;
  const fields = { ...u.fields };
  const clean = FIELDS[key].clean(value);
  if (clean === undefined) delete fields[key];
  else fields[key] = { value: clean, from: "said", set: true };
  // One person has no team, and a team is not one person.
  if (key === "mode" && clean === "solo") delete fields.team;
  // Somebody who names what to read wants it read.
  if (key === "readings" && clean && ["web", "none"].includes(fields.researchSource?.value)) delete fields.researchSource;
  if (key === "team" && clean) fields.mode = { value: "team", from: "said", set: true };
  return withDefaults({ ...u, fields });
}

// Fewer words than this are a note about the work, not facts to write from.
const ENOUGH = 40;

/** Lines nobody spoke of take their usual value, marked as assumed. */
export function withDefaults(u) {
  const fields = { ...u.fields };
  for (const [key, { unsaid }] of Object.entries(FIELDS)) if (unsaid !== undefined && !fields[key]) fields[key] = { value: unsaid, from: "assumed" };
  const reads = Boolean(fields.readings), holds = contentOf(u).length > 0 || reads, enough = contentOf(u).some((d) => (d.words ?? ENOUGH) >= ENOUGH);
  const source = fields.researchSource;
  if (!source || (!holds && ["upload", "both"].includes(source.value))) fields.researchSource = { value: enough && !reads ? "upload" : holds ? "both" : "web", from: "assumed" };
  return { ...u, fields };
}

const QUESTIONS_MOST = 3;
const OWN_MOST = 2;

const named = (u) => (valueOf(u, "team")?.members ?? []).filter((m) => m.presenting);

/**
 * What is still worth asking, the most telling first and never more than
 * three. Only a missing topic has to be answered; the rest have a sensible
 * value already and can be passed over.
 */
export function openQuestions(u) {
  const out = [];
  const makes = valueOf(u, "makes") ?? [], deck = makes.includes("deck");
  if (!valueOf(u, "topic")) out.push({ id: "topic", kind: "text", field: "topic", ask: "What is it about?", required: true });
  if (u.asked) return out;
  // Who hears it changes the facts, the words and the order, so a guess is asked about.
  if (u.fields.level?.from === "assumed" && !(valueOf(u, "audience") && u.fields.audience.from !== "assumed")) {
    out.push({ id: "level", kind: "choice", field: "level", ask: "Who will be listening?", choices: Object.entries(LEVELS).map(([value, l]) => ({ value, label: l.label })) });
  }
  const own = (u.own ?? []).slice(0, OWN_MOST);
  if (u.fields.makes?.from === "assumed") {
    out.push({ id: "makes", kind: "choice", field: "makes", ask: "What do you need?", many: true, best: 0,
      choices: [{ value: "deck", label: "Slides" }, { value: "report", label: "Written report" }, { value: "script", label: "Speaker script" }] });
  }
  if (deck && valueOf(u, "mode") !== "solo") {
    const size = valueOf(u, "team")?.size ?? 0, members = named(u);
    if (!valueOf(u, "team") || (size && size !== members.length)) {
      out.push({ id: "team", kind: "team", field: "team", ask: size ? `Who are the ${size} presenting, and who takes what?` : "Who is presenting?",
        rows: Math.max(size, members.length, 1), members, solo: !size });
    }
  }
  out.push(...own);
  if (deck && !valueOf(u, "maxSlides") && !valueOf(u, "slidesPerMember")) {
    out.push({ id: "maxSlides", kind: "number", field: "maxSlides", ask: "How many slides?", least: 1, most: 60, choices: [8, 12, 16].map((n) => ({ value: n, label: String(n) })), note: "Left open, it is as long as the topic needs. Title, section and ending slides are extra." });
  }
  // The card shows a usual value for these already, so they give way first.
  for (const id of ["maxSlides", "makes", "team"]) if (out.length > QUESTIONS_MOST) out.splice(out.findIndex((q) => q.id === id) >>> 0, 1);
  return out.slice(0, QUESTIONS_MOST);
}

/** Whether the work can start: everything but the topic can be left to the app. */
export const ready = (u) => Boolean(valueOf(u, "topic"));

/**
 * The brief with a person's answers in it. `answers` is `[{ id, value }]` for
 * the app's own questions and `[{ id, picked: [labels], other }]` for one the
 * model asked. Whatever is left out keeps the value it had.
 */
export function withAnswers(u, answers = []) {
  const asked = new Map(openQuestions(u).map((q) => [q.id, q]));
  let out = u;
  const decisions = [...(u.decisions ?? [])];
  for (const a of Array.isArray(answers) ? answers : []) {
    const q = asked.get(a?.id);
    if (!q) continue;
    asked.delete(q.id);
    if (q.id === "team" && a.value?.solo) { out = setField(out, "mode", "solo"); continue; }
    if (q.field) {
      if (a.value === undefined || a.value === null || FIELDS[q.field].clean(a.value) === undefined) continue;
      out = setField(out, q.field, a.value);
      continue;
    }
    const picked = q.choices.map((c) => c.label).filter((label) => (Array.isArray(a.picked) ? a.picked : []).includes(label));
    const other = text(300)(a.other);
    const said = [...(q.many ? picked : picked.slice(0, 1)), ...(other ? [other] : [])];
    if (said.length) decisions.push({ ask: q.ask, answer: said.join("; ") });
  }
  return { ...out, decisions, asked: true, own: [] };
}

const WORDS_MOST = 4000;
const SAY = {
  density: { sparse: "little text on a slide", dense: "a lot of text on a slide" },
  branding: { minimal: "minimal branding", none: "no institutional branding" },
};

/** What the brief says besides its topic, as the writing steps read it. */
export function briefingText(u) {
  const v = (key) => valueOf(u, key);
  const out = [];
  const put = (label, value) => { if (value) out.push(`- ${label}: ${value}`); };
  put("Title", v("title"));
  put("Thesis", v("thesis"));
  put("Audience", v("audience"));
  put("Emphasis", v("emphasis"));
  put("Evidence / constraints", v("evidence"));
  if (v("mode") === "solo") put("Talk mode", "one presenter");
  const members = v("mode") === "solo" ? [] : v("team")?.members ?? [];
  put("Team", members.map((m) => `${m.name}${m.roll ? ` (${m.roll})` : ""}${m.presenting ? " presents" : ""}${m.presenting && m.covers ? `: ${m.covers}` : ""}`).join("; "));
  put("Guide", [v("guide")?.name, v("guide")?.designation].filter(Boolean).join(", "));
  const course = v("academic") ?? {};
  put("Course", [course.subject, course.year, course.semester && `semester ${course.semester}`, course.exam_type].filter(Boolean).join(", "));
  put("Density", SAY.density[v("density")]);
  put("Branding", SAY.branding[v("branding")]);
  for (const d of u.decisions ?? []) out.push(`- They were asked "${d.ask}" and chose: ${d.answer}`);
  // A brief in fields loses the way something was put, which is often the point.
  const words = String(u.words ?? "").trim().slice(0, WORDS_MOST);
  return [out.length ? `The user answered:\n${out.join("\n")}` : "", words && `In their own words:\n${words}`].filter(Boolean).join("\n\n");
}

/**
 * The brief as the pipeline takes it: what to make, and the arguments for a
 * deck and for a report. Who covers what goes along by name, so nobody's part
 * is guessed.
 */
export function pipelineArgs(u, { model } = {}) {
  if (!ready(u)) throw new Error("The topic is missing: say what it is about.");
  const v = (key) => valueOf(u, key);
  const cover = v("cover") ?? [];
  // One thing to cover is a sentence; several are a list the planner checks off.
  const brief = cover.length > 1 ? `${v("topic")}\n${cover.map((c) => `- ${c}`).join("\n")}` : cover.length ? `${v("topic")}. It has to cover ${cover[0]}` : v("topic");
  const solo = v("mode") === "solo";
  const source = v("researchSource");
  const upload = ["upload", "both"].includes(source) ? contentOf(u).filter((d) => d.token).map((d) => ({ token: d.token, name: d.name })) : [];
  const readings = ["upload", "both"].includes(source) ? v("readings") ?? [] : [];
  const pictures = (u.documents ?? []).filter((d) => d.token && d.is === "picture").map((d) => ({ token: d.token, name: d.name, ...(d.shows ? { shows: d.shows } : {}) }));
  const identity = {
    team: solo ? { label: "", members: [] } : v("team") ?? { label: "", members: [] },
    guide: v("guide") ?? {}, academic: v("academic") ?? {}, chrome: { branding: v("branding") },
  };
  const shared = {
    brief, briefing: briefingText(u), researchSource: source, research: ["web", "both"].includes(source), papers: v("papers") && ["web", "both"].includes(source),
    ...(upload.length ? { upload } : {}), ...(readings.length ? { readings } : {}), density: v("density"), identity, ...(v("level") ? { level: v("level") } : {}), ...(model ? { model } : {}),
  };
  const covers = (solo ? [] : named(u)).filter((m) => m.covers).map((m) => ({ name: m.name, covers: m.covers }));
  return {
    makes: v("makes"),
    deck: {
      ...shared, theme: v("theme"), maxSlides: v("maxSlides"), imageSupply: v("imageSupply"), subtopicCount: v("subtopicCount"),
      ...(solo ? { mode: "solo" } : { mode: "team", slidesPerMember: v("slidesPerMember") }),
      ...(covers.length ? { covers } : {}), ...(pictures.length ? { pictures } : {}),
    },
    report: { ...shared, depth: v("depth") },
  };
}

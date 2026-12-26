import { mkdir, readFile, writeFile, readdir, rm } from "node:fs/promises";
import { importForEditor } from "../projects/import-generated.js";
import { deckFinished } from "../projects/finished.js";
import path from "node:path";
import { randomInt } from "node:crypto";
import YAML from "yaml";
import { DECKS, RUN_FILE } from "../paths.js";
import { fetchPage } from "../search.js";
import { excerptResearch, deepResearch, pagesForClaims, pagesOnTopic, readResearchPages } from "./research.js";
import { shareOfNotes } from "./retrieve.js";
import { readStagedPictures, readStagedUpload } from "./upload.js";
import { writePictures } from "./document-pictures.js";
import { briefAsks, planDeck, generateDeck, outlineFromTalk, sweepDeck } from "./generate.js";
import { keepTalk, readTalk, talkDigest, thinkTalk } from "./talk.js";
import { trimDeckToFit } from "./trim.js";
import { withUnits } from "./units.js";
import { keepWords, readKept, saveKept } from "./kept.js";
import { fieldLengthPass } from "./fieldlength.js";
import { critiqueDeck } from "./critic.js";
import { endsRun, stopOf } from "./stops.js";
import { coherencePass, withoutEchoes } from "./coherence.js";
import { groundDeck } from "./grounding.js";
import { assignPresenters, presentingNames } from "./team.js";
import { planSubtopics, subtopicCountFor, ownersAsked, ownersFor, partsByPerson } from "./subtopics.js";
import { AUTO_SLIDES, askedShape, talkLength, withoutShape } from "./share.js";
import { researchSubtopic, subjectTerms } from "./research.js";
import { unsourcedInText, withoutFiller, withoutInvitations, withoutUnsourced, withoutUnsourcedSentences } from "./chartfacts.js";
import { validateDeck } from "../validate.js";
import { buildReferencesSlide, citeDeckSources, citeTalk, insertReferencesSlide } from "./provenance.js";
import { generateReport } from "./report.js";
import { scoreDeck } from "../deckscore.js";
import { recordScore } from "../scorelog.js";
import { loadIdentity, deepMerge } from "./identity.js";
import { readNamed } from "./readings.js";
import { isLevel, levelNote, shapeNote, wantsPapers } from "../../packages/brief/levels.js";
import { chatJSON, researchProfile, researchExcerptCap, authorTransport } from "./ollama.js";
import { loadTheme } from "../theme.js";
import { render } from "../render.js";
import { preview } from "../preview.js";
import { renderReport, donorStatus, donorDirFor } from "../report.js";
import { presentReportSections } from "../../packages/model/report.ts";
import { analyzeQuality, qualityProblems } from "./quality.js";
import { frameUnfilled, supplyDeckImages, withoutPictureWishes } from "./images.js";
import { creditsSlide } from "../credits.js";
import { resolveTheme, takeDeckTheme } from "../my-themes.js";
import { writeDeckLook } from "../projects/look.js";

export { RUN_FILE };

export function resolveDeckTheme({ explicit = null, deck = null, meta = null } = {}) {
  return explicit ?? deck?.theme ?? meta?.theme ?? "warm-humanist";
}

export function slugify(text, max = 44) {
  const slug = String(text ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, max)
    .replace(/-+$/g, "");
  return slug || "deck";
}

const TOKEN_ALPHABET = "abcdefghijklmnopqrstuvwxyz0123456789";

function slugToken(length) {
  let out = "";
  for (let i = 0; i < length; i++) out += TOKEN_ALPHABET[randomInt(TOKEN_ALPHABET.length)];
  return out;
}

export async function uniqueSlug(base, owner = null) {
  const slug = slugify(base);
  const exists = new Set();
  try {
    for (const e of await readdir(DECKS, { withFileTypes: true })) {
      if (e.isDirectory()) exists.add(e.name);
    }
  } catch { /* no decks yet */ }

  if (!owner) {
    if (!exists.has(slug)) return slug;
    let i = 2;
    while (exists.has(`${slug}-${i}`)) i++;
    return `${slug}-${i}`;
  }

  for (let width = 4; ; width++) {
    for (let attempt = 0; attempt < 24; attempt++) {
      const candidate = `${slug}-${slugToken(width)}`;
      if (!exists.has(candidate)) return candidate;
    }
  }
}

// The part's focus stays out: it was written before any reading, and a figure
// in it would pass for one the sources gave.
function notesByPart(pages, subtopics) {
  const block = (p) => `### ${p.title}\n\n${p.text}`;
  const parts = subtopics.map((st, i) => {
    const own = pages.filter((p) => p.subtopic === i);
    return own.length ? `## Part ${i + 1} \u2014 ${st.title}\n\n${own.map(block).join("\n\n")}` : "";
  });
  return [...parts, ...pages.filter((p) => p.subtopic == null).map(block)].filter(Boolean).join("\n\n");
}

// Pages the search chose share the notes; ones a person named are kept whole.
function sharedNotes(pages, brief, cap) {
  const shared = cap ? shareOfNotes(pages, brief, cap) : null;
  return pages.map((p, i) => `## ${p.title}\n\n${shared?.[i] ?? p.text}`).join("\n\n");
}

// Fewer sources than this about the topic, and the search is made again.
const ENOUGH_PAGES = 6;

/**
 * What the run is built from: the person's own file, or pages searched for,
 * read and judged. A page about something else is worse than none: it is
 * planned from, written from and cited. When most turn out to be, the topic
 * itself is searched before anything is made of the rest.
 */
async function gather({ dir, topic, briefing = "", src, subtopics = null, sources = [], papers = false, level = null, model, signal, onProgress }) {
  if (src.mode === "upload") {
    onProgress?.({ status: "researching", source: "upload" });
    const own = src.files.map((f) => ({ url: null, title: f.name, words: f.words, kind: "user-provided", text: f.text }));
    const theirs = own.map(({ title, words }) => ({ kind: "user-provided", name: title, title, words }));
    const named = src.readings?.length ? await readNamed(src.readings, { signal, onProgress: (p) => onProgress?.({ status: "reading_named", ...p }) }) : { pages: [], unread: [] };
    if (named.unread.length) {
      await mkdir(path.join(dir, "research"), { recursive: true });
      await writeFile(path.join(dir, "research", "unread.json"), JSON.stringify(named.unread, null, 2), "utf8");
      onProgress?.({ status: "unread", unread: named.unread });
    }
    if (!src.web && !own.length && !named.pages.length) throw new Error(`Nothing you named could be read. ${named.unread.map((u) => `${u.asked}: ${u.why}.`).join(" ")} Attach the files themselves, or let it search the web too.`);
    own.push(...named.pages);
    theirs.push(...named.pages.map(({ url, title, words }) => ({ url, title, words, chosen: true })));
    // Their files are what the work is made of; the web only adds to them, so
    // a search that finds nothing takes nothing away.
    const web = src.web ? await gather({ dir, topic, briefing, src: { mode: "web" }, subtopics, sources, papers, level, model, signal, onProgress }).catch((err) => {
      if (signal?.aborted || endsRun(err)) throw err;
      return null;
    }) : null;
    if (src.web && !web?.pages.length) onProgress?.({ status: "files_only" });
    const held = new Set(named.pages.map((p) => p.url));
    const pages = [...own, ...(web?.pages ?? []).filter((p) => !held.has(p.url))];
    const text = [src.text, ...named.pages.map((p) => `## ${p.title}\n\n${p.text}`), web?.text].filter(Boolean).join("\n\n");
    await writeResearch(dir, { text, sources: [...theirs, ...(web?.sources ?? []).filter((s) => !held.has(s.url))], pages });
    await writePictures(path.join(dir, "research"), src.files.flatMap((f) => f.pictures.map((p) => ({ ...p, from: f.name }))));
    return { text, pages, document: src.text || null, unread: named.unread };
  }
  if (src.mode !== "web") return { text: "", pages: [], document: null };
  onProgress?.({ status: "researching" });
  const report = (p) => onProgress?.({ status: "researching", ...p });
  const named = sources.length > 0;
  // People in the field expect the field's own papers, asked for or not.
  const papersToo = papers || (!named && wantsPapers(level));
  let r = subtopics?.length && !named
    ? await runSubtopicResearch({ brief: topic, subtopics, papers: papersToo, level, onProgress: report })
    : await runResearch(topic, sources, report, { papers: papersToo, briefing, level });
  if (!named && r.pages.length) {
    onProgress?.({ status: "judging" });
    const aside = [];
    let judged = await pagesOnTopic(topic, r.pages, { model, signal, level });
    aside.push(...judged.aside);
    if (judged.kept.length < ENOUGH_PAGES && aside.length) {
      const again = await runResearch(topic, [], report, { papers: false, briefing, level });
      const known = new Set(r.pages.map((p) => p.url));
      const more = await pagesOnTopic(topic, again.pages.filter((p) => !known.has(p.url)), { model, signal, level });
      aside.push(...more.aside);
      judged = { kept: [...judged.kept, ...more.kept] };
      r = { ...r, sources: [...r.sources, ...again.sources.filter((s) => !known.has(s.url))] };
    }
    if (aside.length) {
      const off = new Set(aside.map((a) => a.url).filter(Boolean));
      const pages = judged.kept;
      r = {
        pages,
        sources: r.sources.filter((s) => !off.has(s.url)),
        text: subtopics?.length ? notesByPart(pages, subtopics) : sharedNotes(pages, topic, await researchExcerptCap()),
      };
      await mkdir(path.join(dir, "research"), { recursive: true });
      await writeFile(path.join(dir, "research", "set-aside.json"), JSON.stringify(aside, null, 2), "utf8");
      onProgress?.({ status: "judged", kept: pages.length, aside: aside.length });
    }
  }
  if (r.pages.length || r.sources.length) await writeResearch(dir, { text: r.text, sources: r.sources, pages: r.pages });
  // Counted as they are kept on disk, where a page with no text is left out.
  return { text: r.text, pages: r.pages.filter((p) => String(p.text ?? "").trim()), sources: r.sources, document: null };
}

/** One more search while the talk is thought through, and its pages kept with the rest. */
function looksFurther({ topic, pages, web, level = null, model, signal, onProgress }) {
  let added = [];
  return {
    seek: web ? async (wanted) => {
      added = await pagesForClaims(topic, wanted, { known: pages.map((p) => p.url), profile: await researchProfile(), level, model, signal, onProgress: (p) => onProgress?.({ status: "researching", ...p }) });
      return added;
    } : null,
    keep: async (dir) => {
      if (!added.length) return;
      const [text, sources] = await Promise.all([
        readFile(path.join(dir, "research", "notes.md"), "utf8").catch(() => ""),
        readFile(path.join(dir, "research", "sources.json"), "utf8").then(JSON.parse, () => []),
      ]);
      await writeResearch(dir, {
        text: [text, ...added.map((p) => `## ${p.title}\n\n${p.text}`)].filter(Boolean).join("\n\n"),
        sources: [...sources, ...added.map(({ url, title, words }) => ({ url, title, words }))],
        pages: [...pages, ...added],
      });
    },
  };
}

/**
 * The outline, from the whole talk thought through first. The plain planner
 * stands in only when no plan came of it.
 */
async function thinkAndPlan({ dir, topic, briefing, pages, document, given = [], level = null, amount = "auto", identity, subtopics, owners, partCount = null, theme, research, maxSlides, slidesPerMember, model, signal, onProgress }) {
  const presenters = presentingNames(identity);
  const { total, exact } = talkLength({ maxSlides, slidesPerMember, people: presenters.length });
  // Parts somebody presents, or a number of them that was asked for, are
  // kept. Others were only a way to search: the argument finds its own.
  const fixed = subtopics?.length && (owners?.length || partCount) ? subtopics : null;
  const looked = looksFurther({ topic, pages, web: pages.some((p) => p.url), level, model, signal, onProgress });
  const thought = await thinkTalk({
    brief: topic, briefing, pages, document, given, identity, asks: briefAsks(topic), seek: looked.seek,
    parts: fixed, searched: subtopics ?? [], owners: fixed ? owners : null,
    // Unasked, a talk is as long as its argument and no longer than people sit through.
    total: exact ? total : Math.min(total, Math.max(AUTO_POINTS, presenters.length)), exact,
    partsMost: fixed?.length ?? Math.max(3, Math.min(5, Math.round(total / 4))),
    cap: await researchExcerptCap({ model }), level, amount, model, signal, onProgress,
  }).catch((err) => {
    if (signal?.aborted || endsRun(err)) throw err;
    return null;
  });
  await looked.keep(dir);
  if (thought) {
    await keepTalk(dir, thought.talk);
    onProgress?.({ status: "planning" });
    return { plan: await outlineFromTalk(thought.talk, { total, exact, owners: fixed ? owners : null }), stats: thought.stats };
  }
  onProgress?.({ status: "planning" });
  return planDeck({
    brief: topic, briefing: [briefing, levelNote(level), shapeNote(level)].filter(Boolean).join("\n\n"), theme, identity,
    research: excerptResearch(research, await researchExcerptCap({ model })),
    maxSlides, model, signal, slidesPerMember,
    sections: subtopics?.map((s) => s.title) ?? null,
    focuses: subtopics?.map((s) => s.focus) ?? [],
    owners,
  });
}

const AUTO_POINTS = 14;

const ABSTRACT_LEAST = 60;

/** Papers on a brief: those that can be read in full, and the abstracts of the rest. */
async function papersOn(brief, profile) {
  const { searchPapers, paperFullTexts, mergePapers } = await import("../papers.js");
  const { papers } = await searchPapers(brief, { limit: profile.papers_limit });
  const full = await paperFullTexts(papers, { top: profile.papers_fulltext }), read = new Set(full.map((f) => f.title));
  const abstracts = papers.filter((p) => !read.has(p.title)).map((p) => ({ url: p.url, title: p.title, text: String(p.abstract ?? "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim() }))
    .map((p) => ({ ...p, words: p.text.split(" ").length })).filter((p) => p.words >= ABSTRACT_LEAST);
  const known = new Set(full.map((f) => String(f.title).toLowerCase()));
  return { pages: [...full, ...abstracts], sources: [...mergePapers([], papers).filter((p) => !known.has(String(p.title).toLowerCase())), ...full.map(({ url, title, words }) => ({ url, title, words, kind: "paper" }))] };
}

export async function runSubtopicResearch({ brief, subtopics, papers = false, level = null, onProgress } = {}) {
  const profile = await researchProfile();
  const allSources = [];
  const allPages = [];
  // A few parts at a time: eleven presenters' topics one after another took
  // six minutes, nearly all of it waiting for pages.
  const read = new Array(subtopics.length);
  let next = 0;
  const readParts = async () => {
    while (next < subtopics.length) {
      const i = next++;
      const st = subtopics[i];
      onProgress?.({ status: "researching", subtopic: st.title, index: i, total: subtopics.length });
      read[i] = await researchSubtopic({
        title: st.title,
        focus: st.focus ?? "",
        topic: brief,
        profile, level,
        onProgress: (p) => onProgress?.({ status: "researching", subtopic: st.title, ...p }),
      });
    }
  };
  await Promise.all(Array.from({ length: Math.min(3, subtopics.length) }, readParts));

  // One page can answer for several parts; it is read, and cited, once.
  const held = new Set();
  for (const [i, st] of subtopics.entries()) {
    const tagged = read[i].pages.filter((p) => !held.has(p.url)).map((p) => ({ ...p, subtopic: i }));
    for (const p of tagged) held.add(p.url);
    allPages.push(...tagged);
    allSources.push(...tagged.map(({ url, title, words }) => ({ url, title, words, subtopic: i })));
  }

  if (papers && brief?.trim()) {
    onProgress?.({ status: "papers" });
    const found = await papersOn(brief.trim(), profile);
    allPages.push(...found.pages);
    allSources.push(...found.sources);
  }

  return {
    text: notesByPart(allPages, subtopics),
    sources: allSources,
    pages: allPages.map((s) => ({ url: s.url ?? null, title: s.title ?? "", words: s.words ?? 0, text: s.text ?? "", ...(s.subtopic != null ? { subtopic: s.subtopic } : {}) })),
  };
}

export async function runResearch(brief, sources = [], onProgress, { papers = false, briefing = "", level = null } = {}) {
  const profile = await researchProfile();
  let out = [];
  let cap = null;
  const allSources = [];
  if (sources.length) {
    const pages = await Promise.all(sources.map((url) => fetchPage(url)));
    out = pages.filter((p) => p.ok);
  } else if (brief?.trim()) {
    const r = await deepResearch(brief.trim(), { onProgress, profile, briefing, level });
    out = r.pages;
    cap = await researchExcerptCap();
  }
  allSources.push(...out.map(({ url, title, words }) => ({ url, title, words })));
  let text = sharedNotes(out, String(brief ?? "").trim(), cap);

  if (papers && brief?.trim()) {
    onProgress?.({ status: "papers" });
    const found = await papersOn(brief.trim(), profile);
    out.push(...found.pages);
    allSources.push(...found.sources);
    text = [text, ...found.pages.map((f) => `## ${f.title}\n\n${f.text}`)].filter(Boolean).join("\n\n");
  }

  return {
    text,
    sources: allSources,
    pages: out.map((s) => ({ url: s.url ?? null, title: s.title ?? "", words: s.words ?? 0, text: s.text ?? "" })),
  };
}

const countWords = (text) => text.split(/\s+/).filter(Boolean).length;

// Pictures somebody attached to be shown, numbered as the plan calls them.
async function attachPictures(dir, list) {
  const found = [];
  for (const p of (Array.isArray(list) ? list : []).slice(0, 24)) {
    const [picture] = await readStagedPictures(p?.token);
    if (!picture) throw new Error(`${p?.name ? `"${String(p.name).slice(0, 120)}"` : "An attached picture"} is no longer here. Attach it again.`);
    found.push({ ...picture, name: `Picture ${found.length + 1}`, caption: String(p.shows ?? picture.caption ?? "").trim().slice(0, 120), from: String(p.name ?? "").slice(0, 120), given: true });
  }
  return (await writePictures(path.join(dir, "research"), found)).map(({ name, caption, file }) => ({ name, caption, file: `research/figures/${file}` }));
}

async function uploadedFiles(upload) {
  const files = [];
  for (const u of [upload].flat()) {
    if (!u || typeof u !== "object") continue;
    let { text, name, pictures = [] } = u;
    if (u.token) {
      const staged = await readStagedUpload(u.token);
      if (!staged) throw new Error(`${u.name ? `"${String(u.name).slice(0, 120)}"` : "the uploaded file"} is missing — re-upload it from the briefing before planning`);
      text = staged.text;
      name = staged.name || name;
      pictures = await readStagedPictures(u.token);
    }
    text = typeof text === "string" ? text.trim() : "";
    if (text) files.push({ name: name || "upload", text, words: countWords(text), pictures: (Array.isArray(pictures) ? pictures : []).filter((p) => Buffer.isBuffer(p?.bytes)) });
  }
  if (!files.length) throw new Error("no uploaded file content — re-upload the document in the briefing");
  return files;
}

/** Where the content comes from: the person's own files, the web, both, or neither. */
export async function resolveResearchSource({ researchSource, research, papers, sources, upload, readings }) {
  if (researchSource === "upload" || researchSource === "both") {
    const files = readings?.length && ![upload].flat().some(Boolean) ? [] : await uploadedFiles(upload);
    const text = files.map((f) => f.text).join("\n\n");
    return { mode: "upload", text, name: files.map((f) => f.name).join(", "), words: countWords(text), files, ...(readings?.length ? { readings } : {}), ...(researchSource === "both" ? { web: true } : {}) };
  }
  if (researchSource === "none") return { mode: "none" };
  if (researchSource === "web") return { mode: "web" };
  return { mode: research || papers || (sources?.length ?? 0) > 0 ? "web" : "none" };
}

export const NOTHING_FOUND =
  "Research found nothing about this topic. Search engines sometimes refuse requests for a while: " +
  "try again in a few minutes, add links or a file of your own, or choose \"No research\".";

export async function writeResearch(dir, { text, sources, pages }) {
  const rdir = path.join(dir, "research");
  await mkdir(rdir, { recursive: true });
  await writeFile(path.join(rdir, "notes.md"), text, "utf8");
  await writeFile(path.join(rdir, "sources.json"), JSON.stringify(sources, null, 2), "utf8");
  if (Array.isArray(pages) && pages.length) {
    const records = pages
      .filter((p) => typeof p?.text === "string" && p.text.trim())
      .map((p) => ({
        url: p.url ?? null,
        title: p.title ?? "",
        words: p.words ?? 0,
        ...(p.kind ? { kind: p.kind } : {}),
        ...(p.subtopic != null ? { subtopic: p.subtopic } : {}),
        text: p.text,
      }));
    if (records.length) {
      await writeFile(path.join(rdir, "pages.json"), JSON.stringify(records), "utf8");
    }
  }
}

async function groundNotesLabel(dir) {
  try {
    const meta = YAML.parse(await readFile(path.join(dir, "meta.yaml"), "utf8")) ?? {};
    return meta.researchSource === "upload" ? "your uploaded file" : "research/notes.md";
  } catch {
    return "research/notes.md";
  }
}

export async function createDeck({
  brief, briefing = "", sources = [], readings = [], research = false, papers = false, researchSource = null,
  upload = null, theme = null, maxSlides = null, imageSupply = "none",
  slidesPerMember = null, density = "balanced", mode = null, subtopicCount = null, covers = null, pictures = [], level = null,
  model, identity, owner, onProgress, signal, look = null,
}) {
  if (!brief?.trim()) throw new Error("brief is required");
  // One of the person's saved themes is found before any work is paid for.
  const chosen = await resolveTheme(theme);
  if (look) chosen.look = look;
  theme = chosen.theme ?? (chosen.look ? "warm-humanist" : null);

  // What the brief says about people and length counts wherever the settings
  // leave it open; "we are 11" outranks a saved team of four.
  const shape = askedShape(brief);
  const topic = withoutShape(brief).trim();
  maxSlides = Number(maxSlides) > 0 ? Number(maxSlides) : shape.maxSlides ?? AUTO_SLIDES;
  slidesPerMember = Number(slidesPerMember) > 0 ? Number(slidesPerMember) : shape.slidesPerMember ?? null;
  if (shape.solo) mode = "solo";
  else if (shape.people) {
    mode ??= "team";
    if (mode === "team") identity = { ...(identity ?? {}), team: { ...(identity?.team ?? {}), size: shape.people } };
  }

  const slug = await uniqueSlug(topic, owner);
  const dir = path.join(DECKS, slug);
  await mkdir(dir, { recursive: true });

  if (chosen.look) await writeDeckLook(dir, { ...chosen.look, base: theme });

  const snapshot = identity && typeof identity === "object"
    ? {
        academic: identity.academic ?? {},
        guide: identity.guide ?? {},
        team: identity.team ?? {},
        chrome: identity.chrome ?? {},
      }
    : {};

  const meta = {
    slug, brief, sources, research, papers, theme, maxSlides, density,
    ...(briefing?.trim() ? { briefing: briefing.trim() } : {}),
    ...(researchSource ? { researchSource } : {}),
    ...(imageSupply && imageSupply !== "none" ? { imageSupply } : {}),
    ...(slidesPerMember != null ? { slidesPerMember } : {}),
    ...(mode === "team" || mode === "solo" ? { mode } : {}),
    ...(subtopicCount != null ? { subtopicCount } : {}),
    ...(isLevel(level) ? { level } : {}),
    status: "planning",
    createdAt: new Date().toISOString(),
    ...(owner ? { owner } : {}),
    ...snapshot,
  };
  await writeFile(path.join(dir, "meta.yaml"), YAML.stringify(meta), "utf8");

  const identityObj = deepMerge(await loadIdentity(), { ...(identity ?? {}), ...(mode === "team" || mode === "solo" ? { mode } : {}) });
  const src = await resolveResearchSource({ researchSource, research, papers, sources, upload, readings });
  const splitMode = mode === "team" || mode === "solo" ? mode : null;
  let subtopics = null;
  let owners = null;
  const presenting = presentingNames(identityObj);
  const byPerson = splitMode === "team" ? partsByPerson(covers, presenting) : null;
  if (byPerson) {
    subtopics = meta.subtopics = byPerson;
    owners = meta.owners = presenting;
    await writeFile(path.join(dir, "meta.yaml"), YAML.stringify(meta), "utf8");
  } else if (splitMode) {
    onProgress?.({ status: "splitting" });
    try {
      const split = await planSubtopics({
        brief: topic, briefing: [briefing, levelNote(level, { about: "Every part" }), shapeNote(level)].filter(Boolean).join("\n\n"), document: src.mode === "upload" ? src.text : "", identity: identityObj,
        count: subtopicCountFor({ mode: splitMode, subtopicCount, identity: identityObj, maxSlides }),
        model, signal,
      });
      if (split.subtopics.length) {
        subtopics = split.subtopics;
        // Fewer parts than people leaves nobody to own a whole one: the
        // slides are shared out instead.
        owners = presenting.length && presenting.length <= subtopics.length ? ownersAsked(subtopics, ownersFor(subtopics, presenting), covers) : null;
        meta.subtopics = subtopics;
        if (owners) meta.owners = owners;
        await writeFile(path.join(dir, "meta.yaml"), YAML.stringify(meta), "utf8");
      }
    } catch { /* a failed split falls back to the legacy whole-brief flow */ }
  }

  const found = await gather({ dir, topic, briefing, src, subtopics, sources, papers, level, model, signal, onProgress });
  const given = await attachPictures(dir, pictures);
  // Asked for research and finding none, a deck written anyway is the
  // model's memory passed off as evidence. The person decides, not the run.
  if (src.mode === "web" && !found.text) throw new Error(NOTHING_FOUND);

  const { plan, stats } = await thinkAndPlan({
    dir, topic, briefing, ...found, given, level, amount: imageSupply ?? "none", research: found.text, identity: identityObj, subtopics, owners,
    partCount: Number(subtopicCount) > 0 ? Number(subtopicCount) : null,
    theme: theme ? await loadTheme(theme) : undefined,
    maxSlides, slidesPerMember: splitMode === "solo" ? null : slidesPerMember, model, signal, onProgress,
  });

  if (!plan.slides?.length) throw new Error("The model produced no outline.");

  await writeFile(path.join(dir, "plan.yaml"), YAML.stringify(plan), "utf8");
  meta.status = "planned";
  await writeFile(path.join(dir, "meta.yaml"), YAML.stringify(meta), "utf8");

  return { slug, plan, stats, ...(found.unread?.length ? { unread: found.unread } : {}) };
}

export function reportUnavailable(donor) {
  return donor.reason === "ambiguous"
    ? `this server has ${donor.donors.length} report templates and cannot choose between them — an admin should leave exactly one`
    : "this server has no report template installed — reports cannot be produced until an admin uploads one";
}

export async function createReport({
  brief, briefing = "", sources = [], readings = [], research = false, papers = false, researchSource = null,
  upload = null, depth = "full", density = "balanced", level = null,
  model, identity, owner, onProgress, signal,
}) {
  if (!brief?.trim()) throw new Error("brief is required");

  const donor = await donorStatus(await donorDirFor(owner));
  if (!donor.ok) throw new Error(reportUnavailable(donor));

  const slug = await uniqueSlug(brief, owner);
  const dir = path.join(DECKS, slug);
  await mkdir(dir, { recursive: true });

  const snapshot = identity && typeof identity === "object"
    ? { academic: identity.academic ?? {}, guide: identity.guide ?? {}, team: identity.team ?? {}, chrome: identity.chrome ?? {} }
    : {};

  const meta = {
    slug, brief, sources, research, papers, depth, density,
    ...(isLevel(level) ? { level } : {}),
    ...(researchSource ? { researchSource } : {}),
    status: "report",
    createdAt: new Date().toISOString(),
    ...(owner ? { owner } : {}),
    ...snapshot,
  };
  await writeFile(path.join(dir, "meta.yaml"), YAML.stringify(meta), "utf8");

  const src = await resolveResearchSource({ researchSource, research, papers, sources, upload, readings });
  const topic = withoutShape(brief).trim() || brief;
  const found = await gather({ dir, topic, briefing, src: src.mode === "none" ? { mode: "web" } : src, sources, papers, level, model, signal, onProgress });
  if (!found.text) throw new Error("Research produced nothing to write the report from.");
  // The same thinking a deck gets, kept with the report: slides made from it
  // later argue the same thing.
  const looked = looksFurther({ topic, pages: found.pages, web: found.pages.some((p) => p.url), level, model, signal, onProgress });
  const thought = await thinkTalk({
    brief: topic, briefing, pages: found.pages, document: found.document, identity: identity ?? null, asks: briefAsks(topic), seek: looked.seek,
    total: AUTO_POINTS, cap: await researchExcerptCap({ model }), level, model, signal, onProgress,
  }).catch((err) => { if (signal?.aborted || endsRun(err)) throw err; return null; });
  await looked.keep(dir);
  if (thought) await keepTalk(dir, thought.talk);

  const g = await generateReport({
    slug, depth, density, model, signal, onProgress, requirePlan: false,
  });

  onProgress?.({ status: "rendering" });
  const doc = await renderReport({ reportFile: g.reportFile });

  meta.status = "ready";
  meta.updatedAt = new Date().toISOString();
  await writeFile(path.join(dir, "meta.yaml"), YAML.stringify(meta), "utf8");

  return {
    slug,
    title: g.report.title,
    sections: g.sections,
    skipped: g.skipped,
    reportFile: g.reportFile,
    docx: doc.outFile,
  };
}

export async function createDeckFromReport({
  slug, theme = null, model, identity, onProgress, signal,
}) {
  const dir = path.join(DECKS, slug);
  const reportFile = path.join(dir, "report.yaml");
  let report;
  try {
    report = YAML.parse(await readFile(reportFile, "utf8"));
  } catch {
    throw new Error(`no decks/${slug}/report.yaml — generate report content first`);
  }

  let researchText = "";
  try {
    researchText = await readFile(path.join(dir, "research", "notes.md"), "utf8");
  } catch { /* report may have no research pass */ }

  const identityObj = identity ?? (await loadIdentity(dir));

  let meta = {};
  try {
    meta = YAML.parse(await readFile(path.join(dir, "meta.yaml"), "utf8")) ?? {};
  } catch { /* no meta yet */ }

  const themeName = resolveDeckTheme({ explicit: await takeDeckTheme(theme, dir), meta });
  meta.theme = themeName;
  const themeObj = await loadTheme(themeName);

  const brief = reportBrief(report);

  const { plan, stats } = await thinkAndPlan({
    dir, topic: brief, briefing: meta.briefing ?? "", level: meta.level ?? null, amount: meta.imageSupply ?? "none", identity: identityObj, theme: themeObj,
    pages: await readResearchPages(dir) ?? (researchText ? [{ title: "Notes", text: researchText }] : []), document: null, research: researchText,
    maxSlides: meta.maxSlides ?? 24, slidesPerMember: meta.slidesPerMember ?? null, model, signal, onProgress,
  });

  if (!plan.slides?.length) throw new Error("The model produced no outline.");

  meta.status = "planned";
  meta.brief = report.title ?? meta.brief ?? "";
  meta.updatedAt = new Date().toISOString();
  await writeFile(path.join(dir, "meta.yaml"), YAML.stringify(meta), "utf8");
  await writeFile(path.join(dir, "plan.yaml"), YAML.stringify(plan), "utf8");

  return { slug, plan, stats };
}

export function formatProgress(p) {
  const at = p?.done != null ? p.done + 1 : (p?.index != null ? p.index + 1 : null);
  const count = at != null && p?.total != null ? ` ${at}/${p.total}` : "";
  return `${p?.status ?? ""}${count}`;
}

function reportBrief(report) {
  const content = report?.content ?? {};
  const lines = [report?.title ?? ""];
  if (report?.subtitle) lines.push(report.subtitle);
  for (const name of presentReportSections(report)) {
    const sec = content[name];
    if (!sec || typeof sec !== "object") continue;
    const text = [...(sec.paragraphs ?? []), ...(sec.entries ?? [])]
      .map((p) => String(p).trim()).filter(Boolean).join(" ");
    const excerpt = text.slice(0, 600);
    if (excerpt) lines.push(`\n${name}: ${excerpt}${text.length > 600 ? "…" : ""}`);
  }
  return lines.join("\n");
}

export async function writeDeckContent({
  slug, plan, theme = null, model, identity, onProgress, signal, resume = false,
}) {
  const dir = path.join(DECKS, slug);
  let meta = {};
  try {
    meta = YAML.parse(await readFile(path.join(dir, "meta.yaml"), "utf8")) ?? {};
  } catch { /* planned deck written before meta existed — carry on */ }
  theme = await takeDeckTheme(theme, dir);

  const identityObj = identity ?? (await loadIdentity(dir));

  let researchText = "";
  try {
    researchText = await readFile(path.join(dir, "research", "notes.md"), "utf8");
  } catch { /* no research pass */ }

  let baseDeck = null;
  let fromIndex = 0;
  if (resume) {
    try {
      baseDeck = YAML.parse(await readFile(path.join(dir, "deck.yaml"), "utf8"));
    } catch { /* no partial deck yet — start fresh */ }
    fromIndex = baseDeck?.slides?.length ?? 0;
    let stored = null;
    try {
      stored = YAML.parse(await readFile(path.join(dir, "plan.yaml"), "utf8"));
    } catch { /* fall through to .run.json */ }
    if (!stored?.slides?.length) {
      try {
        stored = JSON.parse(await readFile(path.join(dir, RUN_FILE), "utf8"))?.plan ?? null;
      } catch { /* no checkpoint either */ }
    }
    if (stored?.slides?.length) plan = stored;
  }

  const themeName = resolveDeckTheme({ explicit: theme, deck: baseDeck, meta });
  const themeObj = await loadTheme(themeName);
  // A theme changed after the outline is the one the project opens in.
  if (theme) meta.theme = themeName;

  await writeFile(path.join(dir, "plan.yaml"), YAML.stringify(plan), "utf8");

  // A run taken up again keeps what the slides already written lost.
  const before = (fromIndex > 0 ? await readKept(dir, RUN_FILE) : []).filter((k) => k.index < fromIndex);
  const run = {
    kind: "deck-generation",
    status: "writing",
    plan: {
      title: plan.title ?? "",
      subtitle: plan.subtitle ?? "",
      sections: plan.sections ?? [],
      slides: plan.slides ?? [],
    },
    total: plan.slides?.length ?? 0,
    written: fromIndex,
    uncut: await readUncut(dir),
    kept: before,
    startedAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  await writeFile(path.join(dir, RUN_FILE), JSON.stringify(run, null, 2), "utf8");

  meta.status = "writing";
  meta.updatedAt = new Date().toISOString();
  await writeFile(path.join(dir, "meta.yaml"), YAML.stringify(meta), "utf8");

  onProgress?.({ status: "writing", phase: "planned", slides: plan.slides?.length ?? 0 });
  const checkpoint = (patch) => updateRun(dir, patch);
  const res = await generateDeck({
    brief: meta.brief ?? plan.title ?? "", briefing: meta.briefing ?? "",
    plan,
    theme: themeObj,
    identity: identityObj,
    research: excerptResearch(researchText, await researchExcerptCap({ model })),
    maxSlides: meta.maxSlides ?? 24,
    slidesPerMember: meta.slidesPerMember ?? null,
    model,
    signal,
    baseDeck,
    fromIndex,
    talk: await readTalk(dir),
    ...(meta.level ? { level: meta.level } : {}),
    onProgress: (p) => onProgress?.({ status: "writing", ...p }),
    onSlide: async (deck, written, total, uncut, kept) => {
      await writeFile(path.join(dir, "deck.yaml"), YAML.stringify(deck), "utf8");
      await checkpoint((cp) => ({ written, uncut: { ...cp.uncut, ...uncut }, ...(kept ? { kept: [...before, ...kept] } : {}) }));
    },
  }).catch(async (err) => {
    // Kept with the deck, so whoever opens it later sees why it ends here.
    const { budget, ...stop } = stopOf(err) ?? {};
    if (stop.code) await checkpoint(() => ({ stop: { ...stop, at: new Date().toISOString() } })).catch(() => {});
    throw err;
  });

  if (!res.ok || !res.deck) {
    throw new Error(res.errors?.join("; ") || "Generation failed");
  }
  if ((plan.slides?.length ?? 0) > 0 && (res.skipped?.length ?? 0) >= plan.slides.length) {
    // Every slide fell back to a placeholder, so onSlide never fired and no
    // deck.yaml exists — fail here with the reasons instead of crashing
    // later in finalize with a bare ENOENT.
    const reasons = res.skipped.slice(0, 3).map((s) => `[${s.index}] ${s.type}: ${s.reason}`).join("; ");
    throw new Error(
      `every slide fell back to a placeholder — nothing was written: ${reasons}${res.skipped.length > 3 ? ` (+${res.skipped.length - 3} more)` : ""}`,
    );
  }
  // onSlide saved the deck as each slide was written. What generateDeck does
  // once the last one is (recovered slides, presenters, section names) exists
  // only in what it returned, and the finishing pass reads the file.
  await writeFile(path.join(dir, "deck.yaml"), YAML.stringify(res.deck), "utf8");
  await checkpoint(() => ({ kept: [...before, ...(res.kept ?? [])] }));
  return { deck: res.deck, plan, skipped: res.skipped ?? [], stats: res.stats, problems: res.problems ?? [] };
}

async function updateRun(dir, patch) {
  const cp = JSON.parse(await readFile(path.join(dir, RUN_FILE), "utf8"));
  await writeFile(path.join(dir, RUN_FILE), JSON.stringify({ ...cp, ...patch(cp), updatedAt: new Date().toISOString() }, null, 2), "utf8");
}

async function readUncut(dir) {
  try { return JSON.parse(await readFile(path.join(dir, RUN_FILE), "utf8"))?.uncut ?? {}; } catch { return {}; }
}

export async function finalizeDeck({
  slug, theme = null, model, identity, onProgress, signal, critic = false, write = null, chat = null,
  imageSupply = null,
  critique = critiqueDeck,
}) {
  const modelChat = typeof chat === "function" ? chat : chatJSON;
  const dir = path.join(DECKS, slug);
  const deckFile = path.join(dir, "deck.yaml");
  let meta = {};
  try {
    meta = YAML.parse(await readFile(path.join(dir, "meta.yaml"), "utf8")) ?? {};
  } catch { /* optional */ }

  theme = await takeDeckTheme(theme, dir);
  const deck = YAML.parse(await readFile(deckFile, "utf8"));
  let plan = {};
  try {
    plan = YAML.parse(await readFile(path.join(dir, "plan.yaml"), "utf8")) ?? {};
  } catch { /* optional */ }
  const talk = await readTalk(dir);
  const themeName = resolveDeckTheme({ explicit: theme, deck, meta });
  deck.theme = themeName;
  if (theme) meta.theme = themeName;

  let researchText = "";
  try {
    researchText = await readFile(path.join(dir, "research", "notes.md"), "utf8");
  } catch { /* no research pass */ }

  const label = await groundNotesLabel(dir);
  const groundOnce = (d) => {
    const g = groundDeck(d, researchText, { label });
    return { deck: g.notes, problems: g.problems };
  };

  let grounded = groundOnce(deck);
  await writeFile(deckFile, YAML.stringify(grounded.deck), "utf8");

  let repaired = grounded;
  let kept = await readKept(dir, RUN_FILE);
  const passSkips = [];
  const optionalPass = async (label, run) => {
    try {
      return await run();
    } catch (err) {
      if (err.name === "AbortError") throw err;
      passSkips.push(`${label} skipped: ${String(err.message).slice(0, 140)}`);
      return null;
    }
  };

  if (!signal?.aborted) {
    onProgress?.({ status: "field_length_checking" });
    const fix = await optionalPass("field-length pass", async () => fieldLengthPass({
      deck: grounded.deck,
      uncut: await readUncut(dir),
      themeName,
      research: excerptResearch(researchText, await researchExcerptCap({ model })),
      model,
      signal,
      chat: modelChat,
      onProgress: (p) => onProgress?.({ status: "field_length", ...p }),
    }));
    if (fix?.repaired?.length) {
      kept = keepWords(kept, fix.repaired);
      repaired = { deck: fix.deck, problems: groundOnce(fix.deck).problems };
      await writeFile(deckFile, YAML.stringify(repaired.deck), "utf8");
    }
    for (const p of (fix?.problems ?? []).slice(0, 6)) passSkips.push(p);
  }

  const trimOnce = async (candidate) => {
    const trimRes = await trimDeckToFit({
      deck: candidate,
      themeName,
      signal,
    });
    kept = keepWords(kept, trimRes.trimmed);
    const g = groundOnce(trimRes.deck);
    await writeFile(deckFile, YAML.stringify(g.deck), "utf8");
    return { ...trimRes, grounded: g };
  };

  let tr = await trimOnce(await withoutEchoes(repaired.deck));

  let coherence = null;
  {
    onProgress?.({ status: "coherence_checking" });
    const pass = await optionalPass("coherence pass", async () => coherencePass({
      deck: tr.grounded.deck,
      sections: plan.sections ?? [],
      argument: [talkDigest(talk), levelNote(meta.level, { about: "Every slide" })].filter(Boolean).join("\n\n"),
      model,
      signal,
      chat: modelChat,
      onProgress: (e) => onProgress?.({ status: "coherence", ...e }),
    }));
    coherence = pass;
    if (pass?.findings?.length) {
      const g = groundOnce(await withoutEchoes(pass.deck));
      tr = await trimOnce(g.deck);
    }
  }

  // The passes since the writing are asked to keep to the notes; this holds
  // them to it, as the writing was held.
  {
    const given = researchText.trim() ? `${researchText}\n${meta.brief ?? ""}\n${typeof meta.briefing === "string" ? meta.briefing : ""}` : "";
    const subject = `${subjectTerms(meta.brief ?? "").join(" ")} ${plan.title ?? ""}`;
    const asked = [meta.brief, typeof meta.briefing === "string" ? meta.briefing : "", plan.title, JSON.stringify(identity ?? {})].join("\n");
    const slides = tr.grounded.deck.slides
      .map((s) => (unsourcedInText(s, given, subject).length ? withoutUnsourced(s, given, subject) : s))
      .map((s) => withoutFiller(withoutInvitations(s, asked)));
    const held = { ...tr.grounded.deck, slides };
    // What was kept is offered back to the slide, so it is held to the same.
    kept = kept.map((k) => ({ ...k, whole: withoutUnsourcedSentences(k.whole, given, subject) })).filter((k) => k.whole);
    if (slides.some((s, i) => s !== tr.grounded.deck.slides[i]) && (await validateDeck(held)).ok) {
      const g = groundOnce(held);
      tr = { ...tr, deck: g.deck, grounded: g };
      await writeFile(deckFile, YAML.stringify(g.deck), "utf8");
    }
  }

  let imageResult = null;
  const amount = imageSupply ?? meta.imageSupply ?? "none", wantsPictures = amount !== "none";
  if (wantsPictures) {
    try {
      const r = await supplyDeckImages(tr.grounded.deck, dir, {
        amount,
        signal,
        onProgress: (e) => onProgress?.({ status: "images", ...e }),
        describeSeat: async (slide) => {
          const said = [slide.headline, ...(slide.points ?? [])].filter(Boolean).join(" — ").slice(0, 400);
          const res = await optionalPass("image description", async () => modelChat({
            role: "utility",
            model,
            signal,
            schema: {
              type: "object",
              required: ["subject"],
              properties: { subject: { type: "string", minLength: 18, maxLength: 60 } },
            },
            messages: [
              {
                role: "system",
                content: [
                  "Name the PHOTOGRAPH that would illustrate this slide.",
                  "Three to six words, every one literal and concrete. Name the physical",
                  "OBJECT and the SETTING it is in — a bare category is not a photograph.",
                  "No metaphors and no abstractions: \"the anatomy of a depot\" is a figure",
                  "of speech, \"bus\" is a category, and neither is a picture.",
                  "Good: \"electric buses charging at a depot\".",
                  "Good: \"rooftop solar panels on a warehouse\".",
                  "Bad: \"bus\". Bad: \"energy\". Bad: \"infrastructure transformation\".",
                  "Never name a brand, a product or a model number — no photograph in a",
                  "public archive is labelled with one, so it can only narrow the search to",
                  "nothing. Say what the thing IS.",
                ].join("\n"),
              },
              { role: "user", content: said },
            ],
          }));
          return res?.data?.subject ?? null;
        },
      });
      imageResult = r;
      if (r.supplied.length) {
        tr = { ...tr, grounded: { ...tr.grounded, deck: r.deck } };
        await writeFile(deckFile, YAML.stringify(r.deck), "utf8");
      }
      onProgress?.({ status: "images_done", supplied: r.supplied.length, skipped: r.skipped.length });
    } catch (err) {
      imageResult = { supplied: [], skipped: [], credits: [], notes: [String(err?.message ?? err)] };
    }
  }

  // A picture nobody found, or that only the person has, is asked for on the
  // slide: a labelled frame where it goes.
  const framed = wantsPictures
    ? await frameUnfilled(imageResult?.asked ?? tr.grounded.deck, { links: new Map((imageResult?.skipped ?? []).filter((s) => s.link).map((s) => [s.index, s.link])) })
    : withoutPictureWishes(tr.grounded.deck);
  if (framed !== tr.grounded.deck) {
    tr = { ...tr, grounded: { ...tr.grounded, deck: framed } };
    await writeFile(deckFile, YAML.stringify(framed), "utf8");
  }

  const qualityFindings = analyzeQuality(tr.grounded.deck, researchText);
  const qualityProbs = qualityProblems(qualityFindings);

  const imageProbs = (imageResult?.skipped ?? [])
    .filter((s) => !s.optional)
    .map((s) => `slide ${s.index + 1}: no image supplied for "${s.description}" — ${s.reason}`);

  const identityObj = identity ?? (await loadIdentity(dir));
  const assignAndPersist = async (written) => {
    const d = withUnits(written, { talk, plan });
    assignPresenters(d, identityObj, meta.slidesPerMember ?? null, plan.owners ?? null);
    await writeFile(deckFile, YAML.stringify(d), "utf8");
    return d;
  };

  tr.grounded.deck = await assignAndPersist(tr.grounded.deck);

  try {
    const pages = await readResearchPages(dir) ?? [];
    if (talk) tr.grounded.deck = await citeTalk(tr.grounded.deck, { talk, plan, pages });
    else {
      const cited = citeDeckSources(tr.grounded.deck, pages);
      tr.grounded.deck = insertReferencesSlide(cited, buildReferencesSlide(cited, pages)).deck;
    }
    await writeFile(deckFile, YAML.stringify(tr.grounded.deck), "utf8");
  } catch { /* a missing source map is not a generation failure */ }

  const creditSlide = creditsSlide(imageResult?.credits ?? []);
  if (creditSlide) {
    tr.grounded.deck.slides.push(creditSlide);
    await writeFile(deckFile, YAML.stringify(tr.grounded.deck), "utf8");
  }

  meta.status = "ready";
  // How long the finished deck is; the import would otherwise take one with
  // fewer slides than its outline for a run that stopped halfway.
  meta.finalSlides = tr.grounded.deck.slides.length;
  meta.updatedAt = new Date().toISOString();

  try {
    const scored = await scoreDeck(tr.grounded.deck, { research: researchText });
    meta.score = scored.score;
    meta.scoredAt = meta.updatedAt;
    await recordScore({
      ...scored,
      slug,
      kind: "generate",
      model: model ?? null,
      transport: await authorTransport({ model }).catch(() => null),
    });
  } catch { /* a scoring failure is not a generation failure */ }

  await writeFile(path.join(dir, "meta.yaml"), YAML.stringify(meta), "utf8");

  onProgress?.({ status: "rendering" });
  let rendered;
  try {
    rendered = await render({ deckFile, themeName });
  } catch (err) {
    if (/PLACEHOLDER|render refused/i.test(err.message)) {
      await updateRun(dir, () => ({ kept })).catch(() => {});
      await saveKept(dir, kept);
      return {
        slug,
        deck: tr.grounded.deck,
        plan,
        slides: [],
        thumbs: [],
        problems: [...(tr.grounded.problems ?? []), ...qualityProbs, ...imageProbs, ...passSkips, err.message],
        skipped: [],
        stats: {},
        trimmed: tr.trimmed,
        coherence: coherence ? coherence.findings.length : 0,
        blocked: err.message,
      };
    }
    throw err;
  }

  let criticReport = null;
  let recut = null;
  if (critic) {
    criticReport = await critique({
      slug,
      deck: tr.grounded.deck,
      model,
      signal,
      onProgress: (e) => onProgress?.({ status: "critiquing", ...e }),
    });
    if (criticReport.deck) {
      const critiqued = YAML.stringify(criticReport.deck);
      tr = await trimOnce(criticReport.deck);
      tr.grounded.deck = await assignAndPersist(tr.grounded.deck);
      meta.status = "ready";
      meta.finalSlides = tr.grounded.deck.slides.length;
      await writeFile(path.join(dir, "meta.yaml"), YAML.stringify(meta), "utf8");

      if (YAML.stringify(tr.grounded.deck) !== critiqued) {
        const drawn = await optionalPass("post-critic render", async () => {
          const r = await render({ deckFile, themeName });
          return preview(r.outFile, { dpi: 110 });
        });
        if (drawn) {
          recut = {
            slides: drawn.pages.map((f) => path.basename(f)),
            thumbs: drawn.thumbs.map((f) => path.basename(f)),
          };
        }
      }
    }
  }

  await saveKept(dir, kept);
  await rm(path.join(dir, RUN_FILE), { force: true });

  // A finished deck opens in the editor: its project is made (or reopened)
  // here, after the run file is gone, so every surface lands on one project.
  onProgress?.({ status: "opening editor" });
  const editor = await importForEditor({ slug, owner: meta.owner ?? null, mode: meta.mode });

  return {
    slug,
    editor,
    deck: tr.grounded.deck,
    plan,
    slides: recut?.slides ?? criticReport?.slides ?? [],
    thumbs: recut?.thumbs ?? criticReport?.thumbs ?? [],
    problems: [
      ...tr.grounded.problems,
      ...(write?.problems ?? []),
      ...(coherence?.problems ?? []),
      ...qualityProbs,
      ...imageProbs,
      ...passSkips,
    ],
    skipped: write?.skipped ?? [],
    stats: write?.stats ?? {},
    images: imageResult
      ? { supplied: imageResult.supplied, skipped: imageResult.skipped, credits: imageResult.credits }
      : null,
    critic: criticReport,
    trimmed: tr.trimmed,
    coherence: coherence ? { findings: coherence.findings.length, fixed: coherence.findings.length > 0 } : { findings: 0, fixed: false },
    quality: { findings: qualityFindings.length },
  };
}

export async function generateFromPlan({
  slug, plan, theme = null, model, identity, onProgress, signal, critic = false,
}) {
  const write = await writeDeckContent({ slug, plan, theme, model, identity, onProgress, signal, resume: false });
  return finalizeDeck({ slug, theme, model, identity, onProgress, signal, critic, write });
}

export async function resumeGeneration({
  slug, theme = null, model, identity, onProgress, signal, critic = false,
}) {
  const dir = path.join(DECKS, slug);
  let deck = null;
  try {
    deck = YAML.parse(await readFile(path.join(dir, "deck.yaml"), "utf8"));
  } catch { /* nothing written yet */ }
  let plan = null;
  try {
    plan = YAML.parse(await readFile(path.join(dir, "plan.yaml"), "utf8"));
  } catch { /* no approved outline */ }
  if (!plan?.slides?.length) {
    try {
      plan = JSON.parse(await readFile(path.join(dir, RUN_FILE), "utf8"))?.plan ?? null;
    } catch { /* no checkpoint either */ }
  }
  if (!plan?.slides?.length) throw new Error("no approved outline (plan.yaml) to resume from");

  const written = deck?.slides?.length ?? 0;
  if (written >= plan.slides.length) {
    onProgress?.({ status: "writing", phase: "done", slides: written });
    return finalizeDeck({ slug, theme, model, identity, onProgress, signal, critic });
  }

  const write = await writeDeckContent({ slug, plan, theme, model, identity, onProgress, signal, resume: true });
  return finalizeDeck({ slug, theme, model, identity, onProgress, signal, critic, write });
}

export async function generationStatus(slug) {
  const dir = path.join(DECKS, slug);
  let deck = null;
  let plan = null;
  let run = null;
  let meta = null;
  try {
    deck = YAML.parse(await readFile(path.join(dir, "deck.yaml"), "utf8"));
  } catch { /* no deck yet */ }
  try {
    plan = YAML.parse(await readFile(path.join(dir, "plan.yaml"), "utf8"));
  } catch { /* no outline */ }
  try {
    run = JSON.parse(await readFile(path.join(dir, RUN_FILE), "utf8"));
  } catch { /* no checkpoint */ }
  try {
    meta = YAML.parse(await readFile(path.join(dir, "meta.yaml"), "utf8"));
  } catch { /* no meta — treated as unfinalised below */ }
  const written = deck?.slides?.length ?? 0;
  const finished = deckFinished({ meta, deck, plan });
  const total = finished ? written : run?.total ?? plan?.slides?.length ?? 0;
  const complete = total > 0 && written >= total;
  const finalized = meta?.status === "ready";
  return {
    written,
    total,
    complete,
    finalized,
    unfinalised: complete && !finalized,
    partial: total > 0 && written < total && (written > 0 || Boolean(run)),
    stop: written < total ? run?.stop ?? null : null,
    status: run?.status ?? null,
  };
}

export async function sweepDensity({
  slug, density = "balanced", theme = null, model, onProgress, signal,
}) {
  const dir = path.join(DECKS, slug);
  const deckFile = path.join(dir, "deck.yaml");
  const deck = YAML.parse(await readFile(deckFile, "utf8"));

  const themeName = await takeDeckTheme(theme, dir) ?? deck.theme ?? "warm-humanist";
  if (theme) deck.theme = themeName;
  const themeObj = await loadTheme(themeName);
  let researchText = "";
  try {
    researchText = await readFile(path.join(dir, "research", "notes.md"), "utf8");
  } catch { /* no research pass */ }

  onProgress?.({ status: "sweeping", density });
  const label = await groundNotesLabel(dir);
  const r = await sweepDeck({
    deck,
    density,
    theme: themeObj,
    research: excerptResearch(researchText, await researchExcerptCap({ model })),
    model,
    signal,
    onProgress: (p) => onProgress?.({ status: "sweeping", ...p }),
  });

  const grounded = groundDeck(r.deck, researchText, { label });
  await writeFile(deckFile, YAML.stringify(grounded.notes), "utf8");

  let repaired = grounded.notes;
  let kept = await readKept(dir, RUN_FILE);
  {
    onProgress?.({ status: "field_length_checking" });
    const fix = await fieldLengthPass({
      deck: grounded.notes,
      themeName,
      research: excerptResearch(researchText, await researchExcerptCap({ model })),
      model,
      signal,
      onProgress: (p) => onProgress?.({ status: "field_length", ...p }),
    });
    if (fix.repaired.length) {
      repaired = fix.deck;
      kept = keepWords(kept, fix.repaired);
      await writeFile(deckFile, YAML.stringify(repaired), "utf8");
    }
  }
  const trimRes = await trimDeckToFit({
    deck: repaired,
    themeName,
    signal,
  });
  kept = keepWords(kept, trimRes.trimmed);
  let finalGrounded = groundDeck(trimRes.deck, researchText, { label });

  let coherence = null;
  {
    onProgress?.({ status: "coherence_checking" });
    const pass = await coherencePass({
      deck: finalGrounded.notes,
      sections: deck.sections ?? [],
      model,
      signal,
      onProgress: (e) => onProgress?.({ status: "coherence", ...e }),
    });
    coherence = pass;
    if (pass.findings.length) {
      finalGrounded = groundDeck(pass.deck, researchText, { label });
      const retrim = await trimDeckToFit({ deck: finalGrounded.notes, themeName, signal });
      kept = keepWords(kept, retrim.trimmed);
      finalGrounded = groundDeck(retrim.deck, researchText, { label });
    }
  }
  await writeFile(deckFile, YAML.stringify(finalGrounded.notes), "utf8");
  await saveKept(dir, kept);

  let meta = {};
  try {
    meta = YAML.parse(await readFile(path.join(dir, "meta.yaml"), "utf8")) ?? {};
  } catch { /* no meta */ }
  meta.status = "ready";
  meta.density = density;
  meta.updatedAt = new Date().toISOString();
  await writeFile(path.join(dir, "meta.yaml"), YAML.stringify(meta), "utf8");

  onProgress?.({ status: "rendering" });
  const rendered = await render({ deckFile, themeName });
  const p = await preview(rendered.outFile, { dpi: 110 });
  const base = `/api/decks/${slug}/preview`;

  return {
    slug,
    deck: finalGrounded.notes,
    density,
    slides: p.pages.map((f) => `${base}/${path.basename(f)}`),
    thumbs: p.thumbs.map((f) => `${base}/thumbs/${path.basename(f)}`),
    problems: [...(r.problems ?? []), ...(rendered.problems ?? []), ...finalGrounded.problems, ...(coherence?.problems ?? [])],
    swept: r.swept ?? [],
    trimmed: trimRes.trimmed,
    coherence: coherence ? { findings: coherence.findings.length, fixed: coherence.findings.length > 0 } : { findings: 0, fixed: false },
  };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  import("./pipeline-cli.js")
    .then(({ runCli }) => runCli())
    .catch((err) => {
      process.stderr.write(`error: ${err.message}\n`);
      process.exitCode = 1;
    });
}

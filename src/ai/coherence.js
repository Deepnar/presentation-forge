import { chatJSON } from "./ollama.js";
import { runTurn } from "./turn.js";
import { loadTheme } from "../theme.js";
import { validateDeck } from "../validate.js";
import { flattenSlide } from "./grounding.js";
import { deckSchema } from "./catalog.js";

const MAX_ROUNDS = 2;

const findingsSchema = {
  type: "object",
  required: ["findings"],
  properties: {
    findings: {
      type: "array",
      maxItems: 6,
      items: {
        type: "object",
        required: ["index", "kind", "detail"],
        properties: {
          index: { type: "integer", description: "0-based slide index" },
          kind: { type: "string", enum: ["topic", "framing", "repetition", "break"] },
          detail: { type: "string", maxLength: 220, description: "Why this slide fails the coherence check" },
          fix: { type: "string", maxLength: 220, description: "How to rewrite it so it serves the deck's argument" },
        },
      },
    },
  },
};

const STOP = new Set([
  "the", "a", "an", "and", "or", "of", "to", "in", "on", "for", "with", "from",
  "by", "as", "at", "is", "are", "be", "its", "their", "this", "that", "these",
  "our", "your", "it", "we", "can", "will", "must", "how", "why", "what", "not",
]);

function stem(w) {
  for (const suffix of ["ations", "ation", "ements", "ement", "ingly", "edly", "ing", "ies", "ied", "ed", "es", "s"]) {
    if (w.endsWith(suffix) && w.length - suffix.length >= 3) {
      w = w.slice(0, w.length - suffix.length);
      break;
    }
  }
  return w.length > 3 ? w.replace(/[ey]$/, "") : w;
}

export function headWords(text) {
  const words = String(text ?? "").toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
  return new Set(words.filter((w) => w.length > 2 && !STOP.has(w)).map(stem));
}

export const jaccard = (a, b) => {
  if (!a.size || !b.size) return 0;
  let inter = 0;
  for (const x of a) if (b.has(x)) inter++;
  return inter / (a.size + b.size - inter);
};

const DECK_LEVEL = new Set(["title", "agenda"]);

export const STRUCTURAL_TYPES = new Set(["section", "chapter", "closing", "epigraph"]);

export const SOURCE_MAP_TYPES = new Set(["references", "bibliography", "data-source"]);

export function nearDuplicateHeadlines(slides = [], { threshold = 0.6 } = {}) {
  const heads = slides.map((s, i) => ({
    i,
    words: DECK_LEVEL.has(s?.type) ? new Set() : headWords(s?.headline ?? s?.quote ?? s?.title),
  })).filter((h) => h.words.size >= 2);

  const groups = [];
  const claimed = new Set();
  for (let a = 0; a < heads.length; a++) {
    if (claimed.has(heads[a].i)) continue;
    const group = [heads[a].i];
    for (let b = a + 1; b < heads.length; b++) {
      if (claimed.has(heads[b].i)) continue;
      if (jaccard(heads[a].words, heads[b].words) >= threshold) {
        group.push(heads[b].i);
        claimed.add(heads[b].i);
      }
    }
    if (group.length > 1) {
      claimed.add(heads[a].i);
      groups.push(group);
    }
  }
  return groups;
}

const bodyWords = ({ headline, title, standfirst, speaker_note, notes, cites, presenter, type, section, ...rest }) => headWords(flattenSlide(rest).join(" "));

/** Whether two slides make the same point: the same headline, or the same text under another. */
export function sameSlide(a, b) {
  if ([a, b].some((s) => !s || DECK_LEVEL.has(s.type) || STRUCTURAL_TYPES.has(s.type) || SOURCE_MAP_TYPES.has(s.type))) return false;
  if (nearDuplicateHeadlines([a, b]).length) return true;
  const [x, y] = [bodyWords(a), bodyWords(b)];
  return Math.min(x.size, y.size) >= 6 && jaccard(x, y) >= 0.7;
}

/** A divider that says what the slide after it says gives its part's name instead. */
export function distinctDividers(deck) {
  const slides = deck.slides.map((s, i) => {
    const label = deck.sections?.[s.section];
    if (!["section", "chapter"].includes(s.type) || !label || !s.headline) return s;
    const near = deck.slides.slice(i + 1, i + 4).filter((n) => !STRUCTURAL_TYPES.has(n.type));
    return near.some((n) => nearDuplicateHeadlines([{ headline: s.headline }, { headline: n.headline }]).length) ? { ...s, headline: label } : s;
  });
  return { ...deck, slides };
}

/**
 * The sentences a slide shares with an earlier one, however its headline
 * differs. Read out, the same line twice is what the room notices first.
 */
export function repeatedLines(slides = []) {
  const quiet = (s) => DECK_LEVEL.has(s?.type) || STRUCTURAL_TYPES.has(s?.type) || SOURCE_MAP_TYPES.has(s?.type);
  const lines = slides.map((s) => {
    if (!s || quiet(s)) return [];
    const { headline, title, notes, speaker_note, ...rest } = s;
    return flattenSlide(rest).map((text) => ({ text, words: headWords(text) })).filter((l) => l.words.size >= 5);
  });
  const out = [];
  for (let b = 1; b < slides.length; b++) for (const line of lines[b]) {
    const a = lines.slice(0, b).findIndex((earlier) => earlier.some((l) => jaccard(l.words, line.words) >= 0.7));
    if (a >= 0) out.push({ index: b, earlier: a, text: line.text });
  }
  return out;
}

/** How often a deck says something it has said already: lines, headlines, and a headline given out again as another slide's sentence. */
export function timesRepeated(slides = []) {
  const heads = slides.map((s) => (s && !DECK_LEVEL.has(s.type) && !STRUCTURAL_TYPES.has(s.type) && !SOURCE_MAP_TYPES.has(s.type) ? s.headline ?? "" : ""));
  const borrowed = slides.filter((s, i) => heads[i] && s.standfirst && heads.some((h, k) => k !== i && h && echoes(h, s.standfirst))).length;
  return repeatedLines(slides).length + nearDuplicateHeadlines(slides).reduce((n, group) => n + group.length - 1, 0) + borrowed;
}

const echoes = (a, b) => {
  const [x, y] = [headWords(a), headWords(b)];
  const least = Math.min(x.size, y.size);
  if (least < 4) return false;
  return jaccard(x, y) >= 0.6 || [...x].filter((w) => y.has(w)).length / least >= 0.85;
};
const LISTS = ["items", "points", "bullets", "body"];

/** The lines of a slide that only say its headline again. */
export function headlineEchoes(slide) {
  if (!slide?.headline || DECK_LEVEL.has(slide.type) || SOURCE_MAP_TYPES.has(slide.type)) return [];
  return LISTS.flatMap((k) => (Array.isArray(slide[k]) ? slide[k] : [])).filter((line) => typeof line === "string" && echoes(slide.headline, line));
}

// What a model was told to do with the slide, written on the slide.
const ORDERS = /\b(?:from|in|per|see|according to) (?:the |our )?(?:research |source )?notes\b|\bspeaker[ _]notes?\s+field|\bspeaker_note\b|\bstandfirst\b|\bfields?\s+(?:for|in|of|on)\s+(?:each|every|the|this)\s+(?:bullet|card|item|slide|point)s?\b|\bplaceholder text\b/i;
export const isOrder = (text) => ORDERS.test(text);
const same = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** Lines of a slide that no audience should read: an order to its writer, or the line above once more. */
export function strayLines(slide) {
  if (!slide || SOURCE_MAP_TYPES.has(slide.type)) return [];
  const { notes, speaker_note, ...shown } = slide;
  const orders = flattenSlide(shown).filter((t) => ORDERS.test(t));
  const twice = LISTS.flatMap((k) => (Array.isArray(slide[k]) ? slide[k].filter((l, i, all) => typeof l === "string" && all.findIndex((x) => typeof x === "string" && same(x, l)) < i) : []));
  return [...new Set([...orders, ...twice])];
}

let described = null;
const LABEL = /^\s*speaker[ _]notes?\s*[:;.-]\s*/i;

/**
 * A slide without the schema's own words. Told what a field is for, a small
 * model writes the description into it, and it would be shown or read out.
 */
export async function withoutSchemaWords(slide) {
  if (!described) {
    const found = new Set();
    const walk = (node) => {
      if (!node || typeof node !== "object") return;
      if (typeof node.description === "string" && node.description.split(" ").length >= 5) found.add(node.description.trim());
      for (const v of Object.values(node)) walk(v);
    };
    walk(await deckSchema());
    described = [...found].sort((a, b) => b.length - a.length);
  }
  const clean = (text) => described.reduce((t, words) => (t.includes(words) ? t.split(words).join("") : t), text).replace(/\n{3,}/g, "\n\n").trim();
  const out = {};
  for (const [key, value] of Object.entries(slide)) {
    if (key === "meta") continue; // no slide type has one; a model sometimes adds the deck's
    if (typeof value !== "string") { out[key] = value; continue; }
    const said = key === "notes" || key === "speaker_note" ? clean(value).split("\n").map((l) => l.replace(LABEL, "")).join("\n") : clean(value);
    if (said === value.trim()) out[key] = value;
    else if (said) out[key] = said;
  }
  return out;
}

/**
 * A slide that says its own line twice, once as the headline or the sentence
 * under it and again in the list, says it once.
 */
export async function withoutEchoes(deck) {
  const slides = [];
  for (const slide of deck.slides) {
    if (DECK_LEVEL.has(slide.type) || SOURCE_MAP_TYPES.has(slide.type)) { slides.push(slide); continue; }
    // Each cut by itself: a list at its shortest keeps its line, and the
    // sentence above it can still go.
    let kept = await withoutSchemaWords(slide);
    const settle = async (next) => { if ((await validateDeck({ ...deck, slides: [next] })).ok) kept = next; };
    const body = typeof slide.body === "string" ? slide.body : "";
    const texts = (list) => Array.isArray(list) && list.every((x) => typeof x === "string");
    const flat = (t) => (typeof t === "string" ? t.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim() : "");
    for (const key of LISTS.filter((k) => texts(slide[k]) && strayLines(slide).length)) {
      const lines = slide[key].filter((l, i, all) => !ORDERS.test(l) && all.findIndex((x) => same(x, l)) === i);
      if (lines.length && lines.length < slide[key].length) await settle({ ...kept, [key]: lines });
    }
    for (const key of LISTS.filter((k) => texts(slide[k]))) {
      const lines = [];
      for (const item of kept[key]) if (![slide.headline, body, ...lines].some((line) => line && echoes(line, item))) lines.push(item);
      if (lines.length < kept[key].length && lines.length >= 2) await settle({ ...kept, [key]: lines });
      // The sentences above the list are the list, read out: one of them is enough.
      const aloud = flat(kept.body), was = kept;
      if (aloud && kept[key].length > 1 && kept[key].every((item) => aloud.includes(flat(item)))) {
        const only = (left) => Object.fromEntries(Object.entries(was).filter(([k]) => k !== left));
        const order = kept[key].length > 2 ? ["body", key] : [key, "body"];
        for (const left of order) if (kept === was) await settle(only(left));
      }
    }
    const told = deck.slides.filter((s) => s !== slide && !DECK_LEVEL.has(s.type) && !STRUCTURAL_TYPES.has(s.type)).map((s) => s.headline);
    const before = slides.filter((s) => !DECK_LEVEL.has(s.type) && !STRUCTURAL_TYPES.has(s.type));
    const said = [kept.headline, ...told, ...before.map((s) => s.standfirst), body, ...LISTS.flatMap((k) => (texts(kept[k]) ? kept[k] : []))];
    if (kept.standfirst && said.some((line) => line && echoes(line, kept.standfirst))) {
      const { standfirst, ...rest } = kept;
      await settle(rest);
    }
    // A card another slide has already shown goes, where enough is left without
    // it. Steps and figures stay: they are a whole.
    const heard = before.flatMap((s) => { const { headline, title, notes, speaker_note, standfirst, ...rest } = s; return flattenSlide(rest); }).map(headWords).filter((w) => w.size >= 5);
    for (const key of ["cards", "items"]) {
      const list = kept[key];
      if (!Array.isArray(list) || list.length < 3 || !list.every((x) => x && typeof x === "object")) continue;
      const own = list.filter((item) => !flattenSlide({ item }).map(headWords).some((w) => w.size >= 5 && heard.some((h) => jaccard(h, w) >= 0.7)));
      if (own.length < list.length && own.length >= 2) await settle({ ...kept, [key]: own });
    }
    for (const key of LISTS.filter((k) => texts(kept[k]))) {
      const lines = kept[key].map((l) => l.replace(/^[a-z](?=[a-z]*\s)/, (c) => c.toUpperCase()));
      if (lines.some((l, i) => l !== kept[key][i])) kept = { ...kept, [key]: lines };
    }
    slides.push(kept);
  }
  return { ...deck, slides };
}

export function repetitionFindings(deck) {
  const slides = deck?.slides ?? [];
  const said = (i) => slides[i]?.headline ?? slides[i]?.quote ?? slides[i]?.title ?? "";
  const same = nearDuplicateHeadlines(slides).flatMap((group) => {
    const keep = group[0];
    return group.slice(1)
      .filter((i) => !STRUCTURAL_TYPES.has(slides[i]?.type))
      .map((i) => ({
      index: i,
      kind: "repetition",
      detail: `"${said(i)}" repeats slide ${keep + 1}, "${said(keep)}"`,
      fix: `Make a different point from slide ${keep + 1} — advance the argument rather than restating it, and keep the headline's claim distinct.`,
    }));
  });
  const known = new Set(same.map((f) => f.index));
  const lines = new Map(repeatedLines(slides).filter((r) => !known.has(r.index)).map((r) => [r.index, r]));
  return [...same, ...[...lines.values()].map((r) => ({
    index: r.index,
    kind: "repetition",
    detail: `its line "${r.text.slice(0, 120)}" was already said on slide ${r.earlier + 1}`,
    fix: `Replace that line with something slide ${r.earlier + 1} does not say, and keep the rest.`,
  }))];
}

const FULL_DIGEST = 900;

/** One slide as a reader of the deck takes it in; `full` is every word of it, within reason. */
export function digestSlide(slide, i, { full = false } = {}) {
  const head = slide.headline ?? slide.quote ?? slide.title ?? slide.type;
  if (full) {
    const { headline, title, notes, speaker_note, cites, presenter, type, section, image, ...rest } = slide;
    const said = flattenSlide(rest).join(" | ");
    return `[${i}] ${slide.type} "${head}"${said ? `: ${said.length > FULL_DIGEST ? `${said.slice(0, FULL_DIGEST)}\u2026` : said}` : ""}`;
  }
  const body = [];
  if (Array.isArray(slide.bullets)) body.push(`bullets: ${slide.bullets.slice(0, 3).join(" | ")}`);
  if (Array.isArray(slide.items)) body.push(`items: ${slide.items.map((x) => (typeof x === "string" ? x : x.title ?? x.label ?? x.text ?? "")).slice(0, 3).join(" | ")}`);
  if (Array.isArray(slide.cards)) body.push(`cards: ${slide.cards.map((c) => c.title ?? c.headline ?? "").slice(0, 3).join(" | ")}`);
  if (Array.isArray(slide.events)) body.push(`events: ${slide.events.map((e) => `${e.when ?? ""} ${e.what ?? ""}`).slice(0, 3).join(" | ")}`);
  if (slide.quote) body.push(`quote: ${slide.quote}`);
  if (slide.body) body.push(`body: ${Array.isArray(slide.body) ? slide.body.join(" ") : slide.body}`);
  if (Array.isArray(slide.stats)) body.push(`stats: ${slide.stats.map((s) => `${s.value} ${s.label}`).slice(0, 3).join(" | ")}`);
  return `[${i}] ${slide.type} "${head}"${body.length ? ` — ${body.join(" · ")}` : ""}`;
}

function reviewPrompt(deck, sections, argument) {
  const slides = deck.slides.map((s, i) => {
    if (SOURCE_MAP_TYPES.has(s?.type)) {
      return `[${i}] ${s.type} "${s.headline ?? s.type}" — SOURCE MAP, do not flag: a deterministic source list, not prose.`;
    }
    return digestSlide(s, i, { full: true });
  }).join("\n");
  return [
    "You are the coherence reviewer for a presentation deck. The deck must tell ONE story,",
    "and every slide must serve it. Read it from the first slide to the last, as the room will.",
    "",
    `DECK TITLE: ${deck.title ?? "(untitled)"}`,
    argument ? `THE ARGUMENT IT WAS PLANNED TO MAKE\n${argument}` : "",
    sections?.length ? `SECTIONS: ${sections.map((s, i) => `${i}=${s}`).join(", ")}` : "",
    "",
    "For each slide, ask four questions:",
    "1. TOPIC: does the headline AND the content clearly serve the deck's central topic",
    "   and this section? A slide that drifts — however well-researched — is a failure.",
    "2. FRAMING: is the slide presenter-ready? The headline should be the CLAIM, the",
    "   body the SUPPORT, and there must be an implied 'so what' the presenter can voice.",
    "   A statistic with no link to the section's point (data without an argument) is a failure.",
    "3. REPETITION: does it tell the room what an earlier slide already told it, in the same",
    "   or other words? Name the earlier slide in `detail`.",
    "4. BREAK: does it follow from the slide before it? It fails when it uses something not yet",
    "   explained, compares things not yet introduced, or its items do not prove its headline.",
    "",
    "Flag ONLY slides that genuinely fail. A clean slide is not a finding.",
    "Never flag a SOURCE MAP slide: it is generated provenance, and rewriting it destroys it.",
    "",
    `SLIDES\n${slides}`,
  ].join("\n");
}

const FAULT = { topic: "topically disconnected", repetition: "repeats another slide", break: "does not follow from the slides before it", framing: "data without a point" };

export function buildFixInstruction(findings, sections) {
  const lines = findings.map((f) => {
    const sec = sections && f.section != null ? ` (section: ${sections[f.section]})` : "";
    return (
      `- Slide ${f.index + 1}${sec}: ${
        FAULT[f.kind] ?? FAULT.framing} — ${f.detail}.` +
      (f.fix ? ` Fix: ${f.fix}.` : "")
    );
  });
  return (
    "The coherence reviewer found slides that do not serve this deck's argument. " +
    "Rewrite EACH flagged slide so it clearly serves the deck's central topic: tie its " +
    "content back to the deck's argument (re-frame the headline as a claim, make the " +
    "'so what' explicit), or replace the content with something that serves the deck. " +
    "A slide marked as repeating another must make a DIFFERENT point, not the same one " +
    "reworded — if the deck has nothing further to say there, say the next thing in the " +
    "argument instead. " +
    "Keep each slide's type and presenter. Every figure must still come from the research.\n" +
    lines.join("\n")
  );
}

export async function coherenceReview({ deck, sections = [], argument = "", model, signal, chat = chatJSON }) {
  try {
    const res = await chat({
      role: "author",
      model,
      signal,
      schema: findingsSchema,
      messages: [
        { role: "system", content: reviewPrompt(deck, sections, argument) },
        { role: "user", content: "Review the deck's coherence." },
      ],
    });
    return (res.data?.findings ?? []).filter((f) => Number.isInteger(f.index));
  } catch {
    return [];
  }
}

export async function coherenceFindings({ deck, sections = [], argument = "", model, signal, chat = chatJSON }) {
  const reviewed = await coherenceReview({ deck, sections, argument, model, signal, chat });
  const seen = new Set(reviewed.map((f) => f.index));
  return [...reviewed, ...repetitionFindings(deck).filter((f) => !seen.has(f.index))]
    .filter((f) => !SOURCE_MAP_TYPES.has(deck?.slides?.[f.index]?.type));
}

const SIGN = /^\s?(%|per ?cent\b|°\s?[CF]\b)/i, BARE = /^[-+]?\d[\d,]*(?:\.\d+)?$/;
const signOf = (text, num) => {
  const found = new Set();
  for (let at = text.indexOf(num); at >= 0; at = text.indexOf(num, at + 1)) {
    if (/[\d.,]/.test(text[at - 1] ?? " ") || /^[.,]?\d/.test(text.slice(at + num.length))) continue;
    const sign = SIGN.exec(text.slice(at + num.length))?.[1] ?? "";
    found.add(/^%|^per/i.test(sign) ? "%" : sign.replace(/\s/g, ""));
  }
  return found.size === 1 ? [...found][0] : "";
};

const sentencesOf = (text) => String(text ?? "").split(/(?<=[.!?])\s+|\n+/).filter(Boolean);

/**
 * A figure standing alone, with the sign its sources always give it: "68" of
 * reefs is 68%. Where the slide's own facts do not hold the figure, the
 * sentences of the research about the same thing do.
 */
export function withSigns(slide, texts, research = "") {
  const text = [texts].flat().filter(Boolean).join("\n");
  const about = (num, label) => {
    const names = [...headWords(label)];
    return names.length < 2 ? "" : sentencesOf(research).filter((s) => { const has = headWords(s); return s.includes(num) && names.filter((n) => has.has(n)).length >= 2; }).join("\n");
  };
  const mend = (v) => {
    if (Array.isArray(v)) return v.map(mend);
    if (!v || typeof v !== "object") return v;
    const next = Object.fromEntries(Object.entries(v).map(([k, x]) => [k, k === "cites" ? x : mend(x)]));
    if (typeof v.value !== "string" || !BARE.test(v.value.trim())) return next;
    const num = v.value.trim().replace(/^[-+]/, ""), beside = `${v.label ?? ""} ${v.unit ?? ""}`;
    const sign = signOf(text.includes(num) ? text : about(num, `${v.label ?? ""} ${v.sub ?? ""}`), num);
    return sign && !/%|per ?cent|°|degree/i.test(beside) ? { ...next, value: `${v.value.trim()}${sign}` } : next;
  };
  return mend(slide);
}

const DOUBT = /\b(?:could|may|might|would|potential(?:ly)?|possibl[ey]|likely|estimat\w+|project(?:ed|ions?)|predict\w*|expected|simulat\w+|modell?(?:ed|ing|s)?|suggests?|if)\b/i;

/**
 * What a slide states as a fact and its sources only as something that could
 * be: "Reflective roofs prevented 240 deaths" from "could have saved".
 */
export function lostDoubt(slide, point) {
  const said = [point?.says, ...(point?.facts ?? []).map((f) => f.text)].filter(Boolean).flatMap(sentencesOf);
  if (!said.length) return null;
  const lines = Object.entries(slide ?? {}).filter(([k]) => !["notes", "cites", "type", "presenter"].includes(k)).flatMap(([, v]) => flattenSlide({ value: v })).flatMap(sentencesOf);
  return lines.find((line) => {
    if (DOUBT.test(line) || /\bcan\b/i.test(line)) return false;
    const names = headWords(line), figures = line.match(/\d[\d,.]*\d|\d/g) ?? [];
    const match = said.filter((s) => { const has = headWords(s), shared = [...names].filter((n) => has.has(n)).length; return figures.length ? figures.some((n) => s.includes(n)) && shared >= 2 : names.size >= 3 && shared >= Math.ceil(names.size * 0.7); });
    return match.length > 0 && match.every((s) => /\b(?:could|may|might|would)\b(?! not\b|n't)/i.test(s));
  }) ?? null;
}

// A card's title and body that are one sentence cut in two: "Mafic magma
// creates gentler" over "effusive eruptions."
const cutInTwo = (item) => item && typeof item === "object" && /^[a-z]/.test(String(item.body ?? "")) && String(item.title ?? "").trim().split(/\s+/).length > 2 && !/[.:!?]$/.test(String(item.title).trim());

/** The titles of cards whose sentence runs on into the text under them. */
export const cutSentences = (slide) => (slide?.cards ?? []).filter(cutInTwo).map((c) => c.title);

const LEFT_OPEN = /\b(?:must|should|cannot|could|would|is|are|was|were|be|been|has|have|had|not|their|its|that|which|who|whose|when|where|if|because|than|as|by|from|into|of|to|in|on|with|and|or|the|an?|for|such|including|like|between|through|during|both|each|every)$/i;
const ONLY_A_CONDITION = /^(?:if|when|while|because|although|though|since|unless|whereas)\b(?:[^,;:.?!]|\.(?=\S))*$/i;

/** Sentences that stop before they have said anything: "scores must", or an "if" with nothing after it. */
export function unfinishedLines(slide) {
  if (!slide || DECK_LEVEL.has(slide.type) || STRUCTURAL_TYPES.has(slide.type) || SOURCE_MAP_TYPES.has(slide.type) || slide.type === "code") return [];
  const { headline, notes, speaker_note, cites, ...shown } = slide;
  return flattenSlide(shown).map((t) => t.trim()).filter((t) => t.split(/\s+/).length >= 5 && (LEFT_OPEN.test(t) || (ONLY_A_CONDITION.test(t) && t.split(/\s+/).length <= 14)));
}

/** The same slide with such sentences whole again, as a list. */
export function wholeSentences(slide) {
  if (slide?.type !== "cards" || !cutSentences(slide).length) return slide;
  const { cards, ...rest } = slide;
  return { ...rest, type: "bullets", bullets: cards.map((c) => (cutInTwo(c) ? `${c.title} ${c.body}` : [c.title, c.body].filter(Boolean).join(": "))) };
}

const words = (value) => headWords(flattenSlide({ value }).join(" "));

// A new headline over the old text has to suit it at least as well as the old
// one did. Told that a slide repeats another, a small model renames it and
// leaves the text: "Drives Preventable Mortality" over air-conditioning demand.
function suitsItsText(before, after) {
  const text = ({ headline, standfirst, speaker_note, notes, cites, presenter, type, section, ...rest }) => rest;
  if (after.headline === before.headline || JSON.stringify(text(after)) !== JSON.stringify(text(before))) return true;
  const body = words(text(before));
  const shared = (headline) => [...headWords(headline)].filter((w) => body.has(w)).length;
  return shared(after.headline) >= shared(before.headline);
}

// The review rewords the slides it flagged. The outline is what the person
// approved: no slide is added, removed, reordered or given another type here,
// its presenter stays, and one that was not flagged comes back as it was. Null
// when the rewrite no longer lines up.
export function keepOutline(before, after, flagged) {
  if (after.slides.length !== before.slides.length) return null;
  if (after.slides.some((s, i) => !flagged.has(i) && s.type !== before.slides[i].type)) return null;
  // Told that one slide repeats another, a model may write the other out again.
  const slides = [...before.slides];
  for (const [i, s] of before.slides.entries()) {
    const next = after.slides[i];
    if (!flagged.has(i) || next.type !== s.type || !suitsItsText(s, next)) continue;
    if (slides.some((other, k) => k !== i && sameSlide(next, other))) continue;
    const { presenter: _named, ...rest } = next;
    slides[i] = { ...rest, ...(s.section !== undefined ? { section: s.section } : {}), ...(s.presenter ? { presenter: s.presenter } : {}) };
  }
  return { ...before, slides };
}

export async function coherencePass({
  deck, sections = [], argument = "", model, signal, onProgress, chat = chatJSON,
}) {
  let current = deck;
  const problems = [];
  const allFindings = [];

  for (let round = 0; round < MAX_ROUNDS; round++) {
    onProgress?.({ status: "coherence", round });
    const findings = await coherenceFindings({ deck: current, sections, argument, model, signal, chat });
    if (!findings.length) return { deck: current, findings: allFindings, problems };
    allFindings.push(...findings);

    onProgress?.({ status: "coherence_fixing", count: findings.length });
    const theme = current.theme ? await loadTheme(current.theme) : undefined;
    // Each slide is rewritten by itself. Asked for several at once, a small
    // model moves or drops one, and the sound rewrites went with it.
    const at = [...new Set(findings.map((f) => f.index))];
    const base = current;
    const rewritten = new Map();
    let next = 0;
    const rewrite = async () => {
      while (next < at.length) {
        const index = at[next++];
        const name = `slide ${index + 1}`;
        const turn = await runTurn({
          deck: base,
          instruction: buildFixInstruction(findings.filter((f) => f.index === index), sections),
          onlySlides: [index],
          inPlace: index,
          othersByName: true,
          // The outline is approved, so a slide keeps its type.
          onlyTypes: [base.slides[index].type],
          theme, model, signal, chat,
        });
        if (!turn.ok) { problems.push(`coherence: ${name}: ${(turn.errors ?? []).slice(0, 3).join("; ")}`); continue; }
        const kept = keepOutline(base, turn.deck, new Set([index]));
        if (!kept) { problems.push(`coherence: the rewrite of ${name} removed or moved slides, so it was not used`); continue; }
        const { ok, errors } = await validateDeck(kept);
        if (!ok) { problems.push(`coherence: ${name}: rewrite failed validation — ${(errors ?? []).slice(0, 3).join("; ")}`); continue; }
        rewritten.set(index, kept.slides[index]);
      }
    };
    await Promise.all(Array.from({ length: Math.min(3, at.length) }, rewrite));
    // Written side by side, two rewrites can settle on the same lines, or take
    // a neighbour's. They are let in one at a time, and only where the deck
    // repeats itself no more than before.
    let slides = base.slides, taken = 0;
    for (const [index, slide] of [...rewritten].sort(([a], [b]) => a - b)) {
      const trial = slides.map((s, i) => (i === index ? slide : s));
      if (timesRepeated(trial) > timesRepeated(slides)) { problems.push(`coherence: the rewrite of slide ${index + 1} said what another slide says, so it was not used`); continue; }
      slides = trial; taken++;
    }
    if (!taken) return { deck: current, findings: allFindings, problems };
    current = { ...base, slides };
  }

  return { deck: current, findings: allFindings, problems };
}

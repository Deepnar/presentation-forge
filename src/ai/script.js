import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import YAML from "yaml";
import { levelNote } from "../../packages/brief/levels.js";
import { DECKS } from "../paths.js";
import { chatJSON, researchExcerptCap } from "./ollama.js";
import { excerptResearch } from "./research.js";
import { selectResearch } from "./retrieve.js";
import { DIVIDER_TYPES } from "./team.js";
import { healCutField } from "./fieldlength.js";
import { readTalk, talkDigest } from "./talk.js";
import { withoutMarks } from "./grounding.js";

const slideScriptSchema = (isDivider = false) => ({
  type: "object",
  additionalProperties: false,
  required: ["words"],
  properties: {
    words: {
      type: "string",
      minLength: 1,
      maxLength: isDivider ? 600 : 1999,
      description: isDivider
        ? "A short spoken transition, 40-80 words, ending on a complete sentence."
        : "The words the presenter says aloud for this slide, as spoken prose.",
    },
  },
});

function digestSlide(slide) {
  const { headline, standfirst, type, presenter, ...rest } = slide;
  const lines = [];
  if (headline) lines.push(`headline: ${headline}`);
  if (standfirst) lines.push(`standfirst: ${standfirst}`);
  const walk = (v) => {
    if (typeof v === "string") return [v];
    if (Array.isArray(v)) return v.flatMap(walk);
    if (v && typeof v === "object") return Object.entries(v).flatMap(([k, x]) =>
      typeof x === "string" || typeof x === "number" ? [`${k}: ${x}`] : walk(x));
    return [];
  };
  for (const [k, v] of Object.entries(rest)) {
    if (k === "notes" || k === "cites" || k === "section") continue;
    if (typeof v === "string") { if (v) lines.push(`${k}: ${v}`); }
    else if (typeof v === "number") lines.push(`${k}: ${v}`);
    else if (Array.isArray(v) || (v && typeof v === "object")) {
      const flat = walk(v).filter((x) => String(x).trim());
      if (flat.length) lines.push(`${k}: ${flat.join(" · ")}`);
    }
  }
  return withoutMarks(lines.join("\n"));
}

function writerSystem(level) {
  return [
    "You write SPEAKER SCRIPTS — the words a presenter says aloud for ONE slide",
    "of a presentation. You are not writing slide content; the slide already exists.",
    "",
    "The deck's slides are terse by design: they carry the shape of the argument, not",
    "the argument itself. Your script carries what the presenter voices beyond the",
    "text — the full connection the slide only points at.",
    "",
    "Write in the presenter's voice, as natural spoken English (first and second",
    "person are fine — this is a person talking to a room, not a document).",
    "- Never read the slide verbatim and never say 'this slide shows...' or a slide's",
    "  number. Return only what is said to the room: no word count, no note to whoever",
    "  asked for the script.",
    "- Say why it matters, which the slide implies but does not state. One sentence at most",
    "  leads in from the slide before or on to the next.",
    "- Stay on this slide. What another slide says is said there: never tell it here, never",
    "  sum up the talk, and stop when this slide's point is made. Short is fine.",
    "- Use the RESEARCH NOTES to fill the gaps the slide leaves — where the slide",
    "  says a result, the script says what made it, and the figures come from the",
    "  notes verbatim. Never invent a statistic, name or number.",
    "- Open strongly (a hook, not 'hello everyone, today we will...').",
    "- No stage directions, no bullet lists, no headers; one flowing spoken passage.",
    levelNote(level, { about: "What is said" }),
  ].filter(Boolean).join("\n");
}

// What a presenter needs beside one slide's own words. Handed everything, a
// model retold the whole talk on every slide.
const SLIDE_RESEARCH_CHARS = 3000;

// As long as the slide has something to say: a fixed length was filled up with
// what the other slides are for.
function lengthFor(text) {
  const least = Math.round(Math.min(130, Math.max(60, text.split(/\s+/).length * 1.3)) / 10) * 10;
  return `${least}-${least + 50}`;
}

export async function writeSlideScript({
  deck, plan, slide, index, presenter, research, argument = "", level = null, model, signal, chat,
}) {
  const isDivider = DIVIDER_TYPES.has(slide.type);
  const sectionName = plan?.sections?.[slide.section];
  const sectionsNote = plan?.sections?.length
    ? plan.sections.map((s, i) => `${i}=${s}`).join(", ")
    : "";

  const nameOf = (s) => s && String(s.headline ?? s.quote ?? s.title ?? s.type ?? "").slice(0, 200);
  const before = nameOf(deck.slides?.[index - 1]);
  const after = nameOf(deck.slides?.[index + 1]);

  const shown = digestSlide(slide);
  const others = (deck.slides ?? []).filter((s, i) => i !== index && !DIVIDER_TYPES.has(s.type)).map(nameOf).filter(Boolean);
  const notes = isDivider ? "" : selectResearch(research, shown, { budget: SLIDE_RESEARCH_CHARS });

  const timing = isDivider
    ? "This is a DIVIDER slide — it announces structure. Keep the script to a short spoken transition, about 15-30 seconds (roughly 40-80 words): what the section ahead covers and why it matters."
    : `Say it in ${lengthFor(shown)} words.`;

  const res = await chat({
    role: "author",
    model,
    signal,
    schema: slideScriptSchema(isDivider),
    messages: [
      { role: "system", content: writerSystem(level) },
      {
        role: "user",
        content: [
          `DECK: ${deck.title ?? plan.title ?? "(untitled)"}`,
          argument ? `WHAT THE WHOLE TALK ARGUES\n${argument}\n` : "",
          sectionsNote ? `SECTIONS: ${sectionsNote}` : "",
          presenter ? `Presented by: ${presenter}. Write in their voice — what THEY say aloud.` : "",
          sectionName ? `It opens part "${sectionName}".` : "",
          `Its type is "${slide.type}".`,
          // The writer is asked to connect the slide to its neighbours, so it
          // is shown them; told only a number, it guessed the running order.
          before ? `The slide BEFORE it: ${before}` : "It is the first slide.",
          after ? `The slide AFTER it: ${after}` : "It is the last slide.",
          "",
          "THE SLIDE'S CONTENT (what is on the slide, not what you write):",
          shown,
          slide.notes?.trim() ? `\nTHE NOTE KEPT WITH IT (where it opens with what leads here from the slide before, start from that thought)\n${withoutMarks(slide.notes).slice(0, 700)}` : "",
          "",
          timing,
          notes ? `\nRESEARCH NOTES (ground every figure in these; use only what belongs to this slide)\n${notes}` : "",
          others.length ? `\nSAID ON OTHER SLIDES (leave it to them)\n${others.map((o) => `- ${o}`).join("\n")}` : "",
          "",
          "Write the presenter's spoken words now.",
        ].filter(Boolean).join("\n"),
      },
    ],
  });

  const words = withoutAsides(res.data?.words);

  if (!isSpeech(words)) {
    throw new Error(`unusable segment ${JSON.stringify(words.slice(0, 40))}`);
  }

  const cap = isDivider ? 600 : 1999;
  return healCutField(words, cap) ?? words;
}

// A model signs off to whoever asked ("That's about 190 words. Let me know if
// you need any adjustments."), and the presenter would read it aloud. Only a
// closing run of such sentences goes; the same words mid-speech are speech.
const ASIDE = /^(?:\(?(?:(?:that|it|this)(?:(?:'|’)s| is))?\s*(?:about|around|roughly|approximately|~)?\s*\d+(?:\s*[-–]\s*\d+)? words\b.*|\(?word count\b.*|(?:please )?let me know if (?:you(?:'|’)d like|you need|you want|this)\b.*(?:adjust|chang|revis|edit|version|tweak|works?\b).*|(?:i can|i(?:'|’)m happy to|happy to) (?:adjust|revise|shorten|expand|tweak)\b.*)$/i;
export function withoutAsides(raw) {
  let text = String(raw ?? "").trim();
  for (;;) {
    const at = Math.max(...[...text.matchAll(/[.!?…”"')\]](?=\s+\S)|\n(?=\S)/g)].map((m) => m.index + 1), 0);
    if (!at || !ASIDE.test(text.slice(at).trim())) return text;
    text = text.slice(0, at).trim();
  }
}

function spokenWordsOf(block) {
  return String(block ?? "")
    .split("\n")
    .filter((l) => l.trim() && !l.startsWith("#") && !l.startsWith("_") && !l.startsWith("<!--"))
    .join(" ")
    .trim();
}

function isSpeech(words) {
  const w = String(words ?? "").trim();
  return /[A-Za-z]/.test(w) && w.split(/\s+/).length >= 5;
}

const BLOCK_RE = /<!-- slide:(\d+) -->[\s\S]*?<!-- \/slide:\1 -->/g;

function blockFor(index, slide, words) {
  const headline = slide.headline ?? slide.quote ?? slide.title ?? slide.type;
  const presenter = slide.presenter;
  return (
    `<!-- slide:${index} -->\n` +
    `## Slide ${index + 1} — ${headline}\n\n` +
    `_Presenter: ${presenter ?? "—"} · ${slide.type}_\n\n` +
    `${words}\n\n` +
    `<!-- /slide:${index} -->`
  );
}

function parseScript(markdown) {
  const parts = {};
  const re = new RegExp(BLOCK_RE.source, "g");
  let m;
  while ((m = re.exec(markdown))) parts[Number(m[1])] = m[0].trim();
  return parts;
}

function headerFor(deck) {
  return (
    `# ${deck.title ?? "Deck"} — speaker script\n\n` +
    "The words each presenter says aloud, slide by slide. A slide carries the " +
    "shape of the argument; this script carries the connection behind it — the " +
    "full story the bullets point at, grounded in the deck's research. Roughly " +
    "60–90 seconds per content slide.\n"
  );
}

export async function generateScript({
  slug, dir, model, signal, onProgress, chat = chatJSON, index = null,
}) {
  const deckDir = path.resolve(dir ?? path.join(DECKS, slug ?? ""));
  const deck = YAML.parse(await readFile(path.join(deckDir, "deck.yaml"), "utf8"));
  let plan = {};
  try {
    plan = YAML.parse(await readFile(path.join(deckDir, "plan.yaml"), "utf8")) ?? {};
  } catch { /* plan optional for the script */ }
  let research = "";
  try {
    research = await readFile(path.join(deckDir, "research", "notes.md"), "utf8");
  } catch { /* a deck may have no research pass */ }
  research = excerptResearch(research, await researchExcerptCap({ model }));

  const talk = await readTalk(deckDir), argument = talkDigest(talk, { points: false });

  const slides = deck.slides ?? [];
  const file = path.join(deckDir, "script.md");
  let existing = "";
  try {
    existing = await readFile(file, "utf8");
  } catch { /* first generation */ }

  const blocks = parseScript(existing);

  for (const [i, block] of Object.entries(blocks)) {
    if (block && !isSpeech(spokenWordsOf(block))) delete blocks[i];
  }
  const targets = index == null
    ? slides.map((_, i) => i)
    : (Number.isInteger(Number(index)) && slides[Number(index)] ? [Number(index)] : []);

  const problems = [];
  const regenerated = [];
  for (const i of targets) {
    onProgress?.({ status: "script", index: i, total: slides.length, type: slides[i].type });
    try {
      const words = await writeSlideScript({
        deck, plan, slide: slides[i], index: i,
        presenter: slides[i].presenter, research, argument, level: talk?.level, model, signal, chat,
      });
      if (!words) throw new Error("empty script");
      blocks[i] = blockFor(i, slides[i], words);
      regenerated.push(i);
    } catch (err) {
      problems.push(`slide ${i + 1} (${slides[i].type}): ${err.message.slice(0, 120)} — kept previous words`);
    }
  }

  const body = slides
    .map((slide, i) => blocks[i] ?? `> **Slide ${i + 1} (${slide.type}) — no script yet.** Open the deck's Script page to write it.`)
    .join("\n\n");
  await writeFile(file, `${headerFor(deck)}\n\n${body}\n`);

  return { file, slides: slides.length, regenerated, problems };
}

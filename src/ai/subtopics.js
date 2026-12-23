import { chatJSON } from "./ollama.js";
import { presentingNames } from "./team.js";
import { headWords } from "./coherence.js";

// Part counts have no ceiling: the split follows the presenting team (or an
// explicit count) however large. Only the floor is fixed — a talk has at
// least one part. Per-call model-schema bounds are set to the requested
// count at the call site, never to a constant.
export const clampSubtopics = (n) => Math.max(1, Math.floor(Number(n) || 0) || 1);

export function subtopicCountFor({ mode, subtopicCount, identity, maxSlides = null } = {}) {
  if (Number(subtopicCount) > 0) return clampSubtopics(subtopicCount);
  const members = mode === "solo" ? 0 : presentingNames(identity).length;
  if (members) return clampSubtopics(members);
  // A short talk in many parts is all openings: two or three slides make one.
  const room = Number(maxSlides) > 0 ? clampSubtopics(Math.round(maxSlides / 2.5)) : Infinity;
  return Math.min(mode === "solo" ? 6 : 3, room);
}

const subtopicSchema = (maxParts) => ({
  type: "object",
  required: ["title", "subtopics"],
  properties: {
    title: { type: "string", maxLength: 90 },
    subtopics: {
      type: "array",
      minItems: 1,
      maxItems: Math.max(1, maxParts ?? 1),
      items: {
        type: "object",
        required: ["title", "focus"],
        properties: {
          title: { type: "string", maxLength: 40 },
          focus: {
            type: "string",
            maxLength: 160,
            description: "What this part must establish. One specific sentence.",
          },
        },
      },
    },
  },
});

export function sanitizeSubtopics(list, max = (list ?? []).length) {
  const seen = new Set();
  const out = [];
  for (const s of list ?? []) {
    const title = String(s?.title ?? "").trim().slice(0, 40);
    const focus = String(s?.focus ?? "").trim().slice(0, 160);
    if (!title || !focus) continue;
    const key = title.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ title, focus });
  }
  return out.slice(0, Math.max(0, max));
}

export function ownersFor(subtopics, members) {
  const names = (members ?? []).map(String).filter(Boolean);
  if (!names.length) return subtopics.map(() => null);
  const out = [];
  let m = 0;
  let run = 0;
  for (let i = 0; i < subtopics.length; i++) {
    const remaining = subtopics.length - i;
    const membersLeft = names.length - m;
    const target = Math.max(1, Math.ceil(remaining / membersLeft));
    if (m < names.length - 1 && run >= target) { m++; run = 0; }
    out.push(names[m]);
    run++;
  }
  return out;
}

const wholeWords = (text, max) => (text.length <= max ? text : text.slice(0, max + 1).replace(/\s+\S*$/, ""));

/**
 * Parts and their owners when people said who takes what. Everybody with a
 * subject: the subjects are the parts. Only some: each of those is given the
 * part nearest to theirs, and the others take what is left.
 */
export function partsByPerson(covers, names) {
  const said = new Map((Array.isArray(covers) ? covers : []).map((c) => [c.name, String(c.covers ?? "").trim()]).filter(([, c]) => c));
  if (names.length < 2 || !names.every((n) => said.has(n))) return null;
  const parts = names.map((n) => ({ title: wholeWords(said.get(n), 40), focus: wholeWords(said.get(n), 160) }));
  // Two people on one subject have one part between them, not two alike.
  return new Set(parts.map((p) => p.title.toLowerCase())).size === parts.length ? parts : null;
}

export function ownersAsked(subtopics, owners, covers) {
  const out = [...(owners ?? [])];
  const settled = new Set();
  for (const { name, covers: subject } of Array.isArray(covers) ? covers : []) {
    const from = out.indexOf(name), own = headWords(subject);
    if (from < 0 || out.lastIndexOf(name) !== from || !own.size) continue;
    const near = subtopics.map((s, i) => { const has = headWords(`${s.title} ${s.focus}`); return { i, score: settled.has(i) ? 0 : [...own].filter((w) => has.has(w)).length / own.size }; })
      .sort((a, b) => b.score - a.score || a.i - b.i)[0];
    if (!near || near.score < 0.34) continue;
    [out[from], out[near.i]] = [out[near.i], out[from]];
    settled.add(near.i);
  }
  return out;
}

const OUTLINE_CHARS = 3000;
const OPENING_CHARS = 7000;

const documentLines = (text) => String(text ?? "").split("\n").map((l) => l.trim()).filter(Boolean);

export function documentHeadings(text) {
  const heading = (l) => /^#{1,4}\s+\S/.test(l) || (/^(?:chapter\s+)?\d+(?:\.\d+)*[.):]?\s+[A-Z]/i.test(l) && l.length <= 80 && !/[.;,]$/.test(l));
  return [...new Set(documentLines(text).filter(heading).map((l) => l.replace(/^#+\s*/, "")))].join("\n").slice(0, OUTLINE_CHARS);
}

/** What a split needs of a person's document: its headings, then how it opens. */
export function documentOutline(text) {
  const headings = documentHeadings(text);
  return [headings && `Headings:\n${headings}`, `Opening:\n${documentLines(text).join("\n").slice(0, OPENING_CHARS)}`].filter(Boolean).join("\n\n");
}

export async function planSubtopics({ brief, briefing = "", document = "", identity, count, model, signal, chat = chatJSON }) {
  const members = presentingNames(identity);
  const want = clampSubtopics(count ?? subtopicCountFor({ identity }));
  const teamNote = members.length
    ? `The team of ${members.length} presenting members (${members.join(", ")}) presents together — parts are shared out whole, one member may own several.`
    : `Plan the talk as about ${want} major parts.`;

  const system = [
    "You split a presentation topic into ordered subtopics. You do not write slide content, and you do NOT browse — this is your own structuring judgement.",
    ...(document ? ["The talk is made from the person's own DOCUMENT and nothing else: every part is something the document covers, named as it names it."] : []),
    "A strong split is judged by one thing: after the last part, the audience remembers the takeaway and can act on it. Split for that.",
    "",
    "Rules:",
    "- Order the parts as a talk flows: open on the topic, then an INTRO part framing it for THIS audience, then the body in a sensible story arc, then a CLOSING part landing the takeaway.",
    "- When the brief itself lists the topics, or says who takes which, those are the parts, in its order: add no intro or closing part of your own.",
    "- Titles are short — two to four words each.",
    "- `focus` states what that part must establish — ONE specific sentence under ~140 characters, with a concrete angle, never a restatement of the title.",
    "- If the briefing contains a Thesis/takeaway line, it is the talk's central claim — every part must serve it; the closing lands that sentence.",
    "- The audience and emphasis answers are strategy: the ideas marked 'most important' must own the most parts. Cut anything that doesn't serve the takeaway.",
    "- A `focus` names what the part must show, never a figure, a date or a target: nothing has been checked yet.",
    members.length ? `- Give exactly ${want} parts: every presenter needs one of their own.` : `- Split into about ${want} parts.`,
    teamNote,
  ].join("\n");

  const ask = async (have = []) => {
    const res = await chat({
      role: "author",
      model,
      signal,
      schema: subtopicSchema(want - have.length),
      messages: [
        { role: "system", content: system },
        {
          role: "user",
          content: [
            `BRIEF\n${brief}`,
            briefing ? `\n${briefing}` : "",
            document ? `\nDOCUMENT\n${documentOutline(document)}` : "",
            have.length ? `\nThe talk already has these parts: ${have.map((s) => s.title).join(", ")}. Give only the ${want - have.length} missing, each on a side of the topic none of those covers.` : "",
          ].filter(Boolean).join("\n"),
        },
      ],
    });
    return { res, subtopics: sanitizeSubtopics(res.data?.subtopics ?? [], want) };
  };

  let { res, subtopics } = await ask();
  if (subtopics.length && subtopics.length < want) {
    // Asked for the whole split again, a small model stops at the same number;
    // asked for what is missing, it finds it. The last part stays last.
    const more = await ask(subtopics).catch((err) => {
      if (signal?.aborted) throw err;
      return { subtopics: [] };
    });
    subtopics = sanitizeSubtopics([...subtopics.slice(0, -1), ...more.subtopics, subtopics.at(-1)], want);
  } else if (!subtopics.length) {
    ({ res, subtopics } = await ask());
  }
  return { subtopics, stats: { model: res.model, want, planned: subtopics.length } };
}

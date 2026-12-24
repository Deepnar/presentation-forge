import { chatJSON } from "./ollama.js";
import { deckSchema } from "./catalog.js";
import { selectResearch } from "./retrieve.js";
import { capOf, slideFieldMeta, walkStrings } from "./trim.js";
import { validateDeck } from "../validate.js";
import { auditDeckFit, auditThemes, fitTargets, setValueAt, valueAt } from "../v2-fit.js";
import { REFERENCE_TYPES } from "./team.js";

export async function fieldInventory(slide) {
  const { strings } = await slideFieldMeta(slide.type);
  const schema = await deckSchema();
  const out = [];
  for (const path of strings) {
    const cap = capOf(schema, slide.type, path);
    for (const w of walkStrings(slide, path)) {
      if (typeof w.value !== "string" || !w.value.trim()) continue;
      out.push({
        path,
        at: w.at,
        label: labelPath(path),
        cap: cap ?? null,
        length: w.value.length,
        text: w.value,
      });
    }
  }
  return out;
}

function labelPath(path) {
  return path
    .replace(/\[\]/, "")
    .replace(/\./g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

// Asks for the flagged texts alone, by number. The reply used to be a whole
// slide, and any slip in a shape the task had nothing to do with (a list
// returned short, a card missing its title) threw the rewrite away and left
// the text cut mid-sentence.
async function rewriteFields({ slide, fields, refused, research, model, signal, chat = chatJSON }) {
  const limitOf = (f) => f.target ?? f.cap ?? f.length;
  const schema = {
    type: "object",
    required: ["texts"],
    properties: {
      texts: {
        type: "array", minItems: 1, maxItems: fields.length,
        items: {
          type: "object", required: ["n", "text"],
          properties: { n: { type: "integer", minimum: 1 }, text: { type: "string", minLength: 1, maxLength: Math.max(...fields.map((f) => f.cap ?? limitOf(f))) } },
        },
      },
    },
  };
  // Only enough to check a figure against: these texts are written already.
  const notes = selectResearch(research, [slide.headline, ...fields.map((f) => f.whole ?? f.text)].filter(Boolean).join(" "), { budget: 3_000 });
  const list = fields.map((f, k) => `${k + 1}. ${f.label}, at most ${limitOf(f)} characters (now ${f.length}): "${f.whole ?? f.text}"${refused.get(f) ? `\n   Your last text was refused: ${refused.get(f)}` : ""}`);
  const res = await chat({
    role: "author",
    model,
    signal,
    schema,
    messages: [
      {
        role: "system",
        content: [
          "You shorten texts on ONE presentation slide so they FIT.",
          "Rewrite EACH numbered text as a complete, grammatically finished phrase",
          "or sentence, as short as it can honestly be and never longer than the",
          "length given for it. Never end with an ellipsis or an unfinished clause.",
          "Keep the meaning, the figures and the names; drop modifiers and",
          "subordinate clauses before dropping any fact. A label stays a label.",
          "",
          'Reply with {"texts": [{"n": <number>, "text": "<the new text>"}]}, one entry per number.',
        ].join("\n"),
      },
      {
        role: "user",
        content: [
          notes ? `RESEARCH NOTES (keep every figure verbatim)\n${notes}\n` : "",
          `THE SLIDE IS ABOUT: ${slide.headline ?? slide.standfirst ?? slide.type}`,
          `\nTEXTS TO SHORTEN\n${list.join("\n")}`,
        ].filter(Boolean).join("\n"),
      },
    ],
  });
  return new Map((res.data?.texts ?? []).filter((t) => fields[t?.n - 1] && typeof t.text === "string").map((t) => [fields[t.n - 1], t.text.trim()]));
}

const lastWord = (text) => (String(text).match(/[A-Za-z']+$/) ?? [""])[0].toLowerCase();

// Asked to shorten, a small model often stops copying: "communities of color
// with". The old text up to a stop of its own is a sentence; up to anywhere
// else it is a cut.
function cutFrom(before, text) {
  if (!text) return false;
  if (DANGLING.has(lastWord(text))) return true;
  return text.length < before.length && before.startsWith(text) && !/^\s*[.!?,;:(\u2014\u2013]/.test(before.slice(text.length)) && !/[.!?]$/.test(text);
}

// A text already cut, brought back to where it last made sense: without the
// words that only lead on, or without its last joined part. Null when there is
// no such place.
export function closeCut(text) {
  const open = String(text).trim().replace(/\s*(?:\u2026|\.\.\.)$/, "");
  let kept = open.split(/\s+/);
  while (kept.length > 1 && DANGLING.has(lastWord(kept.at(-1)))) kept = kept.slice(0, -1);
  let out = kept.join(" ");
  if (out === open) {
    const joints = [...open.matchAll(/\s*[,;:\u2014]\s|\s(?:and|or|but|while|because|which|through|as of|since|during)\s/g)];
    const at = joints.at(-1)?.index;
    out = at && !/\bbetween\b/i.test(open) ? open.slice(0, at) : "";
  }
  out = out.replace(/[\s,;:\u2014\u2013-]+$/, "");
  return out.split(/\s+/).length >= 3 && out.length >= open.length * 0.5 && !DANGLING.has(lastWord(out)) ? out : null;
}

// Why a rewritten text cannot be used, or null.
function rewriteRefusal(field, text) {
  if (cutFrom(field.text, text)) return "it is the old text cut off, not a finished phrase";
  const limit = Math.max(field.target ?? 0, field.target == null ? field.cap ?? Infinity : 0);
  if (!text) return "it was empty";
  if (/(…|\.\.\.)$/.test(text)) return "it ends in an ellipsis";
  // A few characters over a target is still a fit; over the cap never is.
  if (text.length > Math.min(field.cap ?? Infinity, Math.ceil(limit * 1.1))) return `it is ${text.length} characters: leave out at least ${text.length - (field.target ?? field.cap ?? limit) + 6} of them`;
  return null;
}

const DANGLING = new Set([
  "a", "an", "and", "or", "but", "the", "of", "to", "in", "on", "at", "by", "for",
  "with", "from", "as", "than", "that", "this", "these", "those", "is", "are",
  "was", "were", "be", "been", "its", "their", "which", "while", "when", "into",
  "over", "under", "per", "via", "up", "out", "off", "if", "so", "not", "no",
]);

export function looksCutAtCap(text, cap) {
  if (typeof text !== "string" || cap == null) return false;
  if (text.length < cap) return false;

  const t = text.trim();
  if (!t) return false;
  if (/[.!?…:;)"'\u2019\u201d]$/.test(t)) return false;

  if (/[-\u2013\u2014/,]$/.test(t)) return true;

  if (!/\s/.test(t)) return false;

  const last = (t.match(/[A-Za-z0-9'\u2019-]+$/) ?? [""])[0].toLowerCase();
  if (!last) return false;
  if (DANGLING.has(last)) return true;
  if (last.length === 1 && !/\d/.test(last)) return true;

  const words = t.split(/\s+/);
  if (words.length >= 3) {
    const capped = words.filter((w) => /^[A-Z0-9]/.test(w)).length;
    if (capped >= words.length - 2 && /^[A-Z]/.test(words.at(-1))) return false;
  }
  return true;
}

export function healCutField(text, cap) {
  if (!looksCutAtCap(text, cap)) return null;

  const m = text.match(/^[\s\S]*[.!?](?=\s|$)/);
  if (!m) return null;
  const healed = m[0].trim();
  if (healed.length < Math.min(40, cap * 0.35)) return null;
  return healed === text ? null : healed;
}

function replaceStringValue(node, from, to) {
  if (Array.isArray(node)) {
    for (let i = 0; i < node.length; i++) {
      if (node[i] === from) { node[i] = to; return true; }
      if (node[i] && typeof node[i] === "object" && replaceStringValue(node[i], from, to)) return true;
    }
    return false;
  }
  if (node && typeof node === "object") {
    for (const k of Object.keys(node)) {
      if (node[k] === from) { node[k] = to; return true; }
      if (node[k] && typeof node[k] === "object" && replaceStringValue(node[k], from, to)) return true;
    }
  }
  return false;
}

export async function fieldLengthPass({
  deck, themeName, research = "", model, signal, onProgress, chat = chatJSON, audit = auditDeckFit, uncut = {},
}) {
  // What does not fit is measured where the deck will live: the V2
  // compiler, in the covering themes. Each finding names its field and how
  // much shorter it must get.
  const problems = [];
  let targets = new Map();
  try {
    targets = fitTargets(await audit(deck, { themes: auditThemes(themeName ?? deck.theme) }));
  } catch (err) {
    problems.push(`V2 fit audit failed (${String(err.message).slice(0, 90)}) — checking caps only`);
  }

  const out = structuredClone(deck);
  const repaired = [];

  for (let i = 0; i < out.slides.length; i++) {
    const slide = out.slides[i];
    if (REFERENCE_TYPES.has(slide.type)) continue;
    for (const f of await fieldInventory(slide)) {
      const healed = healCutField(f.text, f.cap);
      if (healed && replaceStringValue(slide, f.text, healed)) {
        repaired.push({ index: i, path: f.path, label: f.label, before: f.text, after: healed, how: "cut" });
      }
    }
    const inventory = await fieldInventory(slide);
    let over = inventory.filter((f) => f.cap != null && f.length > f.cap);
    over = [...over, ...inventory.filter((f) => /…$/.test(f.text) || /\.\.\.$/.test(f.text)).filter((f) => !over.includes(f))];
    over = [...over, ...inventory
      .filter((f) => looksCutAtCap(f.text, f.cap))
      .filter((f) => !over.includes(f))];
    for (const [at, t] of targets.get(i) ?? []) {
      const known = inventory.find((f) => f.at === at);
      const text = valueAt(slide, at);
      if (typeof text !== "string") continue;
      // A field the healing above already changed is measured as it is now.
      if (text.length <= t.target) continue;
      const pattern = at.replace(/\[\d+\](?=\.)/g, "[]").replace(/\[\d+\]/g, "");
      const entry = known ?? { path: pattern, at, label: labelPath(pattern), cap: null, length: text.length, text };
      entry.target = Math.min(t.target, entry.cap ?? Infinity);
      if (!over.includes(entry)) over.push(entry);
    }
    if (!over.length) continue;
    for (const f of over) if (Object.hasOwn(uncut, f.text)) { f.whole = uncut[f.text]; f.length = f.whole.length; }

    onProgress?.({ index: i, total: out.slides.length, type: slide.type, fields: over.length });
    let left = over;
    const refused = new Map();
    for (let attempt = 0; attempt < 3 && left.length; attempt++) {
      let texts;
      try {
        texts = await rewriteFields({ slide, fields: left, refused, research, model, signal, chat });
      } catch (err) {
        if (err.name === "AbortError") throw err;
        problems.push(`slide ${i + 1} (${slide.type}): field-length rewrite failed (${err.message.slice(0, 90)})`);
        break;
      }
      left = left.filter((f) => {
        const text = texts.get(f);
        const why = text === undefined ? "no text came back for it" : rewriteRefusal(f, text);
        if (why) { refused.set(f, why); return true; }
        setValueAt(slide, f.at, text);
        repaired.push({ index: i, path: f.path, label: f.label, before: f.text, after: text, how: "rewritten" });
        return false;
      });
    }
    left = left.filter((f) => {
      const closed = /(?:\u2026|\.\.\.)$/.test(f.text) ? closeCut(f.text) : null;
      if (!closed || !setValueAt(slide, f.at, closed)) return true;
      repaired.push({ index: i, path: f.path, label: f.label, before: f.text, after: closed, how: "cut" });
      return false;
    });
    for (const f of left) problems.push(`slide ${i + 1} (${slide.type}): ${f.at} kept its length, the rewrite was refused: ${refused.get(f) ?? "no reply"}`);
  }

  const { errors } = await validateDeck(out);
  if (errors?.length) problems.push(...errors);

  return { deck: out, repaired, problems };
}

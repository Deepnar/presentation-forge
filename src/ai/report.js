import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import Ajv from "ajv";
import YAML from "yaml";
import { DECKS } from "../paths.js";
import { chatJSON, researchExcerptCap } from "./ollama.js";
import { loadIdentity } from "./identity.js";
import { unsourcedInText, withoutUnsourcedSentences } from "./chartfacts.js";
import { excerptResearch } from "./research.js";
import { flattenSlide } from "./grounding.js";
import { selectResearch } from "./retrieve.js";
import { DEFAULT_REPORT_SECTIONS as REPORT_SECTIONS, REPORT_IMAGE_CREDITS_SECTION as IMAGE_CREDITS } from "../../packages/model/report.ts";
import { reportStructureForDeck, validateReport } from "../report.js";

export const REPORT_DEPTHS = ["full", "brief"];

export const MAX_CUSTOM_SECTIONS = 3;

const GUARANTEED = ["Abstract", "Introduction", "Conclusion", "References"];

const reportPlanSchema = ({ maxSections = 8 } = {}) => ({
  type: "object",
  required: ["title", "sections"],
  properties: {
    title: { type: "string", maxLength: 150 },
    subtitle: { type: "string", maxLength: 200 },
    sections: {
      type: "array",
      minItems: 3,
      maxItems: maxSections,
      items: {
        type: "object",
        required: ["name", "focus"],
        properties: {
          name: { type: "string", maxLength: 60 },
          focus: { type: "string", maxLength: 160 },
        },
      },
    },
  },
});

export function sanitizeReportPlan(plan, { structure = REPORT_SECTIONS, maxCustom = MAX_CUSTOM_SECTIONS } = {}) {
  const index = new Map(structure.map((n, i) => [n.toLowerCase(), i]));
  const seen = new Set();
  const entries = [];
  let anchor = 0;
  let seq = 0;
  let custom = 0;
  const lastBodyAnchor = Math.max(0, structure.length - 2);

  for (const s of plan?.sections ?? []) {
    const raw = typeof s?.name === "string" ? s.name.trim() : "";
    if (!raw) continue;
    const focus = String(s?.focus ?? "").trim();
    const at = index.get(raw.toLowerCase());

    if (at != null) {
      const name = structure[at];
      if (seen.has(name)) continue;
      seen.add(name);
      anchor = at;
      entries.push({ name, focus, key: [at, 0, seq++] });
      continue;
    }

    if (custom >= maxCustom) continue;
    const name = raw.slice(0, 60);
    if (seen.has(name) || name === IMAGE_CREDITS) continue;
    seen.add(name);
    custom++;
    entries.push({ name, focus, key: [Math.min(anchor, lastBodyAnchor), 1, seq++] });
  }

  for (const name of structure.filter((n) => GUARANTEED.includes(n))) {
    if (seen.has(name)) continue;
    seen.add(name);
    entries.push({ name, focus: "", key: [index.get(name.toLowerCase()), 0, seq++] });
  }

  entries.sort((a, b) => a.key[0] - b.key[0] || a.key[1] - b.key[1] || a.key[2] - b.key[2]);
  return {
    title: String(plan?.title ?? "").trim(),
    subtitle: String(plan?.subtitle ?? "").trim(),
    sections: entries.map(({ name, focus }) => ({ name, focus })),
  };
}

export const PROSE_ONLY_SECTIONS = new Set([
  "abstract",
  "conclusion",
  "conclusions",
  "acknowledgement",
  "acknowledgements",
  "summary",
  "executive summary",
]);

export function sectionSchema(name, depth) {
  const brief = depth !== "full";

  if (name === "References") {
    return {
      type: "object",
      additionalProperties: false,
      required: ["entries"],
      properties: {
        entries: brief
          ? {
              type: "array",
              minItems: 3,
              maxItems: 6,
              items: { type: "string", minLength: 1, maxLength: 600 },
            }
          : {
              type: "array",
              minItems: 4,
              maxItems: 12,
              items: { type: "string", minLength: 1, maxLength: 600 },
            },
      },
    };
  }

  if (name === "Acknowledgement") {
    return {
      type: "object",
      additionalProperties: false,
      required: ["paragraphs"],
      properties: {
        paragraphs: {
          type: "array",
          minItems: 1,
          maxItems: 2,
          items: { type: "string", minLength: 1, maxLength: 800 },
        },
      },
    };
  }

  const out = {
    type: "object",
    additionalProperties: false,
    required: ["paragraphs"],
    properties: {
      paragraphs: brief
        ? {
            type: "array",
            minItems: 3,
            maxItems: 4,
            items: { type: "string", minLength: 1, maxLength: 450 },
          }
        : {
            type: "array",
            minItems: 3,
            maxItems: 6,
            items: { type: "string", minLength: 1, maxLength: 1500 },
          },
    },
  };

  if (!brief && !PROSE_ONLY_SECTIONS.has(name.trim().toLowerCase())) {
    out.properties.table = {
      type: "object",
      additionalProperties: false,
      required: ["header", "rows"],
      properties: {
        caption: { type: "string", maxLength: 300 },
        header: {
          type: "array",
          minItems: 2,
          maxItems: 5,
          items: { type: "string", minLength: 1, maxLength: 60 },
        },
        rows: {
          type: "array",
          minItems: 2,
          maxItems: 8,
          items: {
            type: "array",
            minItems: 2,
            maxItems: 5,
            items: { type: "string", maxLength: 200 },
          },
        },
      },
    };
  }

  return out;
}

const ajv = new Ajv({ allErrors: true, strict: false, allowUnionTypes: true });
const validators = new Map();

function validatorFor(name, depth) {
  const key = `${name}:${depth}`;
  if (!validators.has(key)) validators.set(key, ajv.compile(sectionSchema(name, depth)));
  return validators.get(key);
}

export function validateSection(name, depth, data) {
  if (data && typeof data === "object" && data.table && PROSE_ONLY_SECTIONS.has(String(name).trim().toLowerCase())) {
    data = { ...data };
    delete data.table;
  }
  const v = validatorFor(name, depth);
  const ok = v(data);
  if (ok) return { ok: true, errors: [] };
  return {
    ok: false,
    errors: v.errors.map((e) => `${e.instancePath || "(root)"}: ${e.message}`),
  };
}

export async function deckFallbackText(dir) {
  let deck;
  try {
    deck = YAML.parse(await readFile(path.join(dir, "deck.yaml"), "utf8"));
  } catch {
    return null;
  }
  const lines = [];
  if (deck?.title) lines.push(`# ${deck.title}`);
  for (const slide of deck?.slides ?? []) {
    const parts = flattenSlide(slide).map((s) => String(s).trim()).filter(Boolean);
    if (parts.length) lines.push(`## ${slide.type}\n${parts.join("\n")}`);
  }
  return lines.length ? lines.join("\n\n") : null;
}

export async function resolveReportInputs(dir, { requirePlan = true, model } = {}) {
  let meta = {};
  try {
    meta = YAML.parse(await readFile(path.join(dir, "meta.yaml"), "utf8")) ?? {};
  } catch { /* no meta yet */ }

  let plan;
  try {
    plan = YAML.parse(await readFile(path.join(dir, "plan.yaml"), "utf8"));
  } catch {
    if (requirePlan) {
      throw new Error(
        `no decks/${path.basename(dir)}/plan.yaml — approve an outline first (forge new, then the outline gate)`,
      );
    }
    plan = { title: "", sections: [] };
  }

  let research = "";
  try {
    research = await readFile(path.join(dir, "research", "notes.md"), "utf8");
  } catch {
    research = await deckFallbackText(dir) ?? "";
    if (!research.trim()) {
      throw new Error(
        `no decks/${path.basename(dir)}/research/notes.md — the report is generated from the same ` +
        "research pass as the deck; create the deck with --research first",
      );
    }
  }
  research = excerptResearch(research, await researchExcerptCap({ model }));

  let sources = [];
  try {
    sources = JSON.parse(await readFile(path.join(dir, "research", "sources.json"), "utf8"));
  } catch { /* an older deck keeps none */ }

  const identity = await loadIdentity(dir);
  return { meta, plan, research, identity, sources: Array.isArray(sources) ? sources : [] };
}

export function salvageParagraph(raw) {
  const text = String(raw ?? "").trim();
  if (!text) return null;

  if (/^[[{]/.test(text)) {
    let parsed;
    try {
      parsed = JSON.parse(text);
    } catch {
      return null;
    }
    const prose = proseWithin(parsed);
    return prose && prose.trim() ? prose.trim() : null;
  }
  if (/^[\][{}(),;:"'\s]+$/.test(text)) return null;
  if (!/\s/.test(text) && /_/.test(text)) return null;
  return text;
}

function proseWithin(node) {
  if (typeof node === "string") return node;
  if (Array.isArray(node)) {
    const parts = node.map(proseWithin).filter(Boolean);
    return parts.length ? parts.join(" ") : null;
  }
  if (node && typeof node === "object") {
    for (const key of ["text", "paragraph", "content", "body", "entry", "reference", "citation"]) {
      if (typeof node[key] === "string" && node[key].trim()) return node[key];
    }
  }
  return null;
}

// What a model sent, as the section it stands for, before the schema judges it:
// models wrap each paragraph in an object ({"paragraph": "..."}), and a report
// lost seven good sections of ten to that. Prose is only unwrapped, never
// written: the schema echoed back as an answer has none, and stays refused.
export function readSection(data) {
  if (!data || typeof data !== "object" || Array.isArray(data)) return data;
  const out = { ...data };
  for (const key of ["paragraphs", "entries"]) {
    if (typeof out[key] === "string" && out[key].trim()) out[key] = out[key].split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
    if (Array.isArray(out[key])) out[key] = out[key].map((p) => (typeof p === "string" ? p : proseWithin(p))).filter((p) => p?.trim());
  }
  const cell = (c) => (typeof c === "number" || typeof c === "boolean" ? String(c) : c === null ? "" : c);
  if (out.table === null) delete out.table;
  else if (Array.isArray(out.table?.rows) && Array.isArray(out.table.header)) {
    out.table = { ...out.table, header: out.table.header.map(cell), rows: out.table.rows.map((row) => (Array.isArray(row) ? row.map(cell) : row)) };
  }
  return out;
}

// The references, from the sources themselves. A model given notes about a
// study writes an entry for it with a year and a publisher nobody checked.
export function referenceEntries(sources) {
  const seen = new Set();
  const out = [];
  for (const s of sources ?? []) {
    let site = "";
    try { site = new URL(s.url).hostname.replace(/^www\./, ""); } catch { /* a file has no address */ }
    const title = String(s.title ?? s.name ?? "").replace(/\s+/g, " ").trim().replace(/[.\s]+$/, "") || site;
    const key = site ? String(s.url).replace(/#.*$/, "").replace(/\/+$/, "") : title;
    if (!title || seen.has(key)) continue;
    seen.add(key);
    out.push(`${out.length + 1}. ${title.slice(0, 280)}.${site && title !== site ? ` ${site}.` : ""}${site ? ` ${String(s.url).length <= 260 ? s.url : ""}` : ""}`.trim());
  }
  return out.slice(0, 40);
}

const tableFigures = (table) => new Set((table?.rows ?? []).flat().flatMap((c) => String(c).match(/\d[\d.,]*/g) ?? []));

// A section as it goes into the report: nothing it could not source, and no
// table that only repeats the figures of one already there.
function soundSection(name, depth, data, given, content) {
  if (name === "References") return data;
  let out = { ...data };
  // Left out of these sections when the report is put together, so it must
  // not count as a table the report has.
  if (PROSE_ONLY_SECTIONS.has(name.trim().toLowerCase())) delete out.table;
  if (out.paragraphs) {
    const cut = out.paragraphs.map((p) => withoutUnsourcedSentences(p, given)).filter(Boolean);
    if (validateSection(name, depth, { ...out, paragraphs: cut }).ok) out.paragraphs = cut;
  }
  if (out.table) {
    const figures = tableFigures(out.table);
    const repeats = figures.size > 0 && Object.values(content).some((sec) => {
      const theirs = tableFigures(sec?.table);
      return [...figures].every((f) => theirs.has(f));
    });
    if (repeats || unsourcedInText({ ...out.table }, given).length) {
      const { table, ...prose } = out;
      out = prose;
    }
  }
  return out;
}

const LINK_LABELS =
  /\s*\[(?:DOI|PubMed(?:\s+Central)?|PMC(?:\s+free\s+article)?|Google\s+Scholar|CrossRef|Free\s+full\s+text|Abstract|Article)\]/gi;

export function cleanReference(raw) {
  const text = String(raw ?? "")
    .replace(LINK_LABELS, "")
    .replace(/\s*\[[^\]]*$/, "")
    .replace(/\s{2,}/g, " ")
    .trim();
  return text || null;
}

function cleanSection(section, name = "") {
  if (!section || typeof section !== "object") return null;
  const out = { ...section };
  if (out.table && PROSE_ONLY_SECTIONS.has(String(name).trim().toLowerCase())) delete out.table;
  if (Array.isArray(out.entries)) {
    const entries = out.entries.map(cleanReference).filter(Boolean);
    if (!entries.length) return null;
    out.entries = entries;
  }
  if (Array.isArray(out.paragraphs)) {
    const paragraphs = out.paragraphs.map(salvageParagraph).filter(Boolean);
    if (!paragraphs.length && !out.entries?.length) return null;
    if (paragraphs.length) out.paragraphs = paragraphs;
    else delete out.paragraphs;
  }
  return out;
}

export function assembleReport(plan, sectionsData) {
  const content = {};
  const order = [];
  for (const spec of plan.sections) {
    const cleaned = cleanSection(sectionsData[spec.name], spec.name);
    if (cleaned) {
      content[spec.name] = cleaned;
      order.push(spec.name);
    }
  }
  return {
    title: plan.title,
    ...(plan.subtitle ? { subtitle: plan.subtitle } : {}),
    order,
    content,
  };
}

async function planReport({ brief, research, deckSections, identity, structure = REPORT_SECTIONS, model, signal, chat }) {
  const subject = identity?.academic?.subject;
  const guaranteed = structure.filter((s) => GUARANTEED.includes(s));
  const res = await chat({
    role: "author",
    model,
    signal,
    schema: reportPlanSchema({ maxSections: structure.length + MAX_CUSTOM_SECTIONS }),
    messages: [
      {
        role: "system",
        content: [
          "You plan the structure of an academic report. This report is graded on the template's",
          "own section order, which is:",
          "",
          structure.map((s, i) => `${i + 1}. ${s}`).join("\n"),
          "",
          "Plan the FULL structure: include every section above unless the topic genuinely gives",
          "it nothing to say. Omit a section only for that reason, never for brevity.",
          ...(guaranteed.length ? [`${guaranteed.join(", ")} are always included.`] : []),
          "",
          `You may ALSO add up to ${MAX_CUSTOM_SECTIONS} sections of your own where this specific topic`,
          "earns one — a case study, a methodology, a comparison that does not fit any section",
          "above. Name it for the topic, not generically, and list it in the position it belongs:",
          "immediately after the section it follows. Add none if none is earned; an invented",
          "section that merely re-cuts material already covered makes the report worse.",
          "",
          "Give each chosen section a single specific focus sentence stating what that section",
          "must establish.",
          "The report must AGREE with the deck's approved outline below: the two artefacts are",
          "built from the same research and must not contradict each other.",
          "Return {title, subtitle, sections}.",
        ].join("\n"),
      },
      {
        role: "user",
        content: [
          research ? `RESEARCH NOTES\n${research}\n` : "",
          `BRIEF\n${brief}`,
          deckSections?.length ? `DECK OUTLINE (approved)\n${deckSections.map((s, i) => `${i}=${s}`).join(", ")}` : "",
          subject ? `\nSubject: ${subject}` : "",
        ].filter(Boolean).join("\n"),
      },
    ],
  });
  return sanitizeReportPlan(res.data ?? {}, { structure });
}

const ACK_PROMPT =
  "You write the Acknowledgement of an academic report. A short, sincere paragraph " +
  "thanking only those listed under WHO MAY BE THANKED, by the names given there: " +
  "never funding bodies, industry partners, collaborators or anyone else. " +
  "One short paragraph.";

async function writeSection({ spec, plan, report, research, identity, depth, density, model, signal, chat, refused = "" }) {
  const subject = identity?.academic?.subject;

  const outline = (plan ?? [])
    .filter((s) => s.name !== spec.name)
    .map((s) => (s.focus ? `- ${s.name}: ${s.focus}` : `- ${s.name}`))
    .join("\n");

  const written = Object.entries(report.content ?? {})
    .map(([name, sec]) => {
      const first = (sec?.paragraphs ?? sec?.entries ?? [])[0];
      return first ? `- ${name}: ${String(first).slice(0, 240)}` : null;
    })
    .filter(Boolean)
    .join("\n");

  const tables = Object.entries(report.content ?? {})
    .filter(([, sec]) => sec?.table)
    .map(([name, { table }]) => `- ${name}: ${table.caption || table.header.join(", ")}`)
    .join("\n");

  // Told to thank a guide it is never given the name of, a writer thanks
  // funding agencies and industry partners.
  const guide = identity?.guide?.name && [identity.guide.name, identity.guide.designation].filter(Boolean).join(", ");
  const place = [identity?.institution?.department, identity?.institution?.name].filter(Boolean).join(", ");
  const thanked = [guide && `- The guide: ${guide}`, place && `- The institution: ${place}`, "- The authors of the sources used, as a group"].filter(Boolean).join("\n");

  const densityNote = density === "sparse"
    ? "Keep the prose lean: state each point once, avoid restating the same idea in consecutive sentences."
    : density === "dense"
      ? "Write with the density of a technical brief: precise, information-rich sentences, concrete figures and terms drawn from the research where they belong."
      : "";

  const guidance = depth === "full"
    ? [
        "This is a FULL-depth report. Write FOUR substantial paragraphs per section — each one",
        "a developed claim with evidence. Add a table (caption, header, rows) where a table",
        "genuinely strengthens the section: a comparison, a specification list, a timeline.",
        "A section without a natural table must have none.",
      ]
    : [
        "This is a BRIEF report — the deck's level of depth in report form. Write ONE headline",
        "statement followed by THREE short supporting sentences: four short items total, each a",
        "single complete sentence. Do not write long paragraphs, and do not add a table.",
      ];

  const isAck = spec.name === "Acknowledgement";
  const isRefs = spec.name === "References";

  const sectionResearch = isRefs
    ? research
    : selectResearch(research, [spec.name, spec.focus].filter(Boolean).join(" "));

  const system = [
    `You write the prose of ONE section of an academic report: "${spec.name}".`,
    "Layout, fonts and colours are not your concern — the institutional template handles those.",
    "",
    ...(isRefs
      ? [
          "Write the References as a numbered list of sources drawn from the RESEARCH NOTES,",
          "in a consistent citation style. Format each entry like:",
          '"1. Author or Organisation. (Year). Title. Publisher or Site."',
        ]
      : isAck
        ? [ACK_PROMPT]
        : [
            ...guidance,
            ...(densityNote ? [densityNote, ""] : []),
            "Lead each item with its claim, then the evidence. Ground every factual claim in the",
            "RESEARCH NOTES — never invent statistics, names or numbers. Do not repeat wording",
            "already used in another section. Formal academic English.",
            "",
            "Every paragraph must serve THIS report's topic and section focus: a claim, its",
            "support, and why it matters. If a researched fact does not serve THIS report's",
            "argument, do not use it — even if it is grounded. A report that drifts from its",
            "topic is incoherent, however well-sourced each paragraph is.",
          ]),
  ].filter(Boolean).join("\n");

  const res = await chat({
    role: "author",
    model,
    signal,
    schema: sectionSchema(spec.name, depth),
    messages: [
      { role: "system", content: system },
      {
        role: "user",
        content: [
          `REPORT: ${report.title}`,
          `SECTION: ${spec.name}`,
          spec.focus ? `FOCUS: ${spec.focus}` : "",
          subject ? `Subject: ${subject}` : "",
          outline ? `\nTHE OTHER SECTIONS AND WHAT THEY COVER\n${outline}` : "",
          written ? `\nALREADY WRITTEN — do not restate these\n${written}` : "",
          tables ? `\nTABLES ALREADY IN THE REPORT — a table here must show something else, or leave it out\n${tables}` : "",
          isAck ? `\nWHO MAY BE THANKED\n${thanked}` : "",
          sectionResearch ? `\nRESEARCH NOTES\n${sectionResearch}` : "",
          refused
            ? `\nYour last answer could not be used (${refused}). Send the finished section itself, not a description of its format: "${isRefs ? "entries" : "paragraphs"}" is a list of plain strings, each one ${isRefs ? "a reference" : "a paragraph of prose"}.`
            : "",
        ].filter(Boolean).join("\n"),
      },
    ],
  });

  return res.data;
}

export async function generateReport({
  slug,
  dir,
  depth = "full",
  density = "balanced",
  model,
  signal,
  onProgress,
  chat = chatJSON,
  requirePlan = true,
  structure = null,
  // A project supplies its own { meta, plan, research, identity } instead of
  // a deck directory, and keeps the result itself (persist: false).
  inputs = null,
  persist = true,
}) {
  if (!REPORT_DEPTHS.includes(depth)) {
    throw new Error(`report depth must be one of ${REPORT_DEPTHS.join(", ")}, got "${depth}"`);
  }

  const deckDir = inputs ? null : path.resolve(dir ?? path.join(DECKS, slug ?? ""));
  const { meta, plan, research, identity, sources } = inputs ?? await resolveReportInputs(deckDir, { requirePlan, model });

  const reportStructure = structure ?? (deckDir ? await reportStructureForDeck(deckDir) : REPORT_SECTIONS);

  onProgress?.({ status: "report_planning" });
  const planned = await planReport({
    brief: meta.brief ?? plan.title ?? "",
    research,
    deckSections: plan.sections,
    identity,
    structure: reportStructure,
    model,
    signal,
    chat,
  });

  const title = planned.title || String(plan.title ?? "").trim() || String(meta.brief ?? "").slice(0, 150);
  const report = { title, ...(planned.subtitle ? { subtitle: planned.subtitle } : {}), content: {} };

  onProgress?.({ status: "report_writing", total: planned.sections.length });
  const sectionsData = {};
  const skipped = [];
  // What the person wrote in the brief counts as given.
  const given = [research, meta.brief, title].filter(Boolean).join("\n");

  for (const [i, spec] of planned.sections.entries()) {
    onProgress?.({ status: "report_writing", index: i, total: planned.sections.length, section: spec.name });
    const write = (refused) => writeSection({
      spec, plan: planned.sections, report, research, identity, depth, density, model, signal, chat, refused,
    });
    if (spec.name === "References" && sources?.length) {
      sectionsData[spec.name] = report.content[spec.name] = { entries: referenceEntries(sources) };
      continue;
    }
    let data = null, reason = "", spare = null;
    // Asked twice at most: the second time with what was wrong with the first.
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        data = readSection(await write(reason));
        const check = validateSection(spec.name, depth, data ?? {});
        reason = check.ok ? "" : check.errors.slice(0, 3).join("; ");
        // Sound but for figures the notes do not hold: asked about once, and
        // kept without them if the second answer is no better.
        const invented = check.ok && spec.name !== "References" ? unsourcedInText({ ...data }, given) : [];
        if (invented.length && attempt === 0) {
          spare = data;
          reason = `these figures are not in the RESEARCH NOTES: ${invented.slice(0, 6).join(", ")}; state only figures the notes give`;
        }
      } catch (err) {
        if (signal?.aborted) throw err;
        data = null;
        reason = err.message.slice(0, 120);
        // Only an unreadable answer is worth asking again; the client has
        // already retried everything else.
        if (!/did not return JSON/.test(err.message)) break;
      }
      if (!reason) break;
    }
    // Sound prose is not thrown away for the table beside it.
    if (reason && data?.table) {
      const { table, ...prose } = data;
      if (validateSection(spec.name, depth, prose).ok) { data = prose; reason = ""; }
    }
    if (reason && spare) { data = spare; reason = ""; }
    if (reason) {
      skipped.push({ section: spec.name, reason });
      continue;
    }
    data = soundSection(spec.name, depth, data, given, report.content);
    sectionsData[spec.name] = data;
    report.content[spec.name] = data;
  }

  const assembled = assembleReport({ ...planned, title }, sectionsData);
  if (!Object.keys(assembled.content).length) {
    throw new Error("The model produced no report content.");
  }

  const { ok, errors } = await validateReport(assembled);
  if (!ok) {
    throw new Error(`Generated report failed validation:\n  - ${errors.join("\n  - ")}`);
  }

  if (!persist || !deckDir) return { report: assembled, reportFile: null, sections: assembled.order, skipped, depth };
  const reportFile = path.join(deckDir, "report.yaml");
  await writeFile(reportFile, YAML.stringify(assembled), "utf8");

  return {
    report: assembled,
    reportFile,
    sections: assembled.order,
    skipped,
    depth,
  };
}

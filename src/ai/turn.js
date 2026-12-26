import YAML from "yaml";
import { chatJSON, authorTransport } from "./ollama.js";
import { buildOpsSchema, applyOps, diffDecks, opsInPlace, stripForeignFields, scopeOpsToSelection } from "./ops.js";
import { slideCatalog, catalogForType, deckSchema } from "./catalog.js";
import { validateDeck } from "../validate.js";

const MAX_REPAIR_LOCAL = 2;
const MAX_REPAIR_CLOUD = 4;

const ONE_SLIDE = [
  "Rewrite ONE slide where it stands. The ops array holds one operation:",
  '- replace_slide {index, slide}           the whole slide, written again',
  '- update_slide {index, patch}            patch merges over the slide; use for small edits',
  "Every other slide stays as it is: none is added, removed or moved.",
];

function systemPrompt({ catalog, theme, identity, synthesis, inPlace = null }) {
  const voice = theme?.voice ?? {};
  const lines = [
    "You write presentation CONTENT. You never control layout.",
    "",
    "Colours, fonts, sizes, spacing and positions belong to the theme and the",
    "renderer. Never emit them, never ask for them, never describe them. If a",
    "slide seems to need a layout that does not exist, choose the closest type",
    "and write better content for it.",
    "",
    "You reply with a JSON object of edit operations against the current deck.",
    "Do not restate unchanged slides.",
    "",
    ...(inPlace != null ? ONE_SLIDE : [
      "Emit EVERY operation the instruction requires, in one response. If it asks",
      "for six slides, the ops array contains six append_slide operations. Stopping",
      "after the first is the most common failure — the response is not a sample.",
      "",
      "Operations:",
      '- set_meta {meta:{title,subtitle,sections}}',
      '- append_slide {slide}                    add a slide at the end',
      '- insert_slide {index, slide}             add a slide at a position; index is where it lands, 0-based',
      '- replace_slide {index, slide}',
      '- update_slide {index, patch}             patch merges over the slide; use for small edits',
      '- delete_slide {index}                    remove a slide',
      '- move_slide {index, to}                  reposition a slide; to is 0-based',
      '- duplicate_slide {index}                 copy a slide right after itself',
      "",
      "Indices refer to the deck as it evolves: an insert shifts later slides.",
      "",
      "Structural requests must become ops, never a description of what you would do:",
      "- \"add a slide at the end titled X\" -> append_slide with a real slide object.",
      "- \"delete slide 4\" -> delete_slide {index: 3}. \"duplicate slide 2\" -> duplicate_slide {index: 1}.",
      "- \"move slide 3 after slide 5\" -> move_slide {index: 2, to: 5}.",
      "- \"add a slide titled X after slide 2\" -> insert_slide {index: 2, slide}.",
      "Emit the op directly; do not refuse, do not ask for confirmation, do not",
      "rephrase the request back as a plan.",
    ]),
    "",
    catalog,
  ];

  if (voice.feel || voice.prefers || voice.avoid) {
    lines.push("", "House style for this deck:");
    if (voice.feel) lines.push(`- Tone: ${voice.feel}`);
    if (voice.headline_style) lines.push(`- Headlines: ${voice.headline_style.trim()}`);
    if (voice.body_style) lines.push(`- Body: ${voice.body_style.trim()}`);
    if (voice.prefers?.length) lines.push(`- Prefer: ${voice.prefers.join("; ")}`);
    if (voice.avoid?.length) lines.push(`- Avoid: ${voice.avoid.join("; ")}`);
    if (voice.density) lines.push(`- Density: ${voice.density}`);
  }

  const subject = identity?.academic?.subject;
  if (subject) lines.push("", `Subject context: ${subject}.`);

  lines.push(
    "",
    "Write specific, declarative prose. Lead with the claim, then the evidence.",
    "Never write filler like 'This slide discusses…'. Never invent statistics.",
    "Every slide must SERVE THIS DECK's topic and section: the headline is a",
    "claim, the body is its support, and a presenter must be able to voice the",
    "'so what' from the slide alone. If a fact does not serve THIS deck's",
    "argument, do not use it — even if it is grounded in the research.",
  );

  if (synthesis === "full") {
    lines.push(
      "",
      "You are writing at full strength — write like a strong writer, not a template:",
      "lead with a specific claim, then its evidence (a named mechanism, a dated",
      "result, a real number from the research). Bullets are complete statements,",
      "each with its own substance. Standfirsts carry a real hook, never a",
      "restatement of the headline. Vary sentence structure; no filler openers,",
      "no hedging. Where the research carries a figure, say it.",
      "Every field has a hard length cap from the schema — a slide whose field",
      "overflows is rejected, so where a field is tight a precise short phrase",
      "beats a long one.",
    );
  }

  return lines.join("\n");
}

function deckState(deck, whole = null) {
  if (!deck?.slides?.length) {
    return (
      "The deck is EMPTY — it has 0 slides.\n" +
      "Build it from scratch: call set_meta once for the title and sections, then\n" +
      "append_slide once per slide, in presentation order. There is nothing to\n" +
      "update or replace yet."
    );
  }
  const head = [
    `title: ${deck.title ?? "(unset)"}`,
    deck.subtitle ? `subtitle: ${deck.subtitle}` : null,
    deck.sections?.length ? `sections: ${deck.sections.map((s, i) => `${i}=${s}`).join(", ")}` : null,
  ].filter(Boolean).join("\n");

  const slides = deck.slides
    .map((s, i) => (whole && !whole.includes(i) ? `[${i}] ${s.type}: ${s.headline ?? s.title ?? s.quote ?? ""}` : `[${i}] ${YAML.stringify(s).trim().replace(/\n/g, "\n    ")}`))
    .join("\n");

  return `${head}\n\nSlides (0-based):\n${slides}`;
}

export async function runTurn({
  deck,
  instruction,
  role = "author",
  theme,
  identity,
  research = "",
  images,
  model,
  signal,
  onlySlides = null,
  onlyTypes = null,
  // The other slides are named rather than quoted: enough to see where this one stands.
  othersByName = false,
  // The one slide this may write again, and nothing else.
  inPlace = null,
  chat = chatJSON,
}) {
  // Kept to some types, the turn needs the guide to those and no others: all
  // of them is most of what a small correction sends.
  const catalog = onlyTypes?.length ? (await Promise.all([...new Set(onlyTypes)].map(catalogForType))).join("\n\n") : await slideCatalog();
  const base = deck ?? { title: "", slides: [] };

  const selected = !onlyTypes?.length && onlySlides?.length
    ? [...new Set(onlySlides.map((i) => base.slides?.[i]?.type).filter(Boolean))]
    : null;

  const schema = buildOpsSchema(await deckSchema(), {
    slideCount: base.slides?.length ?? 0,
    onlyTypes: onlyTypes?.length ? [...new Set(onlyTypes)] : null,
    patchTypes: selected?.length ? selected : null,
    // Citations come from the pages the research read (provenance.js).
    excludeProps: ["cites", "picture"],
    inPlace,
  });
  const synthesis = (await authorTransport({ model })) === "cloud" ? "full" : "local";
  const MAX_REPAIR = synthesis === "full" ? MAX_REPAIR_CLOUD : MAX_REPAIR_LOCAL;

  const messages = [
    { role: "system", content: systemPrompt({ catalog, theme, identity, synthesis, inPlace }) },
    {
      role: "user",
      content: [
        "CURRENT DECK",
        deckState(base, othersByName && onlySlides?.length ? onlySlides : null),
        research ? `\nRESEARCH NOTES\n${research}` : "",
        "\nINSTRUCTION",
        instruction,
      ].filter(Boolean).join("\n"),
    },
  ];

  const attempts = [];

  for (let attempt = 0; attempt <= MAX_REPAIR; attempt++) {
    const res = await chat({
      role,
      model,
      messages,
      schema,
      images: attempt === 0 ? images : undefined,
      signal,
    });

    const rawOps = res.data?.ops ?? [];
    let ops = rawOps.filter((o) => o && typeof o === "object" && typeof o.op === "string");
    if (inPlace != null) ops = opsInPlace(ops, inPlace);
    attempts.push(
      rawOps.length !== ops.length
        ? { ops: ops.length, dropped: rawOps.length - ops.length, model: res.model }
        : { ops: ops.length, model: res.model },
    );

    const malformed = rawOps.length > 0 && ops.length === 0;
    if (!ops.length && !malformed) {
      return {
        ok: false, deck: base, changes: [], diff: [], ops: [],
        errors: ["The model proposed no changes."],
        reasoning: res.data?.reasoning ?? "", stats: statsOf(res), attempts,
      };
    }

    const scoped = scopeOpsToSelection(ops, onlySlides);
    ops = scoped.ops;
    let applied = applyOps(base, ops);
    if (scoped.refused.length) {
      applied = {
        ...applied,
        changes: [
          ...(applied.changes ?? []),
          ...scoped.refused.map((r) => (r.index == null
            ? `ignored an ${r.op} that named no slide — the request was scoped to a selection`
            : `ignored ${r.op} on slide ${r.index + 1} — outside the selected slides`)),
        ],
      };
    }
    if (applied.ok) {
      const stripped = stripForeignFields(applied.deck, await deckSchema());
      if (stripped.dropped.length) {
        applied = { ...applied, deck: stripped.deck };
        for (const d of stripped.dropped) {
          applied.changes = [
            ...(applied.changes ?? []),
            `slide ${d.index + 1} (${d.type}): dropped "${d.field}" — that type has no such field`,
          ];
        }
      }
    }
    const problems = malformed
      ? [inPlace != null ? `write slide ${inPlace + 1} again with replace_slide or update_slide; it cannot be removed or moved` : "all proposed operations were malformed (missing the `op` field)"]
      : [...applied.errors];

    if (applied.ok && !malformed) {
      const { ok, errors } = await validateDeck(applied.deck);
      if (ok) {
        return {
          ok: true,
          deck: applied.deck,
          changes: applied.changes,
          diff: diffDecks(base, applied.deck),
          ops,
          errors: [],
          reasoning: res.data?.reasoning ?? "",
          stats: statsOf(res),
          attempts,
        };
      }
      problems.push(...errors);
    }

    if (attempt === MAX_REPAIR) {
      return {
        ok: false, deck: base, changes: applied.changes, diff: [], ops,
        errors: problems, reasoning: res.data?.reasoning ?? "",
        stats: statsOf(res), attempts,
      };
    }

    messages.push(
      { role: "assistant", content: JSON.stringify(res.data) },
      {
        role: "user",
        content:
          `Those operations were rejected:\n` +
          problems.map((p) => `- ${p}`).join("\n") +
          `\n\nEmit a corrected operation list. Fix only what is listed; ` +
          `do not restate operations that were already fine.`,
      },
    );
  }
}

function statsOf(res) {
  return {
    model: res.model,
    fellBack: res.fellBack ?? false,
    promptTokens: res.promptCount ?? 0,
    outputTokens: res.evalCount ?? 0,
  };
}

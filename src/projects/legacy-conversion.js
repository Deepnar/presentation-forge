// This boundary is deliberately stricter than the historical six-family bridge:
// a saved project cannot recover a field that conversion silently discards.
import { cleanStrings } from "../text-clean.js";
import { readFile } from "node:fs/promises";
import { validateDeck } from "../validate.js";
import { normalizeIntent, validateDeckIntent } from "../../packages/model/intent.ts";
import { findDangerousKey } from "../../packages/projects/document.js";
import { placeholderSlides } from "../placeholders.js";
import { takesPicture } from "../../packages/compiler/layout-choice.js";

export function importError(code, message, details = []) {
  return Object.assign(new Error(message), { code, details });
}

const COMMON = ["type", "headline", "standfirst", "presenter", "speaker_note", "notes", "cites", "section", "picture"];
const schema = JSON.parse(await readFile(new URL("../../schema/deck.schema.json", import.meta.url), "utf8"));
function slideSchema(type) {
  const properties = { ...schema.definitions.slide.properties };
  for (const branch of schema.definitions.slide.allOf ?? []) {
    const condition = branch.if?.properties?.type;
    if (condition?.const === type || condition?.enum?.includes(type)) Object.assign(properties, branch.then?.properties);
  }
  return { type: "object", properties };
}

// The legacy schema deliberately permits extra slide/nested properties, and
// the renderer draws only declared ones. Undeclared fields were never on the
// page, so the copy that converts drops them (and says so) rather than
// refusing the deck or coercing another family's extension into text.
function stripUndeclared(value, node, path, dropped, consumed = null) {
  if (node.$ref) node = node.$ref.slice(2).split("/").reduce((part, key) => part[key], schema);
  if (node.anyOf) node = node.anyOf.find(branch => branch.type === (Array.isArray(value) ? "array" : typeof value)) ?? node;
  if (Array.isArray(value)) return value.map((item, index) => stripUndeclared(item, node.items ?? {}, `${path}[${index}]`, dropped));
  if (!value || typeof value !== "object") return value;
  const out = {};
  for (const [key, item] of Object.entries(value)) {
    // A few fields the layouts draw were never declared on their type
    // (quote.source, callout.points); a rule that consumes one keeps it.
    if (consumed?.includes(key) && !Object.hasOwn(node.properties ?? {}, key)) {
      const textual = typeof item === "string" || (Array.isArray(item) && item.every(x => typeof x === "string"));
      if (textual) out[key] = item;
      else dropped.push({ path: `${path}.${key}`, reason: "field is not text, so the renderer could not have drawn it" });
      continue;
    }
    if (!Object.hasOwn(node.properties ?? {}, key)) { dropped.push({ path: `${path}.${key}`, reason: "undeclared field the renderer never drew" }); continue; }
    // An optional field left blank says nothing, so there is nothing to lose.
    if (item === "" && !node.required?.includes(key)) continue;
    out[key] = stripUndeclared(item, node.properties[key], `${path}.${key}`, dropped);
  }
  return out;
}
const RULES = {};
function rule(types, fields, convert) {
  for (const type of types.split(" ")) RULES[type] = { fields: [...COMMON, ...fields], convert };
}
rule("title section chapter", [], (s, c) => {
  c.slide.rhetoricalRole = s.type === "title" ? "opening" : "transition";
  c.text(s.type === "title" ? (s.standfirst?.trim() || c.deck.subtitle) : undefined);
  if (!c.blocks.length) c.text(s.headline ?? c.deck.title);
});
rule("closing", ["body", "cta"], (s, c) => {
  // One with only a heading is that heading, large, like a divider.
  c.slide.rhetoricalRole = [s.body, s.cta, s.standfirst].some((t) => t?.trim()) ? "conclusion" : "transition";
  c.text(s.body); c.text(s.cta, "Call to action");
});
rule("bullets", ["bullets"], (s, c) => c.add("list", { items: s.bullets }));
rule("numbered-list references", ["items"], (s, c) => c.add("list", { items: s.type === "numbered-list" ? s.items.map((text, i) => `${i + 1}. ${text}`) : s.items }));
rule("checklist", ["items"], (s, c) => {
  s.items.forEach((item, i) => c.keys(item, ["text", "checked"], `${c.path}.items[${i}]`));
  c.add("list", { items: s.items.map(item => `${item.checked ? "\u2713" : "\u25CB"} ${item.text}`) });
});
rule("cards", ["cards"], (s, c) => {
  s.cards.forEach((card, i) => {
    // The cards layout never drew a card's image; it was a request the image
    // step had not filled. Dropped like any field that was never on the page.
    if (card.image !== undefined) c.drop(`${c.path}.cards[${i}].image`, "the cards layout never drew card images");
    c.keys(card, ["title", "body", "kicker", "image"], `${c.path}.cards[${i}]`);
    c.text([card.kicker, card.body].filter(Boolean).join("\n"), card.title);
  });
});
const comparison = (s, c) => {
  c.slide.relationship = "comparison";
  const names = s.type === "before-after" ? ["before", "after"] : ["left", "right"];
  for (const name of names) {
    const side = s[name];
    c.keys(side, s.type === "vs" ? ["title"] : s.type === "before-after" ? ["title", "body"] : ["title", "kicker", "body", "points"], `${c.path}.${name}`);
    const label = s.type === "before-after" ? `${name === "before" ? "Before" : "After"}: ${side.title}` : side.title;
    c.text([side.kicker, side.body, s[`${name}_body`], ...(side.points ?? [])].filter(Boolean).join("\n"), label);
  }
  if (s.verdict) c.add("callout", { text: s.verdict });
};
rule("compare", ["left", "right", "verdict"], comparison);
// The before/after layout never drew its image fields.
rule("before-after", ["before", "after", "before_image", "after_image"], (s, c) => {
  for (const key of ["before_image", "after_image"]) if (s[key] !== undefined) c.drop(`${c.path}.${key}`, "the before/after layout never drew images");
  comparison(s, c);
});
rule("vs", ["left", "right", "left_body", "right_body"], comparison);
rule("pros-cons", ["pros", "cons"], (s, c) => {
  c.slide.relationship = "comparison";
  c.text(s.pros.join("\n"), "Pros"); c.text(s.cons.join("\n"), "Cons");
});
rule("stats", ["stats"], (s, c) => {
  s.stats.forEach((stat, i) => {
    c.keys(stat, ["value", "label", "sub"], `${c.path}.stats[${i}]`);
    c.add("stat", { value: stat.value, label: [stat.label, stat.sub].filter(Boolean).join("\n") });
  });
});
rule("big-number", ["value", "label", "body", "sub"], (s, c) => {
  c.add("stat", { value: s.value, label: s.label }); c.text(s.body); c.text(s.sub);
});
rule("quote pull-quote epigraph", ["quote", "attribution", "source"], (s, c) => {
  c.add("quote", { text: s.quote }); c.text(s.attribution, "Attribution"); c.text(s.source, "Source");
});
// Image paths stay deck-relative here; the importer reads each file into the
// project's asset store and swaps in the asset reference before compiling.
// An image the supply step never filled is still "[image] <description>":
// it becomes an empty image slot carrying the description, for the owner to
// fill in the editor, rather than a missing file that refuses the deck.
const PENDING_IMAGE = /^\[image\]\s*/i;
const image = (c, src, extra = {}) => PENDING_IMAGE.test(src)
  ? c.add("image", { src: "", alt: src.replace(PENDING_IMAGE, "").slice(0, 300), ...extra })
  : c.add("image", { src, alt: extra.caption ?? c.slide.title ?? "", ...extra });
rule("image", ["image", "caption", "fit"], (s, c) => {
  image(c, s.image, { emphasis: "primary", ...(s.caption ? { caption: s.caption } : {}), ...(s.fit ? { fit: s.fit } : {}) });
});
rule("image-text illustrated-points", ["image", "side", "body", "points", "caption"], (s, c) => {
  if (s.side) c.slide.layoutHint = { mediaSide: s.side };
  if (s.image) image(c, s.image, { mediaRole: "explanatory", ...(s.caption ? { caption: s.caption } : {}) });
  const items = s.type === "image-text" ? s.body : s.points;
  if (items?.length) c.add("list", { items });
});
rule("image-grid", ["images"], (s, c) => {
  s.images.forEach((item, i) => {
    c.keys(item, ["src", "caption"], `${c.path}.images[${i}]`);
    image(c, item.src, item.caption ? { caption: item.caption } : {});
  });
});
rule("hero-image", ["image", "subtitle"], (s, c) => {
  image(c, s.image, { emphasis: "primary", ...(s.subtitle ? { caption: s.subtitle } : {}) });
});
// Two pictures side by side read as a grid of images; the comparison family
// would lay them out as text cards.
rule("split-screen", ["left", "right", "left_caption", "right_caption"], (s, c) => {
  image(c, s.left, s.left_caption ? { caption: s.left_caption } : {});
  image(c, s.right, s.right_caption ? { caption: s.right_caption } : {});
});
rule("side-by-side", ["left", "right"], (s, c) => {
  for (const name of ["left", "right"]) {
    const panel = s[name];
    c.keys(panel, ["image", "title", "body"], `${c.path}.${name}`);
    const caption = [panel.title, panel.body].filter(Boolean).join("\n");
    image(c, panel.image, caption ? { caption } : {});
  }
});
rule("testimonial", ["quote", "name", "role", "image"], (s, c) => {
  if (s.image) image(c, s.image, { mediaRole: "decorative", fit: "cover", caption: s.name });
  c.add("quote", { text: s.quote });
  c.text([s.name, s.role].filter(Boolean).join(", "), "Attribution");
});
// An icon is drawn as a glyph at the top of its card, so only a pictograph
// is one. A model that fills the field with a word (capped at four
// characters, "Energy" became "Ene") drew three letters as the card's icon.
const iconOf = (item) => {
  const icon = String(item.icon ?? "").trim();
  return icon && /\p{Extended_Pictographic}/u.test(icon) ? { icon } : {};
};

// A callout with no label of its own gets a word a reader expects; the slide
// type itself ("warning", "takeaway") is vocabulary, and drew on the slide.
const CALLOUT_LABELS = { warning: "Caution", tip: "Tip", takeaway: "Key takeaway" };
rule("callout emphasis warning tip takeaway", ["label", "body", "points"], (s, c) => {
  const label = s.label ?? CALLOUT_LABELS[s.type];
  c.add("callout", { text: s.body, ...(label ? { label } : {}) });
  if (s.points) c.add("list", { items: s.points });
});
rule("table", ["columns", "rows"], (s, c) => {
  if (s.rows.some(row => row.length !== s.columns.length)) c.refuse(`${c.path}.rows`, "table row widths must match columns exactly");
  c.add("table", { rows: [s.columns, ...s.rows], header: true });
});
rule("chart", ["chart", "aside"], (s, c) => {
  const chart = s.chart;
  c.keys(chart, ["kind", "categories", "series", "unit"], `${c.path}.chart`);
  // The editor draws six kinds. A radar or a stacked bar keeps its values as
  // plain bars, a scatter as a table, rather than refusing the whole deck.
  const drawn = { radar: "bar", "stacked-bar": "bar" }[chart.kind] ?? chart.kind;
  if (drawn !== chart.kind) c.drop(`${c.path}.chart.kind`, `drawn as bars: the editor has no ${chart.kind} chart`);
  const chartable = ["bar", "hbar", "line", "pie", "doughnut", "area"].includes(drawn);
  chart.series.forEach((series, i) => c.keys(series, ["name", "values"], `${c.path}.chart.series[${i}]`));
  // Values that do not line up with the categories cannot be charted
  // honestly; every value is kept, as authored, in an editable table.
  if (!chartable || chart.series.some(series => series.values.length !== chart.categories.length)) {
    const width = Math.max(chart.categories.length, ...chart.series.map(series => series.values.length));
    const pad = cells => [...cells, ...Array(width - cells.length).fill("")];
    c.add("table", { header: true, rows: [["", ...pad(chart.categories.map(String))], ...chart.series.map(series => [series.name, ...pad(series.values.map(String))])] });
    c.drop(`${c.path}.chart`, chartable ? "series values do not match the categories, so the values are kept as a table instead of a chart" : `the editor has no ${chart.kind} chart, so the values are kept as a table`);
    if (chart.unit !== undefined) c.text(`Unit: ${chart.unit}`);
  } else c.add("chart", { chartKind: drawn, categories: chart.categories, series: chart.series, ...(chart.unit !== undefined ? { unit: chart.unit } : {}) });
  if (s.aside?.length) c.add("list", { items: s.aside });
});
rule("flow", ["steps", "direction"], (s, c) => {
  c.slide.relationship = "sequence";
  if (s.direction === "ttb") c.slide.layoutHint = { flowDirection: "down" };
  s.steps.forEach((step, i) => { c.keys(step, ["title", "body"], `${c.path}.steps[${i}]`); c.text(step.body ?? "", step.title); });
});
rule("definition", ["term", "definition", "example"], (s, c) => { c.text(s.definition, s.term); c.text(s.example, "Example"); });
rule("glossary", ["entries"], (s, c) => {
  s.entries.forEach((entry, i) => { c.keys(entry, ["term", "definition"], `${c.path}.entries[${i}]`); c.text(entry.definition, entry.term); });
});
rule("faq", ["items"], (s, c) => {
  s.items.forEach((item, i) => { c.keys(item, ["question", "answer"], `${c.path}.items[${i}]`); c.text(item.answer, item.question); });
});
rule("agenda", ["items"], (s, c) => {
  c.slide.relationship = "sequence";
  s.items.forEach((item, i) => { c.keys(item, ["title", "desc"], `${c.path}.items[${i}]`); c.text(item.desc ?? "", item.title); });
});
rule("feature-grid", ["items"], (s, c) => {
  s.items.forEach((item, i) => {
    c.keys(item, ["icon", "title", "body"], `${c.path}.items[${i}]`);
    c.add("text", { text: item.body ?? "", label: item.title, ...iconOf(item) });
  });
});
// A framework is a concept and its parts: the concept sits at the centre of
// a ring of its elements, as the legacy layout drew it.
rule("framework", ["concept", "elements"], (s, c) => {
  c.slide.relationship = "hierarchy";
  c.slide.layoutHint = { arrangement: "radial" };
  c.keys(s.concept, ["title", "body"], `${c.path}.concept`);
  c.add("text", { text: s.concept.body ?? "", label: s.concept.title, emphasis: "primary" });
  s.elements.forEach((element, i) => { c.keys(element, ["title", "body"], `${c.path}.elements[${i}]`); c.text(element.body ?? "", element.title); });
});
// Layers stack top to bottom in authored order, each a band with its label,
// a short description and its components as pills.
rule("layered-architecture", ["layers"], (s, c) => {
  c.slide.relationship = "hierarchy";
  c.slide.layoutHint = { arrangement: "layers" };
  s.layers.forEach((layer, i) => {
    c.keys(layer, ["label", "body", "items"], `${c.path}.layers[${i}]`);
    c.add("text", { text: layer.body ?? "", label: layer.label, ...(layer.items?.length ? { items: layer.items } : {}) });
  });
});
// A diagram is nodes and the links between them. Node ids are the deck's own
// labels for linking; links become slide connections between the blocks the
// nodes turned into. A link naming a node that does not exist was never drawn.
rule("diagram", ["nodes", "edges", "layout"], (s, c) => {
  c.slide.relationship = "hierarchy";
  c.slide.layoutHint = s.layout === "radial" ? { arrangement: "radial" }
    : { arrangement: "graph", ...(s.layout === "horizontal" ? { flowDirection: "across" } : {}) };
  const blockOf = new Map();
  s.nodes.forEach((node, i) => {
    c.keys(node, ["id", "label", "body"], `${c.path}.nodes[${i}]`);
    c.text(node.body ?? "", node.label);
    blockOf.set(node.id, c.blocks[c.blocks.length - 1].id);
  });
  const connections = [];
  (s.edges ?? []).forEach((edge, i) => {
    c.keys(edge, ["from", "to", "label"], `${c.path}.edges[${i}]`);
    const from = blockOf.get(edge.from), to = blockOf.get(edge.to);
    if (!from || !to || from === to) { c.drop(`${c.path}.edges[${i}]`, "the link names a node the diagram does not have"); return; }
    connections.push({ from, to, ...(edge.label ? { label: edge.label } : {}) });
  });
  if (connections.length) c.slide.connections = connections;
});
const axisOf = (axis, path, c) => {
  if (!axis) return undefined;
  c.keys(axis, ["label", "low", "high"], path);
  return Object.fromEntries(["label", "low", "high"].filter(k => axis[k]).map(k => [k, axis[k]]));
};
// A 2x2: quadrants in reading order between two labelled axes.
rule("matrix", ["axes", "quadrants"], (s, c) => {
  c.slide.layoutHint = { arrangement: "quadrants" };
  c.keys(s.axes, ["x", "y"], `${c.path}.axes`);
  const x = axisOf(s.axes.x, `${c.path}.axes.x`, c), y = axisOf(s.axes.y, `${c.path}.axes.y`, c);
  c.slide.axes = { ...(x ? { x } : {}), ...(y ? { y } : {}) };
  s.quadrants.forEach((q, i) => { c.keys(q, ["title", "body"], `${c.path}.quadrants[${i}]`); c.text(q.body ?? "", q.title); });
});
// Phases are lanes; each phase's items are its cards; time labels head the
// lanes as ticks along the x axis.
rule("roadmap", ["phases", "time_labels"], (s, c) => {
  c.slide.layoutHint = { arrangement: "lanes" };
  if (s.time_labels?.length) c.slide.axes = { x: { ticks: s.time_labels } };
  const seen = new Set();
  s.phases.forEach((phase, i) => {
    c.keys(phase, ["label", "items"], `${c.path}.phases[${i}]`);
    if (seen.has(phase.label)) { c.refuse(`${c.path}.phases[${i}].label`, "two phases share a label, so their lanes cannot be told apart"); return; }
    seen.add(phase.label);
    const items = phase.items ?? [];
    if (!items.length) c.add("text", { text: "", group: phase.label });
    items.forEach((item, j) => {
      c.keys(item, ["title", "body"], `${c.path}.phases[${i}].items[${j}]`);
      c.add("text", { text: item.body ?? "", label: item.title, group: phase.label });
    });
  });
});
// Graph-shaped types: every node is a block, every link a connection, and
// the graph arrangement lays them out in layers along their links.
const graphSlide = (c, flowDirection = null) => {
  c.slide.relationship = "hierarchy";
  c.slide.layoutHint = { arrangement: "graph", ...(flowDirection ? { flowDirection } : {}) };
};
const lastBlock = c => c.blocks[c.blocks.length - 1].id;
const connect = (c, from, to, label) => (c.slide.connections ??= []).push({ from, to, ...(label ? { label } : {}) });

rule("dependencies", ["nodes"], (s, c) => {
  graphSlide(c);
  const ids = s.nodes.map((node, i) => {
    c.keys(node, ["title", "body", "depends_on"], `${c.path}.nodes[${i}]`);
    c.text(node.body ?? "", node.title);
    return lastBlock(c);
  });
  s.nodes.forEach((node, i) => (node.depends_on ?? []).forEach((d, j) => {
    if (!Number.isInteger(d) || d < 0 || d >= ids.length || d === i) c.drop(`${c.path}.nodes[${i}].depends_on[${j}]`, "the dependency names no other node, so it was never drawn");
    else connect(c, ids[d], ids[i]);
  }));
});

// A tree: the root, then each child below its parent, to three levels.
rule("hierarchy", ["root", "children"], (s, c) => {
  graphSlide(c);
  c.keys(s.root, ["label"], `${c.path}.root`);
  c.text("", s.root.label);
  const walk = (parent, children, path) => (children ?? []).forEach((child, i) => {
    c.keys(child, ["label", "children"], `${path}[${i}]`);
    c.text("", child.label);
    const id = lastBlock(c);
    connect(c, parent, id);
    walk(id, child.children, `${path}[${i}].children`);
  });
  walk(lastBlock(c), s.children, `${c.path}.children`);
});

// Lead-in steps, the decision, then one chain of steps per branch, the
// branch's label riding on the link out of the decision.
rule("branching-flow", ["steps", "decision", "branches"], (s, c) => {
  graphSlide(c);
  let previous = null;
  (s.steps ?? []).forEach((step, i) => {
    c.keys(step, ["title"], `${c.path}.steps[${i}]`);
    c.text("", step.title);
    if (previous) connect(c, previous, lastBlock(c));
    previous = lastBlock(c);
  });
  c.text("", s.decision ?? "Decision");
  const decision = lastBlock(c);
  if (previous) connect(c, previous, decision);
  s.branches.forEach((branch, b) => {
    c.keys(branch, ["label", "steps"], `${c.path}.branches[${b}]`);
    let from = decision, label = branch.label;
    branch.steps.forEach((step, i) => {
      c.keys(step, ["title"], `${c.path}.branches[${b}].steps[${i}]`);
      c.text("", step.title);
      connect(c, from, lastBlock(c), label);
      from = lastBlock(c); label = undefined;
    });
  });
});
// Progress toward 100%: a native horizontal bar chart, with targets as a
// second series when the deck set any.
rule("progress-bars", ["bars"], (s, c) => {
  s.bars.forEach((bar, i) => c.keys(bar, ["label", "value", "target"], `${c.path}.bars[${i}]`));
  const series = [{ name: "Progress", values: s.bars.map(b => b.value) }];
  if (s.bars.some(b => typeof b.target === "number")) {
    if (!s.bars.every(b => typeof b.target === "number")) c.refuse(`${c.path}.bars`, "targets are set on some bars but not others, so no target series can be drawn honestly");
    else series.push({ name: "Target", values: s.bars.map(b => b.target) });
  }
  c.add("chart", { chartKind: "hbar", categories: s.bars.map(b => b.label), series, unit: "%" });
});
// Small multiples: one line per item, captioned with its label and current value.
rule("sparklines", ["items"], (s, c) => {
  s.items.forEach((item, i) => {
    c.keys(item, ["label", "values", "value"], `${c.path}.items[${i}]`);
    c.add("chart", { chartKind: "line", categories: item.values.map((_, k) => String(k + 1)),
      series: [{ name: item.label, values: item.values }], caption: [item.label, item.value].filter(Boolean).join(" — ") });
  });
});
// Stages read left to right; sentiment is each stage's outcome, and real
// values (on every stage, or none) become a line chart under the stages.
rule("journey", ["stages"], (s, c) => {
  c.slide.relationship = "sequence";
  const outcome = { positive: "favorable", negative: "unfavorable", neutral: "neutral" };
  s.stages.forEach((stage, i) => {
    c.keys(stage, ["label", "body", "sentiment", "value"], `${c.path}.stages[${i}]`);
    c.add("text", { text: stage.body ?? "", label: stage.label, ...(outcome[stage.sentiment] ? { outcome: outcome[stage.sentiment] } : {}) });
  });
  if (s.stages.every(st => typeof st.value === "number")) {
    c.add("chart", { chartKind: "line", categories: s.stages.map(st => st.label), series: [{ name: c.slide.title ?? "Value", values: s.stages.map(st => st.value) }] });
  }
});
// Stages narrow from the first down, each with its value as a pill.
rule("funnel", ["stages"], (s, c) => {
  c.slide.relationship = "hierarchy";
  c.slide.layoutHint = { arrangement: "funnel" };
  s.stages.forEach((stage, i) => {
    c.keys(stage, ["label", "value", "body"], `${c.path}.stages[${i}]`);
    c.add("text", { text: stage.body ?? "", label: stage.label, ...(stage.value ? { items: [stage.value] } : {}) });
  });
});
// Levels are written from the base up, as the model is told to, and a pyramid
// stands on its base. The old renderer put the base on top, upside down.
rule("pyramid", ["levels"], (s, c) => {
  c.slide.relationship = "hierarchy";
  c.slide.layoutHint = { arrangement: "pyramid" };
  s.levels.forEach((level, i) => c.keys(level, ["label", "body"], `${c.path}.levels[${i}]`));
  [...s.levels].reverse().forEach((level) => c.text(level.body ?? "", level.label));
});
rule("venn", ["sets"], (s, c) => {
  c.slide.layoutHint = { arrangement: "venn" };
  s.sets.forEach((set, i) => {
    c.keys(set, ["label", "items"], `${c.path}.sets[${i}]`);
    c.add("text", { text: "", label: set.label, ...(set.items?.length ? { items: set.items } : {}) });
  });
});
rule("icon-list", ["items"], (s, c) => {
  s.items.forEach((item, i) => {
    c.keys(item, ["icon", "text"], `${c.path}.items[${i}]`);
    c.add("text", { text: item.text, ...iconOf(item) });
  });
});
rule("grid-items", ["items"], (s, c) => {
  s.items.forEach((item, i) => { c.keys(item, ["label", "value"], `${c.path}.items[${i}]`); c.text(item.value, item.label); });
});
rule("stacked-list", ["items"], (s, c) => {
  s.items.forEach((item, i) => { c.keys(item, ["tag", "title", "body"], `${c.path}.items[${i}]`); c.text([item.tag, item.body].filter(Boolean).join("\n"), item.title); });
});
rule("data-cards", ["cards"], (s, c) => {
  s.cards.forEach((item, i) => {
    c.keys(item, ["value", "label", "body"], `${c.path}.cards[${i}]`);
    c.add("stat", { value: item.value, label: [item.label, item.body].filter(Boolean).join("\n") });
  });
});
rule("kpi-dashboard", ["kpis"], (s, c) => {
  s.kpis.forEach((item, i) => {
    c.keys(item, ["value", "label", "trend", "change"], `${c.path}.kpis[${i}]`);
    c.add("stat", { value: item.value, label: [item.label, ...(item.trend !== undefined ? [`Trend: ${item.trend}`] : []), ...(item.change !== undefined ? [`Change: ${item.change}`] : [])].join("\n") });
  });
});
// The legacy table drew one cell per column: a short row padded with empty
// cells, cells past the last column were never drawn, and a missing row
// label was blank. Alignment and highlighted rows carry over as authored.
rule("data-table", ["columns", "rows", "row_labels"], (s, c) => {
  s.columns.forEach((column, i) => c.keys(column, ["label", "align"], `${c.path}.columns[${i}]`));
  const labeled = s.row_labels?.length > 0;
  if (labeled && s.row_labels.length > s.rows.length) c.drop(`${c.path}.row_labels`, "labels past the last row were never drawn");
  const rows = [[...(labeled ? [""] : []), ...s.columns.map(column => column.label)]];
  const emphasisRows = [];
  s.rows.forEach((row, i) => {
    c.keys(row, ["text", "highlight"], `${c.path}.rows[${i}]`);
    const cells = Array.isArray(row.text) ? row.text : [row.text];
    if (cells.length > s.columns.length) c.drop(`${c.path}.rows[${i}].text`, "cells past the last column were never drawn");
    const drawn = s.columns.map((_, ci) => cells[ci] ?? "");
    rows.push([...(labeled ? [s.row_labels[i] ?? ""] : []), ...drawn]);
    if (row.highlight) emphasisRows.push(rows.length - 1);
  });
  const columnAlign = [...(labeled ? ["left"] : []), ...s.columns.map(column => column.align ?? "left")];
  c.add("table", { rows, header: true,
    ...(columnAlign.some(a => a !== "left") ? { columnAlign } : {}),
    ...(emphasisRows.length ? { emphasisRows } : {}) });
});
rule("metric-comparison", ["left", "right", "delta", "body"], (s, c) => {
  for (const side of ["left", "right"]) { c.keys(s[side], ["value", "label"], `${c.path}.${side}`); c.add("stat", s[side]); }
  c.text(s.delta, "Difference"); c.text(s.body);
});
rule("ranking-list", ["items"], (s, c) => {
  s.items.forEach((item, i) => {
    c.keys(item, ["rank", "label", "detail", "value"], `${c.path}.items[${i}]`);
    c.text([item.value, item.detail].filter(Boolean).join("\n"), `${item.rank ?? i + 1}. ${item.label}`);
  });
});
rule("scorecard decision-matrix", ["criteria", "options"], (s, c) => {
  s.criteria.forEach((criterion, i) => c.keys(criterion, ["label", "weight"], `${c.path}.criteria[${i}]`));
  const rows = [["Option", ...s.criteria.map(criterion => criterion.label)]];
  s.options.forEach((option, i) => {
    c.keys(option, ["name", "scores"], `${c.path}.options[${i}]`);
    if (option.scores?.length !== s.criteria.length) c.refuse(`${c.path}.options[${i}].scores`, "scores must explicitly match every criterion");
    rows.push([option.name, ...(option.scores ?? []).map(String)]);
  });
  c.add("table", { rows, header: true });
  if (s.criteria.some(criterion => criterion.weight !== undefined)) c.add("table", { rows: [["Criterion", "Authored weight"], ...s.criteria.map(criterion => [criterion.label, criterion.weight === undefined ? "Unspecified" : String(criterion.weight)])], header: true });
});
rule("pipeline", ["stages"], (s, c) => {
  c.slide.relationship = "sequence";
  s.stages.forEach((stage, i) => {
    c.keys(stage, ["title", "body", "gate"], `${c.path}.stages[${i}]`);
    c.text([stage.body, ...(stage.gate ? [`Gate: ${stage.gate}`] : [])].filter(Boolean).join("\n"), stage.title);
  });
});
rule("timeline chronology", ["events"], (s, c) => {
  c.slide.relationship = "sequence";
  s.events.forEach((event, i) => {
    const chronology = s.type === "chronology";
    c.keys(event, chronology ? ["year", "text"] : ["when", "what"], `${c.path}.events[${i}]`);
    c.text(chronology ? event.text : event.what, chronology ? event.year : event.when);
  });
});
rule("milestone", ["milestones"], (s, c) => {
  c.slide.relationship = "sequence";
  s.milestones.forEach((event, i) => { c.keys(event, ["when", "title", "body"], `${c.path}.milestones[${i}]`); c.text([event.title, event.body].filter(Boolean).join("\n"), event.when); });
});
rule("team-grid", ["members"], (s, c) => {
  s.members.forEach((member, i) => { c.keys(member, ["name", "role"], `${c.path}.members[${i}]`); c.text(member.role, member.name); });
});
rule("attribution", ["items"], (s, c) => {
  s.items.forEach((item, i) => { c.keys(item, ["name", "contribution"], `${c.path}.items[${i}]`); c.text(item.contribution ?? "", item.name); });
});
rule("contact", ["items"], (s, c) => {
  s.items.forEach((item, i) => { c.keys(item, ["label", "value"], `${c.path}.items[${i}]`); c.text(item.value, item.label); });
});
rule("equation", ["formula", "body", "variables"], (s, c) => {
  c.text(s.formula); c.text(s.body);
  (s.variables ?? []).forEach((variable, i) => { c.keys(variable, ["symbol", "meaning"], `${c.path}.variables[${i}]`); c.text(variable.meaning, variable.symbol); });
});
rule("bibliography", ["entries"], (s, c) => {
  s.entries.forEach((entry, i) => { c.keys(entry, ["citation", "annotation"], `${c.path}.entries[${i}]`); c.text(entry.annotation ?? "", entry.citation); });
});
rule("data-source", ["sources"], (s, c) => {
  s.sources.forEach((source, i) => { c.keys(source, ["name", "url", "description"], `${c.path}.sources[${i}]`); c.text([source.url, source.description].filter(Boolean).join("\n"), source.name); });
});

function refusalFor(type) {
  if (type === "freeform") return "freeform HTML is raster-only and cannot become native editable content";
  return `${type} has no audited, faithful conversion using the accepted semantic/compiler primitives`;
}

export async function importCoverage() {
  const declared = type => Object.keys(slideSchema(type).properties).sort();
  return Object.fromEntries(schema.definitions.slide.properties.type.enum.map(type => [type, {
    status: RULES[type] ? "supported-with-field-gates" : "refused",
    fields: RULES[type]?.fields.filter(field => declared(type).includes(field)) ?? [],
    schemaFields: declared(type),
    refusedFields: declared(type).filter(field => !RULES[type]?.fields.includes(field)),
    reason: RULES[type] ? "All populated fields must pass explicit gates; capacity and unsupported chart/flow semantics refuse the whole deck." : refusalFor(type),
  }]));
}

// The title slide's credits as the legacy cover printed them: team and
// members, guide, then subject and year. They become ordinary editable text —
// a student fixing a misspelt name should not need to regenerate.
export function titleCredits(identity) {
  const clean = value => String(value ?? "").trim();
  const team = identity?.team ?? {};
  const names = (team.members ?? []).map(m => clean(m?.name) && (clean(m.roll) ? `${clean(m.name)} (${clean(m.roll)})` : clean(m.name))).filter(Boolean).join(" · ");
  const guide = clean(identity?.guide?.name);
  return [
    [clean(team.label), names].filter(Boolean).join(" — "),
    guide ? `Guide: ${guide}${clean(identity.guide.designation) ? ` · ${clean(identity.guide.designation)}` : ""}` : "",
    [clean(identity?.academic?.subject), clean(identity?.academic?.year)].filter(Boolean).join("  ·  "),
  ].filter(Boolean);
}

export const UNWRITTEN_SLIDE = "This slide has not been written yet. Write it here, or ask the Assistant to rewrite it.";

export async function convertGeneratedDeck(deck, { identity = null } = {}) {
  try { if (JSON.stringify(deck).length > 2 * 1024 * 1024) throw new Error(); }
  catch { throw importError("invalid-source", "source is cyclic, too deep or exceeds the import bound"); }
  if (!deck || typeof deck !== "object" || findDangerousKey(deck)) throw importError("invalid-source", "source contains unsafe structure");
  deck = cleanStrings(deck);
  const validation = await validateDeck(deck);
  // Same rule the renderer applies (loadDeck): length caps move as the fitter
  // learns what fits, so an older deck over today's caps is still a deck. The
  // compiler fits its text; only structural damage refuses.
  // A slide the generator left without a headline is still content: it
  // converts untitled for the owner to name in the editor. Any other
  // structural damage refuses.
  const untitled = message => /^slide \d+ \(type: [^)]+\): missing required field "headline"$/.test(message);
  const structural = validation.structural.filter(message => !untitled(message));
  if (structural.length) throw importError("invalid-source", "source deck is invalid", structural);
  if (!deck.title.trim() || deck.slides.length > 60) throw importError("invalid-source", "source needs a title and 1..60 slides");
  const details = [], dropped = [], cites = [];
  // One slide the model failed to write must not keep the others out of the
  // editor. It opens saying it is unwritten, with its brief in the notes, for
  // the owner to write or have rewritten.
  const unwritten = new Set(placeholderSlides(deck).map(({ index }) => index));
  deck = { ...deck, slides: deck.slides.map((slide, index) => {
    if (!unwritten.has(index)) return slide;
    dropped.push({ path: `slides[${index}]`, reason: "the slide was never written, so it opens as an unwritten slide" });
    return { type: "bullets", headline: slide.headline, ...(slide.section === undefined ? {} : { section: slide.section }),
      bullets: [UNWRITTEN_SLIDE], ...(slide.purpose ? { notes: `This slide was meant to cover: ${slide.purpose}` } : {}) };
  }) };
  const refuse = (path, reason) => details.push({ path, reason });
  deck = { ...deck, slides: deck.slides.map((source, index) => stripUndeclared(source, slideSchema(source.type), `slides[${index}]`, dropped, RULES[source.type]?.fields ?? null)) };
  const keys = (record, allowed, path) => {
    for (const key of Object.keys(record)) if (!allowed.includes(key)) refuse(`${path}.${key}`, "field has no audited semantic conversion");
  };
  const slides = deck.slides.map((source, index) => {
    const path = `slides[${index}]`;
    const id = `legacy-s${index + 1}`;
    const slide = { id, purpose: `Preserve the meaning of the ${source.type} slide`, ...(source.headline ? { title: source.headline } : source.type === "title" ? { title: deck.title } : {}), blocks: [] };
    const add = (kind, values) => slide.blocks.push({ id: `${id}-b${slide.blocks.length + 1}`, kind, ...structuredClone(values) });
    const text = (value, label) => { if (value !== undefined && value !== null) add("text", { text: value, ...(label ? { label } : {}) }); };
    const contextText = (value, label) => { if (value !== undefined && value !== null) add("callout", { text: value, ...(label ? { label } : {}), emphasis: "context" }); };
    const rule = RULES[source.type];
    if (!rule) { refuse(`${path}.${source.type}`, refusalFor(source.type)); return slide; }
    keys(source, rule.fields, path);
    if (source.notes !== undefined) {
      if (typeof source.notes !== "string" || source.notes.length > 20000) refuse(`${path}.notes`, "speaker notes must be text of at most 20000 characters");
      else if (source.notes.trim()) slide.speakerNotes = source.notes.replace(/^\[grounding\] unverified \u2014 not found in [^:]*: (.*)$/gm, "Check before presenting, the research does not give: $1.");
    }
    // A cite with a URL becomes a retained source. One with only a title is
    // still a reference the presenter can name, so it joins the speaker notes;
    // an empty one was never a reference at all.
    const unlinked = [];
    (source.cites ?? []).forEach((cite, i) => {
      const url = typeof cite?.url === "string" ? cite.url.trim() : "", title = String(cite?.title ?? "").trim();
      if (url) cites.push({ slide: index, url, title, accessed: cite.accessed ?? null });
      else if (title) unlinked.push(title);
      else dropped.push({ path: `${path}.cites[${i}]`, reason: "empty citation with neither URL nor title" });
    });
    if (unlinked.length) {
      const refs = unlinked.map(t => `Source: ${t}`).join("\n");
      slide.speakerNotes = slide.speakerNotes ? `${slide.speakerNotes}\n\n${refs}` : refs;
    }
    // The cover drew neither a section label nor a context line: its
    // standfirst was the subtitle (the deck subtitle stood in otherwise).
    const cover = source.type === "title";
    if (cover && source.section !== undefined) dropped.push({ path: `${path}.section`, reason: "the cover never drew a section label" });
    if (!cover && source.section !== undefined) {
      if (!Number.isInteger(source.section) || source.section < 0 || typeof deck.sections?.[source.section] !== "string") dropped.push({ path: `${path}.section`, reason: "the deck names no such section, so the slide carries no section label" });
      else {
        const name = deck.sections[source.section], label = `Section ${String(source.section + 1).padStart(2, "0")}`;
        // A divider is headed by its section's name; under it the number is enough.
        if (source.type === "section" && String(source.headline ?? "").trim().toLowerCase() === name.trim().toLowerCase()) contextText(label);
        else contextText(name, label);
      }
    }
    if (!cover) contextText(source.standfirst);
    rule.convert(source, { deck, path, slide, blocks: slide.blocks, add, text, keys, refuse, drop: (at, reason) => dropped.push({ path: at, reason }) });
    if (source.type !== "title" && index === 0) contextText(deck.subtitle, "Deck context");
    if (source.type === "title" && identity) {
      const credits = titleCredits(identity);
      if (credits.length) add("text", { text: credits.join("\n"), emphasis: "context" });
    }
    // The old renderer drew this in a bar on the slide. What a model writes
    // there is said to the presenter ("walk through each challenge"), so it is
    // the presenter's: ahead of the slide's own notes.
    if (typeof source.speaker_note === "string" && source.speaker_note.trim()) {
      // Some models write the same words in both fields, or say who speaks.
      const cue = source.speaker_note.trim().replace(/^speaker(?: notes?)?:\s*/i, "");
      if (!slide.speakerNotes?.includes(cue)) slide.speakerNotes = [cue, slide.speakerNotes].filter(Boolean).join("\n\n");
    }
    if (!slide.blocks.length) text(source.headline ?? deck.title);
    if (source.picture) {
      const { src, shows, side, link, ratio } = source.picture, frame = slide.blocks.find((b) => b.kind === "image" && !b.src);
      // The frame a picture layout has of its own is the space meant.
      if (frame) { if (link) frame.find = { ...link }; }
      else if (takesPicture(slide)) {
        add("image", { mediaRole: "beside", src: src ?? "", alt: (shows || slide.title || "Put a picture here").slice(0, 300), ...(ratio ? { ratio } : {}), ...(link && !src ? { find: { ...link } } : {}) });
        if (side) slide.layoutHint = { ...(slide.layoutHint ?? {}), mediaSide: side };
      } else dropped.push({ path: `${path}.picture`, reason: "the slide needs its whole width, so no picture stands beside it" });
    }
    return slide;
  });
  // One picture leans right, the next left, so they do not all stand in one place.
  slides.filter((s) => s.blocks.length > 1 && s.blocks.some((b) => b.kind === "image")).forEach((s, i) => { s.layoutHint = { ...(s.layoutHint ?? {}), mediaLean: i % 2 ? "left" : "right" }; });
  if (details.length) throw importError("unsupported-content", "source content cannot be preserved by this import", details);
  const intent = normalizeIntent({ id: "legacy-import", title: deck.title, slides });
  const verdict = await validateDeckIntent(intent);
  if (!verdict.ok) throw importError("unsupported-content", "source exceeds the accepted semantic contract", verdict.errors.map(reason => ({ path: "intent", reason })));
  return { intent, dropped, cites };
}

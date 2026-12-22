import { deckSchema } from "./catalog.js";

// A model with no grammar to hold it gets a slide's words right and its shape
// slightly wrong: a bullet wrapped as { "bullet": "..." }, a seventh item where
// six fit, a figure as a number where text is asked for. Each has one honest
// reading, so it is read that way instead of costing the slide. Anything with
// more than one reading is left for the validator to refuse.
export async function straighten(slide, type) {
  const schema = await deckSchema();
  const rule = schema.definitions.slide.allOf.find((r) => r.if?.properties?.type?.const === type);
  const properties = { ...schema.definitions.slide.properties, ...(rule?.then?.properties ?? {}) };
  const deref = (n) => (n?.$ref ? n.$ref.replace(/^#\//, "").split("/").reduce((o, k) => o?.[k], schema) : n);

  const fix = (value, spec) => {
    const node = deref(spec);
    if (!node) return value;
    if (node.type === "string") {
      if (typeof value === "number") return String(value);
      if (value && typeof value === "object" && !Array.isArray(value)) {
        const texts = Object.values(value).filter((v) => typeof v === "string" && v.trim());
        // { text } is one string; { title, body } is a claim and its support.
        if (texts.length === 1) return tidy(texts[0]);
        if (texts.length === 2 && Object.keys(value).length === 2) return `${tidy(texts[0]).replace(/[.:]$/, "")}: ${tidy(texts[1])}`;
        return value;
      }
      return typeof value === "string" ? tidy(value) : value;
    }
    if (node.type === "array") {
      if (typeof value === "string" && deref(node.items)?.type === "string") value = [value];
      if (!Array.isArray(value)) return value;
      const items = value.map((v) => fix(v, node.items)).filter((v) => v !== null && v !== "");
      return node.maxItems ? items.slice(0, node.maxItems) : items;
    }
    if (node.type === "object" && value && typeof value === "object" && !Array.isArray(value)) {
      return Object.fromEntries(Object.entries(value).filter(([k, v]) => v !== null && !(ECHOED.has(k) && !node.properties?.[k]) && !(k === "icon" && /^\d{2,}$/.test(String(v)))).map(([k, v]) => [k, fix(v, node.properties?.[k])]));
    }
    return value;
  };
  slide = lifted(slide, properties, deref);
  return Object.fromEntries(Object.entries(slide).filter(([, v]) => v !== null).map(([k, v]) => [k, fix(v, properties[k])]));
}

// `left_body` written inside `left`, or `body` there, where the slide keeps
// it beside: a comparison lost both its sides that way and drew empty boxes.
function lifted(slide, properties, deref) {
  const out = { ...slide };
  for (const [key, value] of Object.entries(slide)) {
    const declared = deref(properties[key])?.properties;
    if (!declared || !value || typeof value !== "object" || Array.isArray(value)) continue;
    const kept = { ...value };
    for (const [k, v] of Object.entries(value)) {
      const home = declared[k] ? null : [k, `${key}_${k}`].find((name) => properties[name] && out[name] === undefined);
      if (!home) continue;
      out[home] = v;
      delete kept[k];
    }
    out[key] = kept;
  }
  return out;
}

// Words of the schema itself, copied into the answer beside what it asked for.
const ECHOED = new Set(["aim", "maxLength", "minLength"]);

// A list marker or a stray separator the model typed itself.
const tidy = (text) => text.replace(/^\s*(?:[-*\u2022:]\s+)+/, "").trim();

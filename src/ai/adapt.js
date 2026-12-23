// Services that speak the OpenAI format still disagree on its settings: one
// refuses `temperature`, one wants the length limit under its newer name, one
// takes no plain JSON mode. The refusal names the setting, so it is read, the
// request is changed, and the model is asked that way from then on. No table
// of models to keep.
const learnt = new Map();
const OPTIONAL = ["response_format", "top_p", "temperature", "stream_options", "reasoning", "reasoning_effort", "chat_template_kwargs"];

const LIMITS = ["max_tokens", "max_completion_tokens"];
const names = (text, field) => new RegExp(`(^|[^a-z_])${field}([^a-z_]|$)`, "i").test(text);

export function forget() { learnt.clear(); }

/** The body with everything already learnt about this model. */
export function adapted(id, body) {
  const known = learnt.get(id);
  if (!known) return body;
  const out = { ...body };
  for (const field of known.drop) delete out[field];
  const other = LIMITS.find((f) => f !== known.limit);
  if (known.limit && out[other] != null) { out[known.limit] = out[other]; delete out[other]; }
  if (known.most) for (const f of LIMITS) if (out[f] > known.most) out[f] = known.most;
  return out;
}

/** Whether a refusal taught something: the same request may be sent again. */
export function learnFrom(id, { status, text, body }) {
  if (status !== 400 && status !== 422) return false;
  const known = learnt.get(id) ?? { drop: new Set(), limit: null, most: null };
  const keep = () => { learnt.set(id, known); return true; };
  if (body.max_tokens != null && names(text, "max_completion_tokens") && !known.limit) { known.limit = "max_completion_tokens"; return keep(); }
  const limit = LIMITS.find((f) => body[f] != null);
  if (limit && LIMITS.some((f) => names(text, f))) {
    const lower = (text.match(/\d[\d,]{2,}/g) ?? []).map((n) => Number(n.replaceAll(",", ""))).filter((n) => n >= 256 && n < body[limit]);
    if (lower.length) { known.most = Math.max(...lower); return keep(); }
  }
  if (body.max_completion_tokens != null && names(text, "max_completion_tokens") && !known.limit) { known.limit = "max_tokens"; return keep(); }
  const field = OPTIONAL.find((f) => body[f] !== undefined && (names(text, f) || (f === "response_format" && names(text, "json_object"))));
  if (!field) return false;
  known.drop.add(field);
  return keep();
}

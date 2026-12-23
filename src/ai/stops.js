// Why the model stopped answering, when asking again cannot help. A deck is
// dozens of calls: one refused for its content costs that slide, but one
// refused because the credit is gone will be refused every time after. Filled
// with placeholders those slides count as written, and nothing is left to
// continue once the credit is back.

const SAY = {
  limit: null, // the guard's own sentence says it
  credit: "Your AI provider says the credit or quota on your key is used up. Add credit with them, then continue.",
  allowance: null,
  key: "Your AI provider refused the key. Check it in your account, then continue.",
  connect: "No AI model is connected yet. Connect one with your own key in your account, then continue.",
  unreachable: "The AI service stopped answering. Try again in a few minutes; what is written is kept.",
};

export class ModelStopError extends Error {
  constructor(code, detail = "", cause = null) {
    super(SAY[code] ?? detail);
    this.name = "ModelStopError";
    this.code = code;
    this.detail = String(detail).slice(0, 300);
    if (cause) this.cause = cause;
  }
}

const OUT_OF_CREDIT = /insufficient[_ ](?:quota|credit|balance|funds)|credit balance|exceeded your current quota|out of credits?|billing[_ ](?:hard[_ ])?limit|requires more credits|payment required/i;
const ABOUT_CONTENT = /moderat|flagged|content[_ ]policy|safety system/i;

/** The provider's reply read as a reason to stop at once, or null. */
export function refusalStop(err) {
  const said = String(err?.message ?? "");
  if (err?.name !== "CloudHttpError") return null;
  if (err.status === 402 || ([400, 403, 429].includes(err.status) && OUT_OF_CREDIT.test(said))) return new ModelStopError("credit", said, err);
  if (err.status === 401 || (err.status === 403 && !ABOUT_CONTENT.test(said))) return new ModelStopError("key", said, err);
  return null;
}

/** What a failed run records and shows: a code to act on and a sentence to read. */
export function stopOf(err) {
  if (err?.name === "ByokBudgetError") return { code: "limit", message: err.message, budget: err.budget };
  if (err?.name === "ModelStopError") return { code: err.code, message: SAY[err.code] ?? err.message };
  if (err?.limits) return { code: "allowance", message: err.message };
  return null;
}

/** Whether every later call in the same run would fail the same way. */
export const endsRun = (err) => { const stop = stopOf(err); return Boolean(stop) && stop.code !== "unreachable"; };

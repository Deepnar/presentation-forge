import { ModelStopError } from "./stops.js";

// A provider's "too many requests" is not a failure of the request: free and
// low tiers answer 429 every few calls, and a deck is dozens of calls. The
// wait it asks for is taken, up to these bounds; past them the allowance is
// spent rather than busy, and waiting would only look like a hang.
const MAX_WAIT_MS = 90_000;
const MAX_WAITS = 6;
const BACKOFF_MS = [5_000, 10_000, 20_000, 40_000, 60_000, 60_000];

export class CloudHttpError extends Error {
  constructor(res, body) {
    super(`Cloud ${res.status}: ${String(body).slice(0, 200)}`);
    this.name = "CloudHttpError";
    this.status = res.status;
    this.askedMs = askedWait(res.headers, Date.now());
  }
}

// Retry-After is seconds or a date; X-RateLimit-Reset is an epoch, in
// milliseconds from OpenRouter and in seconds from others.
export function askedWait(headers, now) {
  const after = headers?.get?.("retry-after");
  if (after) {
    const ms = /^\d+(\.\d+)?$/.test(after.trim()) ? Number(after) * 1000 : Date.parse(after) - now;
    if (Number.isFinite(ms)) return Math.max(0, ms);
  }
  const reset = Number(headers?.get?.("x-ratelimit-reset"));
  if (reset > 1e9) return Math.max(0, (reset > 1e12 ? reset : reset * 1000) - now);
  return null;
}

// Milliseconds to wait before asking again, or null when this is not a rate
// limit. Throws when the allowance will not be back soon.
export function rateLimitWait(err, waits) {
  // Only the provider's own reply: the account's spending guard is a 429 too,
  // and waiting on that would hang the run instead of stopping it.
  if (!(err instanceof CloudHttpError) || err.status !== 429) return null;
  if (err.askedMs != null && err.askedMs > MAX_WAIT_MS) {
    const minutes = Math.ceil(err.askedMs / 60_000);
    const when = minutes >= 120 ? `${Math.round(minutes / 60)} hours` : `${minutes} minutes`;
    throw new ModelStopError("allowance", `The AI provider's request allowance is used up; it resets in about ${when}. (${err.message})`, err);
  }
  if (waits >= MAX_WAITS) throw new ModelStopError("allowance", `The AI provider kept refusing requests as too frequent after ${waits} waits. (${err.message})`, err);
  // A quarter second past the reset: landing on it exactly is refused again.
  return (err.askedMs ?? BACKOFF_MS[waits]) + 250;
}

export function waitFor(ms, signal) {
  return new Promise((resolve, reject) => {
    const stop = () => { clearTimeout(timer); reject(Object.assign(new Error("aborted"), { name: "AbortError" })); };
    if (signal?.aborted) return reject(Object.assign(new Error("aborted"), { name: "AbortError" }));
    const timer = setTimeout(() => { signal?.removeEventListener("abort", stop); resolve(); }, ms);
    signal?.addEventListener("abort", stop, { once: true });
  });
}

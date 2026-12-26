// How the page answers itself: the shapes app/server/http.js gives, as
// Response objects.
const STATUS = {
  "not-found": 404, "invalid-id": 400, "invalid-document": 422, "revision-pruned": 410, "cover-stale": 409, "cover-too-large": 413,
  "asset-invalid": 415, "asset-unsupported": 415, "asset-too-large": 413, "no-intent": 409, "bad-theme": 422, "bad-mode": 422,
  "bad-type": 422, "bad-presenters": 422, empty: 422, trial: 422, unauthorized: 401,
};

export const refuse = (code, message) => Object.assign(new Error(message), { code });

/** For what only the real thing can do: says what to do about it. */
export const needsForge = (what) => refuse("trial", `${what} works in Forge on your own computer. This page is the trial.`);

export const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
export const ok = (body = {}) => json({ ok: true, ...body });
export const failed = (err) => json({ ok: false, error: err.message, code: err.code ?? null, ...(err.details ? { errors: err.details } : {}) }, STATUS[err.code] ?? 500);
export const stale = (out) => json({ ok: false, error: `stale project revision: based on ${out.actual}, stored is ${out.expected}`, code: "stale-revision", expectedRevision: out.expected, actualRevision: out.actual }, 409);

export function file(bytes, type, name, headers = {}) {
  return new Response(bytes, { headers: { "Content-Type": type, "Content-Disposition": `attachment; filename="${name}"`, ...headers } });
}
export const fileName = (title) => String(title).replace(/[^\w .-]+/g, "").trim().slice(0, 80) || "presentation";

/** Work that reports as it goes. `run` gets send(event, data) and wait(ms). */
export function events(signal, run) {
  const encoder = new TextEncoder();
  let over = false;
  return new Response(new ReadableStream({
    async start(controller) {
      const stopped = () => { if (!over) { over = true; controller.error(new DOMException("Stopped", "AbortError")); } };
      if (signal?.aborted) return stopped();
      signal?.addEventListener("abort", stopped, { once: true });
      const send = (event, value) => { if (!over) controller.enqueue(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(value)}\n\n`)); };
      const wait = (ms) => new Promise((done, stop) => setTimeout(() => (over ? stop(new DOMException("Stopped", "AbortError")) : done()), ms));
      try { await run(send, wait); }
      catch (err) { if (!over) send("error", { error: err.message, code: err.code ?? null }); }
      if (!over) { over = true; controller.close(); }
    },
    cancel() { over = true; },
  }), { headers: { "Content-Type": "text/event-stream" } });
}

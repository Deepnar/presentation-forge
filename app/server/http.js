import { stopOf } from "../../src/ai/stops.js";

export const ok = (res, data = {}) => res.json({ ok: true, ...data });

export const fail = (res, code, message) =>
  res.status(code).json({ ok: false, error: message });

export const wrap = (fn) => (req, res) =>
  Promise.resolve(fn(req, res)).catch((error) => fail(res, 500, error.message));

/** A failure as a stream's last frame: what to say and, where there is one, what to offer. */
export const failure = (error) => {
  const stop = stopOf(error);
  return {
    error: stop?.message ?? error.message,
    ...(stop ? { code: stop.code } : {}),
    ...(stop?.budget ? { budget: stop.budget } : {}),
    ...(error.limits ? { limits: error.limits } : {}),
  };
};


const watchers = new Set();
const store = new Map(); // chatId -> { abort, status, finished, subs:Set<fn> }

export const runs = {
  begin(chatId, run) {
    store.set(chatId, { ...run, status: run.status ?? "Queued…", finished: false, subs: new Set() });
  },

  get(chatId) {
    return store.get(chatId);
  },

  update(chatId, patch) {
    const r = store.get(chatId);
    if (!r) return;
    Object.assign(r, patch);
    for (const fn of r.subs) fn(patch);
  },

  /** The run is over: tells the view that shows it, and whoever watches them all. */
  finish(chatId, { error = "", cancelled = false } = {}) {
    if (!store.has(chatId)) return;
    runs.update(chatId, { finished: true, error, cancelled });
    for (const fn of watchers) fn({ chatId, error, cancelled });
  },

  watch(fn) {
    watchers.add(fn);
    return () => watchers.delete(fn);
  },

  subscribe(chatId, fn) {
    store.get(chatId)?.subs.add(fn);
  },

  unsubscribe(chatId, fn) {
    store.get(chatId)?.subs.delete(fn);
  },

  end(chatId) {
    store.delete(chatId);
  },
};

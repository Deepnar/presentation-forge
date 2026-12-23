// Work refused by the daily limit is offered again: with the limit raised, or
// once without raising it. The app shell shows the question.
let ask = null;

export function onLimitReached(fn) { ask = fn; return () => { if (ask === fn) ask = null; }; }

export async function withBudgetRetry(work) {
  try {
    return await work(false);
  } catch (err) {
    if (err?.code !== "limit" || !ask) throw err;
    const answer = await ask(err.budget ?? {});
    if (!answer) throw err;
    return await work(answer === "once");
  }
}

export const LIMIT_STEPS = [250_000, 500_000, 1_000_000, 2_000_000, 5_000_000];

/** What a limit is worth in decks, which is how a person thinks of it. */
export function decksIn(limit, perDeck) {
  if (!(perDeck > 0)) return "";
  const n = Math.floor(limit / perDeck);
  return n < 1 ? "less than one deck a day" : `about ${n} ${n === 1 ? "deck" : "decks"} a day`;
}

// One real run, played back. The words, plan, sources, slides, report and
// script are what Forge made with a free model on 26 December 2026; only the
// waiting is shorter. Anything else asked for is told that nobody is there to
// read it.
import { data } from "./data.js";
import { events, ok, refuse } from "./http.js";
import { store } from "./store.js";
import { again } from "./seed.js";

const EXAMPLE = "The trial plays back one real example, so it cannot write about your subject. See the example made from start to finish, or get Forge on your computer and make yours.";
const plain = (words) => String(words ?? "").replace(/\s+/g, " ").trim().toLowerCase();
const known = async (words) => plain(words) === plain((await data("run")).words);

let hidden = false, researchNotes = null, theme = null;
const only = async (slug) => {
  const run = await data("run");
  if (hidden || slug !== run.slug) throw refuse("not-found", "no such deck");
  return run;
};
const listed = async () => (hidden ? [] : [(await data("run")).listed]);

async function outline(send, wait) {
  const { sources, plan, slug } = await data("run"), parts = plan.sections;
  const say = async (ms, status) => { send("status", status); await wait(ms); };
  await say(900, { status: "reading_named", done: 1, total: 1 });
  for (const s of sources.slice(1, 8)) await say(420, { status: "researching", query: s.title });
  await say(800, { status: "judging" });
  await say(1100, { status: "judged", kept: 18, aside: 11 });
  await say(1500, { status: "thinking" });
  const points = plan.slides.filter((s) => s.point).length;
  for (let i = 0; i < points; i++) await say(230, { status: "proving", done: i, total: points });
  await say(1300, { status: "planning", parts: parts.length });
  send("plan", { slug, plan, stats: {} });
}

async function write(send, wait, { plan, theme: wanted }) {
  const run = await data("run"), slides = plan?.slides?.length ? plan.slides : run.plan.slides;
  const say = async (ms, status) => { send("status", status); await wait(ms); };
  for (const [index] of slides.entries()) await say(950, { status: "writing", index, total: slides.length });
  for (let i = 0; i < 3; i++) await say(450, { status: "field_length", index: i * 5, total: slides.length });
  await say(1100, { status: "coherence_checking" });
  for (let i = 0; i < 2; i++) await say(700, { status: "images", done: i, total: 2 });
  await say(700, { status: "images_done", supplied: 1, skipped: 1 });
  await say(900, { status: "rendering" });
  const projectId = await again({ plan: slides, theme: wanted });
  hidden = false;
  send("result", { slug: run.slug, problems: [], skipped: [], stats: {}, editor: { projectId, fitWarnings: [] } });
}

export const routes = [
  ["POST", /^\/api\/briefing\/understand$/, async (_at, { body, signal }) => events(signal, async (send, wait) => {
    send("status", { status: "understanding", documents: 0 });
    if (!await known(body.words)) { await wait(500); throw refuse("trial", EXAMPLE); }
    await wait(2300);
    const { brief, listed: made } = await data("run");
    send("result", { brief: { ...brief, fields: { ...brief.fields, theme: { value: made.theme, from: "said" } } }, questions: [] });
  })],
  ["POST", /^\/api\/decks$/, async (_at, { body, signal }) => events(signal, async (send, wait) => {
    // The card can be filled in by hand; its topic is what the deck is about.
    const { brief } = await data("run");
    if (plain(body.brief) !== plain(brief.fields.topic.value)) throw refuse("trial", EXAMPLE);
    theme = body.theme ?? null;
    await outline(send, wait);
  })],
  ["POST", /^\/api\/decks\/([^/]+)\/(?:generate(?:\/resume)?|finalize)$/, (_at, { body, signal }) => events(signal, (send, wait) => write(send, wait, { plan: body.plan, theme: body.theme ?? theme }))],
  ["POST", /^\/api\/decks\/([^/]+)\/generate\/stop$/, () => ok({ stopped: true })],
  ["POST", /^\/api\/reports$/, () => { throw refuse("trial", "The report in this trial belongs to the example. Open the heatwave presentation, then its report."); }],
  ["GET", /^\/api\/decks$/, async () => ok({ decks: await listed() })],
  ["POST", /^\/api\/decks\/search$/, async (_at, { body }) => {
    const q = plain(body.q), { deck } = await data("run");
    return ok({ hits: q && !hidden && JSON.stringify(deck.deck).toLowerCase().includes(q) ? [(await data("run")).slug] : [] });
  }],
  ["GET", /^\/api\/decks\/([^/]+)$/, async ([slug]) => { const { deck } = await only(slug); return ok({ deck: deck.deck, meta: deck.meta, run: deck.run }); }],
  // An outline sent back is only an outline: the example itself stays.
  ["DELETE", /^\/api\/decks\/([^/]+)$/, () => { hidden = !location.hash.startsWith("#/chat"); return ok(); }],
  ["GET", /^\/api\/decks\/([^/]+)\/project$/, async ([slug]) => { const { listed: l } = await only(slug); return ok({ project: { slug, title: l.title, theme: l.theme, slides: l.slides, updated: l.updated, deck: true, report: false, research: true, script: false } }); }],
  ["GET", /^\/api\/decks\/([^/]+)\/research$/, async ([slug]) => { await only(slug); const r = await data("research"); return ok({ ...r, exists: true, notes: researchNotes ?? r.notes }); }],
  ["PUT", /^\/api\/decks\/([^/]+)\/research$/, async ([slug], { body }) => { await only(slug); if (typeof body.notes === "string") researchNotes = body.notes; return ok(); }],
  ["GET", /^\/api\/decks\/([^/]+)\/script$/, async ([slug]) => { await only(slug); return ok({ exists: false, slides: [] }); }],
  ["GET", /^\/api\/decks\/([^/]+)\/figures$/, async ([slug]) => { await only(slug); return ok({ figures: [] }); }],
  ["GET", /^\/api\/decks\/([^/]+)\/report$/, () => { throw refuse("not-found", "no report yet"); }],
  ["POST", /^\/api\/decks\/([^/]+)\/v2-project$/, async ([slug]) => {
    await only(slug);
    const { projects } = await store.listProjects(), made = projects.find((p) => p.sourceDeck === slug);
    return ok({ project: made ? (await store.getProject({ id: made.id })).doc : { id: await again({}) }, reused: Boolean(made) });
  }],
  // The older pages beside the research. In the trial both live in the editor.
  ...["GET", "POST"].map((m) => [m, /^\/api\/decks\/[^/]+\/(?:report|script|download|preview|sweep)\b/, () => { throw refuse("trial", "In the trial, the report and the speaker script are in the presentation itself: open it, then Report or Speakers on the right."); }]),
];

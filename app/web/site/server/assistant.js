// The Assistant's panel, answered by hand. It says that this is an example, and
// offers one prepared change so that proposing, approving and undoing can be
// tried for real: the edit itself goes through the store like any other.
import { json, ok, refuse } from "./http.js";
import { seeded } from "./seed.js";
import { store } from "./store.js";

// Headings of the trial's presentations, said shorter.
const SHORTER = {
  "Tree shade cuts surface heat by 15°C": "Shade cools the ground by 15°C",
  "Evapotranspiration from a single tree can provide around 6kW of cooling": "One tree cools like two small AC units",
  "Tree canopy typically lowers daytime air temperature by 1–2°C": "Trees cool the air by 1–2°C",
  "Cool roofs cut building cooling loads quickly and cheaply": "Cool roofs: quick and cheap",
  "White roofs cut heat and cooling costs quickly": "White roofs cut cooling costs",
  "Painting roofs white is a cheap way to lower temperatures and risks": "White paint lowers heat and risk",
  "Porous bricks and concrete lower pavement heat": "Porous paving stays cooler",
  "Water sprayers provide quick relief during extreme heat": "Sprayers give quick relief",
  "Grass-pavers form a concrete web": "Grass between the paving",
  "Magma is less dense than the rock around it": "Magma is lighter than rock",
  "Magma rises like air bubbles in syrup": "Magma rises like bubbles",
  "Gas bubbles form inside rising magma": "Rising magma makes gas",
  "Gas bubbles cannot escape": "The gas is trapped",
  "Thick magma traps gas bubbles": "Thick magma holds gas",
  "High gas content forces an eruption": "More gas, bigger eruption",
  "Three figures that frame it": "Three figures",
  "Two stacks, one trade-off": "Two stacks compared",
  "Where the capacity actually is": "Where the capacity is",
  "What makes a project bankable": "What banks look for",
};
const said = (el) => (el.paragraphs ?? []).map((p) => p.runs.map((r) => r.text).join("")).join(" ").trim();

const talks = new Map(); // project → { generation, revision, turns }
const talk = (id) => { if (!talks.has(id)) talks.set(id, { generation: crypto.randomUUID(), revision: 0, turns: [] }); return talks.get(id); };
const view = (t) => ({ generation: t.generation, revision: t.revision });
const shown = ({ at: _, ...turn }) => turn;

// A turn is worked on for a moment, as it would be.
async function settle(id) {
  for (const turn of talk(id).turns) {
    if (Date.now() < turn.at) continue;
    if (turn.state === "submitted" || turn.state === "preparing") await answer(id, turn);
    else if (turn.state === "approved" && turn.run.status === "running") await apply(id, turn);
  }
}

async function answer(id, turn) {
  const { doc } = await store.getProject({ id }), t = talk(id);
  const shorter = (scenes) => scenes.flatMap((scene) => {
    const heading = scene.elements.find((e) => e.id === `${scene.id}:title:heading`), text = heading && SHORTER[said(heading)];
    return text && !heading.locked ? [{ kind: "text", slideId: scene.id, elementId: heading.id, text }] : [];
  });
  const all = doc?.scenes ?? [], here = shorter(all.filter((s) => turn.slides.includes(s.id))), edits = here.length ? here : shorter(all);
  t.revision++;
  if (!edits.length) {
    turn.state = "complete";
    turn.reply = "In this trial I answer with a prepared example, and there is none left for this presentation. On your own computer I read your slides and your request, suggest changes, and wait for your yes.";
    return;
  }
  turn.state = "awaiting-decision";
  turn.reply = `In this trial I answer with a prepared example: ${edits.length === 1 ? "a shorter heading" : "shorter headings"}. On your own computer I read your slides and your request.\n\nNothing changes until you approve, and you can go back afterwards.`;
  turn.proposal = { id: crypto.randomUUID(), revision: 1, edits, slides: [], unsourced: [] };
}

async function apply(id, turn) {
  const { doc } = await store.getProject({ id });
  for (const edit of turn.proposal.edits) {
    const el = doc.scenes.find((s) => s.id === edit.slideId)?.elements.find((e) => e.id === edit.elementId);
    if (el) el.paragraphs = [{ ...el.paragraphs[0], runs: [{ ...el.paragraphs[0].runs[0], text: edit.text }] }];
  }
  const out = await store.saveProject({ id, baseRevision: turn.projectRevision, title: doc.title, scenes: doc.scenes, theme: doc.theme ?? null, origin: doc.origin ?? null, provenance: { actor: "human", summary: "Approved the Assistant's example change", saveOrigin: "manual" } });
  turn.run = out.status === "saved" ? { ...turn.run, status: "succeeded", projectRevision: out.doc.revision } : { ...turn.run, status: "failed", code: "stale-project" };
  talk(id).revision++;
}

const C = "^/api/v2/projects/([^/]+)/conversation";
const at = (rest) => new RegExp(`${C}${rest}$`);
const find = (t, test) => t.turns.find(test) ?? (() => { throw refuse("not-found", "no such message"); })();
export const routes = [
  ["GET", at("/availability"), () => ok({ enabled: true })],
  ["GET", at(""), async ([id], { query }) => {
    await seeded(); await settle(id);
    const t = talk(id), offset = Number(query.get("offset") ?? 0);
    return ok({ ...view(t), total: t.turns.length, turns: structuredClone(t.turns.slice(offset, offset + 20).map(shown)) });
  }],
  ["POST", at("/turns"), ([id], { body }) => {
    const t = talk(id), turn = { id: crypto.randomUUID(), request: body.request, reply: null, state: "preparing", code: null, projectRevision: body.projectRevision, proposal: null, run: null, slides: body.scope.readableSlides, at: Date.now() + 1200 };
    t.turns.push(turn); t.revision++;
    return ok({ ...view(t), turn: structuredClone(shown(turn)) });
  }],
  ["POST", at("/wake"), () => ok({})],
  ["POST", at("/decisions"), ([id], { body }) => {
    const t = talk(id), turn = find(t, (x) => x.proposal?.id === body.proposalId);
    if (body.decision === "approve") Object.assign(turn, { state: "approved", run: { id: crypto.randomUUID(), status: "running", code: null }, at: Date.now() + 700 });
    else turn.state = "rejected";
    t.revision++;
    return ok(view(t));
  }],
  ["POST", at("/cancel"), ([id], { body }) => { const t = talk(id); find(t, (x) => x.id === body.turnId).state = "cancelled"; t.revision++; return ok(view(t)); }],
  ["POST", at("/clear"), ([id]) => { talks.delete(id); return ok(view(talk(id))); }],
  ["GET", at("/export"), ([id]) => json({ ok: true, ...view(talk(id)), turns: talk(id).turns.map(shown) })],
];

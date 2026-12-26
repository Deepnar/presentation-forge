// The presentations the trial begins with: the recorded one as it was made,
// and two more compiled here in their themes.
import { compileSceneDeck } from "../../../../src/v2-compile.js";
import { storePlates } from "../../../../src/projects/stored-plates.js";
import { changeProjectTheme } from "../../../../src/projects/retheme.js";
import { mintProjectId } from "../../../../packages/projects/document.js";
import { data } from "./data.js";
import { store } from "./store.js";

const PICTURES = [
  { hash: "e40789209613915fcc2b34b33feb1e0dd87381052dedabbf60b3e9f6af5bacbf", width: 640, height: 480, size: 184_062 },
  { hash: "f14b39b3124821ca27634c3dedfd4e92e913765fe868a1a6bb07af6b146bf491", width: 1920, height: 1440, size: 463_531 },
];
const IDS = ["p-000000000000000000000001", "p-000000000000000000000002"];
const ago = (hours) => new Date(Date.now() - hours * 3_600_000).toISOString();

async function begin() {
  for (const p of PICTURES) store.publish({ ...p, mime: "image/jpeg", file: new URL(`./trial/assets/${p.hash}.jpg`, document.baseURI).href });
  const [{ project, intent }, { document: report }, others] = await Promise.all([data("project"), data("run"), data("others")]);
  store.begin({ project, intent, documents: [{ ...report, createdAt: ago(1) }], updatedAt: ago(1) });
  for (const [i, { title, theme, intent: deck }] of others.entries()) {
    const compiled = await compileSceneDeck({ intent: deck, theme, mode: "light" });
    const assets = await storePlates(compiled.scenes);
    for (const asset of assets) await store.putProjectAsset({ asset });
    store.begin({
      project: { schemaVersion: project.schemaVersion, id: IDS[i], title, scenes: compiled.scenes, theme: { name: theme, variant: "light" }, origin: { kind: "import" } },
      intent: { deck: compiled.intent, chrome: null, style: null }, updatedAt: ago(20 + i * 24),
    });
  }
}

let started = null;
export const seeded = () => (started ??= begin().catch((err) => { started = null; throw err; }));

/**
 * The recorded deck, fresh from a run: the seeded one while nobody has
 * touched it, otherwise a copy. Slides taken out of the plan are left out.
 */
export async function again({ plan = null, theme = null }) {
  await seeded();
  const [{ project, intent }, run] = await Promise.all([data("project"), data("run")]);
  const all = run.plan.slides, key = (s) => `${s.type}\n${s.purpose}`;
  const kept = plan ? new Set(plan.map(key)) : null;
  const scenes = project.scenes.filter((_, i) => !kept || i >= all.length - 1 || kept.has(key(all[i])));
  const there = (await store.getProject({ id: project.id })).doc;
  const whole = scenes.length === project.scenes.length && (!theme || theme === project.theme.name);
  if (whole && there && !store.touched(project.id)) return project.id;
  const id = there ? mintProjectId() : project.id;
  store.begin({ project: { ...project, id, scenes }, intent, documents: [] });
  if (theme && theme !== project.theme.name) await changeProjectTheme({ id, theme, mode: "light", baseRevision: 0 });
  return id;
}

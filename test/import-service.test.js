import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, writeFile, readFile, rm, symlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import YAML from "yaml";

const exec = promisify(execFile);
const scratch = await mkdtemp(path.join(tmpdir(), "forge-import-7b-"));
process.env.FORGE_DB_PATH = path.join(scratch, "forge.db");
process.env.FORGE_CONFIG_DIR = path.join(scratch, "config");
process.env.FORGE_DECKS_DIR = path.join(scratch, "decks");
process.env.FORGE_PROJECTS_BACKEND = "sqlite";
process.env.FORGE_HOSTED = "0";
const { importGeneratedProject } = await import("../src/projects/import-generated.js");
const store = await import("../src/projects/store.js");
const { getDb, closeDb } = await import("../src/db.js");
const { userIdentityFile } = await import("../src/tenant.js");
const principal = { email: "owner@example.test" };
const sourceDeck = {
  title: "Imported results", theme: "warm-humanist",
  slides: [
    { type: "title", headline: "Imported results" },
    { type: "chart", headline: "Conductivity", chart: { kind: "bar", categories: ["A", "B"], series: [{ name: "mS/cm", values: [1.25, 12.5] }], unit: "mS/cm" } },
    { type: "table", headline: "Values", columns: ["Cell", "Score"], rows: [["A", "1.25"], ["B", "12.5"]] },
  ],
};
let serial = 0;
async function source({ deck = sourceDeck, owner = principal.email, meta = {}, raw = null } = {}) {
  const slug = `source-${++serial}`;
  const dir = path.join(process.env.FORGE_DECKS_DIR, slug);
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, "deck.yaml"), raw ?? YAML.stringify(deck));
  await writeFile(path.join(dir, "meta.yaml"), YAML.stringify({ owner, status: "ready", ...meta }));
  return { slug, dir, requestId: "request-one", principal };
}
before(async () => mkdir(process.env.FORGE_DECKS_DIR, { recursive: true }));
after(async () => { closeDb(); await rm(scratch, { recursive: true, force: true }); });

test("creates a real project and recoverable revision zero without changing source", async () => {
  const args = await source();
  const bytes = await readFile(path.join(args.dir, "deck.yaml"), "utf8");
  const result = await importGeneratedProject(args);
  assert.equal(result.reused, false);
  assert.equal(result.project.revision, 0);
  assert.equal(result.project.origin.sourceDeck, args.slug);
  assert.equal(result.project.scenes.length, 3);
  assert.ok(!result.project.scenes[0].elements.some(e => e.id.includes(":chrome:")));
  const footer = result.project.scenes[1].elements.find(e => e.id.endsWith(":chrome:slide-number"));
  assert.equal(footer.paragraphs[0].runs[0].text, "2 / 3");
  assert.equal(footer.locked, true); assert.equal(footer.provenance, "compiler");
  assert.equal(result.project.scenes[1].elements.find(e => e.kind === "chart").chart.series[0].values[0], 1.25);
  assert.deepEqual(result.project.scenes[2].elements.find(e => e.kind === "table").table.rows[1], ["A", "1.25"]);
  assert.equal((await store.listRevisions({ owner: principal.email, id: result.project.id })).revisions.length, 1);
  assert.equal(await readFile(path.join(args.dir, "deck.yaml"), "utf8"), bytes);
});

test("simultaneous requests return one project and baseline; retries retain later human edits", async () => {
  const args = await source();
  const results = await Promise.all(Array.from({ length: 6 }, () => importGeneratedProject(args)));
  assert.equal(new Set(results.map(r => r.project.id)).size, 1);
  assert.equal(results.filter(r => !r.reused).length, 1);
  const created = results[0].project;
  await store.renameProject({ owner: principal.email, id: created.id, baseRevision: 0, title: "Human title" });
  const retried = await importGeneratedProject(args);
  assert.equal(retried.reused, true);
  assert.equal(retried.project.title, "Human title");
  assert.equal(retried.project.revision, 1);
  assert.equal(retried.timings.compileMs, undefined);
});

test("a regenerated source updates the same project, as a new revision", async () => {
  const args = await source(); const original = await importGeneratedProject(args);
  await writeFile(path.join(args.dir, "deck.yaml"), YAML.stringify({ ...sourceDeck, slides: [...sourceDeck.slides.slice(0, 2), { ...sourceDeck.slides[2], rows: [["A", "2.5"], ["B", "25"]] }] }));
  const updated = await importGeneratedProject(args);
  assert.equal(updated.updated, true);
  assert.equal(updated.project.id, original.project.id, "the same project, not a second one");
  assert.equal(updated.project.revision, original.project.revision + 1);
  const replay = await importGeneratedProject(args);
  assert.equal(replay.reused, true, "the request now points at the new deck");
  const next = await importGeneratedProject({ ...args, requestId: "request-two" });
  assert.notEqual(next.project.id, original.project.id, "an explicit new request still makes a new project");
});

test("deleted imports cannot silently resurrect on retry", async () => {
  const args = await source(); const { project } = await importGeneratedProject(args);
  await store.deleteProject({ owner: principal.email, id: project.id });
  await assert.rejects(importGeneratedProject(args), { code: "import-target-deleted" });
  const again = await importGeneratedProject({ ...args, again: true });
  assert.notEqual(again.project.id, project.id, "asked for, the deck opens as a new project");
  assert.equal((await importGeneratedProject(args)).project.id, again.project.id);
});

test("theme, style and explicit dark appearance reach the shared compiler and retry fingerprint", async () => {
  const args = await source({ deck: { ...sourceDeck, style: "airy" } });
  const light = await importGeneratedProject(args);
  assert.deepEqual((await importGeneratedProject({ ...args, mode: "dark" })).project.theme, light.project.theme, "a project keeps its own appearance");
  const dark = await importGeneratedProject({ ...args, requestId: "request-two", mode: "dark" });
  assert.deepEqual(dark.project.theme, { name: "warm-humanist", variant: "dark" });
  assert.notEqual(dark.project.scenes[1].background.fill, light.project.scenes[1].background.fill);
  const bad = await source({ deck: { ...sourceDeck, style: "../../private" } });
  await assert.rejects(importGeneratedProject(bad), { code: "bad-style" });
});

test("source and target owner checks prevent cross-owner and silent ownerless claiming", async () => {
  const args = await source();
  await assert.rejects(importGeneratedProject({ ...args, principal: { email: "other@example.test", admin: true } }), { code: "not-found" });
  const local = await source({ owner: null });
  await assert.rejects(importGeneratedProject(local), { code: "not-found" });
  await assert.rejects(importGeneratedProject({ ...local, principal: null }), { code: "unauthorized" });
  // The one who runs the install opens an unclaimed deck as their own copy; a
  // deck with an owner stays shut, even to them.
  const operator = { email: "operator@example.test", role: "admin", verified: true }, unclaimed = await source({ owner: null });
  assert.equal((await importGeneratedProject({ ...unclaimed, principal: operator })).project.scenes.length, sourceDeck.slides.length);
  await assert.rejects(importGeneratedProject({ ...args, principal: operator }), { code: "not-found" });
  const result = await importGeneratedProject({ ...local, principal: null, localOperator: true });
  assert.equal((await store.getProject({ owner: null, id: result.project.id })).doc.id, result.project.id);
  assert.equal((await store.getProject({ owner: principal.email, id: result.project.id })).doc, null);
});

test("incomplete and shorter-than-plan sources refuse before writing", async () => {
  const before = (await store.listProjects({ owner: principal.email })).projects.length;
  const args = await source({ meta: { status: "writing" } });
  await assert.rejects(importGeneratedProject(args), { code: "source-incomplete" });
  const run = await source({ meta: { status: "writing" } }); await writeFile(path.join(run.dir, ".run.json"), "{}");
  await assert.rejects(importGeneratedProject(run), { code: "source-incomplete" });
  const partial = await source(); await writeFile(path.join(partial.dir, "plan.yaml"), YAML.stringify({ slides: Array.from({ length: 4 }, () => ({ type: "title" })) }));
  await assert.rejects(importGeneratedProject(partial), { code: "source-incomplete" });
  assert.equal((await store.listProjects({ owner: principal.email })).projects.length, before);
});

test("a finished deck opens though its run left a checkpoint, or a person removed a slide", async () => {
  // Both were refused for good: nothing ever cleared the checkpoint, and the
  // deck page offered to write "the rest" of a deck that had its ending.
  const left = await source(); await writeFile(path.join(left.dir, ".run.json"), JSON.stringify({ status: "writing", total: 99 }));
  assert.equal((await importGeneratedProject(left)).project.scenes.length, sourceDeck.slides.length);
  const cut = await source();
  await writeFile(path.join(cut.dir, "plan.yaml"), YAML.stringify({ slides: ["title", "chart", "quote", "table"].map(type => ({ type })) }));
  assert.equal((await importGeneratedProject(cut)).project.scenes.length, sourceDeck.slides.length);
});

test("unrepresentable content refuses atomically", async () => {
  const before = (await store.listProjects({ owner: principal.email })).projects.length;
  const args = await source({ deck: { ...sourceDeck, slides: [...sourceDeck.slides, { type: "roadmap", headline: "Phases", phases: [{ label: "Same", items: [{ title: "One" }] }, { label: "Same", items: [{ title: "Two" }] }, { label: "Other", items: [{ title: "Three" }] }] }] } });
  await assert.rejects(importGeneratedProject(args), { code: "unsupported-content" });
  assert.equal((await store.listProjects({ owner: principal.email })).projects.length, before);
});
test("untyped comparison extensions the renderer never drew are dropped and reported", async () => {
  const args = await source({ deck: { title: "Options", slides: [{ type: "vs", headline: "Choose", left: { title: "A", body: { detail: "Do not lose" } }, right: { title: "B" } }] } });
  const result = await importGeneratedProject(args);
  assert.ok(result.dropped.some(d => d.path.endsWith("left.body")));
  assert.ok(!JSON.stringify(result.project).includes("Do not lose"));
});
test("inherited operator and per-owner identity reach the title slide and footer", async () => {
  const operator = path.join(process.env.FORGE_CONFIG_DIR, "identity.yaml");
  const user = userIdentityFile(principal.email);
  await mkdir(path.dirname(user), { recursive: true });
  await writeFile(operator, YAML.stringify({ institution: { name: "Inherited institution" }, guide: { name: "Dr. Guide" }, brand: { banner: "brand/missing-banner.png" } }));
  await writeFile(user, YAML.stringify({ team: { label: "Remembered team", members: [{ name: "Asha", presenting: true }, { name: "Ben" }] } }));
  try {
    const { project } = await importGeneratedProject(await source());
    const text = JSON.stringify(project.scenes[0]);
    for (const value of ["Remembered team — Asha · Ben", "Guide: Dr. Guide"]) assert.ok(text.includes(value), value);
    const presenter = project.scenes[1].elements.find(e => e.id.endsWith(":chrome:presenter"));
    assert.equal(presenter.paragraphs[0].runs[0].text, "Asha", "presenting members stand in for an unnamed slide presenter");
    assert.ok(!project.scenes[0].elements.some(e => e.kind === "image"), "a missing banner draws nothing rather than failing");
  } finally { await rm(operator, { force: true }); await rm(user, { force: true }); }
});

test("brand marks become locked chrome images stored once", async () => {
  const sharp = (await import("sharp")).default;
  const brandDir = path.join(scratch, "brand");
  await mkdir(brandDir, { recursive: true });
  await writeFile(path.join(brandDir, "banner.png"), await sharp({ create: { width: 600, height: 100, channels: 3, background: "#123456" } }).png().toBuffer());
  await writeFile(path.join(brandDir, "crest.png"), await sharp({ create: { width: 100, height: 120, channels: 3, background: "#654321" } }).png().toBuffer());
  const { project } = await importGeneratedProject(await source({ meta: { brand: { banner: path.join(brandDir, "banner.png"), crest: path.join(brandDir, "crest.png") } } }));
  const banner = project.scenes[0].elements.find(e => e.kind === "image");
  assert.ok(banner && banner.locked && /^asset:/.test(banner.image.src));
  const crests = project.scenes.slice(1).map(s => s.elements.find(e => e.kind === "image"));
  assert.ok(crests.every(c => c && c.locked && c.image.src === crests[0].image.src));
  const hashes = new Set(project.scenes.flatMap(s => s.elements.filter(e => e.kind === "image").map(e => e.image.src)));
  assert.equal((await store.getProjectAssets({ owner: principal.email, id: project.id, hashes: [...hashes].map(h => h.slice(6)) })).size, 2);
});
test("presenter remains locked furniture; chrome policy changes conflict and suppression follows the renderer", async () => {
  const deck = structuredClone(sourceDeck); deck.slides[1].presenter = "Presenter A";
  const args = await source({ deck }); const original = await importGeneratedProject(args);
  const presenter = original.project.scenes[1].elements.find(e => e.id.endsWith(":chrome:presenter"));
  assert.equal(presenter.paragraphs[0].runs[0].text, "Presenter A");
  assert.equal(presenter.locked, true); assert.equal(presenter.semanticRef, undefined);
  assert.equal(presenter.provenance, "compiler");
  const operator = path.join(process.env.FORGE_CONFIG_DIR, "identity.yaml");
  await writeFile(operator, YAML.stringify({ chrome: { slide_numbers: false } }));
  try {
    // A changed chrome policy reaches the existing project on its next open.
    const next = await importGeneratedProject(args);
    assert.equal(next.updated, true);
    assert.equal(next.project.id, original.project.id);
    assert.ok(!next.project.scenes.some(scene => scene.elements.some(e => e.id.endsWith(":chrome:slide-number"))));
    assert.ok(next.project.scenes[1].elements.some(e => e.id.endsWith(":chrome:presenter")));
  } finally { await rm(operator, { force: true }); }
  for (const chrome of [{ branding: "none" }, { presenter_on_slides: false }]) {
    const { project } = await importGeneratedProject(await source({ deck, meta: { chrome } }));
    assert.ok(!project.scenes.some(scene => scene.elements.some(e => e.id.endsWith(":chrome:presenter"))), JSON.stringify(chrome));
  }
  await assert.rejects(importGeneratedProject(await source({ deck, meta: { chrome: { unknown: true } } })), { code: "unsupported-content" });
  const divider = structuredClone(sourceDeck); divider.slides[0].presenter = "Not on the cover";
  const { project } = await importGeneratedProject(await source({ deck: divider }));
  assert.ok(!JSON.stringify(project.scenes[0]).includes("Not on the cover"), "the cover never shows a presenter, as before");
});
test("filesystem symlinks, traversal and YAML alias inputs cannot bypass the source boundary", async () => {
  await assert.rejects(importGeneratedProject({ slug: "../private", requestId: "request-one", principal }), { code: "not-found" });
  const args = await source();
  await rm(path.join(args.dir, "deck.yaml")); await symlink(path.join(scratch, "forge.db"), path.join(args.dir, "deck.yaml"));
  await assert.rejects(importGeneratedProject(args), { code: "invalid-source" });
  const aliased = await source({ raw: "title: Aliased\nslides: &slides [*slides]\n" });
  await assert.rejects(importGeneratedProject(aliased), { code: "invalid-source" });
});

test("history failure rolls back the project and request reservation so retry succeeds", async () => {
  const args = await source();
  getDb().exec("CREATE TRIGGER fail_import_history BEFORE INSERT ON v2_project_revisions BEGIN SELECT RAISE(FAIL, 'import history fault'); END");
  await assert.rejects(importGeneratedProject(args), { code: "storage-unavailable" });
  getDb().exec("DROP TRIGGER fail_import_history");
  const result = await importGeneratedProject(args);
  assert.equal(result.reused, false);
});

test("a receipt read failure is storage-unavailable, leaves state intact and permits retry after recovery", async () => {
  const args = await source(); const created = await importGeneratedProject(args);
  getDb().exec("ALTER TABLE v2_project_imports RENAME TO held_import_receipts; CREATE VIEW v2_project_imports AS SELECT * FROM missing_import_receipts");
  try { await assert.rejects(importGeneratedProject(args), { code: "storage-unavailable" }); }
  finally { getDb().exec("DROP VIEW v2_project_imports; ALTER TABLE held_import_receipts RENAME TO v2_project_imports"); }
  const recovered = await importGeneratedProject(args);
  assert.equal(recovered.reused, true); assert.deepEqual(recovered.project, created.project);
});

test("separate CLI processes share durable retry identity across restart", async () => {
  const args = await source({ owner: null });
  const run = () => exec(process.execPath, ["src/projects/import-cli.js", args.slug, "--request-id", args.requestId], { env: { ...process.env, FORGE_IMPORT_TOKEN: "" }, timeout: 20000 });
  const results = await Promise.all([run(), run()]);
  const parsed = results.map(r => JSON.parse(r.stdout));
  assert.equal(parsed[0].project.id, parsed[1].project.id);
  assert.equal(parsed.filter(r => !r.reused).length, 1);
  assert.equal(JSON.parse((await run()).stdout).reused, true);
});

test("a regenerated deck keeps what the person did: moves, wording, additions and slides they made their own", async () => {
  const { createDocument } = await import("../packages/model/engine.ts");
  const args = await source(); const original = await importGeneratedProject(args);
  const doc = await createDocument(structuredClone(original.project.scenes));
  const [, chartSlide, tableSlide] = original.project.scenes;
  const chart = chartSlide.elements.find(e => e.kind === "chart");
  const heading = chartSlide.elements.find(e => e.id.endsWith(":title:heading"));
  const apply = (slideId, op) => doc.apply({ id: `e-${Math.random()}`, slideId, op, baseRevision: doc.snapshot().revision, actor: "human" });
  await apply(chartSlide.id, { type: "element.move", id: chart.id, x: chart.x + 1, y: chart.y });
  await apply(chartSlide.id, { type: "element.updateText", id: heading.id, paragraphs: [{ runs: [{ ...heading.paragraphs[0].runs[0], text: "My own heading" }] }] });
  await apply(tableSlide.id, { type: "element.add", element: { id: "h-000000000abc", kind: "text", x: 1, y: 6, w: 3, h: 0.5, z: 0, provenance: "human", paragraphs: [{ runs: [{ text: "A note I added", size: 14, color: "111111" }] }] } });
  const edited = await store.saveProject({ owner: principal.email, id: original.project.id, baseRevision: original.project.revision, title: original.project.title, scenes: doc.snapshot().scenes, theme: original.project.theme, origin: original.project.origin });
  assert.equal(edited.status, "saved");

  // Regenerated: the chart's values and the table's rows changed, and a slide was added.
  const regenerated = structuredClone(sourceDeck);
  regenerated.slides[1].chart.series[0].values = [2, 20];
  regenerated.slides[2].rows = [["A", "2.5"], ["B", "25"]];
  regenerated.slides.push({ type: "bullets", headline: "What is next", bullets: ["One", "Two", "Three", "Four"] });
  await writeFile(path.join(args.dir, "deck.yaml"), YAML.stringify(regenerated));
  const { project, updated } = await importGeneratedProject(args);
  assert.equal(updated, true);
  assert.equal(project.id, original.project.id);
  assert.equal(project.scenes.length, 4, "the new slide arrived");
  const [, c, t] = project.scenes;
  const movedChart = c.elements.find(e => e.kind === "chart");
  assert.equal(movedChart.x, chart.x + 1, "the move is kept");
  assert.deepEqual(movedChart.chart.series[0].values, [2, 20], "the chart takes the new data — the person never edited it");
  assert.equal(c.elements.find(e => e.id === heading.id).paragraphs[0].runs[0].text, "My own heading", "their wording is kept");
  assert.ok(t.elements.some(e => e.id === "h-000000000abc"), "what they added is kept");
  assert.deepEqual(t.elements.find(e => e.kind === "table").table.rows.slice(1), [["A", "2.5"], ["B", "25"]], "the table takes the new rows");
  const history = await store.listRevisions({ owner: principal.email, id: project.id });
  assert.ok(history.revisions.some(r => /regenerated deck/.test(r.summary ?? "")), "the update is its own revision in History");
});

test("a slide the regeneration dropped stays when the person touched it, and goes when they did not", async () => {
  const args = await source(); const original = await importGeneratedProject(args);
  const scenes = structuredClone(original.project.scenes);
  scenes[2].notes = "My notes"; scenes[2].notesEdited = true;
  await store.saveProject({ owner: principal.email, id: original.project.id, baseRevision: 0, title: original.project.title, scenes, theme: original.project.theme, origin: original.project.origin });
  await writeFile(path.join(args.dir, "deck.yaml"), YAML.stringify({ ...sourceDeck, slides: [sourceDeck.slides[0]] }));
  const { project } = await importGeneratedProject(args);
  assert.deepEqual(project.scenes.map(s => s.id), [original.project.scenes[0].id, original.project.scenes[2].id], "the chart slide went; the one with their notes stayed");
});

test("a rewritten deck keeps the project's theme, whatever the deck's own became", async () => {
  const { changeProjectTheme } = await import("../src/projects/retheme.js");
  const args = await source(); const { project } = await importGeneratedProject(args);
  const themed = await changeProjectTheme({ owner: principal.email, id: project.id, theme: "art-deco", mode: "dark", baseRevision: 0 });
  await writeFile(path.join(args.dir, "deck.yaml"), YAML.stringify({ ...sourceDeck, theme: "warm-humanist", slides: [...sourceDeck.slides, { type: "bullets", headline: "Added later", bullets: ["One", "Two", "Three", "Four"] }] }));
  const { project: next } = await importGeneratedProject(args);
  assert.deepEqual(next.theme, themed.doc.theme);
  assert.equal(next.scenes[3].background.fill, next.scenes[1].background.fill, "the new slide wears it too");
});

test("a slide added in front, a slide deleted and an order of their own all survive a rewrite", async () => {
  const extra = (headline) => ({ type: "bullets", headline, bullets: ["One", "Two", "Three", "Four"] });
  const deck = { ...sourceDeck, slides: [...sourceDeck.slides, extra("Fourth"), extra("Fifth")] };
  const args = await source({ deck }); const { project } = await importGeneratedProject(args);
  const [title, chart, table, fourth, fifth] = project.scenes;
  table.notes = "Mine"; table.notesEdited = true;
  await store.saveProject({ owner: principal.email, id: project.id, baseRevision: 0, title: project.title, scenes: [title, table, chart, fifth], theme: project.theme, origin: project.origin });
  const rewritten = { ...deck, slides: [deck.slides[0], extra("Put in front"), ...deck.slides.slice(1)] };
  await writeFile(path.join(args.dir, "deck.yaml"), YAML.stringify(rewritten));
  const { project: next } = await importGeneratedProject(args);
  assert.deepEqual(next.scenes.map((s) => s.id), [title.id, "legacy-s7", table.id, chart.id, fifth.id]);
  assert.ok(!next.scenes.some((s) => s.id === fourth.id), "deleted stays deleted");
  assert.equal(next.scenes[2].notes, "Mine");
  assert.equal(next.scenes[2].elements.filter((e) => e.kind === "table").length, 1, "their notes stayed on the table, not on its neighbour");
  // And again: what was deleted is still known to be.
  await writeFile(path.join(args.dir, "deck.yaml"), YAML.stringify({ ...rewritten, slides: [...rewritten.slides, extra("Last")] }));
  assert.deepEqual((await importGeneratedProject(args)).project.scenes.map((s) => s.id), [title.id, "legacy-s7", table.id, chart.id, fifth.id, "legacy-s8"]);
});

test("words the deck's making took out reach the slide they are missing from, and only wait while they are missing", async () => {
  const full = "Trees shade the street all summer, but face funding gaps every year.";
  const deck = { title: "Streets", theme: "warm-humanist", slides: [
    { type: "title", headline: "Streets" },
    { type: "bullets", headline: "What trees do", bullets: ["Trees shade the street all summer", "They slow the wind", "They clean the air"] },
  ] };
  const args = await source({ deck });
  await writeFile(path.join(args.dir, "kept-text.json"), JSON.stringify([
    { index: 1, type: "bullets", path: "bullets[0]", shown: "Trees shade the street all summer", whole: full, cut: true },
    { index: 1, type: "bullets", path: "bullets[3]", whole: "Roots drink the rain", cut: true },
  ]));
  const { project } = await importGeneratedProject(args), who = { owner: principal.email, id: project.id };
  assert.equal("held" in project.scenes[0], false);
  assert.deepEqual(project.scenes[1].held, [{ id: "held-1", shown: "Trees shade the street all summer", text: full, cut: true }, { id: "held-2", text: "Roots drink the rain", cut: true }]);

  // One settled stays settled when the deck is made again and this slide is not.
  const scenes = structuredClone(project.scenes); scenes[1].held.shift();
  await store.saveProject({ ...who, baseRevision: 0, title: project.title, scenes, theme: project.theme, origin: project.origin });
  await writeFile(path.join(args.dir, "deck.yaml"), YAML.stringify({ ...deck, slides: [...deck.slides, { type: "bullets", headline: "What next", bullets: ["Plant more", "Water them", "Count them"] }] }));
  const again = await importGeneratedProject(args);
  assert.equal(again.updated, true);
  assert.deepEqual(again.project.scenes[1].held.map((h) => h.id), ["held-2"]);
  // A slide written anew has what its new making left out, or nothing.
  await writeFile(path.join(args.dir, "kept-text.json"), "[]");
  await writeFile(path.join(args.dir, "deck.yaml"), YAML.stringify({ ...deck, slides: [deck.slides[0], { type: "bullets", headline: "What trees do", bullets: ["They cool the street", "They hold the soil", "They feed birds"] }] }));
  assert.equal((await importGeneratedProject(args)).project.scenes.some((s) => s.held), false);

  const { slideOfWords } = await import("../src/projects/slide-types.js");
  const own = await slideOfWords({ ...who, title: "What trees do", text: `${full} Cities rarely pay for the watering.`, index: 2, total: 4 });
  const said = own.elements.flatMap((e) => (e.paragraphs ?? []).map((p) => p.runs.map((r) => r.text).join("")));
  assert.ok(said.includes(full) && said.includes("Cities rarely pay for the watering.") && said.includes("What trees do"), said.join(" | "));
  await assert.rejects(slideOfWords({ owner: "other@example.test", id: project.id, title: "x", text: "y", index: 0, total: 1 }), { code: "not-found" });
});

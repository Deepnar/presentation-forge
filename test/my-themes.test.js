// F6b: a person's own themes. Saved to the account under a name, chosen
// wherever a theme is by reference, resolved to a base theme and a look
// before anything is drawn, and gone with the account. What was drawn in one
// keeps its own copy.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, readFile, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import YAML from "yaml";
import express from "express";

const scratch = await mkdtemp(path.join(tmpdir(), "forge-my-themes-"));
process.env.FORGE_DB_PATH = path.join(scratch, "forge.db");
process.env.FORGE_CONFIG_DIR = path.join(scratch, "config");
process.env.FORGE_DECKS_DIR = path.join(scratch, "decks");
process.env.FORGE_PROJECTS_BACKEND = "sqlite";
process.env.FORGE_HOSTED = "0";
await mkdir(process.env.FORGE_CONFIG_DIR, { recursive: true });
const auth = await import("../src/auth.js");
const mine = await import("../src/my-themes.js");
const { runAsAccount } = await import("../src/account.js");
const { withLook, readDeckLook } = await import("../src/projects/look.js");
const { loadThemeDocument } = await import("../src/theme-loader.js");
const { loadTheme } = await import("../src/theme.js");
const { resolvePlateBackgrounds } = await import("../src/v2-plates.js");
const { compileSceneDeck } = await import("../src/v2-compile.js");
const { importGeneratedProject } = await import("../src/projects/import-generated.js");
const { chooseProjectTheme } = await import("../src/projects/retheme.js");
const { createDeck } = await import("../src/ai/pipeline.js");
const { registerMyThemeRoutes } = await import("../app/server/my-themes-routes.js");
const store = await import("../src/projects/store.js");
const { closeDb, getDb } = await import("../src/db.js");

const COLOURS = { background: "#FAF7F0", text: "#1F2A44", title: "#0B3954", accent: "#C2410C", accent2: "#0F766E" };
const FONTS = { heading: "Playfair Display", body: null };
const people = {};
before(async () => {
  await mkdir(process.env.FORGE_DECKS_DIR, { recursive: true });
  for (const who of ["ana", "ben"]) {
    const email = `${who}@example.test`;
    await auth.register({ name: who, email, password: "correct horse battery" });
    people[who] = { email, userId: auth.getUserId(email) };
  }
});
after(async () => { closeDb(); await rm(scratch, { recursive: true, force: true }); });

let serial = 0;
async function deckFolder(theme) {
  const slug = `mine-${++serial}`, dir = path.join(process.env.FORGE_DECKS_DIR, slug);
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, "deck.yaml"), YAML.stringify({ title: "Mine", theme, slides: [{ type: "title", headline: "Mine" }, { type: "bullets", headline: "Points", bullets: ["One thing", "Another thing", "A third thing"] }] }));
  await writeFile(path.join(dir, "meta.yaml"), YAML.stringify({ owner: people.ana.email, status: "ready", theme }));
  return { slug, dir };
}

test("colours and fonts picked by hand become a theme; unreadable and unknown ones are refused", async () => {
  const theme = await mine.createMyTheme(people.ana.userId, { name: "  College  blue ", base: "swiss-international", colours: COLOURS, fonts: FONTS });
  assert.equal(theme.name, "College blue");
  assert.equal(theme.look.tokens.palette.bg, "#FAF7F0");
  assert.equal(theme.look.tokens.surfaces.title.bg, "#0B3954");
  assert.equal(theme.look.tokens.type.heading.family, "Playfair Display");
  const shown = await mine.describeMyTheme(theme);
  assert.equal(shown.name, `my:${theme.id}`);
  assert.deepEqual(shown.colours, COLOURS, "the form opens with what was picked");
  assert.equal(shown.palette.accent, "#C2410C");
  const make = (over) => mine.createMyTheme(people.ana.userId, { name: "x", colours: COLOURS, ...over });
  await assert.rejects(make({ colours: { ...COLOURS, text: "#D8D3C8" } }), { code: "unreadable" });
  await assert.rejects(make({ colours: { ...COLOURS, accent: "red" } }), { code: "invalid-theme" });
  await assert.rejects(make({ fonts: { heading: "Comic Neue 9000" } }), { code: "invalid-theme" });
  await assert.rejects(make({ base: "../secrets" }), { code: "invalid-theme" });
  await assert.rejects(make({ name: " " }), { code: "invalid-theme" });
  await assert.rejects(make({ colours: null, fonts: null }), { code: "invalid-theme" });
  const faint = await make({ colours: { ...COLOURS, accent: "#F5E6C8" } });
  assert.match(faint.look.notes.join(" "), /main colour is close to the background/);
  mine.deleteMyTheme(people.ana.userId, faint.id);
});

test("a dark background stays dark in both appearances, with readable surfaces", async () => {
  const dark = await mine.createMyTheme(people.ana.userId, { name: "Night", colours: { background: "#101820", text: "#F2F2F2", accent: "#F2AA4C" } });
  const p = dark.look.tokens.palette;
  assert.equal(p.bg, "#101820");
  assert.notEqual(p.surface, "#FFFFFF");
  assert.deepEqual(dark.look.tokens.dark, p);
  mine.deleteMyTheme(people.ana.userId, dark.id);
});

test("the person's colours replace what the base theme painted in its own", async () => {
  const look = { tokens: { palette: { bg: "#FFFFFF", ink: "#111111", accent: "#C2410C" } } };
  const doc = await loadThemeDocument("aurora-mesh");
  assert.equal(doc.tokens.plate.enabled, true);
  const over = withLook(doc, look);
  assert.equal(over.tokens.plate.enabled, false);
  assert.equal(doc.tokens.plate.enabled, true, "the theme itself is not touched");
  const fontsOnly = withLook(doc, { tokens: { type: { heading: { family: "Playfair Display" } } } });
  assert.equal(fontsOnly.tokens.plate.enabled, true, "fonts alone keep the backdrop");
  const { design } = await compileSceneDeck({ intent: { id: "d", title: "T", slides: [{ id: "s", purpose: "p", blocks: [{ id: "b", kind: "text", text: "Hello" }] }] }, theme: "aurora-mesh", look });
  assert.equal((await resolvePlateBackgrounds({ themeName: "aurora-mesh", design, look })).hasPlate, false);
  assert.equal((await loadTheme("aurora-mesh", { look })).palette.accent, "#C2410C");
});

test("a theme is its owner's alone", async () => {
  const [theme] = mine.listMyThemes(people.ana.userId), ref = `my:${theme.id}`;
  assert.deepEqual(mine.listMyThemes(people.ben.userId), []);
  await assert.rejects(mine.resolveTheme(ref, { userId: people.ben.userId }), { code: "no-my-theme" });
  await assert.rejects(mine.resolveTheme(ref), { code: "no-my-theme" }, "nobody signed in");
  await assert.rejects(mine.updateMyTheme(people.ben.userId, theme.id, { name: "Taken" }), { code: "not-found" });
  assert.equal(mine.deleteMyTheme(people.ben.userId, theme.id), false);
  const { look } = await runAsAccount(people.ana, () => mine.resolveTheme(ref));
  assert.equal(look.id, ref);
});

test("a deck made in a saved theme opens as a project in it, and keeps its copy when the theme goes", async () => {
  const theme = await mine.createMyTheme(people.ana.userId, { name: "Mine", base: "swiss-international", colours: COLOURS });
  const ref = `my:${theme.id}`, { slug, dir } = await deckFolder("swiss-international");
  assert.equal(await runAsAccount(people.ana, () => mine.takeDeckTheme(ref, dir)), "swiss-international");
  const { project } = await importGeneratedProject({ slug, requestId: `request-${serial}`, principal: { email: people.ana.email } });
  assert.equal(project.theme.name, "swiss-international");
  assert.equal(project.theme.look.id, ref);
  assert.match(JSON.stringify(project.scenes), /FAF7F0/i);
  assert.doesNotMatch(await readFile(path.join(dir, "deck.yaml"), "utf8"), /FAF7F0|my:/, "the model's file never holds a colour");

  const choose = (choice, mode = "light") => runAsAccount(people.ana, async () => {
    const { doc } = await store.getProject({ owner: people.ana.email, id: project.id });
    return (await chooseProjectTheme({ owner: people.ana.email, id: project.id, theme: choice, mode, baseRevision: doc.revision })).doc;
  });
  await mine.updateMyTheme(people.ana.userId, theme.id, { colours: { ...COLOURS, accent: "#7C3AED" } });
  assert.equal((await choose(ref)).theme.look.tokens.palette.accent, "#7C3AED", "applying it again takes the edit");
  assert.equal((await choose("editorial-magazine")).theme.look, undefined, "a built-in theme leaves it behind");
  await choose(ref);
  assert.equal(mine.deleteMyTheme(people.ana.userId, theme.id), true);
  const night = await choose(ref, "dark");
  assert.equal(night.theme.variant, "dark");
  assert.equal(night.theme.look.id, ref, "deleted from the account, still the project's");
  // The deck goes on without it too; a deck that never had it does not.
  assert.equal(await runAsAccount(people.ana, () => mine.takeDeckTheme(ref, dir)), "swiss-international");
  const other = await deckFolder("swiss-international");
  await assert.rejects(runAsAccount(people.ana, () => mine.takeDeckTheme(ref, other.dir)), { code: "no-my-theme" });
  await mine.takeDeckTheme("letterpress", dir);
  assert.equal(await readDeckLook(dir), null, "a built-in theme clears the look");
});

test("a deck asked for in a theme that is gone stops before any work", async () => {
  await assert.rejects(runAsAccount(people.ana, () => createDeck({ brief: "Tides", theme: "my:gone", owner: people.ana.email })), { code: "no-my-theme" });
});

test("the limit holds, and an account's themes go with it", async () => {
  const add = () => mine.createMyTheme(people.ben.userId, { name: "One of many", colours: COLOURS });
  for (let i = 0; i < mine.MY_THEME_LIMITS.perAccount; i++) await add();
  await assert.rejects(add(), { code: "theme-quota" });
  await auth.deleteUserAccount(people.ben.email);
  assert.equal(getDb().prepare("SELECT COUNT(*) AS n FROM user_themes WHERE user_id=?").get(people.ben.userId).n, 0);
});

test("over HTTP: signed in only, bearer only, one account at a time", async () => {
  const app = express();
  app.use(express.json());
  registerMyThemeRoutes(app);
  const server = app.listen(0, "127.0.0.1");
  await new Promise((r) => server.once("listening", r));
  try {
    const session = await auth.startSession({ email: people.ana.email });
    const token = session.token ?? session;
    const at = (p, method = "GET", body, headers = { Authorization: `Bearer ${token}` }) => fetch(`http://127.0.0.1:${server.address().port}/api/my-themes${p}`, { method, headers: { "Content-Type": "application/json", ...headers }, ...(body ? { body: JSON.stringify(body) } : {}) });
    assert.equal((await at("", "GET", null, {})).status, 401);
    assert.equal((await at("", "POST", { name: "x", colours: COLOURS }, { Cookie: `${auth.SESSION_COOKIE}=${token}` })).status, 401);
    const made = await (await at("", "POST", { name: "Web", colours: COLOURS })).json();
    assert.equal(made.theme.label, "Web");
    const seen = await (await at("/preview", "POST", { colours: COLOURS })).json();
    assert.equal(seen.scenes.length, 2);
    const bad = await at("/preview", "POST", { colours: { ...COLOURS, text: "#FAF7F0" } });
    assert.equal(bad.status, 422);
    assert.equal((await bad.json()).code, "unreadable");
    assert.equal((await (await at(`/${made.theme.id}`, "PUT", { name: "Renamed" })).json()).theme.label, "Renamed");
    assert.equal((await at("/from-pptx", "POST", { not: "a file" })).status, 422);
    assert.equal((await at(`/${made.theme.id}`, "DELETE")).status, 200);
    assert.equal((await at(`/${made.theme.id}`, "DELETE")).status, 404);
  } finally { server.close(); }
});

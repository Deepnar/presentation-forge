// A picture beside any kind of slide: where it stands follows what the slide
// is, the person can move it or take it off, and an empty space says what
// belongs in it and where one can be seen.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, readFile, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import YAML from "yaml";
import JSZip from "jszip";

const scratch = await mkdtemp(path.join(tmpdir(), "forge-pictures-"));
process.env.FORGE_DB_PATH = path.join(scratch, "forge.db");
process.env.FORGE_CONFIG_DIR = path.join(scratch, "config");
process.env.FORGE_DECKS_DIR = path.join(scratch, "decks");
process.env.FORGE_PROJECTS_BACKEND = "sqlite";
process.env.FORGE_HOSTED = "0";
const { convertGeneratedDeck } = await import("../src/projects/legacy-conversion.js");
const { compileSceneDeck } = await import("../src/v2-compile.js");
const { importGeneratedProject } = await import("../src/projects/import-generated.js");
const { slideLayoutOptions } = await import("../src/projects/slide-layouts.js");
const { compileSlide } = await import("../src/projects/slide-compile.js");
const { validateScene } = await import("../packages/model/scene.ts");
const { sceneToSvg } = await import("../packages/editor/scene-svg.js");
const { frameUnfilled, findPictureLink, frameAsks, withoutPictureWishes, makeBudget } = await import("../src/ai/images.js");
const { COVERING_THEMES } = await import("../src/coverage.js");
const { createDocument } = await import("../packages/model/engine.ts");
const { closeDb } = await import("../src/db.js");

before(async () => mkdir(process.env.FORGE_DECKS_DIR, { recursive: true }));
after(async () => { closeDb(); await rm(scratch, { recursive: true, force: true }); });

const link = { url: "https://photos.example/1", title: "A street", by: "A. Person", licence: "BY-NC 4.0", site: "photos.example" };
const picture = { shows: "Put a picture here: a street", link };
const KINDS = {
  title: { type: "title", headline: "Cooling a city" },
  bullets: { type: "bullets", headline: "Trees", bullets: ["They shade the street", "They drink and sweat"] },
  cards: { type: "cards", headline: "Three", cards: ["One", "Two", "Three"].map((title) => ({ title, body: "A line about it" })) },
  stats: { type: "stats", headline: "Numbers", stats: [{ value: "12", label: "streets" }, { value: "4", label: "parks" }, { value: "9", label: "pools" }] },
  quote: { type: "quote", quote: "Shade is a service.", attribution: "A planner" },
};
const compiled = async (slides, theme = "warm-humanist") => {
  const { intent, dropped } = await convertGeneratedDeck({ title: "T", slides });
  return { intent, dropped, scenes: (await compileSceneDeck({ intent, theme, mode: "light" })).scenes };
};
const frameOf = (scene) => scene.elements.find((e) => e.kind === "image" && e.semanticRef);
const place = (f) => (f.h > 7.4 ? "edge" : f.w > 10 ? "top" : f.w < 7 && f.h < 3 ? "tile" : f.x > 6 ? "right" : "left");

test("where a picture stands follows the kind of slide, and lists take turns", async () => {
  const { scenes } = await compiled([KINDS.title, KINDS.bullets, KINDS.cards, KINDS.stats, KINDS.quote, KINDS.bullets, KINDS.bullets].map((s) => ({ ...s, picture })));
  const at = scenes.map((s) => place(frameOf(s)));
  assert.equal(at[0], "edge", "a cover opens on it");
  assert.equal(at[2], "tile", "among the cards");
  assert.equal(at[3], "top", "over what reads across");
  assert.equal(at[4], "edge");
  assert.notEqual(at[5], at[6], "two lists after one another do not have it on one side");
});

test("a picture never lies on the slide's words, in any covering theme", async () => {
  for (const theme of COVERING_THEMES) {
    const { scenes } = await compiled(Object.values(KINDS).map((s) => ({ ...s, picture })), theme);
    for (const scene of scenes) {
      const f = frameOf(scene);
      assert.ok(f, `${theme}: ${scene.id} has its picture`);
      for (const e of scene.elements.filter((x) => x.kind === "text")) {
        const over = Math.min(e.x + e.w, f.x + f.w) - Math.max(e.x, f.x) > 0.02 && Math.min(e.y + e.h, f.y + f.h) - Math.max(e.y, f.y) > 0.02;
        assert.ok(!over, `${theme} ${scene.id}: ${e.id} is under the picture`);
      }
    }
  }
});

test("a slide that needs all its width says so instead of losing something", async () => {
  const { dropped } = await compiled([{ type: "table", headline: "V", columns: ["A", "B"], rows: [["1", "2"], ["3", "4"]], picture }]);
  assert.equal(dropped.length, 1);
  assert.match(dropped[0].path, /picture$/);
});

test("an empty space says what belongs in it and where one can be seen", async () => {
  const { scenes } = await compiled([{ ...KINDS.bullets, picture }]);
  assert.ok((await validateScene(scenes[0])).ok);
  const svg = sceneToSvg(scenes[0], { wrapText: true });
  assert.match(svg, /a street/);
  assert.match(svg, /One is at photos\.example/);
  const { renderPptx } = await import("../packages/renderer-pptx/render.ts");
  const zip = await JSZip.loadAsync(await renderPptx(scenes));
  assert.match(await zip.file("ppt/slides/_rels/slide1.xml.rels").async("string"), /https:\/\/photos\.example\/1/, "it can be opened from PowerPoint");
});

test("what could not be found is framed with its link, or kept in the notes of a full slide", async () => {
  const deck = { title: "T", slides: [{ ...KINDS.bullets, notes: "Say it.\n\n[image] a street of trees" },
    { type: "table", headline: "V", columns: ["A", "B"], rows: [["1", "2"], ["3", "4"]], notes: "[image] a thermometer" }] };
  const out = await frameUnfilled(deck, { links: new Map([[0, link], [1, link]]) });
  assert.equal(frameAsks(out.slides[0]), "Put a picture here: a street of trees");
  assert.deepEqual(out.slides[0].picture.link, link);
  assert.equal(out.slides[0].notes, "Say it.");
  assert.equal(out.slides[1].picture, undefined);
  assert.match(out.slides[1].notes, /To add: a picture of a thermometer \(one is at https:\/\/photos\.example\/1\)/);
  assert.equal(withoutPictureWishes(deck).slides[0].notes, "Say it.", "no pictures wanted, none asked for");
});

test("a link names a page about the subject, never an address that is not one", async () => {
  const real = globalThis.fetch;
  globalThis.fetch = async () => new Response(JSON.stringify({ results: [] }), { headers: { "content-type": "application/json" } });
  try {
    const pages = async () => [{ landing: "javascript:alert(1)", title: "erupting volcano at night" }, { landing: "https://www.pics.example/7", title: "Erupting volcano at night", creator: null, licence: null }];
    assert.deepEqual(await findPictureLink("an erupting volcano at night", { budget: makeBudget(), pages }), { url: "https://www.pics.example/7", title: "Erupting volcano at night", site: "pics.example" });
    assert.equal(await findPictureLink("an erupting volcano", { budget: makeBudget(), pages: async () => { throw new Error("no search here"); } }), null);
  } finally { globalThis.fetch = real; }
});

const owner = "owner@example.test";
let serial = 0;
async function imported(slides) {
  const slug = `pictures-${++serial}`, dir = path.join(process.env.FORGE_DECKS_DIR, slug);
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, "deck.yaml"), YAML.stringify({ title: "P", theme: "warm-humanist", slides }));
  await writeFile(path.join(dir, "meta.yaml"), YAML.stringify({ owner, status: "ready" }));
  return (await importGeneratedProject({ slug, requestId: `request-${serial}`, principal: { email: owner } })).project;
}

test("the person moves the picture, takes it off, or makes room for one", async () => {
  const project = await imported([KINDS.title, { ...KINDS.cards, picture }, KINDS.bullets]);
  const cards = await slideLayoutOptions({ owner, id: project.id, slideId: project.scenes[1].id });
  assert.deepEqual(cards.pictures.map((p) => p.key), ["auto", "right", "left", "top", "none"]);
  assert.equal(cards.pictures.find((p) => p.current).key, "auto");
  assert.ok(cards.options.length > 1, "its arrangements are still offered");
  const none = cards.pictures.find((p) => p.key === "none");
  assert.equal(frameOf(none.scene), undefined);
  assert.deepEqual(none.scene.layoutChoice, { picture: "none" });
  const cover = await slideLayoutOptions({ owner, id: project.id, slideId: project.scenes[0].id });
  assert.deepEqual(cover.options, []);
  assert.ok(cover.pictures.length > 1, "a cover can have one though it has one layout");
  const list = await slideLayoutOptions({ owner, id: project.id, slideId: project.scenes[2].id });
  assert.equal(list.pictures.find((p) => p.current).key, "none");
  assert.ok(frameOf(list.pictures.find((p) => p.key === "left").scene).x < 1);
});

test("a picture the person put in stays theirs when it is moved", async () => {
  const project = await imported([KINDS.title, { ...KINDS.bullets, picture }]);
  const live = structuredClone(project.scenes[1]), frame = frameOf(live);
  const src = `asset:${"a".repeat(64)}`;
  const doc = await createDocument(project.scenes);
  const r = await doc.apply({ id: "e1", slideId: live.id, op: { type: "element.setImage", id: frame.id, image: { src, alt: "Mine", fit: "cover" } }, baseRevision: doc.snapshot().revision, actor: "human" });
  assert.ok(r.ok, r.message);
  const scene = doc.snapshot().scenes[1];
  const out = await slideLayoutOptions({ owner, id: project.id, slideId: live.id, scene });
  const top = out.pictures.find((p) => p.key === "top").scene;
  const moved = top.elements.filter((e) => e.kind === "image" && e.image.src === src);
  assert.equal(moved.length, 1, "it is there once, with the person's picture in it");
  assert.equal(place(moved[0]), "top");
});

test("the Assistant moves a picture and keeps the layout", async () => {
  const project = await imported([KINDS.title, KINDS.cards, { type: "table", headline: "V", columns: ["A", "B"], rows: [["1", "2"], ["3", "4"]] }]);
  const at = (i, args) => compileSlide({ owner, id: project.id }, { ...args, replaces: project.scenes[i].id, index: i, total: 3 });
  const both = await at(1, { layout: "steps", picture: "top" });
  assert.deepEqual(both.layoutChoice, { relationship: "sequence", flowDirection: "across", picture: "top" });
  assert.equal(place(frameOf(both)), "top");
  assert.ok((await validateScene(both)).ok);
  assert.equal(await at(2, { picture: "left" }), null, "a table has no room for one");
});

test("the person says how many pictures: a few, or one wherever there is room", async () => {
  const { pictureWishes } = await import("../src/ai/images.js");
  const lists = Array.from({ length: 12 }, (_, i) => ({ ...KINDS.bullets, headline: `Slide ${i}`, notes: `Say ${i}.\n\n[image] a tree number ${i}` }));
  const asks = (d) => d.slides.filter((s) => /\[image\]/.test(s.notes ?? "")).length;
  const few = await pictureWishes({ title: "T", slides: lists }, "few");
  assert.equal(asks(few), 2);
  assert.equal(few.slides[0].notes, "Say 0.", "only the request goes, not what is said");
  assert.equal(asks(await pictureWishes({ title: "T", slides: lists }, "auto")), 12);
  const plain = { title: "T", slides: [KINDS.title, KINDS.bullets, { type: "table", headline: "V", columns: ["A", "B"], rows: [["1", "2"], ["3", "4"]] }, { type: "references", headline: "R", items: ["One. https://a.example"] }] };
  const all = await pictureWishes(plain, "all", async (s) => `a photograph of ${s.type}`);
  assert.deepEqual(all.slides.map((s) => /\[image\]/.test(s.notes ?? "")), [true, true, false, false], "a table and the sources have none");
});

test("the command line's own file has the picture too, under the title and beside the words", async () => {
  const { render } = await import("../src/render.js");
  const dir = path.join(process.env.FORGE_DECKS_DIR, "plain");
  await mkdir(dir, { recursive: true });
  const deckFile = path.join(dir, "deck.yaml");
  await writeFile(deckFile, YAML.stringify({ title: "P", theme: "warm-humanist", slides: [{ ...KINDS.bullets, picture }] }));
  const { outFile } = await render({ deckFile });
  const zip = await JSZip.loadAsync(await readFile(outFile));
  const xml = await zip.file("ppt/slides/slide1.xml").async("string");
  assert.match(xml, /Put a picture here: a street/);
  assert.match(await zip.file("ppt/slides/_rels/slide1.xml.rels").async("string"), /photos\.example/);
});

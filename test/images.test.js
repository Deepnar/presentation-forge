import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  licenceTier, queryTerms, queryLadder, rankCandidates, subjectMatches, rankBySubject,
  imageSeat, seatImage, supplyDeckImages, makeBudget, reopenPictureSites, pictureQuestion, supplyImage,
} from "../src/ai/images.js";

/* --------------------------------------------------------------- licences */

test("licence tiers rank public domain above BY above BY-SA", () => {
  for (const c of ["cc0", "pdm", "pd", "cc0-1.0", "public-domain"]) {
    assert.equal(licenceTier(c), 0, `${c} should be tier 0`);
  }
  for (const c of ["by", "cc-by-4.0", "cc-by-2.0"]) {
    assert.equal(licenceTier(c), 1, `${c} should be tier 1`);
  }
  for (const c of ["by-sa", "cc-by-sa-4.0", "cc-by-sa-3.0"]) {
    assert.equal(licenceTier(c), 2, `${c} should be tier 2`);
  }
});

test("NonCommercial and NoDerivatives are refused, not down-ranked", () => {
  // `by-nc-sa` matches the BY-SA pattern too — the refusal has to win.
  for (const c of ["by-nc", "by-nd", "by-nc-sa", "by-nc-nd", "cc-by-nc-4.0", "cc-by-nd-4.0"]) {
    assert.equal(licenceTier(c), null, `${c} must be refused`);
  }
});

test("an unreadable licence is refused — 'unknown' is not a licence", () => {
  for (const c of ["", null, undefined, "fair use", "gfdl", "all rights reserved"]) {
    assert.equal(licenceTier(c), null);
  }
});

/* ------------------------------------------------------------------ query */

/* ----------------------------------------------------- subject relevance */

/**
 * Nothing asked whether the picture was OF the thing. `rankCandidates` orders
 * by licence tier and pixel width, and the ladder degrades the query, so a
 * correctly-licensed high-resolution picture of the wrong subject won.
 *
 * Every title below was returned by the live upstreams for the query beside it,
 * in one afternoon, for one slide.
 */
const WRONG = [
  ["V2G bus depot",                     "Jupiter 2012/11/17 (IR filter)"],
  ["The Physical Anatomy of a V2G Bus Depot", "Korpers Des Menschen (1898), an antique lithograph of an anatomy chart of a human body"],
  ["school buses charging at a depot",  "Summit Middle School charging heat and shelter in Hurricane Sandy aftermath"],
  ["Fermata FE-20 charger at school bus depot", "Fermata (Inverted)"],
];

test("a picture of the wrong thing is refused, however well licensed", () => {
  for (const [description, title] of WRONG) {
    const terms = queryTerms(description);
    assert.equal(
      rankBySubject([{ title, tier: 0, width: 4000 }], terms).length,
      0,
      `should refuse "${title.slice(0, 40)}…" for "${description}"`,
    );
  }
});

test("a picture of the right thing is kept, and the best match leads", () => {
  const terms = queryTerms("school buses charging at a depot");
  const ranked = rankBySubject([
    { title: "A bus", tier: 0, width: 4000 },
    { title: "Electric school buses charging at a depot", tier: 2, width: 800 },
    { title: "School bus depot", tier: 0, width: 2000 },
  ], terms);
  assert.equal(ranked[0].title, "Electric school buses charging at a depot",
    "relevance outranks licence tier and pixel width — a big clean picture of the wrong thing is still wrong");
  assert.equal(ranked.length, 2, "and the one-word match is refused");
});

test("an untitled candidate cannot be judged, so it is refused", () => {
  assert.equal(subjectMatches({ title: null }, ["bus", "depot"]), 0);
  assert.equal(rankBySubject([{ title: "" }], ["bus", "depot"]).length, 0);
});

test("with no subject to judge against, nothing is judged", () => {
  // A caller that supplied no usable description must not have every candidate
  // refused — the gate is off, not inverted. Same rule as the research gate.
  assert.equal(subjectMatches({ title: "anything" }, []), 1);
  assert.equal(rankBySubject([{ title: "anything" }], []).length, 1);
});

test("the ladder drops the picture-kind word that makes the query fail", () => {
  // Measured against the live upstream: "electrolysis cell diagram" returns 0
  // results and "electrolysis" returns hundreds. The word costing the match is
  // the one naming the KIND of picture.
  const rungs = queryLadder("a diagram of the electrolysis cell");
  assert.equal(rungs[0], "diagram electrolysis cell");
  assert.ok(rungs.includes("electrolysis cell"), `expected a subject-only rung, got ${JSON.stringify(rungs)}`);
  // NOT down to one word any more. A single-term query has lost the subject:
  // measured, it fetched the planet Jupiter for a V2G bus depot, an 1898 human
  // anatomy lithograph for "anatomy", and a musical notation mark for the
  // product name "fermata". Two terms is the last rung.
  assert.equal(rungs.at(-1), "electrolysis cell", "the ladder stops at two terms");
  assert.ok(!rungs.includes("electrolysis"), "and never degrades to a single word");
});

test("the thing itself is looked for before the longest words, and is enough in a title", () => {
  const rungs = queryLadder("tree canopy over city street during heatwave");
  assert.deepEqual(rungs, ["tree canopy city street heatwave", "tree canopy city", "tree canopy", "canopy heatwave"]);
  const terms = queryTerms("tree canopy over city street during heatwave");
  assert.deepEqual(rankBySubject([{ title: "City Cemetery, tree canopy over a street" }, { title: "Tree canopy, Kyoto" }, { title: "Canopy of a petrol station" }, { title: "City street" }], terms).map((c) => c.title), ["Tree canopy, Kyoto"]);
});

test("a picture is asked for with the topic, and no example is there to give back", () => {
  const { messages } = pictureQuestion({ title: "Cooling down", points: ["Shade first"] }, "How cities cool");
  assert.match(messages[1].content, /How cities cool[\s\S]*Cooling down[\s\S]*Shade first/);
  assert.doesNotMatch(messages[0].content, /good:|bus|depot|solar/i);
});

test("a search that is too busy is asked again, not taken for one that found nothing", async () => {
  const real = globalThis.fetch, dir = await mkdtemp(path.join(tmpdir(), "forge-busy-")); let asked = 0;
  const image = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(40_000, 1)]);
  globalThis.fetch = async (url) => {
    if (!String(url).includes("api.php")) return new Response(image, { headers: { "content-length": String(image.length) } });
    if (++asked === 1) return Response.json({ error: { code: "cirrussearch-too-busy-error" } });
    return Response.json({ query: { pages: { 1: { title: "File:Lava dome.jpg", imageinfo: [{ url: "https://upload.test/a.jpg", width: 1600, height: 1000, extmetadata: { License: { value: "pd" } } }] } } } });
  };
  try { assert.equal((await supplyImage("lava dome", dir)).credit.title, "Lava dome"); assert.equal(asked, 2); } finally { globalThis.fetch = real; await rm(dir, { recursive: true, force: true }); }
});

test("the picture that is chosen is taken, and none when none will do", async () => {
  const real = globalThis.fetch, dir = await mkdtemp(path.join(tmpdir(), "forge-choose-")), got = [], shown = [];
  const image = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(40_000, 1)]);
  const page = (title, about) => ({ title: `File:${title}.jpg`, imageinfo: [{ url: `https://upload.test/${encodeURIComponent(title)}.jpg`, mime: "image/jpeg", width: 1600, height: 1000, extmetadata: { License: { value: "pd" }, ImageDescription: { value: about } } }] });
  globalThis.fetch = async (url) => {
    if (String(url).includes("openverse")) return Response.json({ results: [] });
    if (!String(url).includes("api.php")) { got.push(String(url)); return new Response(image); }
    return Response.json({ query: { pages: { 1: page("Under the tree canopy", "A <b>squirrel</b> with a nut"), 2: page("Tree canopy, Main Street", "Street trees shade the pavement") } } });
  };
  try {
    const choose = async (_, list) => { shown.push(list.map((c) => c.about)); return list.findIndex((c) => /shade/.test(c.about)); };
    assert.equal((await supplyImage("tree canopy over city street", dir, { choose })).credit.title, "Tree canopy, Main Street");
    assert.ok(shown[0].includes("A squirrel with a nut"));
    got.length = 0;
    assert.equal(await supplyImage("tree canopy over old street", dir, { choose: async () => -1 }), null);
    assert.equal(got.length, 0);
  } finally { globalThis.fetch = real; await rm(dir, { recursive: true, force: true }); }
});

test("stopwords go and the writer's word order is kept", () => {
  assert.deepEqual(queryTerms("a photo of the rooftop solar array"), ["photo", "rooftop", "solar", "array"]);
  assert.equal(queryLadder("a photo of the rooftop solar array")[1], "rooftop solar array");
});

test("the ladder dedupes and survives a description with nothing in it", () => {
  assert.deepEqual(queryLadder("perovskite"), ["perovskite"]);
  assert.deepEqual(queryLadder("   "), []);
  assert.deepEqual(queryLadder("the a of"), []);
  // A description that is ONLY picture-kind words still has to search for something.
  assert.deepEqual(queryLadder("a diagram"), ["diagram"]);
});

/* ----------------------------------------------------------------- ranking */

const cand = (over) => ({ src: "x", tier: 1, width: 1200, height: 800, ...over });

test("least licence debt wins, then the larger image", () => {
  const ranked = rankCandidates([
    cand({ src: "bysa", tier: 2, width: 4000, height: 2400 }),
    cand({ src: "by-small", tier: 1, width: 800 }),
    cand({ src: "by-big", tier: 1, width: 2000 }),
    cand({ src: "pd", tier: 0, width: 700 }),
  ]);
  assert.deepEqual(ranked.map((c) => c.src), ["pd", "by-big", "by-small", "bysa"]);
});

test("too small or too letterboxed is dropped before it is downloaded", () => {
  const ranked = rankCandidates([
    cand({ src: "narrow", width: 320, height: 240 }),
    cand({ src: "panorama", width: 4000, height: 400 }),
    cand({ src: "totem", width: 800, height: 4000 }),
    cand({ src: "good", width: 1600, height: 900 }),
    cand({ src: "unknown-size", width: undefined, height: undefined }),
  ]);
  const kept = ranked.map((c) => c.src);
  assert.ok(kept.includes("good"));
  assert.ok(kept.includes("unknown-size"), "unknown dimensions are verified at download, not guessed at");
  for (const bad of ["narrow", "panorama", "totem"]) {
    assert.ok(!kept.includes(bad), `${bad} should have been dropped`);
  }
});

/* ----------------------------------------------------------------- seating */

test("a type that REQUIRES an image is never a seat waiting to be filled", async () => {
  // image / image-text / hero-image / image-grid all require the field, so a
  // validated deck cannot contain one that is missing it.
  for (const t of ["image", "image-text", "hero-image", "image-grid"]) {
    assert.equal(await imageSeat(t), null, `${t} requires its image`);
  }
  assert.equal(await imageSeat("testimonial"), "image", "testimonial's image is optional — fillable in place");
  assert.equal(await imageSeat("bullets"), null);
});

test("an optional seat is filled in place, changing nothing else", async () => {
  const slide = { type: "testimonial", quote: "It worked.", name: "A. Person", role: "Engineer" };
  const out = await seatImage(slide, "assets/auto/abc.png");
  assert.equal(out.type, "testimonial");
  assert.equal(out.image, "assets/auto/abc.png");
  assert.equal(out.quote, "It worked.");
});

test("a slide keeps its kind and every word, with the picture beside it", async () => {
  const lists = [["Cost falls", "Storage scales"], ["One", "Two", "Three", "Four", "Five", "Six"]];
  for (const bullets of lists) {
    const slide = { type: "bullets", headline: "Why it matters", section: 1, presenter: "Ann", bullets };
    assert.deepEqual(await seatImage(slide, "assets/auto/abc.png", "a street", 1.504),
      { ...slide, picture: { src: "assets/auto/abc.png", ratio: 1.5, shows: "a street" } });
  }
  assert.equal((await seatImage({ type: "quote", quote: "Q", attribution: "A" }, "assets/auto/a.png")).picture.src, "assets/auto/a.png");
});

test("a slide that needs all its width is left alone", async () => {
  assert.equal(await seatImage({ type: "table", headline: "V", columns: ["A", "B"], rows: [["1", "2"], ["3", "4"]] }, "assets/auto/a.png"), null);
});

/* ------------------------------------------------------- the whole path */

/** A PNG the size checks accept: real magic bytes, padded past the 8KB floor. */
function fakePng() {
  const buf = Buffer.alloc(20_000, 0x20);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(buf, 0);
  return buf;
}

/** A Commons answer about the thing that was actually searched for. The supply
 *  refuses a candidate whose title is not about the subject, so a stub that
 *  answers every query with the same unrelated picture gets refused exactly as
 *  a real wrong result would — correct, and not what most of these tests are
 *  about. Pass an explicit title to test the refusal itself. */
function commonsForQuery(url, opts = {}) {
  const q = new URL(url).searchParams.get("gsrsearch") ?? "solar";
  return commonsBody({ title: `File:${q}.png`, ...opts });
}

function commonsBody({ licence = "cc0", short = "CC0", artist = "<a href='/x'>A. Photographer</a>", title = "File:Rooftop solar array.png" } = {}) {
  return {
    query: {
      pages: {
        "1": {
          title,
          imageinfo: [{
            url: "https://upload.wikimedia.org/full.png",
            thumburl: "https://upload.wikimedia.org/thumb.png",
            thumbwidth: 1600, thumbheight: 900,
            descriptionurl: "https://commons.wikimedia.org/wiki/File:Rooftop_solar_array.png",
            mime: "image/png",
            extmetadata: {
              License: { value: licence },
              LicenseShortName: { value: short },
              LicenseUrl: { value: "https://creativecommons.org/publicdomain/zero/1.0/" },
              Artist: { value: artist },
            },
          }],
        },
      },
    },
  };
}

/** Stand in for the network for one call, and record what was asked for. */
async function withStubbedFetch(handler, fn) {
  const real = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (url, init) => {
    calls.push(String(url));
    return handler(String(url), init, calls);
  };
  try {
    return await fn(calls);
  } finally {
    globalThis.fetch = real;
  }
}

const jsonRes = (body) => new Response(JSON.stringify(body), {
  status: 200, headers: { "content-type": "application/json" },
});

const imgRes = () => new Response(fakePng(), {
  status: 200, headers: { "content-type": "image/png" },
});

async function inTmpDeck(fn) {
  const dir = await mkdtemp(path.join(tmpdir(), "forge-images-"));
  try {
    return await fn(dir);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

const deckWithNote = (slide) => ({
  title: "Test deck",
  sections: ["A"],
  slides: [
    { type: "title", headline: "Test deck" },
    slide,
    { type: "closing", headline: "Thanks" },
  ],
});

test("a note becomes a real local image, a place beside the words, and a credit", async () => {
  await inTmpDeck(async (dir) => {
    const deck = deckWithNote({
      type: "bullets", headline: "Rooftop solar", section: 0,
      bullets: ["Cheaper", "Faster", "Cleaner", "Local"],
      notes: "[image] a photo of a rooftop solar array\nSay it plainly.",
    });

    const { deck: out, supplied, skipped, credits } = await withStubbedFetch(
      (url) => (url.includes("commons.wikimedia.org") ? jsonRes(commonsForQuery(url)) : imgRes()),
      () => supplyDeckImages(deck, dir, { budget: makeBudget() }),
    );

    assert.equal(skipped.length, 0);
    assert.equal(supplied.length, 1);
    const slide = out.slides[1];
    assert.equal(slide.type, "bullets", "the slide keeps its kind");
    assert.match(slide.picture.src, /^assets\/auto\/[0-9a-f]{12}\.png$/, "a deck-relative local path, never a URL");
    assert.deepEqual(slide.bullets, ["Cheaper", "Faster", "Cleaner", "Local"]);
    assert.equal(slide.notes, "Say it plainly.", "the [image] line goes, the rest of the note stays");

    // The bytes are really on disk under the deck, which is what resolveAsset needs.
    const bytes = await readFile(path.join(dir, slide.picture.src));
    assert.ok(bytes.length > 8_000);

    assert.equal(credits.length, 1);
    assert.equal(credits[0].licence_code, "cc0");
    assert.equal(credits[0].attribution_required, false);
    assert.equal(credits[0].creator, "A. Photographer", "the Artist HTML is reduced to a name");
    assert.equal(credits[0].slide, 2);
  });
});

test("the input deck is never mutated — a failed supply must be undoable", async () => {
  await inTmpDeck(async (dir) => {
    const deck = deckWithNote({
      type: "bullets", headline: "Rooftop solar",
      bullets: ["Cheaper", "Faster", "Cleaner", "Local"],
      notes: "[image] a rooftop solar array",
    });
    const before = JSON.stringify(deck);
    await withStubbedFetch(
      (url) => (url.includes("commons.wikimedia.org") ? jsonRes(commonsForQuery(url)) : imgRes()),
      () => supplyDeckImages(deck, dir, { budget: makeBudget() }),
    );
    assert.equal(JSON.stringify(deck), before, "the caller's deck is untouched");
  });
});

test("an attribution-owing licence writes a credits file that says so", async () => {
  await inTmpDeck(async (dir) => {
    const deck = deckWithNote({
      type: "bullets", headline: "Electrolysis",
      bullets: ["Split water", "Store it", "Burn it clean", "Repeat"],
      notes: "[image] a diagram of the electrolysis cell",
    });
    const { credits } = await withStubbedFetch(
      (url) => (url.includes("commons.wikimedia.org")
        ? jsonRes(commonsForQuery(url, { licence: "cc-by-sa-4.0", short: "CC BY-SA 4.0" }))
        : imgRes()),
      () => supplyDeckImages(deck, dir, { budget: makeBudget() }),
    );
    assert.equal(credits[0].attribution_required, true);

    const md = await readFile(path.join(dir, "CREDITS.md"), "utf8");
    assert.match(md, /REQUIRE attribution/);
    assert.match(md, /CC BY-SA 4\.0/);
    assert.match(md, /A\. Photographer/);

    const json = JSON.parse(await readFile(path.join(dir, "assets", "auto", "credits.json"), "utf8"));
    assert.equal(json.length, 1);
    assert.equal(json[0].licence_code, "cc-by-sa-4.0");
  });
});

test("an NC-only result supplies nothing and keeps the note for the manual door", async () => {
  await inTmpDeck(async (dir) => {
    const deck = deckWithNote({
      type: "bullets", headline: "Rooftop solar",
      bullets: ["Cheaper", "Faster", "Cleaner", "Local"],
      notes: "[image] a rooftop solar array",
    });
    const { deck: out, supplied, skipped } = await withStubbedFetch(
      (url) => (url.includes("commons.wikimedia.org")
        ? jsonRes(commonsForQuery(url, { licence: "cc-by-nc-4.0", short: "CC BY-NC 4.0" }))
        : jsonRes({ results: [] })),
      () => supplyDeckImages(deck, dir, { budget: makeBudget() }),
    );
    assert.equal(supplied.length, 0);
    assert.equal(skipped.length, 1);
    assert.equal(out.slides[1].type, "bullets", "the slide is left exactly as the writer wrote it");
    assert.match(out.slides[1].notes, /\[image\]/, "the note survives so the 'add image' badge still shows");
  });
});

test("a slide that cannot seat an image costs no network request at all", async () => {
  await inTmpDeck(async (dir) => {
    const deck = deckWithNote({
      type: "table", headline: "Values", columns: ["A", "B"], rows: [["1", "2"], ["3", "4"]],
      notes: "[image] a rooftop solar array",
    });
    const { supplied, skipped } = await withStubbedFetch(
      () => { throw new Error("no request should have been made"); },
      (calls) => supplyDeckImages(deck, dir, { budget: makeBudget() })
        .then((r) => { assert.equal(calls.length, 0, "seatability is checked before the budget is spent"); return r; }),
    );
    assert.equal(supplied.length, 0);
    assert.match(skipped[0].reason, /cannot carry an image/);
  });
});

test("the ladder stops at the first rung that lands", async () => {
  await inTmpDeck(async (dir) => {
    const deck = deckWithNote({
      type: "bullets", headline: "Electrolysis",
      bullets: ["Split water", "Store it", "Burn it clean", "Repeat"],
      notes: "[image] a diagram of the electrolysis cell",
    });
    const searches = [];
    await withStubbedFetch(
      (url) => {
        if (url.includes("commons.wikimedia.org")) {
          searches.push(new URL(url).searchParams.get("gsrsearch"));
          return jsonRes(commonsForQuery(url));
        }
        return imgRes();
      },
      () => supplyDeckImages(deck, dir, { budget: makeBudget() }),
    );
    assert.deepEqual(searches, ["diagram electrolysis cell"], "the first rung answered, so no rung after it is tried");
  });
});

test("Openverse is only asked when Commons has nothing usable", async () => {
  await inTmpDeck(async (dir) => {
    const deck = deckWithNote({
      type: "bullets", headline: "Rooftop solar",
      bullets: ["Cheaper", "Faster", "Cleaner", "Local"],
      notes: "[image] rooftop solar array",
    });
    const hosts = [];
    const { supplied, credits } = await withStubbedFetch(
      (url) => {
        hosts.push(new URL(url).host);
        if (url.includes("commons.wikimedia.org")) return jsonRes({ query: { pages: {} } });
        if (url.includes("api.openverse.org")) {
          return jsonRes({
            results: [{
              url: "https://live.staticflickr.com/x.png", title: "Rooftop solar array", creator: "P. Hotographer",
              license: "by", license_version: "4.0", license_url: "https://creativecommons.org/licenses/by/4.0/",
              foreign_landing_url: "https://flickr.com/x", source: "flickr", width: 1600, height: 900,
            }],
          });
        }
        return imgRes();
      },
      () => supplyDeckImages(deck, dir, { budget: makeBudget() }),
    );
    assert.ok(hosts.includes("commons.wikimedia.org"), "Commons is asked first");
    assert.ok(hosts.includes("api.openverse.org"), "Openverse picks up what Commons missed");
    assert.equal(supplied.length, 1);
    assert.equal(credits[0].source, "openverse/flickr");
    assert.equal(credits[0].attribution_required, true);
  });
});

test("the Openverse budget is a hard ceiling, not a hope", async () => {
  await inTmpDeck(async (dir) => {
    const deck = deckWithNote({
      type: "bullets", headline: "Rooftop solar",
      bullets: ["Cheaper", "Faster", "Cleaner", "Local"],
      notes: "[image] rooftop solar array turbine hydro",
    });
    let openverseCalls = 0;
    await withStubbedFetch(
      (url) => {
        if (url.includes("commons.wikimedia.org")) return jsonRes({ query: { pages: {} } });
        openverseCalls++;
        return jsonRes({ results: [] });
      },
      () => supplyDeckImages(deck, dir, { budget: makeBudget({ openverse: 1 }), pages: async () => [] }),
    );
    assert.equal(openverseCalls, 1, "the ladder keeps walking but the spent budget refuses to pay");
  });
});

test("a download whose bytes are not an image is refused", async () => {
  await inTmpDeck(async (dir) => {
    const deck = deckWithNote({
      type: "bullets", headline: "Rooftop solar",
      bullets: ["Cheaper", "Faster", "Cleaner", "Local"],
      notes: "[image] rooftop solar array",
    });
    const { supplied, skipped } = await withStubbedFetch(
      (url) => (url.includes("commons.wikimedia.org")
        ? jsonRes(commonsForQuery(url))
        : new Response(Buffer.alloc(20_000, 0x3c), { status: 200, headers: { "content-type": "image/png" } })),
      () => supplyDeckImages(deck, dir, { budget: makeBudget() }),
    );
    // An HTML error page served as image/png is the classic shape. The magic
    // bytes are the check, not the header the server claims.
    assert.equal(supplied.length, 0);
    assert.equal(skipped.length, 1);
  });
});

test("a deck with no [image] note spends nothing and returns itself", async () => {
  await inTmpDeck(async (dir) => {
    const deck = deckWithNote({ type: "bullets", headline: "H", bullets: ["a", "b", "c", "d"] });
    const r = await withStubbedFetch(
      () => { throw new Error("no request expected"); },
      () => supplyDeckImages(deck, dir, { budget: makeBudget() }),
    );
    assert.equal(r.deck, deck);
    assert.deepEqual(r.supplied, []);
    assert.deepEqual(r.credits, []);
  });
});

/* ------------------------------------------------- the fit gate and the cache */

const crowded = () => deckWithNote({
  type: "bullets", headline: "Key challenges",
  bullets: [
    "Moisture breaks down organic components in perovskite materials, causing structural degradation that reduces device performance and lifespan",
    "Water molecules penetrate through encapsulation layers and react with the perovskite lattice, triggering irreversible phase transitions",
    "Heat degrades structure by accelerating ion migration within the crystal lattice, which disrupts charge transport pathways across the film",
    "Elevated temperatures increase defect density in perovskite films, causing rapid degradation of charge carrier mobility and device output",
  ],
  standfirst: "Current perovskite solar cells lag behind commercial silicon technology in stability despite matching efficiency",
  speaker_note: "While PSCs have achieved 25.8% efficiency comparable to commercial Si cells, their stability is orders of magnitude worse.",
  notes: "[image] a photo of a perovskite solar cell",
});
const supply = (deck, dir, opts = {}) => withStubbedFetch(
  (url) => (url.includes("commons.wikimedia.org") ? jsonRes(commonsForQuery(url)) : imgRes()),
  () => supplyDeckImages(deck, dir, { budget: makeBudget(), ...opts }),
);

test("a picture beside four long points is kept: the editor's layout holds both", async () => {
  // The old renderer's measure refused this one, though it fits in every
  // covering theme.
  await inTmpDeck(async (dir) => {
    const { deck, supplied } = await supply(crowded(), dir);
    assert.equal(supplied.length, 1);
    assert.match(deck.slides[1].picture.src, /^assets/);
  });
});

test("a picture that crowds out the slide's own words is given back", async () => {
  await inTmpDeck(async (dir) => {
    const deck = crowded(), words = deck.slides[1].bullets;
    const audit = async (d) => ({ slides: d.slides.map((s, index) => ({ index, findings: s.picture ? [{ kind: "floor-hit" }] : [], folded: [] })) });
    const { deck: out, supplied, skipped, credits } = await supply(deck, dir, { audit });
    assert.equal(supplied.length, 0);
    assert.equal(out.slides[1].type, "bullets", "the slide goes back to what the writer wrote");
    assert.deepEqual(out.slides[1].bullets, words, "every word is returned");
    assert.match(out.slides[1].notes, /\[image\]/, "the note comes back with it");
    assert.equal(skipped.length, 1);
    assert.match(skipped[0].reason, /would not leave room/);
    assert.deepEqual(credits, [], "no credit is recorded for a picture no slide carries");
  });
});

test("a slide already crowded before its picture does not lose it for that", async () => {
  await inTmpDeck(async (dir) => {
    const audit = async (d) => ({ slides: d.slides.map(() => ({ findings: [{ kind: "floor-hit" }], folded: [] })) });
    assert.equal((await supply(crowded(), dir, { audit })).supplied.length, 1);
  });
});

test("a cached image keeps its licence — the credit is never lost to the cache", async () => {
  // A resumed finalize, a re-render and a critic pass all re-run the supply, so
  // the cache hit is the NORMAL path. A cached file whose credit came back null
  // would leave an attributed image in the deck with its attribution nowhere,
  // which is the breach the licence tiers exist to prevent.
  await inTmpDeck(async (dir) => {
    const slide = {
      type: "bullets", headline: "Rooftop solar",
      bullets: ["Cheaper", "Faster", "Cleaner", "Local"],
      notes: "[image] a rooftop solar array",
    };
    const body = commonsBody({ licence: "cc-by-4.0", short: "CC BY 4.0" });

    const first = await withStubbedFetch(
      (url) => (url.includes("commons.wikimedia.org") ? jsonRes(body) : imgRes()),
      () => supplyDeckImages(deckWithNote({ ...slide }), dir, { budget: makeBudget() }),
    );
    assert.equal(first.supplied.length, 1);
    assert.equal(first.credits[0].licence_code, "cc-by-4.0");

    // Second run: the network refuses, so only the cache can answer.
    const second = await withStubbedFetch(
      () => { throw new Error("the cache should have answered"); },
      () => supplyDeckImages(deckWithNote({ ...slide }), dir, { budget: makeBudget() }),
    );
    assert.equal(second.supplied.length, 1, "the cached file is still seated");
    assert.equal(second.credits.length, 1, "and it still carries its credit");
    assert.equal(second.credits[0].licence_code, "cc-by-4.0");
    assert.equal(second.credits[0].attribution_required, true);

    const md = await readFile(path.join(dir, "CREDITS.md"), "utf8");
    assert.match(md, /REQUIRE attribution/);
    assert.match(md, /CC BY 4\.0/);
  });
});

test("a site that asks to be left alone for hours is not waited for, nor asked again", async () => {
  reopenPictureSites();
  await inTmpDeck(async (dir) => {
    const deck = { title: "D", slides: ["rooftop solar array", "wind turbine blades"].map((what) => ({ type: "bullets", headline: what, bullets: ["Cheaper", "Faster", "Cleaner", "Local"], notes: `[image] ${what}` })) };
    let asked = 0;
    const started = Date.now();
    await withStubbedFetch((url) => {
      if (url.includes("commons.wikimedia.org")) return jsonRes({ query: { pages: {} } });
      asked++;
      return new Response("{}", { status: 429, headers: { "retry-after": "85313" } });
    }, () => supplyDeckImages(deck, dir, { budget: makeBudget(), pages: async () => [] }));
    assert.equal(asked, 1);
    assert.ok(Date.now() - started < 5000);
  });
  reopenPictureSites();
});

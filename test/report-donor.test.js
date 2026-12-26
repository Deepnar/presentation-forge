import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

/**
 * A report run on a box with no usable template must fail before it spends
 * anything. With none installed the plain one is used; with two, nothing says
 * which is right.
 *
 * The whole run is a web research pass, a full model write and then a render.
 * The donor was only reached at the render, so the failure arrived after every
 * minute of that and after the account's Auto budget was gone — to report
 * something that was knowable before the first request went out.
 */
const scratch = await mkdtemp(path.join(tmpdir(), "forge-donorguard-"));
process.env.FORGE_REFERENCE_DIR = path.join(scratch, "reference");
process.env.FORGE_DECKS_DIR = path.join(scratch, "decks");
await mkdir(process.env.FORGE_REFERENCE_DIR, { recursive: true });
await mkdir(process.env.FORGE_DECKS_DIR, { recursive: true });

const { createReport } = await import("../src/ai/pipeline.js");
const { donorDirFor, donorSections, donorStatus, renderReportBytes, resolveDonor } = await import("../src/report.js");
const JSZip = (await import("jszip")).default;

test.after(() => rm(scratch, { recursive: true, force: true }));

test("a fresh install draws reports on the plain template", async () => {
  const dir = await donorDirFor(null), status = await donorStatus(dir);
  assert.equal(status.ok, true);
  assert.equal(status.plain, true);
  const donorPath = await resolveDonor(null, dir);
  assert.equal(await donorSections(donorPath), null, "it asks for no sections of its own");
  const { bytes } = await renderReportBytes({ report: { title: "Rain", content: { Introduction: { paragraphs: ["It rains."] } } }, donorPath, toc: false });
  const xml = await (await JSZip.loadAsync(bytes)).file("word/document.xml").async("string");
  assert.match(xml, /It rains\./);
  assert.doesNotMatch(await (await JSZip.loadAsync(await readFile(donorPath))).file("word/document.xml").async("string"), /Institute/);
});

test("only the plain template corrects the contents heading; a college's wording is its own", async () => {
  const xmlOf = async (donorPath) => (await JSZip.loadAsync((await renderReportBytes({ report: { title: "Rain", content: { Introduction: { paragraphs: ["It rains."] } } }, donorPath })).bytes)).file("word/document.xml").async("string");
  const plain = await resolveDonor(null, await donorDirFor(null)), theirs = path.join(scratch, "college.docx");
  await writeFile(theirs, await readFile(plain));
  assert.match(await xmlOf(plain), /TABLE OF CONTENTS</);
  assert.match(await xmlOf(theirs), /TABLE OF CONTENT</);
});

test("a report refuses before it spends anything when it cannot tell which template to use", async () => {
  for (const name of ["one.docx", "two.docx"]) await writeFile(path.join(process.env.FORGE_REFERENCE_DIR, name), "PK");
  await assert.rejects(createReport({ brief: "anything at all" }), /2 report templates/);
  // Nothing was created. The guard has to sit above uniqueSlug and mkdir, or
  // it is just a nicer message on the same wasted run.
  assert.deepEqual(await readdir(process.env.FORGE_DECKS_DIR), []);
});

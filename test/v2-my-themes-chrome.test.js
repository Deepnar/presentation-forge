// F6b in a real browser: a theme made from colours, one taken from a
// PowerPoint, both chosen for a project; and a slide layout saved in one
// project added in another.
import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import JSZip from "jszip";
import { importApiFixture } from "./v2-import-fixture.js";
import { pickColour } from "./colour-panel.js";
import { seed } from "./v2-tool-fixture.js";
import { openViewer } from "../tools/chrome-shot.mjs";
import { renderPptx } from "../packages/renderer-pptx/render.ts";
import { blankSlide } from "../packages/editor/scene-text.js";

const OUT = path.resolve("out/evidence/my-themes");
let f;
before(async () => {
  await mkdir(OUT, { recursive: true });
  execFileSync("node_modules/.bin/vite", ["build", "--config", "app/web/vite.config.js"], { timeout: 180000 });
  f = await importApiFixture();
});
after(async () => { await f?.stop(); });

async function wait(page, condition, ms = 20000) {
  const until = performance.now() + ms;
  while (performance.now() < until) {
    if (await page.evaluate(`Boolean(${condition})`).catch(() => false)) return;
    await new Promise((r) => setTimeout(r, 40));
  }
  throw new Error(`Browser condition: ${condition}; ${await page.evaluate("document.body.innerText.slice(0, 1500)")}`);
}
async function click(page, find) {
  const el = find.startsWith("[") ? `document.querySelector(${JSON.stringify(find)})` : `[...document.querySelectorAll('button')].find((n) => n.getClientRects().length && (n.textContent.trim() === ${JSON.stringify(find)} || n.getAttribute('aria-label') === ${JSON.stringify(find)}))`;
  await wait(page, `${el} && !${el}.disabled`);
  await page.evaluate(`${el}.scrollIntoView({ block: 'center', behavior: 'instant' })`);
  await page.click(...await page.evaluate(`(() => { const r = ${el}.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()`));
}
// As the browser reports a person's choice, so React hears it.
const set = (page, selector, value) => page.evaluate(`(() => { const n = document.querySelector(${JSON.stringify(selector)}); Object.getOwnPropertyDescriptor(Object.getPrototypeOf(n), 'value').set.call(n, ${JSON.stringify(value)}); n.dispatchEvent(new Event('input', { bubbles: true })); n.dispatchEvent(new Event('change', { bubbles: true })); })()`);
async function open(hash) {
  const page = await openViewer(f.base + "/scenes.html", { w: 1360, h: 900, timeoutMs: 15000 });
  await page.evaluate(`localStorage.setItem('forge.token', ${JSON.stringify(f.token)}); location.href = ${JSON.stringify(f.base + "/" + hash)}`);
  return page;
}
const saved = async () => (await f.request("/api/my-themes", { token: f.token }).then((r) => r.json())).themes;
const newProject = async (title) => (await f.request("/api/v2/projects", { token: f.token, method: "POST", body: JSON.stringify({ title, scenes: seed(), theme: { name: "swiss-international", variant: "light" } }) }).then((r) => r.json())).project;

async function collegePptx() {
  const zip = await JSZip.loadAsync(await renderPptx([blankSlide()]));
  const colour = (tag, v) => `<a:${tag}><a:srgbClr val="${v}"/></a:${tag}>`;
  const xml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="C"><a:themeElements><a:clrScheme name="C">${[["dk1", "14213D"], ["lt1", "FFFFFF"], ["dk2", "14213D"], ["lt2", "E5E5E5"], ["accent1", "9A3412"], ["accent2", "1D4ED8"], ["accent3", "333333"], ["accent4", "444444"], ["accent5", "555555"], ["accent6", "666666"], ["hlink", "0000FF"], ["folHlink", "800080"]].map(([t, v]) => colour(t, v)).join("")}</a:clrScheme><a:fontScheme name="C"><a:majorFont><a:latin typeface="Playfair Display"/></a:majorFont><a:minorFont><a:latin typeface="Inter"/></a:minorFont></a:fontScheme></a:themeElements></a:theme>`;
  for (const n of Object.keys(zip.files).filter((n) => /^ppt\/theme\/theme\d+\.xml$/.test(n))) zip.file(n, xml);
  return zip.generateAsync({ type: "base64" });
}

test("a theme is made, refused when unreadable, edited, taken from a PowerPoint, and deleted", { timeout: 90000 }, async (t) => {
  const page = await open("#/themes");
  t.after(() => page.close());
  const colour = (key, hex) => pickColour(page, `[data-theme-colour="${key}"] button`, hex), name = "[data-my-theme-form] input:not([type])";
  await click(page, "[data-new-theme]");
  await wait(page, "document.querySelectorAll('[data-my-theme-preview] svg').length === 2");
  await colour("text", "#f0f0f0");
  await wait(page, "document.querySelector('[data-my-theme-form] [role=alert]')?.textContent.includes('too close to read')");
  await colour("text", "#14213d");
  await colour("accent", "#7c3aed");
  await wait(page, "document.querySelector('[data-my-theme-preview]').innerHTML.includes('7C3AED') && !document.querySelector('[data-my-theme-form] [role=alert]')");
  await page.screenshot(path.join(OUT, "form.png"));
  await set(page, name, "College violet");
  await click(page, "Save theme");
  await wait(page, "document.querySelectorAll('[data-my-theme]').length === 1 && !document.querySelector('[data-my-theme-form]')");
  assert.equal((await saved())[0].palette.accent, "#7C3AED");

  await click(page, "See College violet");
  await click(page, "Edit");
  await wait(page, "document.querySelector('[data-theme-colour=accent] button')?.dataset.colourValue === '7C3AED'");
  await set(page, name, "College purple");
  await click(page, "Save theme");
  await wait(page, "document.querySelector('[data-my-theme]')?.textContent.includes('College purple')");

  await page.evaluate(`(() => { const bytes = Uint8Array.from(atob(${JSON.stringify(await collegePptx())}), (c) => c.charCodeAt(0)), d = new DataTransfer(); d.items.add(new File([bytes], "SPIT template.pptx")); const n = document.querySelector('[data-theme-file]'); n.files = d.files; n.dispatchEvent(new Event('change', { bubbles: true })); })()`);
  await wait(page, "document.querySelectorAll('[data-my-theme]').length === 2");
  const [taken] = await saved();
  assert.equal(taken.label, "SPIT template");
  assert.equal(taken.palette.accent, "#9A3412");
  assert.equal(taken.fonts.heading, "Playfair Display");
  await page.screenshot(path.join(OUT, "list.png"));

  // The one just taken is open to be looked at.
  await wait(page, "document.querySelector('[data-theme-dialog] h2')?.textContent === 'SPIT template'");
  await page.key(27, "Escape");
  await wait(page, "!document.querySelector('[data-theme-dialog]')");
  await click(page, "See College purple");
  await click(page, "Delete…");
  await click(page, "Delete");
  await wait(page, "document.querySelectorAll('[data-my-theme]').length === 1");
  assert.deepEqual((await saved()).map((x) => x.label), ["SPIT template"]);
});

test("a project from a deck takes a saved theme, then its changes, then goes back", { timeout: 90000 }, async (t) => {
  const { slug } = await f.source();
  const { project } = await (await f.create(slug, { requestId: "my-themes-one" })).json();
  const [theme] = await saved();
  const now = async () => (await f.request(`/api/v2/projects/${project.id}`, { token: f.token }).then((r) => r.json())).project;
  const page = await open(`#/project/${project.id}`);
  t.after(() => page.close());
  const card = (name) => `[data-theme-picker] [data-theme-option="${name}"]`;
  const inUse = (name) => `document.querySelector('${card(name)}')?.getAttribute('aria-checked') === 'true' && !document.querySelector('[data-theme-picker]').dataset.busy`;
  const design = async () => { await wait(page, "document.querySelector('[data-save-state]')?.dataset.saveState === 'saved'"); await page.evaluate("document.querySelector('#right-tab-design').getAttribute('aria-selected') === 'true' || document.querySelector('#right-tab-design').click()"); await wait(page, `document.querySelector('${card("letterpress")}')`); };
  await design();
  await click(page, card(theme.name));
  await wait(page, `document.querySelector('[data-scroll-container]').innerHTML.includes('14213D') && ${inUse(theme.name)}`);
  assert.equal((await now()).theme.look.id, theme.name);
  await page.screenshot(path.join(OUT, "project.png"));

  const edited = await f.request(`/api/my-themes/${theme.id}`, { token: f.token, method: "PUT", body: JSON.stringify({ colours: { ...theme.colours, accent: "#0E7490" } }) });
  assert.equal(edited.status, 200);
  await page.evaluate("location.reload()");
  await design();
  await click(page, "Take your theme's changes");
  await wait(page, `!document.querySelector('[data-theme-apply]') && ${inUse(theme.name)}`);
  assert.equal((await now()).theme.look.tokens.palette.accent, "#0E7490");

  await click(page, card("letterpress"));
  await wait(page, inUse("letterpress"));
  assert.equal((await now()).theme.look, undefined);
});

test("a saved theme and a layout from another project are there in the editor", { timeout: 90000 }, async (t) => {
  const [first, second] = [await newProject("First"), await newProject("Second")];
  const scene = structuredClone(first.scenes[0]);
  const put = await f.request(`/api/v2/projects/${first.id}/layouts`, { token: f.token, method: "POST", body: JSON.stringify({ name: "My cover", scene }) });
  assert.equal(put.status, 201);
  const [theme] = await saved();
  const page = await open(`#/project/${second.id}`);
  t.after(() => page.close());
  await wait(page, `document.querySelector('[data-save-state]')?.dataset.saveState === 'saved' && document.querySelector('[data-scroll-container] [data-el=text]')`);
  await page.evaluate("document.querySelector('#right-tab-design').click()");
  await wait(page, `document.querySelector('[data-theme-picker] [data-theme-option="${theme.name}"]')?.textContent.includes('Yours')`);
  const slides = "document.querySelectorAll('aside[aria-label=Slides] [data-thumb]').length";
  await wait(page, `${slides} > 0`);
  const had = await page.evaluate(slides);
  await click(page, "[data-new-slide]");
  await wait(page, "document.querySelector('[data-saved-layout]')");
  await page.screenshot(path.join(OUT, "layouts.png"));
  await click(page, "[data-saved-layout]");
  await wait(page, `!document.querySelector('[data-saved-layout]') && ${slides} === ${had + 1}`);
});

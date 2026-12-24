// The way around the app: hidden until pointed at, kept when pressed. And the
// quiet row under the chat's box, which says what a message is for.
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { importApiFixture } from "./v2-import-fixture.js";
import { blankSlide } from "../packages/editor/scene-text.js";
import { openViewer } from "../tools/chrome-shot.mjs";

const OUT = path.resolve("out/evidence/sidebar");
let fixture;
before(async () => { await mkdir(OUT, { recursive: true }); fixture = await importApiFixture({ FORGE_HOSTED: "0" }); });
after(() => fixture?.stop());

async function wait(page, expression, timeout = 15000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    if (await page.evaluate(`Boolean(${expression})`).catch(() => false)) return;
    await new Promise((r) => setTimeout(r, 50));
  }
  throw new Error(`timed out: ${expression}`);
}
const still = (page) => wait(page, "document.getAnimations().every((a) => a.playState !== 'running' || a.effect?.getComputedTiming().iterations === Infinity)");
const middle = (page, selector) => page.evaluate(`(() => { const r = document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()`);
const press = async (page, selector) => { await still(page); await page.click(...await middle(page, selector)); };
const side = (state) => `document.querySelector('[data-sidebar]')?.dataset.sidebar === '${state}'`;
async function start(size = { w: 1360, h: 900 }) {
  const page = await openViewer(`${fixture.base}/scenes.html?deck=mech-warm-humanist-plain`, size);
  await page.evaluate(`localStorage.setItem('forge.token', ${JSON.stringify(fixture.token)}); location.href = ${JSON.stringify(`${fixture.base}/#/chat`)}`);
  await wait(page, "document.querySelector('[data-chat-box] textarea')");
  await still(page);
  return page;
}

test("the logo brings the sidebar out while it is pointed at, and a press keeps it", async () => {
  const page = await start();
  try {
    assert.ok(await page.evaluate(side("shut")));
    assert.equal(await page.evaluate("getComputedStyle(document.querySelector('.sidebar-panel')).visibility"), "hidden", "nothing of it can be reached while it is away");
    const left = await page.evaluate("document.querySelector('main').getBoundingClientRect().left");
    const logo = await middle(page, "[data-sidebar-open]");
    await page.mouseMove(...logo); await new Promise((r) => setTimeout(r, 500));
    assert.ok(await page.evaluate(side("shut")), "a pointer that was already there when the page came is not pointing");
    await page.mouseMove(900, 300); await page.mouseMove(...logo); await wait(page, side("peek")); await still(page);
    assert.equal(await page.evaluate("document.querySelector('main').getBoundingClientRect().left"), left, "the work does not move for a glance");
    await page.mouseMove(150, 400); await new Promise((r) => setTimeout(r, 500));
    assert.ok(await page.evaluate(side("peek")), "it stays while the pointer is in it");
    await page.screenshot(path.join(OUT, "peek.png"));
    await page.mouseMove(900, 300); await wait(page, side("shut"));

    await page.mouseMove(...logo); await wait(page, side("peek"));
    await page.click(...logo); await wait(page, side("open"));
    await page.mouseMove(900, 300); await new Promise((r) => setTimeout(r, 500)); await still(page);
    assert.ok(await page.evaluate(side("open")), "pressed, it stays");
    assert.ok(await page.evaluate("document.querySelector('main').getBoundingClientRect().left") > left, "and the work makes room");
    assert.deepEqual(await middle(page, "[data-sidebar-close]"), logo, "the button that puts it away is where the one that opened it was");
    await press(page, "[data-sidebar-close]"); await wait(page, side("shut"));
    assert.equal(await page.evaluate("document.activeElement.hasAttribute('data-sidebar-open')"), true, "the keyboard is on the way back in");
  } finally { await page.close(); }
});

test("a menu opened in a glance keeps the sidebar out, and Escape puts it away", async () => {
  const page = await start();
  try {
    await page.mouseMove(900, 300);
    await page.mouseMove(...await middle(page, "[data-sidebar-open]")); await wait(page, side("peek"));
    await press(page, "[data-account-menu]"); await wait(page, "document.querySelector('.action-menu:popover-open')");
    await page.mouseMove(900, 300); await new Promise((r) => setTimeout(r, 700));
    assert.ok(await page.evaluate(side("peek")));
    await page.key(27, "Escape"); await wait(page, side("shut"));
  } finally { await page.close(); }
});

test("a phone has a bar with names, and a drawer that closes", async () => {
  const page = await start();
  try {
    // A window cannot be this narrow; its page can.
    await page.viewport(390, 844); await wait(page, "document.querySelector('.sidebar .side-word')?.textContent === 'Menu'"); await still(page);
    assert.equal(await page.evaluate("document.querySelectorAll('[data-sidebar-open]').length"), 1);
    assert.equal(await page.evaluate("document.documentElement.scrollWidth"), 390);
    assert.ok(await page.evaluate("[...document.querySelectorAll('.sidebar .side-word')].filter((n) => n.getClientRects().length).every((n) => n.getBoundingClientRect().bottom <= innerHeight)"), "every name is on the screen");
    await press(page, "[data-sidebar-open]"); await wait(page, side("open"));
    await press(page, "[data-sidebar-close]"); await wait(page, side("shut"));
  } finally { await page.close(); }
});

test("a message can be for slides that are already there", async () => {
  const made = await fixture.request("/api/v2/projects", { token: fixture.token, method: "POST", body: JSON.stringify({ title: "Harbour walls", scenes: [blankSlide()] }) });
  const page = await start();
  try {
    await wait(page, "document.querySelector('[data-project-pick]')");
    await press(page, "[data-project-pick]"); await wait(page, "document.querySelector('.action-menu:popover-open')");
    await page.evaluate("[...document.querySelectorAll('.action-menu:popover-open button')].find((b) => b.textContent.includes('Harbour walls')).click()");
    await wait(page, "document.querySelector('[data-project-pick]').textContent.includes('Harbour walls')");
    assert.equal(await page.evaluate("document.querySelector('[data-chat-add]') === null && document.querySelector('[data-chat-look]') === null"), true, "files and a look are for new slides");
    await page.evaluate("document.querySelector('[data-chat-box] textarea').focus()");
    await page.insertText("Add a slide on tides"); await page.key(13, "Enter");
    const id = (made.body ?? made).project?.id;
    await wait(page, `location.hash.startsWith('#/project/${id ?? ""}')`);
    await wait(page, "document.querySelector('[data-assistant-panel]') && document.body.innerText.includes('Add a slide on tides') || [...document.querySelectorAll('textarea')].some((t) => t.value.includes('Add a slide on tides'))");
    await page.screenshot(path.join(OUT, "handed-over.png"));
  } finally { await page.close(); }
});

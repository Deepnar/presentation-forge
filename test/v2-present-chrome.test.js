// Presenting in real Chrome: things come in on their turn, the slide follows
// with its movement, the tools draw, and the speaker's window keeps step. And
// the wheel over a slide: it turns to the next one, or moves a zoomed-in one.
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { click, startApp, waitFor } from "./helpers/signed-app.js";

let app, id;
const words = (list) => list.map((text) => ({ runs: [{ text, size: 24, color: "222222" }] }));
const slide = (n, more = {}) => ({ id: `s${n}`, width: 13.333, height: 7.5, background: { fill: "FFFFFF" }, layoutState: "customized", notes: `Say this on ${n}`, notesEdited: true,
  elements: [{ id: `t${n}`, kind: "text", x: 1, y: 1, w: 8, h: 1, z: 0, provenance: "human", paragraphs: words([`Slide ${n}`]) },
    { id: `b${n}`, kind: "text", x: 1, y: 3, w: 8, h: 3, z: 10, provenance: "human", paragraphs: words(["First", "Second"]) }], ...more });
before(async () => {
  app = await startApp({ web: 5281, api: 5282 });
  if (app.skipped) return;
  const second = slide(2, { transition: "push" });
  second.elements[1].entrance = { effect: "rise", start: "click", order: 0, lines: true };
  const made = await app.api("POST", "/api/v2/projects", { title: "Talk", scenes: [slide(1), second, slide(3, { hidden: true }), slide(4)] });
  assert.equal(made.status, 200, JSON.stringify(made.body));
  id = made.body.project.id;
});
after(() => app.stop());

const COUNT = `document.querySelector('[data-present-count]')?.textContent`;
const HIDDEN = `[...document.querySelectorAll('[data-present-slide] [data-p]')].filter((n) => getComputedStyle(n).visibility === 'hidden').length`;
const open = async () => { const page = await app.open(`#/project/${id}`); await waitFor(page, `document.querySelector('[data-stage] svg') && document.querySelector('[data-save-state]')?.dataset.saveState === 'saved'`, 60000); return page; };
const right = (page) => page.key(39, "ArrowRight"), left = (page) => page.key(37, "ArrowLeft");

test("the talk moves on step by step, in both windows", async (t) => {
  if (app.skipped) return t.skip(app.skipped);
  const page = await open();
  try {
    await page.evaluate(`window.__open = window.open; window.open = (...a) => (window.__speaker = window.__open(...a)); 1`);
    await click(page, '[aria-label="Present"]');
    await waitFor(page, `${COUNT} === '1 / 4'`);
    await page.key(83, "s", { text: "s" });
    await waitFor(page, `window.__speaker?.document.querySelector('[data-speaker-notes]')?.textContent === 'Say this on 1'`);
    await waitFor(page, `getComputedStyle(window.__speaker.document.querySelector('.speaker')).display === 'grid'`); // it wears the app's styles
    assert.ok(await page.evaluate(`window.__speaker.document.querySelector('[data-speaker-next]').textContent.includes('Slide 2')`), "it shows what is next");
    // It is over in half a second, so it is watched for rather than asked after.
    await page.evaluate(`new MutationObserver(() => { if (document.querySelector('[data-leave="push"]') && document.querySelector('[data-enter="push"]')) window.__turned = true; }).observe(document.querySelector('.present-stage'), { childList: true, subtree: true, attributes: true }); 1`);
    await right(page);
    await waitFor(page, `window.__turned`);
    await waitFor(page, `${COUNT} === '2 / 4' && !document.querySelector('[data-leave]')`);
    assert.equal(await page.evaluate(HIDDEN), 2, "both lines wait");
    await right(page); await waitFor(page, `${HIDDEN} === 1`);
    await right(page); await waitFor(page, `${HIDDEN} === 0`);
    assert.equal(await page.evaluate(`window.__speaker.document.querySelector('[data-speaker-notes]').textContent`), "Say this on 2");
    await right(page); await waitFor(page, `${COUNT} === '4 / 4'`);
    await left(page); await waitFor(page, `${COUNT} === '2 / 4' && ${HIDDEN} === 0`);
    await page.key(80, "p", { text: "p" });
    await page.drag(300, 300, 700, 420);
    assert.equal(await page.evaluate(`document.querySelectorAll('.present > .present-stage [data-present-ink] path').length`), 1);
    assert.equal(await page.evaluate(`window.__speaker.document.querySelectorAll('[data-present-ink] path').length`), 1, "the drawing is in both windows");
    assert.equal(await page.evaluate(COUNT), "2 / 4", "drawing does not turn the slide");
    await page.key(69, "e", { text: "e" }); await waitFor(page, `document.querySelectorAll('[data-present-ink] path').length === 0`);
    await page.key(27, "Escape"); assert.equal(await page.evaluate(COUNT), "2 / 4", "Escape first puts the pen down");
    await page.key(66, "b", { text: "b" }); await waitFor(page, `document.querySelector('[data-present-dark]')`, 4000);
    await page.key(66, "b", { text: "b" }); await waitFor(page, `!document.querySelector('[data-present-dark]')`);
    await page.key(27, "Escape"); await waitFor(page, `!document.querySelector('[data-present]')`);
    await waitFor(page, `window.__speaker.closed`);
  } finally { await page.close(); }
});

test("the wheel turns the slide, and moves one that is zoomed in", async (t) => {
  if (app.skipped) return t.skip(app.skipped);
  const page = await open();
  try {
    const at = await page.evaluate(`(() => { const r = document.querySelector('[data-stage]').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })()`);
    const now = `document.querySelector('[data-thumb][aria-current="true"], [data-thumb][aria-selected="true"], [data-thumb] [aria-current="true"]')?.closest('[data-thumb]')?.dataset.thumb`;
    const first = await waitFor(page, now);
    await page.wheel(at[0], at[1], 120);
    await waitFor(page, `${now} && ${now} !== ${JSON.stringify(first)}`);
    await new Promise((r) => setTimeout(r, 900));
    const second = await page.evaluate(now);
    for (let i = 0; i < 6; i++) await page.wheel(at[0], at[1], -120, { modifiers: 2 });
    await waitFor(page, `(() => { const n = document.querySelector('[data-scroll-container]'); return n.scrollHeight > n.clientHeight + 40; })()`);
    const top = await page.evaluate(`document.querySelector('[data-scroll-container]').scrollTop`);
    await page.wheel(at[0], at[1], 40);
    await waitFor(page, `document.querySelector('[data-scroll-container]').scrollTop > ${top}`);
    assert.equal(await page.evaluate(now), second, "moving about a zoomed-in slide stays on it");
  } finally { await page.close(); }
});

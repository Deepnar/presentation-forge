// A change asked for in the chat goes to the Assistant in the editor, against a made-up model.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { copyFile, mkdir } from "node:fs/promises";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { importApiFixture } from "./v2-import-fixture.js";
import { openViewer } from "../tools/chrome-shot.mjs";

const EVIDENCE = path.resolve("out/evidence/v2-10-chat"), KEY = "house-key-000001";
let service, address, fixture, asked = [];
// Shortens the title of every slide the request came with, or what was selected.
function answer(body) {
  const { request, revision, context } = JSON.parse(body.messages[1].content);
  const slides = context.filter((c) => c.query.tool === "get_slide").map((c) => c.data);
  const chosen = context.filter((c) => c.query.tool === "get_selected_elements").flatMap((c) => c.data.elements);
  for (const { slideId, element } of chosen) slides.push({ slideId, position: "picked", elements: [element] });
  asked.push({ request, positions: slides.map((s) => s.position), tools: body.tools.map((t) => t.function.name) });
  const edits = slides.map((s) => {
    const e = s.elements.find((x) => x.kind === "text" && x.editable);
    const [p] = e.paragraphs;
    return { kind: "text", slideId: s.slideId, elementId: e.elementId, paragraphIndex: p.paragraphIndex, runIndex: p.runs[0].runIndex, text: `Short ${s.position}` };
  });
  return { model: "house-small", choices: [{ index: 0, finish_reason: "tool_calls", message: { role: "assistant", content: null,
    tool_calls: [{ id: `call-${asked.length}`, type: "function", function: { name: "edit_content", arguments: JSON.stringify({ baseRevision: revision, edits }) } }] } }],
  usage: { prompt_tokens: 100, completion_tokens: 20, total_tokens: 120 } };
}
before(async () => {
  await mkdir(EVIDENCE, { recursive: true });
  execFileSync(process.execPath, ["node_modules/vite/bin/vite.js", "build", "--config", "app/web/vite.config.js"], { stdio: "ignore" });
  service = createServer((req, res) => {
    let body = "";
    req.on("data", (d) => { body += d; });
    req.on("end", () => {
      res.setHeader("Content-Type", "application/json");
      if (req.url !== "/v1/chat/completions" && req.url !== "/v1/models") { res.statusCode = 404; return res.end("{}"); }
      if (req.url === "/v1/models") return res.end(JSON.stringify({ data: [{ id: "house-small" }] }));
      const sent = JSON.parse(body);
      res.end(JSON.stringify(sent.tools ? answer(sent) : { choices: [{ message: { content: "OK" } }] }));
    });
  });
  await new Promise((resolve) => service.listen(0, "127.0.0.1", resolve));
  address = `http://127.0.0.1:${service.address().port}`;
  fixture = await importApiFixture({ FORGE_HOSTED: "0" });
  await mkdir(fixture.env.FORGE_CONFIG_DIR, { recursive: true });
  await copyFile("config/models.yaml", path.join(fixture.env.FORGE_CONFIG_DIR, "models.yaml"));
});
after(async () => { await fixture?.stop(); service?.close(); service?.closeAllConnections(); });

async function wait(page, expression, timeout = 20000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    try { if (await page.evaluate(`Boolean(${expression})`)) return; } catch { /* the page is moving on */ }
    await new Promise((r) => setTimeout(r, 75));
  }
  throw new Error(`timed out: ${expression}; ${await page.evaluate("document.body.innerText.slice(-1500)").catch(() => "")}`);
}
const PANEL = "document.querySelector('[data-assistant-panel]')", COMPOSER = "document.querySelector('main textarea, textarea')";
async function openChat(slug, size = { w: 1360, h: 900 }) {
  const page = await openViewer(`${fixture.base}/scenes.html?deck=mech-warm-humanist-plain`, size);
  const chat = { id: `chat-${slug}`, kind: "deck", topic: "Measured results", title: "Imported results", produced: true, deckSlug: slug, turns: [], briefStep: 99, briefing: {}, createdAt: "2026-12-23T00:00:00Z" };
  await page.evaluate(`localStorage.setItem('forge.token',${JSON.stringify(fixture.token)});localStorage.setItem(${JSON.stringify(`forge.chats.${fixture.owner}`)},${JSON.stringify(JSON.stringify([chat]))});location.href=${JSON.stringify(`${fixture.base}/#/projects`)}`);
  await wait(page, "document.querySelector('[data-project-catalog]')");
  await page.evaluate(`location.hash=${JSON.stringify(`#/chat/${chat.id}`)}`);
  await wait(page, "document.querySelector('[data-editor-handoff] button') && !document.querySelector('[data-editor-handoff] button').disabled");
  return page;
}
async function say(page, text) {
  await wait(page, `${COMPOSER} && !${COMPOSER}.disabled`);
  await page.evaluate(`${COMPOSER}.focus()`);
  await page.insertText(text); await page.key(13, "Enter");
}
const turns = (page) => page.evaluate(`JSON.parse(localStorage.getItem(${JSON.stringify(`forge.chats.${fixture.owner}`)}))[0].turns.map((t) => [t.role, t.text])`);

test("a change to every slide is proposed in the editor and made on approval", async () => {
  const connected = await fixture.request("/api/connection", { token: fixture.token, method: "PUT", body: JSON.stringify({ provider: "custom", address, key: KEY, model: "house-small", acceptCosts: true }) });
  assert.equal(connected.status, 200, await connected.text());
  const { slug } = await fixture.source(), page = await openChat(slug);
  try {
    await page.screenshot(path.join(EVIDENCE, "chat.png"));
    await say(page, "Make the titles shorter");
    await wait(page, `${PANEL}?.querySelector('[data-turn-status=awaiting-decision]')`);
    assert.deepEqual(asked.at(-1).positions, [1, 2, 3], "without a number, it is about the presentation");
    assert.equal(asked.at(-1).tools.includes("get_slide"), false, "with every slide in hand there is nothing to read");
    assert.equal(await page.evaluate("document.querySelector('[data-stage]').textContent.includes('Short 1')"), false);
    await page.screenshot(path.join(EVIDENCE, "proposal.png"));
    await page.evaluate(`[...${PANEL}.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Approve').click()`);
    await wait(page, "document.querySelector('[data-stage]').textContent.includes('Short 1')");
    const said = await turns(page);
    assert.deepEqual(said[0], ["user", "Make the titles shorter"]); assert.equal(said[1][0], "assistant");
    const count = asked.length;
    await page.evaluate("location.reload()"); await wait(page, "document.querySelector('[data-stage]')?.textContent.includes('Short 1')");
    await new Promise((r) => setTimeout(r, 800));
    assert.equal(asked.length, count, "a reload does not ask again");
  } finally { await page.close(); }
});

test("a slide named by its number is the only one sent, on a phone too", async () => {
  const { slug } = await fixture.source(), page = await openChat(slug, { w: 390, h: 800 });
  try {
    await say(page, "Make slide 2 shorter");
    await wait(page, `${PANEL}?.querySelector('[data-turn-status=awaiting-decision]')`);
    assert.deepEqual(asked.at(-1).positions, [2]);
    assert.ok(await page.evaluate(`${PANEL}.getClientRects().length > 0`), "the proposal is in view");
    await page.screenshot(path.join(EVIDENCE, "narrow.png"));
  } finally { await page.close(); }
});

test("the Rewrite menu asks about the text in hand, and changes it only when approved", async () => {
  const { slug } = await fixture.source(), page = await openChat(slug);
  try {
    await page.evaluate("[...document.querySelectorAll('[data-editor-handoff] button')].find((b) => b.textContent === 'Open in editor').click()");
    await wait(page, "document.querySelector('[data-save-state]')?.dataset.saveState === 'saved' && document.querySelector('[data-stage] [data-el]:has(text)')");
    await new Promise((r) => setTimeout(r, 800));
    const point = await page.evaluate("(() => { const r = document.querySelector('[data-stage] [data-el]:has(text)').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()");
    await page.click(...point); await wait(page, "document.querySelector('[data-rewrite]')");
    const count = asked.length;
    await page.evaluate("document.querySelector('[data-rewrite]').click()"); await wait(page, "document.querySelector('[data-rewrite-as=shorter]')?.getClientRects().length");
    await page.evaluate("document.querySelector('[data-rewrite-as=shorter]').click()");
    await wait(page, `${PANEL}?.querySelector('[data-turn-status=awaiting-decision]')`);
    assert.equal(asked.length, count + 1); assert.match(asked.at(-1).request, /shorter/i); assert.deepEqual(asked.at(-1).positions, ["picked"], "only the text it is about");
    assert.equal(await page.evaluate("document.querySelector('[data-stage]').textContent.includes('Short picked')"), false, "nothing changes before a yes");
    await page.evaluate(`[...${PANEL}.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Approve').click()`);
    await wait(page, "document.querySelector('[data-stage]').textContent.includes('Short picked')");
    await page.screenshot(path.join(EVIDENCE, "rewrite.png"));
  } finally { await page.close(); }
});

test("a message is kept when the editor cannot be opened", async () => {
  const { slug } = await fixture.source(), page = await openChat(slug), count = asked.length;
  try {
    await page.evaluate("(() => { const real = window.fetch; window.fetch = (url, o) => /\\/v2-project/.test(String(url)) ? Promise.reject(new TypeError('offline')) : real(url, o); })()");
    await say(page, "Make slide 2 shorter");
    await wait(page, "document.querySelector('[data-editor-handoff] [role=alert], [role=alert]')");
    await wait(page, `${COMPOSER}.value === 'Make slide 2 shorter'`);
    assert.deepEqual(await turns(page), []); assert.equal(asked.length, count);
  } finally { await page.close(); }
});

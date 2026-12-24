// Connecting an AI service in the account window, against a made-up service.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { importApiFixture } from "./v2-import-fixture.js";
import { openViewer } from "../tools/chrome-shot.mjs";

const EVIDENCE = path.resolve("out/evidence/v2-10-connection"), KEY = "house-key-000001";
let service, address, asked = [];
before(async () => {
  await mkdir(EVIDENCE, { recursive: true });
  execFileSync(process.execPath, ["node_modules/vite/bin/vite.js", "build", "--config", "app/web/vite.config.js"], { stdio: "ignore" });
  service = createServer((req, res) => {
    let body = "";
    req.on("data", (d) => { body += d; });
    req.on("end", () => {
      asked.push({ url: req.url, key: req.headers.authorization });
      res.setHeader("Content-Type", "application/json");
      if (req.headers.authorization !== `Bearer ${KEY}`) { res.statusCode = 401; return res.end('{"error":{"message":"no"}}'); }
      if (req.url === "/v1/models") return res.end(JSON.stringify({ data: [{ id: "house-small" }, { id: "house-large" }, { id: "house-embed" }] }));
      if (req.url === "/v1/chat/completions") return res.end(JSON.stringify({ choices: [{ message: { content: "OK" } }] }));
      res.statusCode = 404; res.end("{}");
    });
  });
  await new Promise((resolve) => service.listen(0, "127.0.0.1", resolve));
  address = `http://127.0.0.1:${service.address().port}`;
});
after(() => { service?.close(); service?.closeAllConnections(); });

async function wait(page, expression, timeout = 20000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    try { if (await page.evaluate(`Boolean(${expression})`)) return; } catch { /* the page is moving on */ }
    await new Promise((r) => setTimeout(r, 75));
  }
  throw new Error(`timed out: ${expression}; ${await page.evaluate("document.querySelector('dialog[open]')?.innerText ?? document.body.innerText.slice(-900)").catch(() => "")}`);
}
const type = (page, selector, value) => page.evaluate(`(() => { const n = document.querySelector(${JSON.stringify(selector)}); const proto = n.tagName === 'SELECT' ? HTMLSelectElement : HTMLInputElement; Object.getOwnPropertyDescriptor(proto.prototype, 'value').set.call(n, ${JSON.stringify(value)}); n.dispatchEvent(new Event(n.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true })); })()`);

async function account(fixture) {
  const page = await openViewer(`${fixture.base}/scenes.html?deck=mech-warm-humanist-plain`);
  await page.evaluate(`localStorage.setItem('forge.token',${JSON.stringify(fixture.token)});location.href=${JSON.stringify(`${fixture.base}/#/projects`)}`);
  await wait(page, "document.querySelector('[data-account-menu]')");
  await page.evaluate("document.querySelector('[data-account-menu]').click()");
  await wait(page, "document.querySelector('.action-menu:popover-open')");
  await page.evaluate("[...document.querySelectorAll('.action-menu:popover-open button')].find((b) => b.textContent === 'Settings').click()");
  await wait(page, "document.querySelector('dialog[open] [role=tab], dialog[open] nav button')");
  await page.evaluate("[...document.querySelectorAll('dialog[open] [role=tab], dialog[open] nav button')].find((b) => b.textContent.trim() === 'AI model').click()");
  await wait(page, "document.querySelector('[aria-label=\"AI model\"] [role=radio]')");
  return page;
}

test("any service is connected by its key and address, and offers all its models", async () => {
  const fixture = await importApiFixture({ FORGE_HOSTED: "0" });
  try {
    // Every real install has this file; without it there is no list of models.
    await mkdir(fixture.env.FORGE_CONFIG_DIR, { recursive: true });
    // No model on this computer: those are listed too, in a group of their own.
    const models = await readFile("config/models.yaml", "utf8");
    await writeFile(path.join(fixture.env.FORGE_CONFIG_DIR, "models.yaml"), models.replace(/^host:.*$/m, "host: http://127.0.0.1:9"));
    const page = await account(fixture);
    try {
      await page.evaluate("[...document.querySelectorAll('[aria-label=\"AI model\"] [role=radio]')].find((b) => b.textContent.includes('Your own key')).click()");
      await wait(page, "document.querySelector('#connect-provider option[value=openrouter]')");
      await type(page, "#connect-key", "sk-or-v1-not-a-real-key");
      assert.equal(await page.evaluate("document.querySelector('#connect-provider').value"), "openrouter", "the key says whose it is");

      await type(page, "#connect-key", "wrong-key-000001");
      await type(page, "#connect-provider", "custom");
      await wait(page, "document.querySelector('#connect-address')");
      await type(page, "#connect-address", address);
      await page.evaluate("document.querySelector('[data-accept-costs]').click()");
      await page.screenshot(path.join(EVIDENCE, "connect.png"));
      await wait(page, "!document.querySelector('[data-connect] [type=submit]').disabled");
      await page.evaluate("document.querySelector('[data-connect] [type=submit]').click()");
      await wait(page, "document.querySelector('[data-connect] [role=alert]')?.textContent.includes('did not accept this key')");

      await type(page, "#connect-key", KEY);
      await page.evaluate("document.querySelector('[data-connect] [type=submit]').click()");
      await wait(page, "document.querySelector('[data-connection=custom]')");
      const picker = "document.querySelector('[data-connection] [data-model-picker]')";
      await wait(page, `${picker}?.textContent.includes('house-small')`);
      await page.evaluate(`${picker}.click()`);
      await wait(page, "document.querySelector('.model-panel:popover-open [data-model]')");
      assert.deepEqual((await page.evaluate("[...document.querySelectorAll('.model-panel:popover-open [data-model]')].map((o) => o.dataset.model)")).sort(), ["house-large", "house-small"]);
      await page.evaluate("document.querySelector('.model-panel:popover-open [data-model=house-large]').click()");
      await wait(page, `${picker}?.textContent.includes('house-large')`);
      await page.screenshot(path.join(EVIDENCE, "connected.png"));
      const saved = await fixture.request("/api/connection", { token: fixture.token }).then((r) => r.json());
      assert.equal(saved.connection.model, "house-large");
      assert.equal(JSON.stringify(saved).includes(KEY), false, "the key never comes back");
      assert.ok(asked.every((a) => a.url.startsWith("/v1/") || a.url === "/models"));

      await page.evaluate("[...document.querySelectorAll('[data-connection] button')].find((b) => b.textContent === 'Disconnect').click()");
      await wait(page, "[...document.querySelectorAll('button')].filter((b) => b.textContent.trim() === 'Disconnect').length > 1");
      await page.evaluate("[...document.querySelectorAll('button')].filter((b) => b.textContent.trim() === 'Disconnect').at(-1).click()");
      await wait(page, "document.querySelector('[data-connect]') || !document.querySelector('[data-connection]')");
      assert.equal((await fixture.request("/api/connection", { token: fixture.token }).then((r) => r.json())).connection, null);
    } finally { await page.close(); }
  } finally { await fixture.stop(); }
});

test("the shared site offers a person's own key now and Forge's model as coming", async () => {
  const fixture = await importApiFixture({ FORGE_KEY_PEPPER: "test-only-connection-pepper-32-chars!" });
  try {
    await mkdir(fixture.env.FORGE_CONFIG_DIR, { recursive: true });
    // No model on this computer: those are listed too, in a group of their own.
    const models = await readFile("config/models.yaml", "utf8");
    await writeFile(path.join(fixture.env.FORGE_CONFIG_DIR, "models.yaml"), models.replace(/^host:.*$/m, "host: http://127.0.0.1:9"));
    const refused = await fixture.request("/api/connection", { token: fixture.token, method: "PUT", body: JSON.stringify({ provider: "custom", address, key: KEY, acceptCosts: true }) });
    assert.equal(refused.status, 422, "a shared server does not call into its own network");
    const page = await account(fixture);
    try {
      const soon = "[...document.querySelectorAll('[aria-label=\"AI model\"] [role=radio]')].find((b) => b.textContent.includes('Forge model'))";
      await wait(page, `${soon}?.textContent.includes('Coming soon')`);
      assert.equal(await page.evaluate(`${soon}.disabled`), true);
      await wait(page, "document.querySelector('[data-connect] #connect-key')");
      await page.evaluate("document.querySelector('[data-connect]').scrollIntoView({ block: 'end' })");
      await new Promise((r) => setTimeout(r, 400));
      await page.screenshot(path.join(EVIDENCE, "hosted.png"));
      await page.evaluate("document.querySelector('dialog[open] [aria-label^=Close]').click(); location.hash = '#/chat'");
      const link = "document.querySelector('[data-model-picker][data-needs-key]')";
      await wait(page, link);
      await new Promise((r) => setTimeout(r, 400));
      await page.screenshot(path.join(EVIDENCE, "chat.png"));
      assert.equal(await page.evaluate("/\\bAuto\\b|gateway/.test(document.querySelector('main')?.innerText ?? document.body.innerText)"), false);
      await page.evaluate(`${link}.click()`);
      await wait(page, "document.querySelector('dialog[open] [data-connect]')");
    } finally { await page.close(); }
  } finally { await fixture.stop(); }
});

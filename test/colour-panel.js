// Opens the colour panel of the named control and types a code into it.
export async function pickColour(page, selector, code) {
  // A real press: without one the browser closes a panel and the window under
  // it with the same Escape.
  const at = await page.evaluate(`(() => { const n = document.querySelector(${JSON.stringify(selector)}); n.scrollIntoView({ block: 'nearest', behavior: 'instant' }); const r = n.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()`);
  await page.click(...at);
  await new Promise((r) => setTimeout(r, 300));
  await page.evaluate(`(() => {
    const input = document.querySelector('[data-colour-panel]:popover-open [data-colour-code]');
    input.focus();
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, ${JSON.stringify(code)});
    input.dispatchEvent(new Event('input', { bubbles: true }));
    return true;
  })()`);
  await new Promise((r) => setTimeout(r, 200));
  await page.evaluate(`document.querySelector('[data-colour-panel]:popover-open [data-colour-code]').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }))`);
  await new Promise((r) => setTimeout(r, 300));
  await page.key(27, 'Escape');
}

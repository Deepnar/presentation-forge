import { test } from "node:test";
import assert from "node:assert/strict";
import { parseHTML } from "linkedom";
import { needsStyledBox, styledTextBox } from "../packages/editor/scene-text-box.js";

const { document } = parseHTML("<html><body></body></html>");
const line = (text, size, more = {}) => ({ runs: [{ text, size, ...more }] });
const stat = [line("4", 40, { bold: true }), line("Wetlands", 18)];

test("only words a textarea cannot show get the styled box", () => {
  assert.equal(needsStyledBox([line("One", 18), line("Two", 18)]), false);
  assert.equal(needsStyledBox(stat), true);
  assert.equal(needsStyledBox([{ ...line("One", 18), bullet: true }]), true);
  assert.equal(needsStyledBox([{ runs: [{ text: "a " }, { text: "b", bold: true }] }]), true);
});

test("each line is in its own size, at the size the slide is shown", () => {
  const box = styledTextBox(document, stat, { scale: 0.5 });
  assert.deepEqual([...box.childNodes].map((n) => n.style.fontSize), ["26.67px", "12.00px"]);
  assert.equal(box.value, "4\nWetlands");
});

test("a new line takes the style of its place, and an empty one is kept", () => {
  const box = styledTextBox(document, stat);
  box.value = "4.7°C\n\nWetlands";
  assert.equal(box.value, "4.7°C\n\nWetlands");
  assert.deepEqual([...box.childNodes].map((n) => n.style.fontWeight), ["bold", "400", "400"]);
});

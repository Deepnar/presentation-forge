import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

/**
 * Inside the editor `api` is the viewer. Three server calls written as
 * `api.something()` there failed on the click, and nothing said so before.
 */
test("the editor makes its server calls on the server, and only ones there are", async () => {
  const read = (f) => readFile(new URL(`../app/web/src/components/${f}`, import.meta.url), "utf8");
  const client = await read("../api.js");
  const viewer = (await Promise.all(["SceneViewer", "EditorTopBar", "EditorToolbar", "EditorStatusBar", "EditorSidePanels", "FormatPanel", "VersionHistory"].map((f) => read(`${f}.jsx`)))).join("\n");
  const calls = new Set([...client.matchAll(/^ {2}(\w+): /gm)].map(([, name]) => name));
  assert.ok(calls.has("importProject") && calls.has("figures"));
  const made = [...viewer.matchAll(/\bserver\.(\w+)\(/g)].map(([, name]) => name);
  assert.ok(made.length >= 3);
  assert.deepEqual(made.filter((name) => !calls.has(name)), []);
  assert.deepEqual([...viewer.matchAll(/(?<![.\w])api\.(\w+)\(/g)].map(([, name]) => name).filter((name) => calls.has(name)), []);
});

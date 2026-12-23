// F6b: a saved slide layout belongs to the person, not the project it was
// saved in: offered in all their projects, holding its own copy of the
// pictures it shows, and moved over from where they used to live. One
// contract for both project stores.
import { test } from "node:test";
import assert from "node:assert/strict";
import { LAYOUT_LIMITS } from "../src/projects/file-schema.js";
import { blankSlide } from "../packages/editor/scene-text.js";

const ana = "ana@example.test", ben = "ben@example.test";
const asset = (c) => ({ hash: c.repeat(64), mime: "image/png", width: 1, height: 1, size: 3, bytes: new Uint8Array([1, 2, 3]) });
const showing = (hash) => ({ ...blankSlide(), background: { color: { hex: "FFFFFF" }, image: { src: `asset:${hash}` } } });

// `query(sql, args)` reads and writes the tables directly; `restart` opens
// the store afresh, as an upgraded server does.
export function layoutContract({ backend, store, query, restart = async () => {} }) {
  const project = async (owner) => (await store.createProject({ owner, title: "P", scenes: [blankSlide()] })).doc.id;
  const count = async (sql) => Number((await query(sql))[0].n);

  test(`${backend}: a layout saved in one project is used in another, picture included, after the first is gone`, async () => {
    const [one, two, other] = [await project(ana), await project(ana), await project(ben)];
    const pic = asset("a");
    await store.putProjectAsset({ owner: ana, id: one, asset: pic });
    assert.equal((await store.putProjectLayout({ owner: ana, id: one, layout: { id: "l1", name: "Cover", scene: showing(pic.hash) } })).stored, true);
    await store.deleteProject({ owner: ana, id: one });
    assert.deepEqual((await store.listProjectLayouts({ owner: ana, id: two })).layouts.map((l) => l.name), ["Cover"]);
    assert.ok(await store.getAccessibleAsset({ owner: ana, hash: pic.hash }), "its picture still shows in the list");
    assert.equal(await store.getAccessibleAsset({ owner: ben, hash: pic.hash }), null);

    assert.equal((await store.getProjectAssets({ owner: ana, id: two, hashes: [pic.hash] })).size, 0);
    assert.equal((await store.useProjectLayout({ owner: ana, id: two, layoutId: "l1" })).layout.name, "Cover");
    assert.equal((await store.getProjectAssets({ owner: ana, id: two, hashes: [pic.hash] })).size, 1);

    assert.deepEqual((await store.listProjectLayouts({ owner: ben, id: other })).layouts, []);
    assert.equal((await store.listProjectLayouts({ owner: ben, id: two })).layouts, null, "nor through someone else's project");
    assert.equal((await store.useProjectLayout({ owner: ben, id: other, layoutId: "l1" })).layout, null);
    assert.equal((await store.deleteProjectLayout({ owner: ben, id: other, layoutId: "l1" })).removed, false);
    assert.equal((await store.deleteProjectLayout({ owner: ana, id: two, layoutId: "l1" })).removed, true);
    assert.ok(await store.getAccessibleAsset({ owner: ana, hash: pic.hash }), "the project that used it has its own copy");
  });

  test(`${backend}: layouts saved in a project before move to its owner, once, with their pictures`, async () => {
    const id = await project(ana), pic = asset("b");
    await store.putProjectAsset({ owner: ana, id, asset: pic });
    await query("INSERT INTO v2_project_layouts (project_id,id,name,scene,created_at) VALUES (?,?,?,?,?)", [id, "old", "Older", JSON.stringify(showing(pic.hash)), "2026-12-01T00:00:00.000Z"]);
    await restart();
    assert.deepEqual((await store.listProjectLayouts({ owner: ana, id })).layouts.map((l) => l.name), ["Older"]);
    assert.equal(await count("SELECT COUNT(*) AS n FROM v2_project_layouts"), 0);
    assert.equal(await count("SELECT COUNT(*) AS n FROM v2_layout_assets WHERE layout_id='old'"), 1);
  });

  test(`${backend}: the limit holds and an account's layouts can all be removed`, async () => {
    const id = await project(ben);
    const add = (n) => store.putProjectLayout({ owner: ben, id, layout: { id: `n${n}`, name: "N", scene: blankSlide() } });
    for (let n = 0; n < LAYOUT_LIMITS.perAccount; n++) await add(n);
    await assert.rejects(add("over"), { code: "layout-quota" });
    await store.deleteOwnerLayouts({ owner: ben });
    assert.deepEqual((await store.listProjectLayouts({ owner: ben, id })).layouts, []);
    assert.equal((await store.listProjectLayouts({ owner: ana, id: await project(ana) })).layouts.length, 1);
  });
}

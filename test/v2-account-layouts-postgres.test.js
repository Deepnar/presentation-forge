// Saved slide layouts belong to the account, on PostgreSQL; the contract is
// v2-account-layouts-contract.js. It makes its own database on an owned,
// disposable server and leaves it there.
import { test, after } from "node:test";
import pg from "pg";
import { layoutContract } from "./v2-account-layouts-contract.js";

const url = process.env.TEST_PG_URL;
if (!url) {
  test("PostgreSQL saved layouts: backend unavailable, unexecuted", (t) => t.skip("TEST_PG_URL is required: a PostgreSQL these tests may write to."));
} else {
  const database = `forge_layouts_${process.pid}_${Date.now().toString(36)}`, target = new URL(url);
  target.pathname = `/${database}`;
  const maintenance = new pg.Client({ connectionString: url });
  await maintenance.connect();
  await maintenance.query(`CREATE DATABASE "${database}"`);
  await maintenance.end();
  process.env.FORGE_PROJECTS_DATABASE_URL = target.href;
  const store = await import("../src/projects/store-postgres.js");
  const direct = new pg.Pool({ connectionString: target.href });
  after(async () => { await store.closeProjectStore(); await direct.end(); });
  layoutContract({
    backend: "PostgreSQL", store, restart: () => store.closeProjectStore(),
    query: async (sql, args = []) => { let i = 0; return (await direct.query(sql.replace(/\?/g, () => `$${++i}`), args)).rows; },
  });
}

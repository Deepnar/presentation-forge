// Saved slide layouts belong to the account, on SQLite; the contract is
// v2-account-layouts-contract.js.
import { after } from "node:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

const scratch = await mkdtemp(path.join(tmpdir(), "forge-account-layouts-"));
process.env.FORGE_DB_PATH = path.join(scratch, "forge.db");
process.env.FORGE_PROJECTS_BACKEND = "sqlite";
const store = await import("../src/projects/store.js");
const { closeDb, getDb } = await import("../src/db.js");
const { layoutContract } = await import("./v2-account-layouts-contract.js");
after(async () => { closeDb(); await rm(scratch, { recursive: true, force: true }); });

layoutContract({
  backend: "SQLite", store,
  query: async (sql, args = []) => {
    const statement = getDb().prepare(sql);
    return sql.startsWith("SELECT") ? statement.all(...args) : statement.run(...args);
  },
});

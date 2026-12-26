// Which store projects are kept in.
//
// FORGE_PROJECTS_BACKEND unset or "sqlite": the file at FORGE_DB_PATH.
// FORGE_PROJECTS_BACKEND=postgres: the server at FORGE_PROJECTS_DATABASE_URL.
// Without that address, or with any other value, every project route answers
// 503. There is no quiet fall back to a file that may be thrown away.
//
// FORGE_PROJECTS_PG_POOL_MAX (10, at most 50) and FORGE_PROJECTS_PG_SSL (1
// always, 0 never, unset as the address says).
import * as sqliteStore from "./store.js";

let pgModule = null;

export function projectsBackend() {
  const sel = (process.env.FORGE_PROJECTS_BACKEND ?? "sqlite").trim().toLowerCase();
  if (sel === "" || sel === "sqlite") return { backend: "sqlite" };
  if (sel === "postgres" || sel === "postgresql" || sel === "pg") {
    if (!process.env.FORGE_PROJECTS_DATABASE_URL) {
      return {
        backend: "misconfigured",
        reason: "FORGE_PROJECTS_BACKEND=postgres but FORGE_PROJECTS_DATABASE_URL is not set",
      };
    }
    return { backend: "postgres" };
  }
  return { backend: "misconfigured", reason: `unknown FORGE_PROJECTS_BACKEND "${sel}" (want sqlite or postgres)` };
}

// Resolve the active store namespace. Throws store-misconfigured
// (mapped to 503 by the routes) when selection is invalid — never
// a fallback backend.
export async function projectStore() {
  const sel = projectsBackend();
  if (sel.backend === "postgres") {
    if (!pgModule) pgModule = await import("./store-postgres.js");
    return pgModule;
  }
  if (sel.backend === "misconfigured") {
    const err = new Error(`project storage is not configured on this host: ${sel.reason}`);
    err.code = "store-misconfigured";
    throw err;
  }
  return sqliteStore;
}

// Backend description for boot logs and status surfaces. Never
// includes URLs, credentials, or payload contents.
export function describeProjectsBackend() {
  const sel = projectsBackend();
  if (sel.backend === "sqlite") return { backend: "sqlite" };
  if (sel.backend === "postgres") {
    const max = Number.parseInt(process.env.FORGE_PROJECTS_PG_POOL_MAX ?? "10", 10);
    return { backend: "postgres", poolMax: Number.isInteger(max) && max > 0 ? Math.min(max, 50) : 10 };
  }
  return { backend: "misconfigured", reason: sel.reason };
}
